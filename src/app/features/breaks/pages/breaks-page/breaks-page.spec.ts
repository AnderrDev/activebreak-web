import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CatalogStore } from '@shared/data-access/catalog.store';
import { ActiveBreak, CatalogFilters } from '@shared/models';
import { BreaksCatalogStore } from '../../data-access/breaks-catalog.store';
import BreaksPage from './breaks-page';

const items: ActiveBreak[] = [
  {
    id: 1,
    name: 'Giro de cuello',
    durationMinutes: 3,
    intensity: 'low',
    categoryId: 1,
    active: true,
    hasVideo: false,
  },
  {
    id: 2,
    name: 'Caminata',
    durationMinutes: 5,
    intensity: 'medium',
    categoryId: 2,
    active: true,
    hasVideo: true,
  },
];

function setup(initial: CatalogFilters = {}) {
  const filters = signal<CatalogFilters>(initial);
  const store = {
    init: vi.fn(() => Promise.resolve()),
    setFilters: vi.fn((changes: Partial<CatalogFilters>) => {
      filters.update((f) => ({ ...f, ...changes }));
      return Promise.resolve();
    }),
    setQuery: vi.fn(),
    clearFilters: vi.fn(() => Promise.resolve()),
    reload: vi.fn(),
    filters,
    items: signal(items),
    visible: signal(items),
    query: signal(''),
    status: signal('success'),
    loading: signal(false),
    error: signal(null),
  };
  const categories = [
    { id: 1, name: 'Cuello', active: true },
    { id: 2, name: 'Piernas', active: true },
  ];
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: BreaksCatalogStore, useValue: store },
      {
        provide: CatalogStore,
        useValue: {
          categories: signal(categories),
          categoryName: (id: number) => categories.find((c) => c.id === id)?.name ?? '',
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(BreaksPage);
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  const button = (text: string) =>
    Array.from(root.querySelectorAll('button')).find((b) => b.textContent?.includes(text));
  return { fixture, store, root, button };
}

describe('BreaksPage', () => {
  it('shows search and a «Filtros» button without count when nothing is filtered', () => {
    const { root, button } = setup();
    expect(button('Filtros')).toBeDefined();
    expect(root.querySelector('[data-testid="filters-count"]')).toBeNull();
    expect(root.querySelector('.ab-active-filters')).toBeNull();
    expect(root.querySelector('ab-bottom-sheet [role="dialog"]')).toBeNull();
  });

  it('counts the active filters and shows them as removable chips', () => {
    const { root, store, fixture } = setup({ categoryId: 1, maxDuration: 10 });
    expect(root.querySelector('[data-testid="filters-count"]')?.textContent).toContain('2');
    const chips = Array.from(root.querySelectorAll('.ab-active-chip'));
    expect(chips.map((c) => c.textContent?.trim())).toEqual(['Cuello', 'Hasta 10 min']);
    (chips[1] as HTMLButtonElement).click();
    expect(store.setFilters).toHaveBeenCalledWith({ maxDuration: undefined });
    fixture.detectChanges();
    expect(root.querySelectorAll('.ab-active-chip')).toHaveLength(1);
  });

  it('opens the sheet with category, duration and intensity chips and «Ver N pausas»', () => {
    const { root, button, fixture } = setup();
    button('Filtros')?.click();
    fixture.detectChanges();
    const sheet = root.querySelector('ab-bottom-sheet [role="dialog"]');
    expect(sheet).not.toBeNull();
    const groups = Array.from(sheet?.querySelectorAll('[role="radiogroup"]') ?? []).map((g) =>
      g.getAttribute('aria-label'),
    );
    expect(groups).toEqual(['Categoría', 'Duración máxima', 'Intensidad']);
    expect(sheet?.textContent).toContain('Ver 2 pausas');
    expect(sheet?.textContent).toContain('Limpiar filtros');
  });

  it('applies a chip right away, and «Limpiar filtros» clears the three filters', () => {
    const { root, button, store, fixture } = setup({ intensity: 'low' });
    button('Filtros')?.click();
    fixture.detectChanges();
    const sheet = root.querySelector('ab-bottom-sheet [role="dialog"]') as HTMLElement;
    const chip = (group: string, label: string) =>
      Array.from(sheet.querySelectorAll(`[aria-label="${group}"] [role="radio"]`)).find(
        (c) => c.textContent?.trim() === label,
      ) as HTMLElement;
    chip('Categoría', 'Piernas').click();
    expect(store.setFilters).toHaveBeenCalledWith({ categoryId: 2 });
    chip('Duración máxima', '10 min').click();
    expect(store.setFilters).toHaveBeenCalledWith({ maxDuration: 10 });
    chip('Intensidad', 'Alta').click();
    expect(store.setFilters).toHaveBeenCalledWith({ intensity: 'high' });
    const clear = Array.from(sheet.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Limpiar filtros'),
    ) as HTMLElement;
    clear.click();
    expect(store.setFilters).toHaveBeenLastCalledWith({
      categoryId: undefined,
      maxDuration: undefined,
      intensity: undefined,
    });
  });

  it('closes the sheet with «Ver N pausas»', () => {
    const { root, button, fixture } = setup();
    button('Filtros')?.click();
    fixture.detectChanges();
    button('Ver 2 pausas')?.click();
    fixture.detectChanges();
    expect(root.querySelector('ab-bottom-sheet [role="dialog"]')).toBeNull();
  });
});
