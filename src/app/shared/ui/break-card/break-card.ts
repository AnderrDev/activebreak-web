import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { LowerCasePipe } from '@angular/common';
import { ActiveBreak } from '../../models';
import { IntensityLabelPipe, IntensityVariantPipe } from '../../pipes/intensity.pipes';
import { MinutesPipe } from '../../pipes/minutes.pipe';
import { Badge } from '../badge/badge';

/**
 * Catalog card: dark media block with ▶ when the break has a video, grey «Sin video» otherwise,
 * then category, title, description, duration and intensity. `open` emits the break id.
 * Under 576 px, without a video the tile shows a light category icon instead of «Sin video» (M-11)
 * and the card also shows the «Video» badge. It becomes a compact horizontal card (small square media on the left, title and
 * badges on the right) and the whole card is the click target of the «Ver pausa» button.
 */
@Component({
  selector: 'ab-break-card',
  imports: [Badge, IntensityLabelPipe, IntensityVariantPipe, MinutesPipe, LowerCasePipe],
  templateUrl: './break-card.html',
  styleUrl: './break-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BreakCard {
  readonly activeBreak = input.required<ActiveBreak>();
  /** Name of the category (from `CatalogStore.categoryName`); empty hides the badge. */
  readonly categoryName = input('');
  readonly open = output<number>();
}
