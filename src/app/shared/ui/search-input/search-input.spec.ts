import { TestBed } from '@angular/core/testing';
import { SearchInput } from './search-input';

describe('SearchInput', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function setup(inputs: Record<string, unknown> = {}) {
    const fixture = TestBed.createComponent(SearchInput);
    for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const field = element.querySelector('input') as HTMLInputElement;
    const searches: string[] = [];
    fixture.componentInstance.queryChange.subscribe((text) => searches.push(text));
    const type = (text: string) => {
      field.value = text;
      field.dispatchEvent(new Event('input'));
    };
    return { fixture, element, field, searches, type };
  }

  it('has an accessible label, a placeholder and the initial value', () => {
    const { element, field } = setup({ placeholder: 'Nombre de la pausa…', value: 'cuello' });
    expect(element.querySelector('label')?.textContent).toBe('Buscar');
    expect(element.querySelector('label')?.getAttribute('for')).toBe(field.id);
    expect(field.placeholder).toBe('Nombre de la pausa…');
    expect(field.value).toBe('cuello');
  });

  it('emits once after the debounce with the last text', () => {
    const { searches, type } = setup();
    type('c');
    vi.advanceTimersByTime(200);
    type('cu');
    vi.advanceTimersByTime(200);
    expect(searches).toEqual([]);
    vi.advanceTimersByTime(100);
    expect(searches).toEqual(['cu']);
  });

  it('honours a custom debounce', () => {
    const { searches, type } = setup({ debounceMs: 50 });
    type('ab');
    vi.advanceTimersByTime(49);
    expect(searches).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(searches).toEqual(['ab']);
  });

  it('emits an empty string when the box is cleared', () => {
    const { searches, type } = setup();
    type('');
    vi.advanceTimersByTime(300);
    expect(searches).toEqual(['']);
  });

  it('cancels a pending emission when destroyed', () => {
    const { fixture, searches, type } = setup();
    type('x');
    fixture.destroy();
    vi.advanceTimersByTime(500);
    expect(searches).toEqual([]);
  });
});
