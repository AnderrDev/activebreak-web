import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { ConfirmDialog } from '@core/feedback/confirm-dialog';
import { LABEL_PIPES } from '@shared/pipes';
import {
  ApiAlert,
  Badge,
  BottomSheet,
  EmptyState,
  Loading,
  PageHeader,
  RowMenuAction,
} from '@shared/ui';
import { AdminCard } from '../../../shared-admin/ui/admin-card/admin-card';
import { countLabel } from '../../../shared-admin/util/count-label';
import { injectDiscardGuard } from '../../../shared-admin/util/discard-guard';
import { BreakForm } from '../../components/break-form/break-form';
import { BreakFormValue } from '../../components/break-form/break-form.rules';
import { BreakVideoPanel } from '../../components/break-video-panel/break-video-panel';
import { BreakRow, BreaksAdminStore } from '../../data-access/breaks-admin.store';

/** Admin · Pausas y videos (FE-23). */
@Component({
  selector: 'ab-breaks-admin-page',
  imports: [
    NgTemplateOutlet,
    PageHeader,
    AdminCard,
    ApiAlert,
    Badge,
    BottomSheet,
    EmptyState,
    Loading,
    BreakForm,
    BreakVideoPanel,
    ...LABEL_PIPES,
  ],
  templateUrl: './breaks-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class BreaksAdminPage {
  protected readonly store = inject(BreaksAdminStore);
  readonly #confirm = inject(ConfirmDialog);
  readonly #injector = inject(Injector);
  private readonly form = viewChild(BreakForm);

  /** The form lives in a dialog: a bottom sheet on phones, a centered modal from 576 px up. */
  protected readonly sheetOpen = signal(false);
  protected readonly subtitle = computed(() => {
    const selected = this.store.selected();
    if (!selected)
      return 'Describe el ejercicio. El video se sube cuando la pausa ya está guardada.';
    const category = this.store.rows().find((row) => row.id === selected.id)?.categoryName;
    const minutes = `${selected.durationMinutes} min`;
    return category ? `${category} · ${minutes}` : minutes;
  });
  /** Asks «¿Descartar los cambios?» before the dialog closes with unsaved edits. */
  protected readonly discardGuard = injectDiscardGuard(() => this.form()?.isDirty() ?? false);
  protected readonly count = computed(() =>
    countLabel(this.store.rows().length, 'pausa', 'pausas'),
  );
  /** Phone cards with the same actions as the table row. */
  protected readonly cards = computed(() =>
    this.store.rows().map((item) => ({ item, actions: this.#actionsOf(item) })),
  );

  constructor() {
    void this.store.load();
  }

  /** Selects a row (or `null` for a new one), opens the dialog and focuses its first field. */
  protected edit(id: number | null): void {
    this.store.edit(id);
    if (id === null) this.form()?.reset();
    this.sheetOpen.set(true);
    afterNextRender(() => this.form()?.focusName(), { injector: this.#injector });
  }

  /**
   * Closes the dialog. An upload in flight keeps running in the store; otherwise the form goes
   * back to an empty «new break».
   */
  protected closeSheet(): void {
    this.sheetOpen.set(false);
    if (this.store.upload().uploading) return;
    this.store.edit(null);
    this.form()?.reset();
  }

  /**
   * A new break keeps the dialog open so its video can be uploaded right away (the store keeps it
   * selected); an edit closes it.
   */
  protected async save(value: BreakFormValue): Promise<void> {
    const wasEditing = this.store.selected() !== null;
    const saved = await this.store.save(value);
    if (saved && wasEditing) this.sheetOpen.set(false);
  }

  #actionsOf(item: BreakRow): RowMenuAction[] {
    return [
      { label: 'Editar', handler: () => this.edit(item.id) },
      item.active
        ? { label: 'Retirar', danger: true, handler: () => void this.deactivate(item) }
        : { label: 'Reactivar', handler: () => void this.store.reactivate(item) },
    ];
  }

  protected async deactivate(item: BreakRow): Promise<void> {
    const confirmed = await this.#confirm.confirm({
      title: `¿Retirar la pausa «${item.name}»?`,
      body: 'Dejará de aparecer en el catálogo. El historial que la usa se conserva.',
      confirmLabel: 'Retirar',
      danger: true,
    });
    if (confirmed) await this.store.deactivate(item);
  }

  protected async upload(file: File): Promise<void> {
    if (this.store.selected()?.hasVideo) {
      const confirmed = await this.#confirm.confirm({
        title: '¿Reemplazar el video?',
        body: 'Se reemplazará el video actual de esta pausa. El anterior se elimina.',
        confirmLabel: 'Reemplazar',
      });
      if (!confirmed) return;
    }
    await this.store.uploadVideo(file);
  }

  protected async retireVideo(): Promise<void> {
    const confirmed = await this.#confirm.confirm({
      title: '¿Retirar el video?',
      body: 'La pausa seguirá en el catálogo, pero sin video demostrativo.',
      confirmLabel: 'Retirar video',
      danger: true,
    });
    if (confirmed) await this.store.retireVideo();
  }

  protected newBreak(): void {
    this.edit(null);
  }
}
