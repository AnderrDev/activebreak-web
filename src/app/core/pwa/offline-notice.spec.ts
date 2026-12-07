import { TestBed } from '@angular/core/testing';
import { NetworkStatus } from '../http/network-status';
import { OfflineNotice } from './offline-notice';

describe('OfflineNotice', () => {
  it('follows the browser online/offline events', () => {
    const fixture = TestBed.createComponent(OfflineNotice);
    const root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    expect(root.querySelector('[role="status"]')).toBeNull();

    window.dispatchEvent(new Event('offline'));
    fixture.detectChanges();
    expect(root.querySelector('[role="status"]')?.textContent).toContain('Sin conexión');

    window.dispatchEvent(new Event('online'));
    fixture.detectChanges();
    expect(root.querySelector('[role="status"]')).toBeNull();
  });

  it('shows up when a request reports no network and hides when one succeeds', () => {
    const fixture = TestBed.createComponent(OfflineNotice);
    const network = TestBed.inject(NetworkStatus);
    network.markOffline();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Sin conexión');
    network.markOnline();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Sin conexión');
  });
});
