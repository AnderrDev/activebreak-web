import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Fullscreen } from '@core/layout/fullscreen/fullscreen.service';
import { NativeChrome } from '@core/platform/native-chrome.service';
import { ActiveBreak, ApiError } from '@shared/models';
import {
  BreakSessionStore,
  GoalProgress,
  TimerStatus,
} from '../../data-access/break-session.store';
import BreakSessionPage from './break-session-page';

const item: ActiveBreak = {
  id: 7,
  name: 'Giro de cuello',
  description: 'Gira la cabeza',
  durationMinutes: 3,
  intensity: 'low',
  categoryId: 1,
  active: true,
  hasVideo: false,
};

function setup(timer: TimerStatus = 'running') {
  const store = {
    load: vi.fn(() => Promise.resolve()),
    start: vi.fn(),
    tick: vi.fn(),
    refreshIfExpired: vi.fn(() => Promise.resolve()),
    retryRegistration: vi.fn(() => Promise.resolve(true)),
    activeBreak: signal<ActiveBreak | null>(item),
    loadStatus: signal('success'),
    loadError: signal<ApiError | null>(null),
    timer: signal<TimerStatus>(timer),
    saving: signal(false),
    saveError: signal<ApiError | null>(null),
    registered: signal(false),
    leaveBlocked: signal(true),
    video: signal(null),
    videoState: signal('none'),
    startAt: signal(0),
    videoPlaying: signal(false),
    elapsedSeconds: signal(65),
    remainingSeconds: signal(115),
    percent: signal(36),
    goalProgress: signal<GoalProgress | null>(null),
  };
  const fullscreen = {
    supported: true,
    active: signal(true),
    enter: vi.fn(() => Promise.resolve()),
    exit: vi.fn(() => Promise.resolve()),
  };
  const nativeChrome = { setStatusBarHidden: vi.fn(() => Promise.resolve()) };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: BreakSessionStore, useValue: store },
      { provide: Fullscreen, useValue: fullscreen },
      { provide: NativeChrome, useValue: nativeChrome },
    ],
  });
  const fixture = TestBed.createComponent(BreakSessionPage);
  fixture.componentRef.setInput('id', '7');
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  const text = () => root.textContent ?? '';
  const buttons = () =>
    Array.from(root.querySelectorAll('button')).map((b) => b.textContent?.trim());
  return { fixture, store, fullscreen, nativeChrome, root, text, buttons };
}

