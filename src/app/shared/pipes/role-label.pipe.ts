import { Pipe, PipeTransform } from '@angular/core';
import { ROLE_LABELS } from '../models';

/** `'admin'` → «Administrador». Custom roles show their own name. */
@Pipe({ name: 'roleLabel' })
export class RoleLabelPipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    if (!value) return '';
    return ROLE_LABELS[value] ?? value;
  }
}
