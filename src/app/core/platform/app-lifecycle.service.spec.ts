import { TestBed } from '@angular/core/testing';
import { APP_PLUGIN } from './native-plugins';
import { AppLifecycle } from './app-lifecycle.service';
import { PlatformService } from './platform.service';

type StateListener = (state: { isActive: boolean }) => void;

function setup(native: boolean) {
  let listener: StateListener | undefined;
  const remove = vi.fn().mockResolvedValue(undefined);
  const addListener = vi.fn((_event: string, callback: StateListener) => {
    listener = callback;
    return Promise.resolve({ remove });
  });
  TestBed.configureTestingModule({
    providers: [
      { provide: APP_PLUGIN, useValue: { addListener, exitApp: vi.fn() } },
      { provide: PlatformService, useValue: { isNative: () => native } },
    ],
  });
  const lifecycle = TestBed.inject(AppLifecycle);
  return { lifecycle, addListener, remove, emit: (isActive: boolean) => listener?.({ isActive }) };
}

describe('AppLifecycle', () => {
  it('does nothing in a browser', async () => {
    const { lifecycle, addListener } = setup(false);
    await lifecycle.start();
    expect(addListener).not.toHaveBeenCalled();
  });

  it('listens to appStateChange only once', async () => {
    const { lifecycle, addListener } = setup(true);
    await lifecycle.start();
    await lifecycle.start();
    expect(addListener).toHaveBeenCalledTimes(1);
    expect(addListener).toHaveBeenCalledWith('appStateChange', expect.any(Function));
  });

  it('emits resumed and a visibilitychange when the app becomes active', async () => {
    const { lifecycle, emit } = setup(true);
    await lifecycle.start();
    const resumed = vi.fn();
    const visibility = vi.fn();
    lifecycle.resumed.subscribe(resumed);
    document.addEventListener('visibilitychange', visibility);

    emit(true);
    expect(resumed).toHaveBeenCalledTimes(1);
    expect(visibility).toHaveBeenCalledTimes(1);

    document.removeEventListener('visibilitychange', visibility);
  });

  it('ignores the app going to the background', async () => {
    const { lifecycle, emit } = setup(true);
    await lifecycle.start();
    const resumed = vi.fn();
    lifecycle.resumed.subscribe(resumed);
    emit(false);
    expect(resumed).not.toHaveBeenCalled();
  });

  it('removes the listener on destroy', async () => {
    const { lifecycle, remove } = setup(true);
    await lifecycle.start();
    TestBed.resetTestingModule();
    expect(remove).toHaveBeenCalledTimes(1);
  });
});
