import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap/modal';
import { NgbOffcanvas } from '@ng-bootstrap/ng-bootstrap/offcanvas';
import { BackButtonService, pathOf } from './back-button.service';
import { APP_PLUGIN } from './native-plugins';
import { PlatformService } from './platform.service';

type BackListener = (event: { canGoBack: boolean }) => void;

async function setup({ url = '/pausas', modal = false, offcanvas = false, native = true } = {}) {
  let listener: BackListener | undefined;
  const remove = vi.fn().mockResolvedValue(undefined);
  const exitApp = vi.fn().mockResolvedValue(undefined);
  const addListener = vi.fn((_event: string, callback: BackListener) => {
    listener = callback;
    return Promise.resolve({ remove });
  });
  const modals = { hasOpenModals: () => modal, dismissAll: vi.fn() };
  const offcanvases = { hasOpenOffcanvas: () => offcanvas, dismiss: vi.fn() };
  const back = vi.fn();
  const navigateByUrl = vi.fn().mockResolvedValue(true);
  TestBed.configureTestingModule({
    providers: [
      { provide: APP_PLUGIN, useValue: { addListener, exitApp } },
      { provide: PlatformService, useValue: { isNative: () => native } },
      { provide: Router, useValue: { url, navigateByUrl } },
      { provide: Location, useValue: { back } },
      { provide: NgbModal, useValue: modals },
      { provide: NgbOffcanvas, useValue: offcanvases },
    ],
  });
  const service = TestBed.inject(BackButtonService);
  await service.start();
  const press = async (canGoBack = true): Promise<void> => {
    listener?.({ canGoBack });
    // The handler loads ng-bootstrap lazily: let it settle.
    await vi.waitFor(() => undefined);
    await new Promise((resolve) => setTimeout(resolve, 20));
  };
  return { addListener, remove, exitApp, modals, offcanvases, back, navigateByUrl, press };
}

describe('BackButtonService', () => {
  it('does nothing in a browser', async () => {
    const { addListener } = await setup({ native: false });
    expect(addListener).not.toHaveBeenCalled();
  });

  it('goes back in the history through the Location (so route guards run)', async () => {
    const { press, back, exitApp } = await setup({ url: '/pausas/3/en-curso' });
    await press();
    expect(back).toHaveBeenCalledTimes(1);
    expect(exitApp).not.toHaveBeenCalled();
  });

  it.each(['/inicio', '/inicio?x=1', '/login', '/login?returnUrl=%2Fmetas'])(
    'leaves the app on %s',
    async (url) => {
      const { press, back, exitApp } = await setup({ url });
      await press();
      expect(exitApp).toHaveBeenCalledTimes(1);
      expect(back).not.toHaveBeenCalled();
    },
  );

  it('goes home when there is no history to go back to', async () => {
    const { press, back, navigateByUrl } = await setup({ url: '/metas' });
    await press(false);
    expect(back).not.toHaveBeenCalled();
    expect(navigateByUrl).toHaveBeenCalledWith('/inicio');
  });

  it('closes an open modal first, without going back or leaving', async () => {
    const { press, modals, back, exitApp } = await setup({ url: '/inicio', modal: true });
    await press();
    expect(modals.dismissAll).toHaveBeenCalledTimes(1);
    expect(back).not.toHaveBeenCalled();
    expect(exitApp).not.toHaveBeenCalled();
  });

  it('closes the side menu first', async () => {
    const { press, offcanvases, back } = await setup({ offcanvas: true });
    await press();
    expect(offcanvases.dismiss).toHaveBeenCalledTimes(1);
    expect(back).not.toHaveBeenCalled();
  });

  it('removes the listener on destroy', async () => {
    const { remove } = await setup();
    TestBed.resetTestingModule();
    expect(remove).toHaveBeenCalledTimes(1);
  });
});

describe('pathOf', () => {
  it('drops the query string and the fragment', () => {
    expect(pathOf('/login?returnUrl=%2Fa#top')).toBe('/login');
    expect(pathOf('/inicio')).toBe('/inicio');
  });
});
