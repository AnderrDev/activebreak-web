import { Injectable } from '@angular/core';

/** Port: where the JWT is kept between page reloads. */
export abstract class TokenStorage {
  abstract read(): string | null;
  abstract save(token: string): void;
  abstract clear(): void;
}

/** sessionStorage implementation: the token dies with the tab. Never log or put it in a URL. */
@Injectable()
export class SessionTokenStorage extends TokenStorage {
  static readonly KEY = 'activebreak.token';

  read(): string | null {
    try {
      return sessionStorage.getItem(SessionTokenStorage.KEY);
    } catch {
      return null;
    }
  }

  save(token: string): void {
    try {
      sessionStorage.setItem(SessionTokenStorage.KEY, token);
    } catch {
      // Storage blocked (private mode): the session lasts until the page reloads.
    }
  }

  clear(): void {
    try {
      sessionStorage.removeItem(SessionTokenStorage.KEY);
    } catch {
      // Nothing to clear.
    }
  }
}

/** Test double that keeps the token in memory. */
export class MemoryTokenStorage extends TokenStorage {
  #token: string | null;

  constructor(token: string | null = null) {
    super();
    this.#token = token;
  }

  read(): string | null {
    return this.#token;
  }

  save(token: string): void {
    this.#token = token;
  }

  clear(): void {
    this.#token = null;
  }
}
