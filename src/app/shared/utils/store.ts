import { computed, Signal, signal, WritableSignal } from '@angular/core';

export type RequestStatus = 'idle' | 'loading' | 'success' | 'error';

/**
 * Small base class that gives every store the same shape: the state is read through the
 * read-only `state` signal and `select()`, and it only changes through `patch()` from inside.
 */
export abstract class Store<T extends object> {
  readonly #state: WritableSignal<T>;
  /** Read-only view of the whole state. */
  readonly state: Signal<T>;

  protected constructor(initialState: T) {
    this.#state = signal(initialState);
    this.state = this.#state.asReadonly();
  }

  /** Derived (memoized) value of the state. */
  protected select<R>(projector: (state: T) => R): Signal<R> {
    return computed(() => projector(this.#state()));
  }

  /** Merges `partial` into the state. */
  protected patch(partial: Partial<T>): void {
    this.#state.update((state) => ({ ...state, ...partial }));
  }
}
