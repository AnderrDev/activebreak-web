import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Goal } from '@shared/models';
import { GoalStatusLabelPipe, GoalStatusVariantPipe } from '@shared/pipes';
import { Badge, Progress, RowMenu, RowMenuAction } from '@shared/ui';
import {
  canEditGoal,
  formatGoalRange,
  goalCardTitle,
  goalProgressText,
} from '../../utils/goal-format';

/**
 * One weekly goal: «Meta: N pausas», dates, status, progress (calculated by the API) and actions.
 * Phones (< 576 px) get the «⋯» menu; larger screens keep the two buttons.
 */
@Component({
  selector: 'ab-goal-card',
  imports: [Badge, Progress, RowMenu, GoalStatusLabelPipe, GoalStatusVariantPipe],
  template: `
    @let item = goal();
    <article class="card">
      <div class="card-body">
        <div class="d-flex justify-content-between align-items-start gap-2">
          <div>
            <h3 class="h5 mb-0">{{ title() }}</h3>
            <p class="text-body-secondary small mb-0">{{ range() }}</p>
          </div>
          <div class="d-flex align-items-center gap-1">
            <ab-badge
              [variant]="item.status | goalStatusVariant"
              [label]="item.status | goalStatusLabel"
            />
            <div class="d-sm-none">
              <ab-row-menu [actions]="menuActions()" [label]="'Más acciones de ' + title()" />
            </div>
          </div>
        </div>
        <div class="my-3">
          <ab-progress [value]="item.progressPercentage" [label]="'Progreso: ' + title()" />
        </div>
        <div class="d-flex justify-content-between align-items-center gap-2">
          <span class="text-body-secondary small">{{ progress() }}</span>
          <div class="d-none d-sm-flex gap-2">
            @if (editable()) {
              <button
                type="button"
                class="btn btn-sm btn-outline-secondary"
                [attr.aria-label]="'Editar meta ' + range()"
                (click)="edit.emit(item)"
              >
                Editar
              </button>
            }
            <button
              type="button"
              class="btn btn-sm btn-outline-danger"
              [attr.aria-label]="'Eliminar meta ' + range()"
              (click)="remove.emit(item)"
            >
              Eliminar
            </button>
          </div>
        </div>
      </div>
    </article>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoalCard {
  readonly goal = input.required<Goal>();
  readonly edit = output<Goal>();
  readonly remove = output<Goal>();

  protected readonly title = computed(() => goalCardTitle(this.goal().targetBreaks));
  protected readonly range = computed(() =>
    formatGoalRange(this.goal().startDate, this.goal().endDate),
  );
  protected readonly progress = computed(() =>
    goalProgressText(this.goal().completedBreaks, this.goal().progressPercentage),
  );
  protected readonly editable = computed(() => canEditGoal(this.goal()));

  protected readonly menuActions = computed<RowMenuAction[]>(() => [
    ...(this.editable() ? [{ label: 'Editar', handler: () => this.edit.emit(this.goal()) }] : []),
    { label: 'Eliminar', danger: true, handler: () => this.remove.emit(this.goal()) },
  ]);
}
