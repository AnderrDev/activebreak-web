import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { BadgeVariant } from './badge-variant';

/** Pill badge (`BS/Badge`): `success-subtle`, `warning-subtle`, `primary`, ... */
@Component({
  selector: 'ab-badge',
  template: `<span class="badge rounded-pill" [class]="classes()">{{ label() }}</span>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Badge {
  readonly variant = input<BadgeVariant>('secondary-subtle');
  readonly label = input.required<string>();

  protected readonly classes = computed(() => {
    const variant = this.variant();
    if (variant.endsWith('-subtle')) {
      const color = variant.replace('-subtle', '');
      return `bg-${color}-subtle text-${color}-emphasis`;
    }
    return `text-bg-${variant}`;
  });
}
