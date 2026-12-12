import { MemoryTokenStorage, SessionTokenStorage } from './token-storage';

describe('SessionTokenStorage', () => {
  beforeEach(() => sessionStorage.clear());

  it('saves, reads and clears the token in sessionStorage', () => {
    const storage = new SessionTokenStorage();
    expect(storage.read()).toBeNull();
    storage.save('t1');
    expect(storage.read()).toBe('t1');
    expect(sessionStorage.getItem('activebreak.token')).toBe('t1');
    storage.clear();
    expect(storage.read()).toBeNull();
  });

  it('survives a blocked storage', () => {
    const storage = new SessionTokenStorage();
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(storage.read()).toBeNull();
    spy.mockRestore();
  });
});

describe('MemoryTokenStorage', () => {
  it('keeps the token in memory', () => {
    const storage = new MemoryTokenStorage('a');
    expect(storage.read()).toBe('a');
    storage.save('b');
    expect(storage.read()).toBe('b');
    storage.clear();
    expect(storage.read()).toBeNull();
  });
});
