import { ApplicationInitStatus } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { SessionStore } from '../auth/session.store';
import { AppLifecycle } from './app-lifecycle.service';
import { BackButtonService } from './back-button.service';
import { provideNativeApp } from './native-app';
import { NativeChrome } from './native-chrome.service';
import { PlatformService } from './platform.service';

async function setup(native: boolean) {
  const resumed = new Subject<void>();
  const lifecycle = {
    resumed: resumed.asObservable(),
    start: vi.fn().mockResolvedValue(undefined),
  };
  const back = { start: vi.fn().mockResolvedValue(undefined) };
  const chrome = { start: vi.fn().mockResolvedValue(undefined) };
  const session = { resume: vi.fn() };
  TestBed.configureTestingModule({
    providers: [
      provideNativeApp(),
      { provide: PlatformService, useValue: { isNative: () => native } },
      { provide: AppLifecycle, useValue: lifecycle },
      { provide: BackButtonService, useValue: back },
      { provide: NativeChrome, useValue: chrome },
      { provide: SessionStore, useValue: session },
    ],
  });
  await TestBed.inject(ApplicationInitStatus).donePromise;
  return { resumed, lifecycle, back, chrome, session };
}

describe('provideNativeApp', () => {
  it('starts nothing in a browser', async () => {
    const { lifecycle, back, chrome, resumed, session } = await setup(false);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(lifecycle.start).not.toHaveBeenCalled();
    expect(back.start).not.toHaveBeenCalled();
    expect(chrome.start).not.toHaveBeenCalled();
    resumed.next();
    expect(session.resume).not.toHaveBeenCalled();
  });

  it('starts the native services and refreshes the session on resume', async () => {
    const { lifecycle, back, chrome, resumed, session } = await setup(true);
    // The native code is loaded lazily.
    await vi.waitFor(() => expect(chrome.start).toHaveBeenCalledTimes(1));
    expect(lifecycle.start).toHaveBeenCalledTimes(1);
    expect(back.start).toHaveBeenCalledTimes(1);
    expect(chrome.start).toHaveBeenCalledTimes(1);
    resumed.next();
    expect(session.resume).toHaveBeenCalledTimes(1);
  });
});
