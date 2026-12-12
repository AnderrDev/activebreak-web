import { TestBed } from '@angular/core/testing';
import { NavigationEnd, Router } from '@angular/router';
import { Style } from '@capacitor/status-bar';
import { Subject } from 'rxjs';
import {
  BRAND_COLOR,
  NATIVE_CLASS,
  NativeChrome,
  SPLASH_MAX_WAIT_MS,
  SPLASH_PAINT_DELAY_MS,
} from './native-chrome.service';
import { SPLASH_SCREEN_PLUGIN, STATUS_BAR_PLUGIN } from './native-plugins';
import { PlatformService } from './platform.service';

function setup({ native = true, navigated = false, backgroundFails = false } = {}) {
  const events = new Subject<unknown>();
  const setStyle = vi.fn().mockResolvedValue(undefined);
  const setBackgroundColor = vi.fn(() =>
    backgroundFails ? Promise.reject(new Error('not implemented')) : Promise.resolve(),
  );
  const hide = vi.fn().mockResolvedValue(undefined);
  const barHide = vi.fn().mockResolvedValue(undefined);
  const barShow = vi.fn().mockResolvedValue(undefined);
  TestBed.configureTestingModule({
    providers: [
      { provide: PlatformService, useValue: { isNative: () => native } },
      { provide: Router, useValue: { events, navigated } },
      {
        provide: STATUS_BAR_PLUGIN,
        useValue: { setStyle, setBackgroundColor, hide: barHide, show: barShow },
      },
      { provide: SPLASH_SCREEN_PLUGIN, useValue: { hide } },
    ],
  });
  return {
    chrome: TestBed.inject(NativeChrome),
    events,
    setStyle,
    setBackgroundColor,
    hide,
    barHide,
    barShow,
  };
}

describe('NativeChrome', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    document.documentElement.classList.remove(NATIVE_CLASS);
  });

  it('does nothing in a browser', async () => {
    const { chrome, setStyle, hide } = setup({ native: false });
    await chrome.start();
    expect(setStyle).not.toHaveBeenCalled();
    expect(hide).not.toHaveBeenCalled();
    expect(document.documentElement.classList.contains(NATIVE_CLASS)).toBe(false);
  });

  it('hides and shows the status bar only in the native app', async () => {
    const native = setup();
    await native.chrome.setStatusBarHidden(true);
    await native.chrome.setStatusBarHidden(false);
    expect(native.barHide).toHaveBeenCalledTimes(1);
    expect(native.barShow).toHaveBeenCalledTimes(1);
  });

  it('does not touch the status bar in a browser', async () => {
    const web = setup({ native: false });
    await web.chrome.setStatusBarHidden(true);
    expect(web.barHide).not.toHaveBeenCalled();
  });

  it('paints the status bar with the brand color and light text', async () => {
    const { chrome, setStyle, setBackgroundColor } = setup({ navigated: true });
    const started = chrome.start();
    await vi.advanceTimersByTimeAsync(SPLASH_PAINT_DELAY_MS);
    await started;
    expect(setStyle).toHaveBeenCalledWith({ style: Style.Dark });
    expect(setBackgroundColor).toHaveBeenCalledWith({ color: BRAND_COLOR });
    expect(document.documentElement.classList.contains(NATIVE_CLASS)).toBe(true);
  });

  it('still hides the splash when the platform rejects the background color (iOS)', async () => {
    const { chrome, hide } = setup({ navigated: true, backgroundFails: true });
    const started = chrome.start();
    await vi.advanceTimersByTimeAsync(SPLASH_PAINT_DELAY_MS);
    await started;
    expect(hide).toHaveBeenCalledTimes(1);
  });

  it('keeps the splash until the first navigation ends', async () => {
    const { chrome, events, hide } = setup();
    const started = chrome.start();
    await vi.advanceTimersByTimeAsync(1000);
    expect(hide).not.toHaveBeenCalled();

    events.next(new NavigationEnd(1, '/login', '/login'));
    await vi.advanceTimersByTimeAsync(SPLASH_PAINT_DELAY_MS);
    await started;
    expect(hide).toHaveBeenCalledTimes(1);
  });

  it('hides the splash right away (after the paint delay) if the app already navigated', async () => {
    const { chrome, hide } = setup({ navigated: true });
    const started = chrome.start();
    await vi.advanceTimersByTimeAsync(SPLASH_PAINT_DELAY_MS);
    await started;
    expect(hide).toHaveBeenCalledTimes(1);
  });

  it('never keeps the splash longer than the safety limit', async () => {
    const { chrome, hide } = setup();
    const started = chrome.start();
    await vi.advanceTimersByTimeAsync(SPLASH_MAX_WAIT_MS + SPLASH_PAINT_DELAY_MS);
    await started;
    expect(hide).toHaveBeenCalledTimes(1);
  });

  it('starts only once', async () => {
    const { chrome, setStyle } = setup({ navigated: true });
    const first = chrome.start();
    const second = chrome.start();
    await vi.advanceTimersByTimeAsync(SPLASH_PAINT_DELAY_MS);
    await Promise.all([first, second]);
    expect(setStyle).toHaveBeenCalledTimes(1);
  });
});
