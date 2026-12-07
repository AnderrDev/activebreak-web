import { Pipe, PipeTransform } from '@angular/core';

/** `5` → «5 min». */
@Pipe({ name: 'minutes' })
export class MinutesPipe implements PipeTransform {
  transform(value: number | null | undefined): string {
    return value === null || value === undefined ? '' : `${value} min`;
  }
}
