import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { CatalogStore } from '@shared/data-access/catalog.store';
import { Intensity } from '@shared/models';
import {
  ApiAlert,
  BottomSheet,
  BreakCard,
  EmptyState,
  FilterChips,
  Loading,
  PageHeader,
  SearchInput,
  Segmented,
  SegmentedOption,
} from '@shared/ui';
import { BreaksCatalogStore } from '../../data-access/breaks-catalog.store';

type IntensityFilter = 'all' | Intensity;

const INTENSITY_OPTIONS: SegmentedOption<IntensityFilter>[] = [
  { value: 'all', label: 'Todas' },
  { value: 'low', label: 'Baja' },
  { value: 'medium', label: 'Media' },
  { value: 'high', label: 'Alta' },
];

const INTENSITY_LABEL: Record<Intensity, string> = { low: 'Baja', medium: 'Media', high: 'Alta' };

const DURATION_OPTIONS = [
  { value: undefined, label: 'Cualquiera' },
  { value: 2, label: 'Hasta 2 min' },
  { value: 5, label: 'Hasta 5 min' },
  { value: 10, label: 'Hasta 10 min' },
  { value: 15, label: 'Hasta 15 min' },
] as const;

/** A removable chip under the search bar (phones). */
interface ActiveFilterChip {
  key: 'category' | 'duration' | 'intensity';
  label: string;
}

/**
 * FE-09 / FE-32: catalog of active breaks with filters. From 576 px the filter card shows
 * everything inline; on phones the search sits next to a «Filtros» button that opens a bottom
 * sheet (category, max duration and intensity as chips), and the active filters show as chips.
 */
@Component({
  selector: 'ab-breaks-page',
  imports: [
    ApiAlert,
    BottomSheet,
    BreakCard,
    EmptyState,
    FilterChips,
    Loading,
    PageHeader,
    SearchInput,
    Segmented,
  ],
  templateUrl: './breaks-page.html',
  styleUrl: './breaks-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class BreaksPage implements OnInit {
  protected readonly store = inject(BreaksCatalogStore);
  protected readonly catalog = inject(CatalogStore);
  readonly #router = inject(Router);

  protected readonly intensityOptions = INTENSITY_OPTIONS;
  protected readonly durationOptions = DURATION_OPTIONS;
  protected readonly intensity = computed<IntensityFilter>(
    () => this.store.filters().intensity ?? 'all',
  );
  /** Bottom sheet of filters (phones). */
  protected readonly sheetOpen = signal(false);
  protected readonly categoryChips = computed<SegmentedOption<string>[]>(() => [
    { value: 'all', label: 'Todas' },
    ...this.catalog.categories().map((c) => ({ value: String(c.id), label: c.name })),
  ]);
  protected readonly durationChips: SegmentedOption<string>[] = DURATION_OPTIONS.map((o) => ({
    value: o.value === undefined ? 'any' : String(o.value),
    label: o.value === undefined ? o.label : `${o.value} min`,
  }));
  protected readonly categoryValue = computed(() => {
    const id = this.store.filters().categoryId;
    return id === undefined ? 'all' : String(id);
  });
  protected readonly durationValue = computed(() => {
    const max = this.store.filters().maxDuration;
    return max === undefined ? 'any' : String(max);
  });
  /** Filters in effect (the name search is not counted: it has its own box). */
  protected readonly activeChips = computed<ActiveFilterChip[]>(() => {
    const { categoryId, maxDuration, intensity } = this.store.filters();
    const chips: ActiveFilterChip[] = [];
    if (categoryId !== undefined) {
      chips.push({ key: 'category', label: this.catalog.categoryName(categoryId) });
    }
    if (maxDuration !== undefined)
      chips.push({ key: 'duration', label: `Hasta ${maxDuration} min` });
    if (intensity !== undefined) {
      chips.push({
        key: 'intensity',
        label: `Intensidad ${INTENSITY_LABEL[intensity].toLowerCase()}`,
      });
    }
    return chips;
  });
  /** Names of the categories that appear in the result, for the summary line. */
  protected readonly categorySummary = computed(() => {
    const names = new Set(
      this.store
        .visible()
        .map((item) => this.catalog.categoryName(item.categoryId))
        .filter((name) => name !== ''),
    );
    return [...names].join(', ');
  });

  ngOnInit(): void {
    void this.store.init();
  }

  protected onCategory(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    void this.store.setFilters({ categoryId: value === '' ? undefined : Number(value) });
  }

  protected onDuration(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    void this.store.setFilters({ maxDuration: value === '' ? undefined : Number(value) });
  }

  protected onIntensity(value: IntensityFilter | undefined): void {
    void this.store.setFilters({ intensity: !value || value === 'all' ? undefined : value });
  }

  protected onCategoryChip(value: string | undefined): void {
    void this.store.setFilters({
      categoryId: !value || value === 'all' ? undefined : Number(value),
    });
  }

  protected onDurationChip(value: string | undefined): void {
    void this.store.setFilters({
      maxDuration: !value || value === 'any' ? undefined : Number(value),
    });
  }

  protected removeFilter(key: ActiveFilterChip['key']): void {
    void this.store.setFilters(
      key === 'category'
        ? { categoryId: undefined }
        : key === 'duration'
          ? { maxDuration: undefined }
          : { intensity: undefined },
    );
  }

  /** «Limpiar filtros» of the sheet: the three filters, not the name search. */
  protected clearSheetFilters(): void {
    void this.store.setFilters({
      categoryId: undefined,
      maxDuration: undefined,
      intensity: undefined,
    });
  }

  protected open(id: number): void {
    void this.#router.navigate(['/pausas', id]);
  }
}
