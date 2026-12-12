import { TestBed } from '@angular/core/testing';
import { Progress } from './progress';

function render(value: number): { bar: HTMLElement; track: HTMLElement } {
  const fixture = TestBed.createComponent(Progress);
  fixture.componentRef.setInput('value', value);
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  return {
    bar: element.querySelector('.progress-bar') as HTMLElement,
    track: element.querySelector('.progress') as HTMLElement,
  };
}

describe('Progress', () => {
  it('exposes the value to assistive technology and sets the bar width', () => {
    const { bar, track } = render(40);
    expect(track.getAttribute('role')).toBe('progressbar');
    expect(track.getAttribute('aria-valuenow')).toBe('40');
    expect(track.getAttribute('aria-label')).toBe('Progreso');
    expect(bar.style.width).toBe('40%');
    expect(bar.classList).not.toContain('bg-success');
  });

  it('turns green at 100 %', () => {
    expect(render(100).bar.classList).toContain('bg-success');
  });

  it('clamps values outside 0-100', () => {
    expect(render(150).bar.style.width).toBe('100%');
    expect(render(-5).bar.style.width).toBe('0%');
  });
});
