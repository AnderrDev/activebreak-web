import { computed, inject, Injectable, Injector } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { asApiError } from '@shared/models/api-error';
import type { AuthPayload, LoginRequest, User } from '@shared/models';
import { Store } from '@shared/utils/store';
import { Clock } from '../time/clock';
import { AuthApi } from './auth.api';
import { decodeJwt } from './jwt';
import { loginUrl, safeReturnUrl } from './return-url';
import { TokenStorage } from './token-storage';
import { UsersApi } from './users.api';

interface SessionState {
  token: string | null;
  user: User | null;
}

/** Longest delay `setTimeout` accepts (about 24.8 days). */
const MAX_TIMEOUT_MS = 2 ** 31 - 1;

/**
 * State of the session: the JWT (kept in `TokenStorage`), its decoded payload, the current user
 * (`GET /users/:id`, there is no `/me`) and the timer that ends the session at `exp`.
 * The payload is `null` once `exp` has passed, so `isAuthenticated()` never reports an expired token.
 */
@Injectable({ providedIn: 'root' })
export class SessionStore extends Store<SessionState> {
  readonly #auth = inject(AuthApi);
  readonly #users = inject(UsersApi);
  readonly #storage = inject(TokenStorage);
  readonly #clock = inject(Clock);
  readonly #router = inject(Router);
  readonly #injector = inject(Injector);
  #timer: ReturnType<typeof setTimeout> | undefined;

  readonly #token = this.select((state) => state.token);

  /** Decoded token, or null when there is none, it is malformed or `exp` has passed. */
  readonly payload = computed<AuthPayload | null>(() => {
    const token = this.#token();
    const payload = token ? decodeJwt(token) : null;
    return payload && payload.exp * 1000 > this.#clock.now().getTime() ? payload : null;
  });
  readonly isAuthenticated = computed(() => this.payload() !== null);
  readonly isAdmin = computed(() => this.payload()?.role === 'admin');
  /** Id of the logged-in user (the `id` of the token), or null. */
  readonly userId = computed(() => this.payload()?.id ?? null);
  /** Full user from `GET /users/:id`; null until it loads. */
  readonly user = this.select((state) => state.user);

  constructor() {
    super({ token: null, user: null });
    const stored = this.#storage.read();
    if (stored === null) return;
    if (this.#isLive(stored)) {
      this.patch({ token: stored });
      this.#scheduleExpiry();
      void this.loadUser();
    } else {
      this.#storage.clear();
    }
  }

  /** Logs in, keeps the token and loads the user. Rejects with the `ApiError` of the failed call. */
  async login(credentials: LoginRequest): Promise<void> {
    const token = await firstValueFrom(this.#auth.login(credentials));
    if (!this.#isLive(token)) throw asApiError(null);
    this.#storage.save(token);
    this.patch({ token, user: null });
    this.#scheduleExpiry();
    await this.loadUser();
  }

  /** Loads `GET /users/:id`. Failures are not fatal: the session stays (a 401 is handled globally). */
  async loadUser(): Promise<void> {
    const id = this.userId();
    if (id === null) return;
    try {
      const user = await firstValueFrom(this.#users.get(id));
      if (this.userId() === id) this.patch({ user });
    } catch {
      // The interceptor already reported it; the navbar falls back to the email of the token.
    }
  }

  /**
   * The native app came back to the foreground. Timers do not run while it is in the background,
   * so check `exp` now (ending the session if it passed) and refresh the user.
   */
  resume(): void {
    const token = this.state().token;
    if (token === null) return;
    if (!this.#isLive(token)) {
      this.expire();
      return;
    }
    this.#scheduleExpiry();
    void this.loadUser();
  }

  /** Replaces the cached user (after the profile is edited). */
  setUser(user: User): void {
    this.patch({ user });
  }

  /** Clears the session and goes to `/login`. The token stays valid in the API until `exp`. */
  logout(): void {
    if (this.state().token === null) return;
    this.#clear();
    void this.#router.navigateByUrl('/login');
  }

  /**
   * The session is over (`exp` reached or a 401 on a protected route): clears it, goes to
   * `/login?returnUrl=<current route>` and opens the «Tu sesión terminó» modal.
   */
  expire(): void {
    if (this.state().token === null) return;
    // While a navigation is running (a page load, for instance) its target is where they were going.
    const navigation = this.#router.currentNavigation();
    const target = navigation?.finalUrl ?? navigation?.extractedUrl;
    const returnUrl = safeReturnUrl(target ? this.#router.serializeUrl(target) : this.#router.url);
    this.#clear();
    void this.#router.navigateByUrl(loginUrl(returnUrl));
    void this.#openExpiredDialog(returnUrl);
  }

  #isLive(token: string): boolean {
    const payload = decodeJwt(token);
    return payload !== null && payload.exp * 1000 > this.#clock.now().getTime();
  }

  #scheduleExpiry(): void {
    clearTimeout(this.#timer);
    const payload = this.payload();
    if (!payload) return;
    const remaining = payload.exp * 1000 - this.#clock.now().getTime();
    this.#timer = setTimeout(
      () => (this.#isLive(this.state().token ?? '') ? this.#scheduleExpiry() : this.expire()),
      Math.min(Math.max(remaining, 0), MAX_TIMEOUT_MS),
    );
  }

  #clear(): void {
    clearTimeout(this.#timer);
    this.#timer = undefined;
    this.#storage.clear();
    this.patch({ token: null, user: null });
  }

  /** Lazy: NgbModal and the dialog stay out of the initial bundle. */
  async #openExpiredDialog(returnUrl: string | null): Promise<void> {
    try {
      const [{ NgbModal }, { SessionExpiredDialog }] = await Promise.all([
        import('@ng-bootstrap/ng-bootstrap/modal'),
        import('../layout/session-expired-dialog/session-expired-dialog'),
      ]);
      const ref = this.#injector.get(NgbModal).open(SessionExpiredDialog, {
        centered: true,
        ariaLabelledBy: 'ab-session-expired-title',
      });
      (ref.componentInstance as InstanceType<typeof SessionExpiredDialog>).returnUrl = returnUrl;
      // Closing or dismissing it is the same: the user is already on /login.
      ref.result.catch(() => undefined);
    } catch {
      // The modal is a courtesy; the redirect to /login already happened.
    }
  }
}
