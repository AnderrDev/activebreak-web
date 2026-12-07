import { TestBed } from '@angular/core/testing';
import { ActiveBreak } from '../../models';
import { BreakCard } from './break-card';

const item: ActiveBreak = {
  id: 7,
  name: 'Estiramiento cervical',
  description: 'Inclinaciones suaves de cuello',
  durationMinutes: 5,
  intensity: 'low',
  categoryId: 2,
  active: true,
  hasVideo: true,
};

describe('BreakCard', () => {
  function setup(overrides: Partial<ActiveBreak> = {}, categoryName = 'Cuello') {
    const fixture = TestBed.createComponent(BreakCard);
    fixture.componentRef.setInput('activeBreak', { ...item, ...overrides });
    fixture.componentRef.setInput('categoryName', categoryName);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const opened: number[] = [];
    fixture.componentInstance.open.subscribe((id) => opened.push(id));
    return { element, opened };
  }

  it('shows name, description, category, duration and intensity', () => {
    const { element } = setup();
    expect(element.querySelector('h3')?.textContent).toBe('Estiramiento cervical');
    expect(element.textContent).toContain('Inclinaciones suaves de cuello');
    expect(element.textContent).toContain('Cuello');
    expect(element.textContent).toContain('5 min');
    expect(element.textContent).toContain('Intensidad baja');
  });

  it('colors intensity by level', () => {
    const badge = (intensity: ActiveBreak['intensity']) => {
      const { element } = setup({ intensity });
      return Array.from(element.querySelectorAll('.badge')).find((b) =>
        b.textContent?.includes('Intensidad'),
      );
    };
    expect(badge('low')?.classList).toContain('bg-success-subtle');
    expect(badge('medium')?.classList).toContain('bg-warning-subtle');
    expect(badge('high')?.classList).toContain('bg-danger-subtle');
  });

  it('shows a dark block with ▶ and the Video badge when hasVideo', () => {
    const { element } = setup({ hasVideo: true });
    expect(element.querySelector('.bg-dark .bi-play-fill')).not.toBeNull();
    expect(element.textContent).toContain('Video');
    expect(element.textContent).not.toContain('Sin video');
  });

  it('shows a grey «Sin video» block when there is no video', () => {
    const { element } = setup({ hasVideo: false });
    expect(element.querySelector('.bg-dark')).toBeNull();
    expect(element.querySelector('.bg-body-secondary')?.textContent).toContain('Sin video');
    expect(element.querySelector('.bg-info-subtle')).toBeNull();
  });

  it('has a category icon tile for phones next to the desktop «Sin video» text (M-11)', () => {
    const { element } = setup({ hasVideo: false });
    expect(element.querySelector('.ab-novideo .ab-novideo-mobile')).not.toBeNull();
    expect(element.querySelector('.ab-novideo .ab-novideo-label')?.textContent).toContain(
      'Sin video',
    );
  });

  it('hides the category badge when the name is empty and tolerates no description', () => {
    const { element } = setup({ description: undefined }, '');
    expect(element.querySelector('.ab-description')).toBeNull();
    expect(
      Array.from(element.querySelectorAll('.badge')).map((b) => b.textContent?.trim()),
    ).toEqual(['Video', '5 min', 'Intensidad baja']);
  });

  it('emits the break id when «Ver pausa» is pressed', () => {
    const { element, opened } = setup();
    const button = element.querySelector('button') as HTMLButtonElement;
    expect(button.textContent?.trim()).toBe('Ver pausa');
    expect(button.getAttribute('aria-label')).toBe('Ver pausa Estiramiento cervical');
    button.click();
    expect(opened).toEqual([7]);
  });
});
