import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { StickyActionBar } from './sticky-action-bar';

@Component({
  imports: [StickyActionBar],
  template: `
    <ab-sticky-action-bar [withNav]="withNav()">
      <button class="btn btn-primary w-100">Empezar pausa</button>
    </ab-sticky-action-bar>
  `,
})
class Host {
  readonly withNav = signal(true);
}

describe('StickyActionBar', () => {
  it('projects the action and reserves room in the page flow', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.ab-action-bar button')?.textContent).toContain('Empezar pausa');
    expect(root.querySelector('.ab-action-bar-spacer')).not.toBeNull();
    expect(root.querySelector('.ab-action-bar')?.getAttribute('aria-label')).toBe('Acciones');
  });

  it('sits above the bottom nav only when told so', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const bar = (fixture.nativeElement as HTMLElement).querySelector(
      '.ab-action-bar',
    ) as HTMLElement;
    expect(bar.classList).toContain('ab-action-bar-nav');
    fixture.componentInstance.withNav.set(false);
    fixture.detectChanges();
    expect(bar.classList).not.toContain('ab-action-bar-nav');
  });
});
