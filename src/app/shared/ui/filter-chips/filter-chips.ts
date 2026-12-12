import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  model,
} from '@angular/core';
import { SegmentedOption } from '../segmented/segmented';

/**
 * Filter chips (G6): one scrollable line of single-choice chips, 36 px tall with a 44 px hit area.
 * Same API as `ab-segmented` (`options`, two-way `[(value)]`, `ariaLabel`), so it swaps in on
 * phones. It is a new component, not an extension of `segmented`: that one is a wrapping pill row
 * with `aria-pressed` buttons, and chips need other semantics (radio group, roving tabindex,
 * arrow keys) and other layout (no wrap, horizontal scroll) that would fork every branch of it.
 *
 * Keyboard: ArrowLeft/Right/Up/Down move and select, Home/End jump to the ends, Tab leaves.
 */
@Component({
  selector: 'ab-filter-chips',
  template: `
    <div class="ab-chips" role="radiogroup" [attr.aria-label]="ariaLabel()">
      @for (option of options(); track option.value; let i = $index) {
        <button
          type="button"
          role="radio"
          class="ab-chip"
          [class.active]="option.value === value()"
          [attr.aria-checked]="option.value === value()"
          [attr.tabindex]="tabIndexOf(i)"
          (click)="select(option)"
          (keydown)="onKeydown($event, i)"
        >
          <span class="ab-chip-label">{{ option.label }}</span>
        </button>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FilterChips<T extends string | number = string> {
  readonly #host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly options = input.required<readonly SegmentedOption<T>[]>();
  readonly value = model<T>();
  /** Accessible name of the group (e.g. «Estado»). */
  readonly ariaLabel = input('Filtro');

  /** Roving tabindex: the selected chip, or the first one when nothing is selected. */
  protected tabIndexOf(index: number): number {
    const options = this.options();
    const selected = options.findIndex((option) => option.value === this.value());
    return index === (selected === -1 ? 0 : selected) ? 0 : -1;
  }

  protected select(option: SegmentedOption<T>): void {
    this.value.set(option.value);
  }

  protected onKeydown(event: KeyboardEvent, index: number): void {
    const last = this.options().length - 1;
    let next: number;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        next = index === last ? 0 : index + 1;
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        next = index === 0 ? last : index - 1;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = last;
        break;
      default:
        return;
    }
    event.preventDefault();
    this.value.set(this.options()[next].value);
    const chips = this.#host.nativeElement.querySelectorAll<HTMLElement>('.ab-chip');
    chips[next]?.focus();
    chips[next]?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }
}
