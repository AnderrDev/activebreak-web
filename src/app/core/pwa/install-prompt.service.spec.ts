import { TestBed } from '@angular/core/testing';
import { PlatformService } from '@core/platform/platform.service';
import { BeforeInstallPromptEvent, InstallPromptService } from './install-prompt.service';

function fakeInstallEvent(outcome: 'accepted' | 'dismissed'): BeforeInstallPromptEvent {
  const event = new Event('beforeinstallprompt', { cancelable: true }) as BeforeInstallPromptEvent;
  event.prompt = vi.fn().mockResolvedValue(undefined);
  event.userChoice = Promise.resolve({ outcome });
  return event;
}

describe('InstallPromptService', () => {
  let service: InstallPromptService;

  beforeEach(() => {
    service = TestBed.inject(InstallPromptService);
  });

  it('starts without an install offer', async () => {
    expect(service.canInstall()).toBe(false);
    expect(await service.install()).toBe('unavailable');
  });

  it('stores beforeinstallprompt as a signal and prevents the mini-infobar', () => {
    const event = fakeInstallEvent('accepted');
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(service.canInstall()).toBe(true);
  });

  it('install() prompts, reports the outcome and consumes the event', async () => {
    const event = fakeInstallEvent('accepted');
    window.dispatchEvent(event);
    expect(await service.install()).toBe('accepted');
    expect(event.prompt).toHaveBeenCalled();
    expect(service.canInstall()).toBe(false);
  });

  it('forgets the event once the app is installed', () => {
    window.dispatchEvent(fakeInstallEvent('dismissed'));
    window.dispatchEvent(new Event('appinstalled'));
    expect(service.canInstall()).toBe(false);
  });
});

describe('InstallPromptService in the native app', () => {
  it('does not keep beforeinstallprompt, so there is no install offer', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: PlatformService, useValue: { isNative: () => true } }],
    });
    const nativeService = TestBed.inject(InstallPromptService);
    window.dispatchEvent(fakeInstallEvent('accepted'));
    expect(nativeService.canInstall()).toBe(false);
  });
});
