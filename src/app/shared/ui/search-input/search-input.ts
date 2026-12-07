import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  output,
} from '@angular/core';
import { uniqueId } from '../../utils/unique-id';

/** Search box. `queryChange` emits the text after the user stops typing (`debounceMs`). */
@Component({
  selector: 'ab-search-input',
  template: `
    <label class="visually-hidden" [for]="inputId">{{ label() }}</label>
    <input
      type="search"
      class="form-control"
      autocomplete="off"
      [id]="inputId"
      [placeholder]="placeholder()"
      [value]="value()"
      (input)="onInput($event)"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SearchInput {
  readonly placeholder = input('Buscar…');
  /** Accessible name; the visible label is usually in the parent form. */
  readonly label = input('Buscar');
  /** Initial text (and what the parent wants shown after «Quitar filtros»). */
  readonly value = input('');
  readonly debounceMs = input(300);
  /** Not named `search`: that would also catch the native `search` event of the inner input. */
  readonly queryChange = output<string>();

  protected readonly inputId = uniqueId('ab-search');
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.#timer));
  }

  protected onInput(event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.queryChange.emit(text), this.debounceMs());
  }
}
