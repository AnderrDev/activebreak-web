import { Capacitor } from '@capacitor/core';
import { TestBed } from '@angular/core/testing';
import { isNativePlatform, PlatformService } from './platform.service';

describe('PlatformService', () => {
  let service: PlatformService;

  beforeEach(() => {
    service = TestBed.inject(PlatformService);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reports web and not native in a browser', () => {
    expect(service.platform()).toBe('web');
    expect(service.isNative()).toBe(false);
    expect(isNativePlatform()).toBe(false);
  });

  it.each(['android', 'ios'] as const)('reports %s as native', (name) => {
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue(name);
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    expect(service.platform()).toBe(name);
    expect(service.isNative()).toBe(true);
    expect(isNativePlatform()).toBe(true);
  });

  it('treats an unknown platform name as web', () => {
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('electron');
    expect(service.platform()).toBe('web');
  });
});
