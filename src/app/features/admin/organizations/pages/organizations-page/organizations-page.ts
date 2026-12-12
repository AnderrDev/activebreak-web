import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfirmDialog } from '@core/feedback/confirm-dialog';
import { ToastService } from '@core/feedback/toast.service';
import { applyServerErrors, taxIdValidator, textValidator } from '@shared/forms';
import { ApiError, Organization, VALIDATION } from '@shared/models';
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
  SearchInput,
} from '@shared/ui';
import { AdminCard } from '../../../shared-admin/ui/admin-card/admin-card';
import { countLabel } from '../../../shared-admin/util/count-label';
import { injectDiscardGuard } from '../../../shared-admin/util/discard-guard';
import { injectFocusFirstField } from '../../../shared-admin/util/focus-first-field';
import {
  buildOrganizationChanges,
  buildOrganizationCreate,
  filterOrganizations,
} from '../../data-access/organization-rules';
import { OrganizationsStore } from '../../data-access/organizations.store';

/** Screen 15.4.13 (Figma 50-2064). The form is a modal dialog (bottom sheet on phones, FE-36). */
@Component({
  selector: 'ab-organizations-page',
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
    SearchInput,
  ],
  templateUrl: './organizations-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class OrganizationsPage {
  protected readonly store = inject(OrganizationsStore);
  readonly #confirm = inject(ConfirmDialog);
  readonly #toast = inject(ToastService);

  protected readonly query = signal('');
  /** The organization being edited, or null when the form creates a new one. */
  protected readonly editingId = signal<number | null>(null);
  /** Whether the form dialog (bottom sheet on phones, modal from 576 px up) is open. */
  protected readonly formOpen = signal(false);
  protected readonly formError = signal<ApiError | null>(null);
  protected readonly actionError = signal<ApiError | null>(null);

  protected readonly filtered = computed(() =>
    filterOrganizations(this.store.organizations(), this.query()),
  );
  protected readonly count = computed(() =>
    countLabel(this.filtered().length, 'organización', 'organizaciones'),
  );
  /** Phone cards with the same actions as the table row. */
  protected readonly cards = computed(() =>
    this.filtered().map((org) => ({ org, actions: this.#actionsOf(org) })),
  );
  protected readonly editing = computed(
    () => this.store.organizations().find((org) => org.id === this.editingId()) ?? null,
  );

  readonly #sectorRule = textValidator(
    'sector',
    VALIDATION.organization.sector,
    'El sector',
    'El sector solo puede contener letras y espacios.',
  );

  protected readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        textValidator(
          'name',
          VALIDATION.organization.name,
          'El nombre',
          'El nombre solo puede contener letras, números, espacios y los signos . , & -',
        ),
      ],
    }),
    taxId: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, taxIdValidator()],
    }),
    sector: new FormControl('', { nonNullable: true, validators: [this.#sectorRule] }),
    active: new FormControl(true, { nonNullable: true }),
  });

  protected readonly subtitle = computed(() => {
    const org = this.editing();
    return org
      ? `${org.name} · NIT ${org.taxId}`
      : 'Registra la empresa con su NIT para poder asignarle usuarios.';
  });
  /** Asks «¿Descartar los cambios?» before the dialog closes with unsaved edits. */
  protected readonly discardGuard = injectDiscardGuard(() => this.form.dirty);
  readonly #focusFirstField = injectFocusFirstField();

  constructor() {
    void this.store.load();
  }

  protected setQuery(query: string): void {
    this.query.set(query);
  }

  #actionsOf(org: Organization): RowMenuAction[] {
    return [
      { label: 'Editar', handler: () => this.edit(org) },
      org.active
        ? { label: 'Desactivar', danger: true, handler: () => void this.deactivate(org) }
        : { label: 'Activar', handler: () => void this.activate(org) },
    ];
  }

  protected usersOf(org: Organization): number {
    return this.store.userCounts().get(org.id) ?? 0;
  }

  protected reload(): void {
    void this.store.load();
  }

  protected startCreate(): void {
    this.#resetToCreate();
    this.formOpen.set(true);
    this.#focusFirstField();
  }

  protected edit(org: Organization): void {
    this.editingId.set(org.id);
    this.#reset(
      { name: org.name, taxId: org.taxId, sector: org.sector ?? '', active: org.active },
      org.sector !== undefined,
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
    this.#reset({ name: '', taxId: '', sector: '', active: true }, false);
  }

  protected async save(): Promise<void> {
    if (this.store.saving()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;

    const value = this.form.getRawValue();
    const org = this.editing();
    this.formError.set(null);

    let error: ApiError | null;
    if (org) {
      const changes = buildOrganizationChanges(org, value);
      if (Object.keys(changes).length === 0) {
        this.#toast.info('No hay cambios para guardar.');
        return;
      }
      error = await this.store.update(org.id, changes);
    } else {
      error = await this.store.create(buildOrganizationCreate(value));
    }

    if (error) {
      // Only 400 field errors go on the controls; a 409 is a business rule shown unchanged.
      this.formError.set(
        error.status === 400
          ? applyServerErrors(this.form, error, {
              name: /nombre/i,
              taxId: /nit|taxId/i,
              sector: /sector/i,
            })
          : error,
      );
      return;
    }
    this.#toast.success(
      org ? 'Organización actualizada correctamente' : 'Organización creada exitosamente',
    );
    this.closeForm();
  }

  protected async deactivate(org: Organization): Promise<void> {
    if (this.store.saving()) return;
    const confirmed = await this.#confirm.confirm({
      title: `¿Desactivar ${org.name}?`,
      body: 'Dejará de poder asignarse a los usuarios. No se puede desactivar si tiene usuarios activos.',
      confirmLabel: 'Desactivar',
      danger: true,
    });
    if (!confirmed) return;
    this.actionError.set(null);
    const error = await this.store.deactivate(org.id);
    if (error) {
      this.actionError.set(error);
      return;
    }
    this.#toast.success('Organización eliminada correctamente');
    if (this.editingId() === org.id) this.closeForm();
  }

  protected async activate(org: Organization): Promise<void> {
    if (this.store.saving()) return;
    this.actionError.set(null);
    const error = await this.store.update(org.id, { active: true });
    if (error) {
      this.actionError.set(error);
      return;
    }
    this.#toast.success('Organización actualizada correctamente');
  }

  #reset(
    value: { name: string; taxId: string; sector: string; active: boolean },
    sectorLocked: boolean,
  ): void {
    this.form.reset(value);
    this.formError.set(null);
    // A sector that was set can be changed but not emptied (guide §10.4).
    this.form.controls.sector.setValidators(
      sectorLocked
        ? [
            (control) =>
              control.value
                ? null
                : { required: { message: 'El sector no se puede vaciar una vez asignado.' } },
            this.#sectorRule,
          ]
        : [this.#sectorRule],
    );
    this.form.controls.sector.updateValueAndValidity();
  }
}
