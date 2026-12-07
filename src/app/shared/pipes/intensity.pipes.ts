import { Pipe, PipeTransform } from '@angular/core';
import { INTENSITY_LABELS, Intensity } from '../models';
import { BadgeVariant } from '../ui/badge/badge-variant';

const VARIANTS: Record<Intensity, BadgeVariant> = {
  low: 'success-subtle',
  medium: 'warning-subtle',
  high: 'danger-subtle',
};

/** `'low'` → «Baja». */
@Pipe({ name: 'intensityLabel' })
export class IntensityLabelPipe implements PipeTransform {
  transform(value: Intensity | null | undefined): string {
    return value ? INTENSITY_LABELS[value] : '';
  }
}

/** `'low'` → `'success-subtle'` (badge color). */
@Pipe({ name: 'intensityVariant' })
export class IntensityVariantPipe implements PipeTransform {
  transform(value: Intensity | null | undefined): BadgeVariant {
    return value ? VARIANTS[value] : 'secondary-subtle';
  }
}
