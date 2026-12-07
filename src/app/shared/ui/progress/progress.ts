import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** `BS/Progress`: `value` is 0-100 and the bar turns green (`bg-success`) at 100 %. */
@Component({
  selector: 'ab-progress',
  template: `
    <div
      class="progress"
      role="progressbar"
      aria-valuemin="0"
      aria-valuemax="100"
      [attr.aria-label]="label()"
      [attr.aria-valuenow]="percentage()"
      [style.height.px]="height()"
    >
      <div
        class="progress-bar"
        [class.bg-success]="percentage() >= 100"
        [style.width.%]="percentage()"
      ></div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Progress {
  readonly value = input.required<number>();
  /** Accessible name of the bar. */
  readonly label = input('Progreso');
  /** Bar height in px. */
  readonly height = input(8);

  protected readonly percentage = computed(() => Math.min(100, Math.max(0, this.value())));
}
