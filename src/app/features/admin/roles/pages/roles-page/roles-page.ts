import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgTemplateOutlet } from '@angular/common';
import { ConfirmDialog } from '@core/feedback/confirm-dialog';
import { ToastService } from '@core/feedback/toast.service';
import { applyServerErrors, textValidator } from '@shared/forms';
import { ApiError, Role, VALIDATION } from '@shared/models';
import {
  ApiAlert,
  Badge,
  BottomSheet,
  EmptyState,
  FieldControl,
  FormField,
  Loading,
  PageHeader,
  RowMenuAction,
} from '@shared/ui';
import { AdminCard } from '../../../shared-admin/ui/admin-card/admin-card';
import { countLabel } from '../../../shared-admin/util/count-label';
import { injectDiscardGuard } from '../../../shared-admin/util/discard-guard';
import { injectFocusFirstField } from '../../../shared-admin/util/focus-first-field';
import { buildRoleChanges, buildRoleCreate, isSystemRole } from '../../data-access/role-rules';
import { RolesStore } from '../../data-access/roles.store';

/** Screen 15.4.12 (Figma 50-1939). The form is a modal dialog (bottom sheet on phones, FE-36). */
@Component({
  selector: 'ab-roles-page',
  imports: [
    NgTemplateOutlet,
    ReactiveFormsModule,
    AdminCard,
    ApiAlert,
    Badge,
    BottomSheet,
    EmptyState,
    FieldControl,
    FormField,
    Loading,
    PageHeader,
  ],
  templateUrl: './roles-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class RolesPage {
  protected readonly store = inject(RolesStore);
  readonly #confirm = inject(ConfirmDialog);
  readonly #toast = inject(ToastService);

  /** The role being edited, or null when the form creates a new one. */
  protected readonly editingId = signal<number | null>(null);
  /** Whether the form dialog (bottom sheet on phones, modal from 576 px up) is open. */
  protected readonly formOpen = signal(false);
  protected readonly count = computed(() => countLabel(this.store.roles().length, 'rol', 'roles'));
  /** Phone cards with the same actions as the table row. */
  protected readonly cards = computed(() =>
    this.store.roles().map((role) => ({ role, actions: this.#actionsOf(role) })),
  );
  protected readonly formError = signal<ApiError | null>(null);
  protected readonly actionError = signal<ApiError | null>(null);

  protected readonly editing = computed(
    () => this.store.roles().find((role) => role.id === this.editingId()) ?? null,
  );
  protected readonly editingSystem = computed(() => {
    const role = this.editing();
    return role !== null && isSystemRole(role);
  });

  protected readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        textValidator(
          'name',
          VALIDATION.role.name,
          'El nombre',
          'El nombre solo puede tener letras minúsculas sin tildes, separadas por guion bajo (ej. wellness_manager).',
        ),
      ],
    }),
    description: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(VALIDATION.role.description.max)],
    }),
    active: new FormControl(true, { nonNullable: true }),
  });

  protected readonly subtitle = computed(() => {
    const role = this.editing();
    if (!role) return 'Define el nombre del rol y para qué sirve.';
    return `${role.name} · ${isSystemRole(role) ? 'Rol del sistema' : 'Rol personalizado'}`;
  });
  /** Asks «¿Descartar los cambios?» before the dialog closes with unsaved edits. */
  protected readonly discardGuard = injectDiscardGuard(() => this.form.dirty);
  readonly #focusFirstField = injectFocusFirstField();

  constructor() {
    void this.store.load();
  }

  #actionsOf(role: Role): RowMenuAction[] {
    const actions: RowMenuAction[] = [{ label: 'Editar', handler: () => this.edit(role) }];
    if (!isSystemRole(role)) {
      actions.push(
        role.active
          ? { label: 'Desactivar', danger: true, handler: () => void this.deactivate(role) }
          : { label: 'Activar', handler: () => void this.activate(role) },
      );
    }
    return actions;
  }

  protected isSystem(role: Role): boolean {
    return isSystemRole(role);
  }

  protected reload(): void {
    void this.store.load();
  }

  protected startCreate(): void {
    this.#resetToCreate();
    this.formOpen.set(true);
    this.#focusFirstField();
  }

  protected edit(role: Role): void {
    this.editingId.set(role.id);
    this.#reset(
      { name: role.name, description: role.description ?? '', active: role.active },
      isSystemRole(role),
    );
    this.formOpen.set(true);
    this.#focusFirstField();
  }

  protected closeForm(): void {
    this.#resetToCreate();
    this.formOpen.set(false);
  }

  #resetToCreate(): void {
    this.editingId.set(null);
    this.#reset({ name: '', description: '', active: true }, false);
  }

  protected async save(): Promise<void> {
    if (this.store.saving()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;

    const value = this.form.getRawValue();
    const role = this.editing();
    this.formError.set(null);

    let error: ApiError | null;
    if (role) {
      const changes = buildRoleChanges(role, value);
      if (Object.keys(changes).length === 0) {
        this.#toast.info('No hay cambios para guardar.');
        return;
      }
      error = await this.store.update(role.id, changes);
    } else {
      error = await this.store.create(buildRoleCreate(value));
    }

    if (error) {
      // Only 400 field errors go on the controls; a 409 is a business rule shown unchanged.
      this.formError.set(
        error.status === 400
          ? applyServerErrors(this.form, error, { name: /nombre/i, description: /descripci/i })
          : error,
      );
      return;
    }
    this.#toast.success(role ? 'Rol actualizado correctamente' : 'Rol creado exitosamente');
    this.closeForm();
  }

  protected async deactivate(role: Role): Promise<void> {
    if (this.store.saving() || isSystemRole(role)) return;
    const confirmed = await this.#confirm.confirm({
      title: `¿Desactivar el rol ${role.name}?`,
      body: 'Dejará de poder asignarse a los usuarios. No se puede desactivar si tiene usuarios activos.',
      confirmLabel: 'Desactivar',
      danger: true,
    });
    if (!confirmed) return;
    this.actionError.set(null);
    const error = await this.store.deactivate(role.id);
    if (error) {
      this.actionError.set(error);
      return;
    }
    this.#toast.success('Rol eliminado correctamente');
    if (this.editingId() === role.id) this.closeForm();
  }

  protected async activate(role: Role): Promise<void> {
    if (this.store.saving()) return;
    this.actionError.set(null);
    const error = await this.store.update(role.id, { active: true });
    if (error) {
      this.actionError.set(error);
      return;
    }
    this.#toast.success('Rol actualizado correctamente');
  }

  #reset(value: { name: string; description: string; active: boolean }, system: boolean): void {
    this.form.reset(value);
    this.formError.set(null);
    // System roles: only the description can change (guide §10.3).
    if (system) {
      this.form.controls.name.disable();
      this.form.controls.active.disable();
    } else {
      this.form.controls.name.enable();
      this.form.controls.active.enable();
    }
  }
}
