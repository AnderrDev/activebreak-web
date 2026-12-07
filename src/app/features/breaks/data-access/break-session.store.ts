import { DestroyRef, inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { SessionStore } from '@core/auth/session.store';
import { todayInBogota } from '@core/time/bogota-time';
import { Clock } from '@core/time/clock';
import { ActiveBreak, ApiError, asApiError, BreakVideo } from '@shared/models';
import { BreakVideoApi } from '@shared/data-access/break-video.api';
import { CatalogApi } from '@shared/data-access/catalog.api';
import { RequestStatus, Store } from '@shared/utils/store';
import { BreakSessionApi } from './break-session.api';
import { buildRegisterRequest } from './register-rules';

/** `finished`: the planned time ran out (the break is registered automatically from there). */
export type TimerStatus = 'idle' | 'running' | 'finished';

/**
 * What the video area shows:
 * - `none`: the break has no video (`hasVideo` false); `loading`/`ready`: normal flow.
 * - `not-found` (404) and `unavailable` (503): alerts; `offline` (status 0); `error`: any other failure.
 */
export type VideoState =
  'idle' | 'none' | 'loading' | 'ready' | 'not-found' | 'unavailable' | 'offline' | 'error';

interface BreakSessionState {
  activeBreak: ActiveBreak | null;
  loadStatus: RequestStatus;
  loadError: ApiError | null;
  timer: TimerStatus;
  /** Milliseconds counted before the current run (the full duration once finished). */
  accumulatedMs: number;
  /** Instant (ms) the current run started, or null when not running. */
  runningSince: number | null;
  /** Last instant (ms) read from the clock; makes `elapsedMs` reactive. */
  now: number;
  saving: boolean;
  saveError: ApiError | null;
  /** True once `POST /activity-history` succeeded: it is sent only once per break. */
  registered: boolean;
  video: BreakVideo | null;
  videoState: VideoState;
  /** Second the player resumes at after the signed URL was renewed. */
  startAt: number;
  /** Weekly goal progress read after registering; null when there is none or it failed. */
  goalProgress: GoalProgress | null;
}

/** «Llevas X de Y esta semana» (S7). */
export interface GoalProgress {
  completedBreaks: number;
  targetBreaks: number;
}

const TICK_MS = 250;
/** A renewed URL that fails again within this time is not renewed once more (no request loop). */
const MIN_REFRESH_GAP_MS = 5000;

/**
 * FE-29: guided break. Timer, demo video (signed URL, valid 1 h) and registration of the break
 * being done. The break cannot be paused or cut: it runs until `durationMinutes` and then it is
 * registered by itself (completed, actual duration = planned duration), only once. The video
 * plays only while the timer runs (`videoPlaying`).
 * The elapsed time is computed from clock timestamps (not by counting ticks), so a throttled
 * background tab does not lose time.
 */
@Injectable()
export class BreakSessionStore extends Store<BreakSessionState> {
  readonly #catalogApi = inject(CatalogApi);
  readonly #videoApi = inject(BreakVideoApi);
  readonly #api = inject(BreakSessionApi);
  readonly #session = inject(SessionStore);
  readonly #clock = inject(Clock);
  #interval: ReturnType<typeof setInterval> | undefined;
  #generation = 0;
  #lastRefreshAt = 0;

  readonly activeBreak = this.select((s) => s.activeBreak);
  readonly loadStatus = this.select((s) => s.loadStatus);
  readonly loadError = this.select((s) => s.loadError);
  readonly timer = this.select((s) => s.timer);
  readonly saving = this.select((s) => s.saving);
  readonly saveError = this.select((s) => s.saveError);
  readonly registered = this.select((s) => s.registered);
  /** Leaving now loses the break: it is still running or its registration did not succeed. */
  readonly leaveBlocked = this.select(
    (s) => s.timer === 'running' || (s.timer === 'finished' && !s.registered),
  );
  readonly video = this.select((s) => s.video);
  readonly videoState = this.select((s) => s.videoState);
  readonly startAt = this.select((s) => s.startAt);
  readonly goalProgress = this.select((s) => s.goalProgress);
  /** Seconds left of the planned time (the ring counts down). */
  readonly remainingSeconds = this.select((s) => {
    const planned = (s.activeBreak?.durationMinutes ?? 0) * 60;
    return Math.max(0, planned - this.elapsedSeconds());
  });
  /** The video plays only while the timer runs: idle or finished stop it. */
  readonly videoPlaying = this.select((s) => s.timer === 'running' && s.videoState === 'ready');
  /** Elapsed milliseconds of the timer. */
  readonly elapsedMs = this.select((s) =>
    s.runningSince === null
      ? s.accumulatedMs
      : s.accumulatedMs + Math.max(0, s.now - s.runningSince),
  );
  readonly elapsedSeconds = this.select(() => Math.floor(this.elapsedMs() / 1000));
  /** 0-100 of the planned duration. */
  readonly percent = this.select((s) => {
    const duration = s.activeBreak?.durationMinutes ?? 0;
    return duration > 0 ? Math.min(100, (this.elapsedMs() / (duration * 60_000)) * 100) : 0;
  });

  constructor() {
    super({
      activeBreak: null,
      loadStatus: 'idle',
      loadError: null,
      timer: 'idle',
      accumulatedMs: 0,
      runningSince: null,
      now: 0,
      saving: false,
      saveError: null,
      registered: false,
      video: null,
      videoState: 'idle',
      startAt: 0,
      goalProgress: null,
    });
    inject(DestroyRef).onDestroy(() => this.#stopInterval());
  }

  /**
   * Loads the break and leaves the timer at zero. Resolves when the break is loaded; the signed
   * video URL (only when `hasVideo`) is requested in the background so it never delays the timer.
   */
  async load(id: number): Promise<void> {
    // The same break already started (the component was re-created): keep it, never restart it.
    const current = this.state();
    if (current.activeBreak?.id === id && current.timer !== 'idle') return;
    const generation = ++this.#generation;
    this.#lastRefreshAt = 0;
    this.#stopInterval();
    this.patch({
      activeBreak: null,
      loadStatus: 'loading',
      loadError: null,
      timer: 'idle',
      accumulatedMs: 0,
      runningSince: null,
      saveError: null,
      registered: false,
      video: null,
      videoState: 'idle',
      startAt: 0,
      goalProgress: null,
    });
    try {
      const activeBreak = await firstValueFrom(this.#catalogApi.breakById(id));
      if (generation !== this.#generation) return;
      this.patch({
        activeBreak,
        loadStatus: 'success',
        videoState: activeBreak.hasVideo ? 'loading' : 'none',
      });
      if (activeBreak.hasVideo) void this.#fetchVideo(id, generation, 0);
    } catch (error) {
      if (generation !== this.#generation) return;
      this.patch({ loadStatus: 'error', loadError: asApiError(error) });
    }
  }

  /**
   * The player failed (the signed URL expired): request a new one and continue at `currentTime`.
   * If the previous renewal was moments ago, the file itself is failing: stop asking.
   */
  async refreshVideo(currentTime = 0): Promise<void> {
    const activeBreak = this.state().activeBreak;
    if (!activeBreak?.hasVideo) return;
    const now = this.#clock.now().getTime();
    if (this.#lastRefreshAt > 0 && now - this.#lastRefreshAt < MIN_REFRESH_GAP_MS) {
      this.patch({ videoState: 'error' });
      return;
    }
    this.#lastRefreshAt = now;
    await this.#fetchVideo(activeBreak.id, this.#generation, currentTime);
  }

  /** When the user comes back to the screen: renew the URL if `expiresAt` already passed. */
  async refreshIfExpired(): Promise<void> {
    const { video, videoState } = this.state();
    if (videoState !== 'ready' || !video) return;
    if (new Date(video.expiresAt).getTime() <= this.#clock.now().getTime()) {
      await this.refreshVideo(0);
    }
  }

  start(): void {
    if (this.state().timer !== 'idle') return;
    this.#run(0);
  }

  /**
   * Reads the clock again. Called by the interval and when the tab becomes visible; public so
   * tests can drive it. When the planned time is over, the break is registered automatically.
   */
  tick(): void {
    this.patch({ now: this.#clock.now().getTime() });
    if (this.state().timer === 'running' && this.elapsedMs() >= this.#plannedMs()) {
      this.#complete();
    }
  }

  /**
   * Registers the finished break again after a failure (`saveError` has the reason). Resolves
   * true once saved; it never sends a second record for a break that was already registered.
   */
  async retryRegistration(): Promise<boolean> {
    if (this.state().timer !== 'finished') return false;
    return this.#register();
  }

  async #fetchVideo(id: number, generation: number, startAt: number): Promise<void> {
    try {
      const video = await firstValueFrom(this.#videoApi.get(id));
      if (generation !== this.#generation) return;
      this.patch({ video, videoState: 'ready', startAt });
    } catch (error) {
      if (generation !== this.#generation) return;
      const { status } = asApiError(error);
      const videoState: VideoState =
        status === 404
          ? 'not-found'
          : status === 503
            ? 'unavailable'
            : status === 0
              ? 'offline'
              : 'error';
      this.patch({ video: null, videoState });
    }
  }

  #run(accumulatedMs: number): void {
    const now = this.#clock.now().getTime();
    this.patch({ timer: 'running', accumulatedMs, runningSince: now, now });
    this.#stopInterval();
    this.#interval = setInterval(() => this.tick(), TICK_MS);
  }

  #plannedMs(): number {
    return (this.state().activeBreak?.durationMinutes ?? 0) * 60_000;
  }

  /** The time is up: freeze the timer at the planned duration and register the break. */
  #complete(): void {
    this.patch({ timer: 'finished', accumulatedMs: this.#plannedMs(), runningSince: null });
    this.#stopInterval();
    void this.#register();
  }

  async #register(): Promise<boolean> {
    const { activeBreak, registered, saving } = this.state();
    const userId = this.#session.userId();
    if (registered) return true;
    if (saving || !activeBreak || userId === null) return false;
    this.patch({ saving: true, saveError: null });
    try {
      await firstValueFrom(
        this.#api.register(
          buildRegisterRequest({
            userId,
            breakId: activeBreak.id,
            completed: true,
            actualDurationMinutes: activeBreak.durationMinutes,
          }),
        ),
      );
      this.patch({ saving: false, registered: true });
      void this.#loadGoalProgress(userId);
      return true;
    } catch (error) {
      this.patch({ saving: false, saveError: asApiError(error) });
      return false;
    }
  }

  /** Best effort: the success screen simply omits the goal line if this fails. */
  async #loadGoalProgress(userId: number): Promise<void> {
    const generation = this.#generation;
    try {
      const goals = await firstValueFrom(this.#api.goals(userId));
      if (generation !== this.#generation) return;
      const today = todayInBogota(this.#clock.now());
      const active = goals.filter((goal) => goal.active && goal.status !== 'expired');
      const goal =
        active.find((g) => g.startDate <= today && today <= g.endDate) ??
        active.find((g) => g.status === 'in_progress');
      if (goal) {
        this.patch({
          goalProgress: { completedBreaks: goal.completedBreaks, targetBreaks: goal.targetBreaks },
        });
      }
    } catch {
      // No goal line: it is an extra, never an error on the success screen.
    }
  }

  #stopInterval(): void {
    clearInterval(this.#interval);
    this.#interval = undefined;
  }
}
