import { Store } from './store';

interface CounterState {
  count: number;
  label: string;
}

class CounterStore extends Store<CounterState> {
  readonly count = this.select((s) => s.count);
  readonly double = this.select((s) => s.count * 2);

  constructor() {
    super({ count: 1, label: 'a' });
  }

  increment(): void {
    this.patch({ count: this.state().count + 1 });
  }

  rename(label: string): void {
    this.patch({ label });
  }
}

describe('Store', () => {
  it('exposes the initial state', () => {
    const store = new CounterStore();
    expect(store.state()).toEqual({ count: 1, label: 'a' });
  });

  it('select() derives values that follow the state', () => {
    const store = new CounterStore();
    expect(store.double()).toBe(2);
    store.increment();
    expect(store.count()).toBe(2);
    expect(store.double()).toBe(4);
  });

  it('patch() merges only the given keys and keeps the rest', () => {
    const store = new CounterStore();
    store.rename('b');
    expect(store.state()).toEqual({ count: 1, label: 'b' });
  });

  it('patch() creates a new state object', () => {
    const store = new CounterStore();
    const before = store.state();
    store.increment();
    expect(store.state()).not.toBe(before);
  });
});
