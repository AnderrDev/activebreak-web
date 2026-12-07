import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  untracked,
  viewChild,
} from '@angular/core';
import { LowerCasePipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { Fullscreen } from '@core/layout/fullscreen/fullscreen.service';
import { NativeChrome } from '@core/platform/native-chrome.service';
import NotFound from '@core/layout/not-found/not-found';
import { LABEL_PIPES } from '@shared/pipes';
import { ApiAlert, Loading, Progress, VideoPlayer } from '@shared/ui';
import { BreakSessionStore } from '../../data-access/break-session.store';
import { parseRouteId } from '../../data-access/route-id';
import { LeaveSessionAware } from './leave-session.guard';

/** Circumference of the ring (r = 90 in a 200 viewBox). */
const RING_LENGTH = 2 * Math.PI * 90;

/** `3` seconds → `00:03`; minutes keep counting past 59 (`61:05`). */
export function formatClock(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/**
 * FE-29: guided break without interruptions. It starts by itself, cannot be paused or cut, and
 * registers the break when the time is up (`BreakSessionStore`). The shell is hidden by the
 * route (`immersive`), the page asks for fullscreen and the route guard protects the exit.
 */
@Component({
  selector: 'ab-break-session-page',
  imports: [
    ApiAlert,
    Loading,
    LowerCasePipe,
    NotFound,
    Progress,
    RouterLink,
    VideoPlayer,
    ...LABEL_PIPES,
  ],
  templateUrl: './break-session-page.html',
  styleUrl: './break-session-page.scss',
  host: {
    '(document:visibilitychange)': 'onVisibility()',
    '(window:beforeunload)': 'onBeforeUnload($event)',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class BreakSessionPage implements LeaveSessionAware {
  protected readonly store = inject(BreakSessionStore);
  protected readonly fullscreen = inject(Fullscreen);
  readonly #nativeChrome = inject(NativeChrome);
  readonly #router = inject(Router);

  /** Route param `:id` (bound by `withComponentInputBinding`). */
  readonly id = input<string>();
  protected readonly breakId = computed(() => parseRouteId(this.id()));
  /** The ring counts down: what is left of the planned time. */
  protected readonly remaining = computed(() => formatClock(this.store.remainingSeconds()));
  protected readonly planned = computed(() =>
    formatClock((this.store.activeBreak()?.durationMinutes ?? 0) * 60),
  );
  protected readonly percentRounded = computed(() => Math.round(this.store.percent()));
  /** Visible arc = the time left (the grey track is what already passed). */
  protected readonly ringDash = computed(
    () => `${(RING_LENGTH * (100 - this.store.percent())) / 100} ${RING_LENGTH}`,
  );
  protected readonly goalPercent = computed(() => {
    const goal = this.store.goalProgress();
    return goal && goal.targetBreaks > 0 ? (goal.completedBreaks / goal.targetBreaks) * 100 : 0;
  });
  /**
   * Polite announcement only at sensible milestones (each full minute and the last 30 s), so a
   * screen reader does not read the clock every second.
   */
  protected readonly milestone = computed(() => {
    if (this.store.timer() !== 'running') return '';
    const left = this.store.remainingSeconds();
    if (left === 30) return 'Quedan 30 segundos';
    if (left > 0 && left % 60 === 0) {
      const minutes = left / 60;
      return minutes === 1 ? 'Queda 1 minuto' : `Quedan ${minutes} minutos`;
    }
    return '';
  });
  /** «Volver a pantalla completa»: the browser allows it and the user left it (Esc) or never got it. */
  protected readonly canReenter = computed(
    () =>
      this.fullscreen.supported && !this.fullscreen.active() && this.store.timer() === 'running',
  );

  private readonly doneTitle = viewChild<ElementRef<HTMLElement>>('doneTitle');

  constructor() {
    effect(() => {
      const id = this.breakId();
      if (id === null) return;
      untracked(() => {
        void this.store.load(id).then(() => {
          if (this.store.activeBreak()) {
            this.store.start();
            // Works when the click on «Empezar pausa» is still a recent gesture; otherwise the
            // «Volver a pantalla completa» button is offered.
            void this.fullscreen.enter();
          }
        });
      });
    });
    // The break is over: leave fullscreen so the success screen (and the browser) are usable.
    effect(() => {
      if (this.store.timer() === 'finished') untracked(() => void this.fullscreen.exit());
    });
    // Native app: no Fullscreen API, so the status bar is hidden while the break runs.
    effect(() => {
      const running = this.store.timer() === 'running';
      untracked(() => void this.#nativeChrome.setStatusBarHidden(running));
    });
    // Success screen: the heading takes the focus so screen readers announce it.
    effect(() => this.doneTitle()?.nativeElement.focus());
    inject(DestroyRef).onDestroy(() => {
      void this.fullscreen.exit();
      void this.#nativeChrome.setStatusBarHidden(false);
    });
  }

  /** Read by `leaveSessionGuard`. */
  leaveBlocked(): boolean {
    return this.store.leaveBlocked();
  }

  /** «Salir» (×): goes back to the detail; `leaveSessionGuard` asks first while the break is lost. */
  protected leave(): void {
    const id = this.breakId();
    if (id !== null) void this.#router.navigate(['/pausas', id]);
  }

  protected onVisibility(): void {
    if (document.visibilityState !== 'visible') return;
    // A throttled background tab may have missed the end: read the clock right away.
    this.store.tick();
    void this.store.refreshIfExpired();
  }

  /** Closing or reloading the tab would lose the break: the browser asks first. */
  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.store.leaveBlocked()) event.preventDefault();
  }

  protected onExpired(currentTime: number): void {
    void this.store.refreshVideo(currentTime);
  }
}
