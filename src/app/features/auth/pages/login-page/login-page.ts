import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { safeReturnUrl } from '@core/auth/return-url';
import { SessionStore } from '@core/auth/session.store';
import { toApiError } from '@core/http/api-error';
import { PlatformService } from '@core/platform/platform.service';
import { InstallPromptService } from '@core/pwa/install-prompt.service';
import { ApiError, VALIDATION } from '@shared/models';
import { ApiAlert, FieldControl, FormField, PasswordToggle } from '@shared/ui';

/** Screen 15.4.1 (Figma 47-1323, mobile 52-543). */
@Component({
  selector: 'ab-login-page',
  imports: [ReactiveFormsModule, RouterLink, ApiAlert, FormField, FieldControl, PasswordToggle],
  templateUrl: './login-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class LoginPage {
  readonly #session = inject(SessionStore);
  readonly #router = inject(Router);
  protected readonly installPrompt = inject(InstallPromptService);
  readonly #platform = inject(PlatformService);

  /** «Instala ActiveBreak» is for the browser only; the native app is already installed. */
  protected readonly showInstall = computed(
    () => !this.#platform.isNative() && this.installPrompt.canInstall(),
  );

  /** `?returnUrl=` of the query string (route input binding). Only same-app paths are followed. */
  readonly returnUrl = input<string>();

  protected readonly form = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.email,
        Validators.maxLength(VALIDATION.user.email.max),
      ],
    }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  protected readonly saving = signal(false);
  protected readonly error = signal<ApiError | null>(null);
  /** After a 429 the button stays disabled: the limit is per IP and lasts 15 minutes. */
  protected readonly rateLimited = computed(() => this.error()?.status === 429);

  protected async submit(): Promise<void> {
    if (this.saving() || this.rateLimited()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;

    this.saving.set(true);
    this.error.set(null);
    const { email, password } = this.form.getRawValue();
    try {
      await this.#session.login({ email: email.trim(), password });
      await this.#router.navigateByUrl(safeReturnUrl(this.returnUrl()) ?? '/inicio');
    } catch (error) {
      this.error.set(toApiError(error));
    } finally {
      this.saving.set(false);
    }
  }

  protected async install(): Promise<void> {
    await this.installPrompt.install();
  }
}
