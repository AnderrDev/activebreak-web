import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthApi } from '@core/auth/auth.api';
import { SessionStore } from '@core/auth/session.store';
import { toApiError } from '@core/http/api-error';
import { applyServerErrors, matchValidator, nameValidator, passwordValidator } from '@shared/forms';
import { ApiError, HealthLevel, VALIDATION } from '@shared/models';
import { ApiAlert, FieldControl, FormField, PasswordToggle } from '@shared/ui';
import { HealthLevelCards } from '@shared/ui/health-level-cards/health-level-cards';

/** Screen 15.4.2 (Figma 47-1367). */
@Component({
  selector: 'ab-register-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    ApiAlert,
    FormField,
    FieldControl,
    PasswordToggle,
    HealthLevelCards,
  ],
  templateUrl: './register-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class RegisterPage {
  readonly #auth = inject(AuthApi);
  readonly #session = inject(SessionStore);
  readonly #router = inject(Router);

  protected readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, nameValidator()],
    }),
    email: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.email,
        Validators.maxLength(VALIDATION.user.email.max),
      ],
    }),
    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, passwordValidator()],
    }),
    confirmPassword: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, matchValidator('password')],
    }),
    healthLevel: new FormControl<HealthLevel | ''>('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
  });

  protected readonly saving = signal(false);
  protected readonly error = signal<ApiError | null>(null);
  /** True after the 201 while the automatic login runs. */
  protected readonly entering = signal(false);
  protected readonly rateLimited = computed(() => this.error()?.status === 429);

  protected async submit(): Promise<void> {
    if (this.saving() || this.rateLimited()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;

    const { name, email, password, healthLevel } = this.form.getRawValue();
    if (healthLevel === '') return;
    const credentials = { email: email.trim(), password };

    this.saving.set(true);
    this.error.set(null);
    try {
      // Only these four fields: the API answers 400 to role, roleId, active or organizationId.
      await firstValueFrom(this.#auth.register({ name: name.trim(), ...credentials, healthLevel }));
    } catch (error) {
      this.#showError(toApiError(error));
      this.saving.set(false);
      return;
    }

    this.entering.set(true);
    try {
      await this.#session.login(credentials);
      await this.#router.navigateByUrl('/inicio');
    } catch (error) {
      // The account exists but the automatic login failed: show why and let them sign in by hand.
      this.entering.set(false);
      this.error.set(toApiError(error));
    } finally {
      this.saving.set(false);
    }
  }

  #showError(error: ApiError): void {
    if (error.status === 429) {
      this.error.set(error);
      return;
    }
    this.error.set(
      applyServerErrors(this.form, error, {
        name: /nombre/i,
        email: /correo|email/i,
        password: /contraseña/i,
        healthLevel: /nivel|healthLevel/i,
      }),
    );
  }
}
