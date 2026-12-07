import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { SessionStore } from '@core/auth/session.store';
import { Clock, FixedClock } from '@core/time/clock';
import { CatalogApi } from '@shared/data-access/catalog.api';
import { BreakVideoApi } from '@shared/data-access/break-video.api';
import { ActiveBreak, BreakVideo } from '@shared/models';
import { BreakSessionApi } from './break-session.api';
import { BreakSessionStore } from './break-session.store';

const item: ActiveBreak = {
  id: 7,
  name: 'Cuello',
  durationMinutes: 5,
  intensity: 'low',
  categoryId: 1,
  active: true,
  hasVideo: false,
};

const withVideo: ActiveBreak = { ...item, hasVideo: true };

function video(url: string, expiresAt: string): BreakVideo {
  return {
    id: 1,
    breakId: 7,
    mimeType: 'video/mp4',
    sizeBytes: 10,
    active: true,
    uploadedAt: '2026-12-05T10:00:00.000Z',
    url,
    expiresAt,
  };
}

const apiError = (status: number) => ({ status, message: 'x', errors: [] });

function setup(current: ActiveBreak = item) {
  const clock = new FixedClock('2026-12-05T10:00:00-05:00');
  const catalogApi = { breakById: vi.fn(() => of(current)) };
  const videoApi = {
    get: vi.fn(() => of(video('https://v/1', '2026-12-05T16:00:00.000Z'))),
  };
  const goal = {
    id: 1,
    userId: 3,
    targetBreaks: 5,
    startDate: '2026-12-01',
    endDate: '2026-12-07',
    status: 'in_progress',
    active: true,
    completedBreaks: 3,
    progressPercentage: 60,
  };
  const api = { register: vi.fn(() => of({})), goals: vi.fn(() => of([goal])) };
  TestBed.configureTestingModule({
    providers: [
      BreakSessionStore,
      { provide: Clock, useValue: clock },
      { provide: CatalogApi, useValue: catalogApi },
      { provide: BreakSessionApi, useValue: api },
      { provide: BreakVideoApi, useValue: videoApi },
      { provide: SessionStore, useValue: { userId: () => 3 } },
    ],
  });
  const store = TestBed.inject(BreakSessionStore);
  const advance = (ms: number) => {
    clock.set(new Date(clock.now().getTime() + ms));
    store.tick();
  };
  return { store, clock, api, catalogApi, videoApi, advance };
}

