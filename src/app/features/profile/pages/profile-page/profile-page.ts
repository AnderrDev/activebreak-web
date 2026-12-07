import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { LowerCasePipe } from '@angular/common';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { SessionStore } from '@core/auth/session.store';
import { ConfirmDialog } from '@core/feedback/confirm-dialog';
import { ToastService } from '@core/feedback/toast.service';
import { applyServerErrors, matchValidator, nameValidator, passwordValidator } from '@shared/forms';
import { ApiError, HealthLevel, User, VALIDATION } from '@shared/models';
import { LABEL_PIPES } from '@shared/pipes';
import {
  ApiAlert,
  Badge,
  FieldControl,
  FormField,
  Loading,
  PageHeader,
  PasswordToggle,
  StickyActionBar,
} from '@shared/ui';
import { HealthLevelCards } from '@shared/ui/health-level-cards/health-level-cards';
import { buildProfileChanges, hasChanges } from '../../data-access/profile-changes';
import { ProfileStore } from '../../data-access/profile.store';

/** The confirmation is required as soon as a new password is typed. */
const confirmRequiredWithPassword: ValidatorFn = (control) => {
  const password = control.parent?.get('password')?.value as string | undefined;
  return password && !control.value ? { required: true } : null;
};

/** Screen 15.4.10 (Figma 49-1976); mobile S13 (docs/mobile-v2.md). */
@Component({
  selector: 'ab-profile-page',
  imports: [
    ReactiveFormsModule,
    ...LABEL_PIPES,
    LowerCasePipe,
    ApiAlert,
    Badge,
    FieldControl,
    PasswordToggle,
    FormField,
    Loading,
    PageHeader,
    StickyActionBar,
    HealthLevelCards,
  ],
  templateUrl: './profile-page.html',
  styleUrl: './profile-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class ProfilePage {
  protected readonly store = inject(ProfileStore);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmDialog);
  readonly #session = inject(SessionStore);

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
    healthLevel: new FormControl<HealthLevel>('medium', { nonNullable: true }),
    password: new FormControl('', { nonNullable: true, validators: [passwordValidator()] }),
    confirmPassword: new FormControl('', {
      nonNullable: true,
      validators: [confirmRequiredWithPassword, matchValidator('password')],
    }),
  });

  /** Phone: the «Cambiar contraseña» row is collapsed until the user opens it. */
  protected readonly passwordOpen = signal(false);

  readonly #value = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  /** True while the form differs from the saved user (shows the phone «Guardar cambios» bar). */
  protected readonly dirty = computed(() => {
    this.#value();
    const user = this.store.user();
    return user !== null && hasChanges(buildProfileChanges(user, this.form.getRawValue()));
  });

  protected readonly formError = signal<ApiError | null>(null);
  protected readonly deactivateError = signal<ApiError | null>(null);
  protected readonly savedNotice = signal(false);
  protected readonly emailChangedNotice = signal(false);

  protected readonly initials = computed(() => initialsOf(this.store.user()?.name ?? ''));
  protected readonly hasOrganization = computed(
    () => this.store.user()?.organizationId !== undefined,
  );

  constructor() {
    void this.store.load();
    // Fill the form once, when the user arrives (or arrives again after a reload).
    effect(() => {
      const user = this.store.user();
      if (user) untracked(() => this.#fill(user));
    });
  }

  protected reload(): void {
    void this.store.load();
  }

  protected cancel(): void {
    const user = this.store.user();
    if (user) this.#fill(user);
    this.formError.set(null);
  }

  protected async save(): Promise<void> {
    const user = this.store.user();
    if (!user || this.store.saving()) return;
    this.form.controls.confirmPassword.updateValueAndValidity();
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      const { password, confirmPassword } = this.form.controls;
      if (password.invalid || confirmPassword.invalid) this.passwordOpen.set(true);
      return;
    }

    const value = this.form.getRawValue();
    const changes = buildProfileChanges(user, value);
    if (!hasChanges(changes)) {
      this.#toast.info('No hay cambios para guardar.');
      return;
    }

    this.formError.set(null);
    this.savedNotice.set(false);
    const error = await this.store.save(changes);
    if (error) {
      this.formError.set(
        applyServerErrors(this.form, error, {
          name: /nombre/i,
          email: /correo|email/i,
          password: /contraseña/i,
          healthLevel: /healthLevel|nivel/i,
        }),
      );
      return;
    }
    this.savedNotice.set(true);
    this.emailChangedNotice.set(changes.email !== undefined);
    this.#toast.success('Usuario actualizado correctamente');
  }

  protected logout(): void {
    this.#session.logout();
  }

  protected async deactivate(): Promise<void> {
    if (this.store.saving()) return;
    const confirmed = await this.#confirm.confirm({
      title: '¿Desactivar tu cuenta?',
      body: 'Tu cuenta quedará inactiva y no podrás volver a entrar. Solo un administrador puede reactivarla.',
      confirmLabel: 'Desactivar cuenta',
      danger: true,
    });
    if (!confirmed) return;
    this.deactivateError.set(null);
    const error = await this.store.deactivate();
    // On success the store already ended the session and went to /login.
    if (error) this.deactivateError.set(error);
  }

  #fill(user: User): void {
    this.form.reset({
      name: user.name,
      email: user.email,
      healthLevel: user.healthLevel,
      password: '',
      confirmPassword: '',
    });
    this.passwordOpen.set(false);
  }
}

/** «Ana Torres» → «AT». */
export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('');
}
