import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PlatformService } from '@core/platform/platform.service';
import { Fullscreen } from './fullscreen.service';

function setup(options: { enabled: boolean; native?: boolean }) {
  let element: Element | null = null;
  const root = {
    requestFullscreen: vi.fn(() => {
      element = root as unknown as Element;
      return Promise.resolve();
    }),
  };
  const listeners = new Set<() => void>();
  const doc = {
    fullscreenEnabled: options.enabled,
    get fullscreenElement() {
      return element;
    },
    documentElement: root,
    exitFullscreen: vi.fn(() => {
      element = null;
      listeners.forEach((l) => l());
      return Promise.resolve();
    }),
    addEventListener: (_: string, l: () => void) => listeners.add(l),
    removeEventListener: (_: string, l: () => void) => listeners.delete(l),
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: DOCUMENT, useValue: doc },
      { provide: PlatformService, useValue: { isNative: () => options.native ?? false } },
    ],
  });
  return { service: TestBed.inject(Fullscreen), root, doc, listeners };
}

describe('Fullscreen', () => {
  it('requests fullscreen of the page and follows fullscreenchange', async () => {
    const { service, root, listeners } = setup({ enabled: true });
    expect(service.supported).toBe(true);
    await service.enter();
    expect(root.requestFullscreen).toHaveBeenCalledTimes(1);
    listeners.forEach((l) => l());
    expect(service.active()).toBe(true);
    await service.enter();
    expect(root.requestFullscreen).toHaveBeenCalledTimes(1);
  });

  it('leaves fullscreen only when it is active', async () => {
    const { service, doc } = setup({ enabled: true });
    await service.exit();
    expect(doc.exitFullscreen).not.toHaveBeenCalled();
    await service.enter();
    await service.exit();
    expect(doc.exitFullscreen).toHaveBeenCalledTimes(1);
    expect(service.active()).toBe(false);
  });

  it('does nothing where the API is missing (iPhone) and swallows a denied request', async () => {
    const off = setup({ enabled: false });
    expect(off.service.supported).toBe(false);
    await off.service.enter();
    expect(off.root.requestFullscreen).not.toHaveBeenCalled();
  });

  it('never calls the Fullscreen API in the native app (WKWebView crashes)', async () => {
    const { service, root, doc } = setup({ enabled: true, native: true });
    expect(service.supported).toBe(false);
    await service.enter();
    await service.exit();
    expect(root.requestFullscreen).not.toHaveBeenCalled();
    expect(doc.exitFullscreen).not.toHaveBeenCalled();
    expect(service.active()).toBe(false);
  });

  it('swallows the rejection of a request without user gesture', async () => {
    const { service, root } = setup({ enabled: true });
    root.requestFullscreen.mockReturnValueOnce(Promise.reject(new TypeError('no gesture')));
    await expect(service.enter()).resolves.toBeUndefined();
    expect(service.active()).toBe(false);
  });
});
