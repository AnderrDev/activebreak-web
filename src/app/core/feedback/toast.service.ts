import { Injectable, signal } from '@angular/core';

export type ToastKind = 'success' | 'error' | 'info';

export interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
  /** Milliseconds before the container hides it. */
  delay: number;
}

const DEFAULT_DELAY = 5000;
const ERROR_DELAY = 8000;
const MAX_VISIBLE = 4;

/** Queue of toasts. The shell's toast container renders `toasts()` with `ngb-toast`. */
@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly #toasts = signal<readonly Toast[]>([]);
  #nextId = 1;

  readonly toasts = this.#toasts.asReadonly();

  success(message: string): void {
    this.#push('success', message, DEFAULT_DELAY);
  }

  error(message: string): void {
    this.#push('error', message, ERROR_DELAY);
  }

  info(message: string): void {
    this.#push('info', message, DEFAULT_DELAY);
  }

  dismiss(id: number): void {
    this.#toasts.update((list) => list.filter((toast) => toast.id !== id));
  }

  clear(): void {
    this.#toasts.set([]);
  }

  #push(kind: ToastKind, message: string, delay: number): void {
    const toast: Toast = { id: this.#nextId++, kind, message, delay };
    this.#toasts.update((list) => [...list, toast].slice(-MAX_VISIBLE));
  }
}
