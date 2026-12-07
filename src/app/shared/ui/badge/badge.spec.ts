import { TestBed } from '@angular/core/testing';
import { Badge } from './badge';
import { BadgeVariant } from './badge-variant';

function render(inputs: { label: string; variant?: BadgeVariant }): HTMLElement {
  const fixture = TestBed.createComponent(Badge);
  fixture.componentRef.setInput('label', inputs.label);
  if (inputs.variant) fixture.componentRef.setInput('variant', inputs.variant);
  fixture.detectChanges();
  return (fixture.nativeElement as HTMLElement).querySelector('.badge') as HTMLElement;
}

describe('Badge', () => {
  it('shows the label as a pill', () => {
    const badge = render({ label: 'Alta' });
    expect(badge.textContent?.trim()).toBe('Alta');
    expect(badge.classList).toContain('rounded-pill');
  });

  it('is a soft secondary badge by default', () => {
    const badge = render({ label: 'Baja' });
    expect(badge.classList).toContain('bg-secondary-subtle');
    expect(badge.classList).toContain('text-secondary-emphasis');
  });

  it('uses the soft background and emphasis text for -subtle variants', () => {
    const badge = render({ label: 'Completada', variant: 'success-subtle' });
    expect(badge.classList).toContain('bg-success-subtle');
    expect(badge.classList).toContain('text-success-emphasis');
  });

  it('uses text-bg-* for solid variants', () => {
    const badge = render({ label: 'Nueva', variant: 'primary' });
    expect(badge.classList).toContain('text-bg-primary');
    expect(badge.classList).not.toContain('bg-primary-subtle');
  });
});
