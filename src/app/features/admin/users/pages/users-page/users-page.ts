import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { SessionStore } from '@core/auth/session.store';
import { ConfirmDialog } from '@core/feedback/confirm-dialog';
import { ToastService } from '@core/feedback/toast.service';
import { ApiError, User } from '@shared/models';
import {
  ApiAlert,
  Badge,
  BottomSheet,
  EmptyState,
  FilterChips,
  FieldControl,
  FormField,
  Loading,
  PageHeader,
  RowMenuAction,
  SearchInput,
  SegmentedOption,
} from '@shared/ui';
import { buildUserChanges, filterUsers, organizationNameOf } from '../../data-access/user-filters';
import { UsersStore } from '../../data-access/users.store';
import { AdminCard } from '../../../shared-admin/ui/admin-card/admin-card';
import { countLabel } from '../../../shared-admin/util/count-label';
import { injectDiscardGuard } from '../../../shared-admin/util/discard-guard';
import { injectFocusFirstField } from '../../../shared-admin/util/focus-first-field';

type StatusFilter = 'all' | 'active' | 'inactive';

/** Screen 15.4.11 (Figma 50-1781). The edit form is a modal dialog (bottom sheet on phones, FE-36). */
@Component({
  selector: 'ab-users-page',
  imports: [
    NgTemplateOutlet,
    ReactiveFormsModule,
    ApiAlert,
    AdminCard,
    Badge,
    BottomSheet,
    EmptyState,
    FieldControl,
    FilterChips,
    FormField,
    Loading,
    PageHeader,
    SearchInput,
  ],
  templateUrl: './users-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class UsersPage {
  protected readonly store = inject(UsersStore);
  readonly #confirm = inject(ConfirmDialog);
  readonly #toast = inject(ToastService);
  readonly #session = inject(SessionStore);

  protected readonly query = signal('');
  /** Phones filter with chips (all / active / inactive); from 576 px up the «Solo activos» switch. */
  protected readonly status = signal<StatusFilter>('all');
  protected readonly onlyActive = computed(() => this.status() === 'active');
  protected readonly statusOptions: readonly SegmentedOption<StatusFilter>[] = [
    { value: 'all', label: 'Todos' },
    { value: 'active', label: 'Activos' },
    { value: 'inactive', label: 'Inactivos' },
  ];
  protected readonly editingId = signal<number | null>(null);
  protected readonly formError = signal<ApiError | null>(null);
  protected readonly actionError = signal<ApiError | null>(null);

  protected readonly filtered = computed(() => {
    const users = filterUsers(this.store.users(), this.query(), this.onlyActive());
    return this.status() === 'inactive' ? users.filter((user) => !user.active) : users;
  });
  protected readonly count = computed(() =>
    countLabel(this.filtered().length, 'usuario', 'usuarios'),
  );
  /** Phone cards with the same actions as the table row. */
  protected readonly cards = computed(() =>
    this.filtered().map((user) => ({ user, actions: this.#actionsOf(user) })),
  );
  protected readonly editing = computed(
    () => this.store.users().find((user) => user.id === this.editingId()) ?? null,
  );
  /** Roles of the selector: the active ones, plus the current one if it was deactivated. */
  protected readonly roleOptions = computed(() => {
    const current = this.editing();
    return this.store
      .roles()
      .filter((role) => role.active || role.id === current?.roleId)
      .map((role) => ({ id: role.id, name: role.name, active: role.active }));
  });
  protected readonly subtitle = computed(() => {
    const user = this.editing();
    return user ? `${user.name} · ${user.email}` : undefined;
  });
  protected readonly hasOrganization = computed(() => this.editing()?.organizationId !== undefined);

  protected readonly form = new FormGroup({
    roleId: new FormControl(0, { nonNullable: true }),
    organizationId: new FormControl<number | null>(null),
    active: new FormControl(true, { nonNullable: true }),
  });

  /** Asks «¿Descartar los cambios?» before the dialog closes with unsaved edits. */
  protected readonly discardGuard = injectDiscardGuard(() => this.form.dirty);
  readonly #focusFirstField = injectFocusFirstField();

  constructor() {
    void this.store.load();
    // Keep the form in step with the user being edited (it changes after every reload).
    effect(() => {
      const user = this.editing();
      if (user) untracked(() => this.#fill(user));
    });
  }

  protected setQuery(query: string): void {
    this.query.set(query);
  }

  protected toggleOnlyActive(event: Event): void {
    this.status.set((event.target as HTMLInputElement).checked ? 'active' : 'all');
  }

  protected setStatus(status: StatusFilter | undefined): void {
    this.status.set(status ?? 'all');
  }

  protected organizationName(user: User): string | null {
    return organizationNameOf(user, this.store.organizations());
  }

  protected isSelf(user: User): boolean {
    return user.id === this.#session.userId();
  }

  protected edit(user: User): void {
    this.formError.set(null);
    this.#fill(user);
    this.editingId.set(user.id);
    this.#focusFirstField();
  }

  protected closeForm(): void {
    this.editingId.set(null);
    this.formError.set(null);
  }

  protected reload(): void {
    void this.store.load();
  }

  protected async save(): Promise<void> {
    const user = this.editing();
    if (!user || this.store.saving()) return;
    const changes = buildUserChanges(user, this.form.getRawValue());
    if (Object.keys(changes).length === 0) {
      this.#toast.info('No hay cambios para guardar.');
      return;
    }
    this.formError.set(null);
    const error = await this.store.update(user.id, changes);
    if (error) {
      this.formError.set(error);
      return;
    }
    this.#toast.success('Usuario actualizado correctamente');
    this.closeForm();
  }

  /** Row action: deactivates (after confirming) or reactivates a user. */
  protected async toggleActive(user: User): Promise<void> {
    if (this.store.saving()) return;
    if (user.active) {
      const confirmed = await this.#confirm.confirm({
        title: `¿Desactivar a ${user.name}?`,
        body: 'No podrá iniciar sesión hasta que un administrador lo reactive.',
        confirmLabel: 'Desactivar',
        danger: true,
      });
      if (!confirmed) return;
    }
    this.actionError.set(null);
    const error = await this.store.update(user.id, { active: !user.active });
    if (error) {
      this.actionError.set(error);
      return;
    }
    this.#toast.success(user.active ? 'Usuario desactivado' : 'Usuario activado');
  }

  #actionsOf(user: User): RowMenuAction[] {
    return [
      { label: 'Editar', handler: () => this.edit(user) },
      user.active
        ? { label: 'Desactivar', danger: true, handler: () => void this.toggleActive(user) }
        : { label: 'Activar', handler: () => void this.toggleActive(user) },
    ];
  }

  #fill(user: User): void {
    this.form.reset({
      roleId: user.roleId,
      organizationId: user.organizationId ?? null,
      active: user.active,
    });
  }
}
