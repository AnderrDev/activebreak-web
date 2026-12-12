import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { startWith, switchMap } from 'rxjs';
import { HEALTH_LEVEL_LABELS, HealthLevel } from '../../models';
import { uniqueId } from '../../utils/unique-id';
import { errorMessage } from '../form-field/form-field';

const DESCRIPTIONS: Record<HealthLevel, string> = {
  low: 'Paso casi todo el día sentado.',
  medium: 'Me muevo de vez en cuando durante el día.',
  high: 'Estoy activo la mayor parte del día.',
};

const LEVELS = (Object.keys(HEALTH_LEVEL_LABELS) as HealthLevel[]).map((value) => ({
  value,
  label: HEALTH_LEVEL_LABELS[value],
  description: DESCRIPTIONS[value],
}));

/**
 * Activity level as three selectable cards (Bajo / Medio / Alto), each with a one-line
 * description. Real radio inputs inside a fieldset with a legend, bound to the given control.
 *
 * `<ab-health-level-cards label="Nivel de actividad" hint="…" [control]="form.controls.healthLevel" />`
 */
@Component({
  selector: 'ab-health-level-cards',
  imports: [ReactiveFormsModule],
  template: `
    <fieldset class="ab-level-cards mb-3" [attr.aria-describedby]="describedBy()">
      <legend [class]="legendClass()">{{ label() }}</legend>
      @if (hint()) {
        <p class="form-text mt-0 mb-2" [id]="hintId">{{ hint() }}</p>
      }
      <div class="ab-level-grid">
        @for (level of levels; track level.value) {
          <label class="ab-level-card" [attr.for]="name + '-' + level.value">
            <input
              class="form-check-input ab-level-radio"
              type="radio"
              [id]="name + '-' + level.value"
              [name]="name"
              [value]="level.value"
              [attr.value]="level.value"
              [formControl]="control()"
            />
            <span class="ab-level-text">
              <span class="ab-level-title">{{ level.label }}</span>
              <span class="ab-level-desc">{{ level.description }}</span>
            </span>
          </label>
        }
      </div>
      @if (error(); as message) {
        <div class="invalid-feedback d-block" [id]="errorId">{{ message }}</div>
      }
    </fieldset>
  `,
  styles: `
    .ab-level-cards {
      min-width: 0;
      border: 0;
      padding: 0;
    }
    legend {
      float: none;
      width: auto;
      padding: 0;
    }
    .ab-level-grid {
      display: grid;
      gap: 0.75rem;
      grid-template-columns: 1fr;
    }
    @media (min-width: 576px) {
      .ab-level-grid {
        grid-template-columns: repeat(3, 1fr);
      }
    }
    .ab-level-card {
      display: flex;
      align-items: flex-start;
      gap: 0.75rem;
      min-height: 3.5rem;
      padding: 0.75rem 1rem;
      border: var(--bs-border-width) solid var(--bs-border-color);
      border-radius: var(--bs-border-radius-lg);
      background-color: var(--bs-body-bg);
      cursor: pointer;
    }
    .ab-level-card:has(input:checked) {
      border-color: var(--bs-primary);
      background-color: var(--bs-primary-bg-subtle);
      box-shadow: 0 0 0 1px var(--bs-primary);
    }
    .ab-level-card:has(input:focus-visible) {
      box-shadow: var(--bs-focus-ring-x, 0) var(--bs-focus-ring-y, 0) var(--bs-focus-ring-blur, 0)
        var(--bs-focus-ring-width, 0.25rem) var(--bs-focus-ring-color, rgba(13, 110, 253, 0.25));
    }
    .ab-level-radio {
      flex-shrink: 0;
      margin-top: 0.125rem;
    }
    .ab-level-text {
      display: flex;
      flex-direction: column;
    }
    .ab-level-title {
      font-weight: 600;
    }
    .ab-level-desc {
      font-size: 0.875rem;
      color: var(--bs-secondary-color);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HealthLevelCards {
  readonly label = input.required<string>();
  readonly hint = input<string>();
  readonly control = input.required<FormControl<HealthLevel | ''> | FormControl<HealthLevel>>();
  readonly legendClass = input('form-label mb-0');

  protected readonly levels = LEVELS;
  protected readonly name = uniqueId('ab-level');
  protected readonly hintId = `${this.name}-hint`;
  protected readonly errorId = `${this.name}-error`;

  readonly #events = toSignal(
    toObservable(this.control).pipe(switchMap((control) => control.events.pipe(startWith(null)))),
    { initialValue: null },
  );

  protected readonly error = computed(() => {
    this.#events();
    const control = this.control();
    return control.invalid && control.touched ? errorMessage(control.errors) : null;
  });

  protected readonly describedBy = computed(() =>
    this.error() !== null ? this.errorId : this.hint() ? this.hintId : null,
  );
}
