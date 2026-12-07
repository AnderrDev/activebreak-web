import { TestBed } from '@angular/core/testing';
import { SwUpdate, UnrecoverableStateEvent, VersionEvent } from '@angular/service-worker';
import { Subject } from 'rxjs';
import { PwaUpdateService } from './pwa-update.service';

function setup(enabled = true) {
  const versionUpdates = new Subject<VersionEvent>();
  const unrecoverable = new Subject<UnrecoverableStateEvent>();
  const swUpdate = {
    isEnabled: enabled,
    versionUpdates,
    unrecoverable,
    activateUpdate: vi.fn().mockResolvedValue(true),
    checkForUpdate: vi.fn().mockResolvedValue(false),
  };
  const reload = vi.fn();
  TestBed.configureTestingModule({
    providers: [{ provide: SwUpdate, useValue: swUpdate }],
  });
  const service = TestBed.inject(PwaUpdateService);
  vi.spyOn(service, 'reload').mockImplementation(reload);
  return { service, swUpdate, versionUpdates, unrecoverable, reload };
}

const ready = { type: 'VERSION_READY' } as VersionEvent;

describe('PwaUpdateService', () => {
  it('starts without an update', () => {
    expect(setup().service.updateAvailable()).toBe(false);
  });

  it('flags an update only when a version is ready', () => {
    const { service, versionUpdates } = setup();
    versionUpdates.next({ type: 'VERSION_DETECTED' } as VersionEvent);
    versionUpdates.next({ type: 'NO_NEW_VERSION_DETECTED' } as VersionEvent);
    versionUpdates.next({ type: 'VERSION_INSTALLATION_FAILED' } as VersionEvent);
    expect(service.updateAvailable()).toBe(false);
    versionUpdates.next(ready);
    expect(service.updateAvailable()).toBe(true);
  });

  it('update() activates the new version and then reloads', async () => {
    const { service, swUpdate, reload } = setup();
    await service.update();
    expect(swUpdate.activateUpdate).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('update() reloads even when activation fails', async () => {
    const { service, swUpdate, reload } = setup();
    swUpdate.activateUpdate.mockRejectedValue(new Error('boom'));
    await service.update();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('reloads the page on an unrecoverable state', () => {
    const { unrecoverable, reload } = setup();
    unrecoverable.next({ type: 'UNRECOVERABLE_STATE', reason: 'missing file' });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('does nothing when the service worker is disabled', () => {
    const { service, versionUpdates, unrecoverable, reload } = setup(false);
    versionUpdates.next(ready);
    unrecoverable.next({ type: 'UNRECOVERABLE_STATE', reason: 'x' });
    expect(service.updateAvailable()).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});
