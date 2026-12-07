import { TestBed } from '@angular/core/testing';
import { NetworkStatus } from './network-status';

describe('NetworkStatus', () => {
  afterEach(() => vi.restoreAllMocks());

  it('starts online when the browser is online', () => {
    expect(TestBed.inject(NetworkStatus).offline()).toBe(false);
  });

  it('starts offline when navigator.onLine is false', () => {
    vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
    expect(TestBed.inject(NetworkStatus).offline()).toBe(true);
  });

  it('follows the offline and online window events', () => {
    const network = TestBed.inject(NetworkStatus);
    window.dispatchEvent(new Event('offline'));
    expect(network.offline()).toBe(true);
    window.dispatchEvent(new Event('online'));
    expect(network.offline()).toBe(false);
  });

  it('a response served from the service worker cache does not hide the offline state', () => {
    const onLine = vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
    const network = TestBed.inject(NetworkStatus);
    network.markOnline();
    expect(network.offline()).toBe(true);
    onLine.mockReturnValue(true);
    network.markOnline();
    expect(network.offline()).toBe(false);
  });
});