describe('BreakSessionStore', () => {
  it('loads the break with the timer at zero', async () => {
    const { store, catalogApi } = setup();
    await store.load(7);
    expect(catalogApi.breakById).toHaveBeenCalledWith(7);
    expect(store.activeBreak()).toEqual(item);
    expect(store.timer()).toBe('idle');
    expect(store.elapsedSeconds()).toBe(0);
  });

  it('computes the elapsed time from timestamps, not from the number of ticks', async () => {
    const { store, advance } = setup();
    await store.load(7);
    store.start();
    advance(90_000);
    expect(store.elapsedSeconds()).toBe(90);
    expect(store.percent()).toBe(30);
    expect(store.timer()).toBe('running');
  });

  it('keeps the time of a throttled background tab: one late tick catches up', async () => {
    const { store, advance, api } = setup();
    await store.load(7);
    store.start();
    advance(4 * 60_000); // the tab was asleep, no ticks in between
    expect(store.elapsedSeconds()).toBe(240);
    advance(2 * 60_000);
    expect(store.timer()).toBe('finished');
    expect(api.register).toHaveBeenCalledTimes(1);
  });

  it('counts down: remainingSeconds is the planned time minus the elapsed time', async () => {
    const { store, advance } = setup();
    await store.load(7);
    expect(store.remainingSeconds()).toBe(300);
    store.start();
    advance(65_000);
    expect(store.remainingSeconds()).toBe(235);
    advance(10 * 60_000);
    expect(store.remainingSeconds()).toBe(0);
  });

  it('reads the weekly goal once the break is registered', async () => {
    const { store, advance, api } = setup();
    await store.load(7);
    store.start();
    expect(store.goalProgress()).toBeNull();
    advance(5 * 60_000);
    await vi.waitFor(() =>
      expect(store.goalProgress()).toEqual({ completedBreaks: 3, targetBreaks: 5 }),
    );
    expect(api.goals).toHaveBeenCalledWith(3);
  });

  it('omits the goal when reading it fails, without affecting the registration', async () => {
    const { store, advance, api } = setup();
    api.goals.mockReturnValueOnce(throwError(() => apiError(500)));
    await store.load(7);
    store.start();
    advance(5 * 60_000);
    await vi.waitFor(() => expect(store.registered()).toBe(true));
    expect(store.goalProgress()).toBeNull();
  });

  it('has no way to pause or cut the break', async () => {
    const { store } = setup();
    for (const name of ['pause', 'resume', 'finish', 'cancelFinish', 'register']) {
      expect(name in store).toBe(false);
    }
  });

  describe('automatic end and registration', () => {
    it('finishes at the planned time and registers once: completed, planned duration, no performedAt', async () => {
      const { store, advance, api } = setup();
      await store.load(7);
      store.start();
      advance(5 * 60_000 - 1);
      expect(store.timer()).toBe('running');
      expect(api.register).not.toHaveBeenCalled();
      advance(1);
      expect(store.timer()).toBe('finished');
      expect(store.elapsedSeconds()).toBe(300);
      expect(store.percent()).toBe(100);
      await vi.waitFor(() => expect(store.registered()).toBe(true));
      expect(api.register).toHaveBeenCalledTimes(1);
      expect(api.register).toHaveBeenCalledWith({
        userId: 3,
        breakId: 7,
        completed: true,
        actualDurationMinutes: 5,
      });
      expect(store.saving()).toBe(false);
      expect(store.saveError()).toBeNull();
    });

    it('freezes the time at the planned duration even if the tick comes late', async () => {
      const { store, advance } = setup();
      await store.load(7);
      store.start();
      advance(9 * 60_000);
      expect(store.elapsedSeconds()).toBe(300);
      advance(60_000);
      expect(store.elapsedSeconds()).toBe(300);
    });

    it('sends a single record even with more ticks, retries or a reload of the component', async () => {
      const { store, advance, api, catalogApi } = setup();
      await store.load(7);
      store.start();
      advance(5 * 60_000);
      advance(1000);
      advance(1000);
      await store.retryRegistration();
      await store.load(7); // the page was created again for the same break
      expect(store.timer()).toBe('finished');
      await vi.waitFor(() => expect(store.registered()).toBe(true));
      await store.retryRegistration();
      expect(api.register).toHaveBeenCalledTimes(1);
      expect(catalogApi.breakById).toHaveBeenCalledTimes(1);
    });

    it('does not send two requests while the first one is in flight', async () => {
      const { store, advance, api } = setup();
      let answer: (value: object) => void = () => undefined;
      api.register.mockReturnValueOnce(
        new Observable<object>((subscriber) => {
          answer = (value) => {
            subscriber.next(value);
            subscriber.complete();
          };
        }),
      );
      await store.load(7);
      store.start();
      advance(5 * 60_000);
      expect(store.saving()).toBe(true);
      void store.retryRegistration();
      expect(api.register).toHaveBeenCalledTimes(1);
      answer({});
      await vi.waitFor(() => expect(store.registered()).toBe(true));
      expect(api.register).toHaveBeenCalledTimes(1);
    });

    it('keeps the finished break and the API error when registering fails, and retries', async () => {
      const { store, advance, api } = setup();
      api.register.mockReturnValueOnce(
        throwError(() => ({
          status: 500,
          message: 'Error interno del servidor',
          errors: [],
        })),
      );
      await store.load(7);
      store.start();
      advance(5 * 60_000);
      await vi.waitFor(() => expect(store.saveError()?.status).toBe(500));
      expect(store.timer()).toBe('finished');
      expect(store.registered()).toBe(false);
      expect(store.saving()).toBe(false);
      expect(store.elapsedSeconds()).toBe(300);

      expect(await store.retryRegistration()).toBe(true);
      expect(store.registered()).toBe(true);
      expect(store.saveError()).toBeNull();
      expect(api.register).toHaveBeenCalledTimes(2);
    });

    it('does not retry a break that is still running', async () => {
      const { store, api } = setup();
      await store.load(7);
      store.start();
      expect(await store.retryRegistration()).toBe(false);
      expect(api.register).not.toHaveBeenCalled();
    });
  });

  describe('leaving the screen', () => {
    it('is blocked while the break runs and while its registration is pending', async () => {
      const { store, advance, api } = setup();
      expect(store.leaveBlocked()).toBe(false);
      await store.load(7);
      expect(store.leaveBlocked()).toBe(false);
      api.register.mockReturnValueOnce(throwError(() => apiError(500)));
      store.start();
      expect(store.leaveBlocked()).toBe(true);
      advance(5 * 60_000);
      await vi.waitFor(() => expect(store.saveError()).not.toBeNull());
      expect(store.leaveBlocked()).toBe(true);
      await store.retryRegistration();
      expect(store.leaveBlocked()).toBe(false);
    });
  });

  it('exposes the 404 of an unknown break', async () => {
    const { store, catalogApi } = setup();
    catalogApi.breakById.mockReturnValueOnce(
      throwError(() => ({ status: 404, message: 'Pausa activa no encontrada', errors: [] })),
    );
    await store.load(99);
    expect(store.loadStatus()).toBe('error');
    expect(store.loadError()?.status).toBe(404);
  });

  describe('demo video', () => {
    it('does not request the video when the break has none', async () => {
      const { store, videoApi } = setup();
      await store.load(7);
      expect(videoApi.get).not.toHaveBeenCalled();
      expect(store.videoState()).toBe('none');
      expect(store.videoPlaying()).toBe(false);
    });

    it('requests the video once when the break has one', async () => {
      const { store, videoApi } = setup(withVideo);
      await store.load(7);
      expect(videoApi.get).toHaveBeenCalledWith(7);
      expect(videoApi.get).toHaveBeenCalledTimes(1);
      expect(store.videoState()).toBe('ready');
      expect(store.video()?.url).toBe('https://v/1');
    });

    it.each([
      [404, 'not-found'],
      [503, 'unavailable'],
      [0, 'offline'],
      [500, 'error'],
    ])('maps a %s video error to «%s» and the timer still works', async (status, state) => {
      const { store, videoApi } = setup(withVideo);
      videoApi.get.mockReturnValueOnce(throwError(() => apiError(status)));
      await store.load(7);
      expect(store.videoState()).toBe(state);
      expect(store.video()).toBeNull();
      expect(store.activeBreak()).not.toBeNull();
      store.start();
      expect(store.timer()).toBe('running');
      expect(store.videoPlaying()).toBe(false);
    });

    it('requests a new URL when the player reports an expired one and resumes at that second', async () => {
      const { store, videoApi } = setup(withVideo);
      await store.load(7);
      videoApi.get.mockReturnValueOnce(of(video('https://v/2', '2026-12-05T17:00:00.000Z')));
      await store.refreshVideo(42);
      expect(videoApi.get).toHaveBeenCalledTimes(2);
      expect(store.video()?.url).toBe('https://v/2');
      expect(store.startAt()).toBe(42);
    });

    it('does not loop when a renewed URL fails right away', async () => {
      const { store, videoApi } = setup(withVideo);
      await store.load(7);
      await store.refreshVideo(0);
      await store.refreshVideo(0);
      expect(videoApi.get).toHaveBeenCalledTimes(2);
      expect(store.videoState()).toBe('error');
    });

    it('renews the URL on return only if expiresAt already passed', async () => {
      const { store, videoApi, clock } = setup(withVideo);
      await store.load(7);
      await store.refreshIfExpired();
      expect(videoApi.get).toHaveBeenCalledTimes(1);

      clock.set('2026-12-05T16:30:00-05:00');
      videoApi.get.mockReturnValueOnce(of(video('https://v/3', '2026-12-05T23:30:00.000Z')));
      await store.refreshIfExpired();
      expect(videoApi.get).toHaveBeenCalledTimes(2);
      expect(store.video()?.url).toBe('https://v/3');
    });
  });

  describe('timer and video sync', () => {
    it('plays only while the timer runs: it starts with it and stops when the time is up', async () => {
      const { store, advance } = setup(withVideo);
      await store.load(7);
      expect(store.videoPlaying()).toBe(false);

      store.start();
      expect(store.videoPlaying()).toBe(true);

      advance(5 * 60_000);
      expect(store.timer()).toBe('finished');
      expect(store.videoPlaying()).toBe(false);
    });

    it('does not play before the signed URL arrives, then plays if the timer already runs', async () => {
      const { store, videoApi } = setup(withVideo);
      let deliver: (v: BreakVideo) => void = () => undefined;
      videoApi.get.mockReturnValueOnce(
        new Observable<BreakVideo>((subscriber) => {
          deliver = (v) => {
            subscriber.next(v);
            subscriber.complete();
          };
        }),
      );
      await store.load(7);
      store.start();
      expect(store.videoState()).toBe('loading');
      expect(store.videoPlaying()).toBe(false);
      deliver(video('https://v/1', '2026-12-05T16:00:00.000Z'));
      await Promise.resolve();
      expect(store.videoPlaying()).toBe(true);
    });
  });
});
