import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { LowerCasePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Fullscreen } from '@core/layout/fullscreen/fullscreen.service';
import NotFound from '@core/layout/not-found/not-found';
import { LABEL_PIPES } from '@shared/pipes';
import { CatalogStore } from '@shared/data-access/catalog.store';
import { ApiAlert, Badge, Loading, StickyActionBar } from '@shared/ui';
import { BreakDetailStore } from '../../data-access/break-detail.store';
import { parseRouteId } from '../../data-access/route-id';

/**
 * Steps of «Cómo hacerla»: one per line, or one per sentence when the text is a single paragraph.
 * Fewer than two pieces means plain text (no numbering).
 */
export function howToSteps(description: string | undefined): string[] {
  const text = (description ?? '').trim();
  if (!text) return [];
  const lines = text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
  const pieces = lines.length > 1 ? lines : text.split(/(?<=[.!?])\s+/).filter(Boolean);
  return pieces.length > 1 ? pieces : [];
}

/** FE-10: detail of a break (data, description and the call to start). The video plays while it runs. */
@Component({
  selector: 'ab-break-detail-page',
  imports: [
    ApiAlert,
    Badge,
    Loading,
    NotFound,
    RouterLink,
    StickyActionBar,
    LowerCasePipe,
    ...LABEL_PIPES,
  ],
  templateUrl: './break-detail-page.html',
  styleUrl: './break-detail-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class BreakDetailPage {
  protected readonly store = inject(BreakDetailStore);
  /** «Empezar pausa» is the gesture that lets the session ask for fullscreen (FE-29). */
  protected readonly fullscreen = inject(Fullscreen);
  readonly #catalog = inject(CatalogStore);

  /** Route param `:id` (bound by `withComponentInputBinding`). */
  readonly id = input<string>();
  protected readonly breakId = computed(() => parseRouteId(this.id()));
  protected readonly categoryName = computed(() => {
    const item = this.store.activeBreak();
    return item ? this.#catalog.categoryName(item.categoryId) : '';
  });

  /** Steps of the highlighted «Cómo hacerla» block (phones, breaks without video). */
  protected readonly steps = computed(() => howToSteps(this.store.activeBreak()?.description));

  constructor() {
    void this.#catalog.load();
    effect(() => {
      const id = this.breakId();
      if (id !== null) untracked(() => void this.store.load(id));
    });
  }
}