describe('BreakSessionPage', () => {
  it('starts the break by itself and shows a timer without pause or finish buttons', async () => {
    const { store, fullscreen, text, buttons, root } = setup();
    await vi.waitFor(() => expect(store.start).toHaveBeenCalledTimes(1));
    expect(store.load).toHaveBeenCalledWith(7);
    expect(fullscreen.enter).toHaveBeenCalled();
    expect(root.querySelector('[data-testid="remaining"]')?.textContent?.trim()).toBe('01:55');
    expect(text()).toContain('de 03:00');
    expect(buttons().join('|')).not.toMatch(/Pausar|Reanudar|Terminar|Iniciar/);
    expect(text()).toContain('Se registra sola al terminar');
  });

  it('shows the countdown ring: the arc is the time left and the timer does not announce itself', () => {
    const { store, fixture, root } = setup();
    const bar = root.querySelector('[role="progressbar"]');
    expect(bar?.getAttribute('aria-valuenow')).toBe('36');
    const arc = root.querySelector('.ab-ring-value')?.getAttribute('stroke-dasharray') ?? '';
    const [visible, total] = arc.split(' ').map(Number);
    expect(visible / total).toBeCloseTo(0.64, 2);
    const timer = root.querySelector('[role="timer"]');
    expect(timer?.getAttribute('aria-live')).toBe('off');
    // Only milestones are announced politely, never every second.
    const milestone = () => root.querySelector('[data-testid="milestone"]')?.textContent?.trim();
    expect(milestone()).toBe('');
    store.remainingSeconds.set(120);
    fixture.detectChanges();
    expect(milestone()).toBe('Quedan 2 minutos');
    store.remainingSeconds.set(30);
    fixture.detectChanges();
    expect(milestone()).toBe('Quedan 30 segundos');
    store.remainingSeconds.set(119);
    fixture.detectChanges();
    expect(milestone()).toBe('');
  });

  it('shows the title and «Salir», which navigates to the detail (the guard asks first)', () => {
    const { root } = setup();
    expect(root.querySelector('h1')?.textContent).toContain('Giro de cuello');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const exit = Array.from(root.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Salir'),
    );
    exit?.click();
    expect(navigate).toHaveBeenCalledWith(['/pausas', 7]);
  });

  it('offers «Volver a pantalla completa» only when fullscreen is supported and was left', () => {
    const { fixture, fullscreen, buttons } = setup();
    expect(buttons()).not.toContain('Volver a pantalla completa');
    fullscreen.active.set(false);
    fixture.detectChanges();
    expect(buttons()).toContain('Volver a pantalla completa');
  });

  it('does not offer it where the browser has no fullscreen (iPhone)', () => {
    const { fixture, fullscreen, buttons } = setup();
    (fullscreen as { supported: boolean }).supported = false;
    fullscreen.active.set(false);
    fixture.detectChanges();
    expect(buttons()).not.toContain('Volver a pantalla completa');
  });

  it('hides the status bar while running and shows it again when the time is up', () => {
    const { fixture, store, nativeChrome } = setup();
    expect(nativeChrome.setStatusBarHidden).toHaveBeenLastCalledWith(true);
    store.timer.set('finished');
    fixture.detectChanges();
    expect(nativeChrome.setStatusBarHidden).toHaveBeenLastCalledWith(false);
  });

  it('leaves fullscreen when the time is up', () => {
    const { fixture, store, fullscreen } = setup();
    store.timer.set('finished');
    fixture.detectChanges();
    expect(fullscreen.exit).toHaveBeenCalled();
  });

  it('shows the registration error with «Reintentar» and retries', () => {
    const { fixture, store, root, buttons, text } = setup('finished');
    store.saveError.set({ status: 500, message: 'Error interno del servidor', errors: [] });
    fixture.detectChanges();
    expect(text()).toContain('Error interno del servidor');
    expect(buttons()).toContain('Reintentar');
    expect(buttons()).toContain('Salir sin registrar');
    Array.from(root.querySelectorAll('button'))
      .find((b) => b.textContent?.includes('Reintentar'))
      ?.click();
    expect(store.retryRegistration).toHaveBeenCalledTimes(1);
  });

  it('shows «¡Pausa completada!» with the summary and the two ways out once registered', () => {
    const { fixture, store, root, text } = setup('finished');
    store.registered.set(true);
    store.leaveBlocked.set(false);
    fixture.detectChanges();
    expect(root.querySelector('h1')?.textContent).toContain('¡Pausa completada!');
    expect(text()).toContain('Giro de cuello');
    expect(text()).toContain('3 min');
    const links = Array.from(root.querySelectorAll('a')).map((a) => [
      a.textContent?.trim(),
      a.getAttribute('href'),
    ]);
    expect(links).toContainEqual(['Volver al inicio', '/inicio']);
    expect(links).toContainEqual(['Ver historial', '/historial']);
    expect(root.querySelector('[role="timer"]')).toBeNull();
    expect(root.querySelector('[data-testid="session-goal"]')).toBeNull();
  });

  it('shows «Llevas X de Y esta semana» on the success screen when a goal is known', () => {
    const { fixture, store, root } = setup('finished');
    store.registered.set(true);
    store.goalProgress.set({ completedBreaks: 3, targetBreaks: 5 });
    fixture.detectChanges();
    const goal = root.querySelector('[data-testid="session-goal"]');
    expect(goal?.textContent).toContain('Llevas 3 de 5 esta semana');
    expect(goal?.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('60');
  });

  it('warns before the tab is closed or reloaded while the break is lost, and not after', () => {
    const { store } = setup();
    const unload = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(unload()).toBe(true);
    store.leaveBlocked.set(false);
    expect(unload()).toBe(false);
  });

  it('shows the not found page for an invalid id', () => {
    TestBed.resetTestingModule();
    const { fixture, root } = setup();
    fixture.componentRef.setInput('id', 'abc');
    fixture.detectChanges();
    expect(root.textContent).toContain('No encontramos lo que buscas');
  });
});
