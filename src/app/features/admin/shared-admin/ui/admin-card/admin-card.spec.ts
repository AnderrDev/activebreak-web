import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NgbConfig } from '@ng-bootstrap/ng-bootstrap/config';
import { RowMenuAction } from '@shared/ui';
import { AdminCard } from './admin-card';

const edit = vi.fn();
const remove = vi.fn();

@Component({
  imports: [AdminCard],
  template: `
    <div role="list">
      <ab-admin-card
        title="Ana Torres"
        avatar="Ana Torres"
        [actions]="actions"
        menuLabel="Más acciones de Ana Torres"
      >
        <p>ana@empresa.com</p>
      </ab-admin-card>
      <ab-admin-card title="Roles" />
    </div>
  `,
})
class Host {
  readonly actions: RowMenuAction[] = [
    { label: 'Editar', handler: edit },
    { label: 'Eliminar', danger: true, handler: remove },
  ];
}

describe('AdminCard', () => {
  function setup() {
    const config = new NgbConfig();
    config.animation = false;
    TestBed.configureTestingModule({ providers: [{ provide: NgbConfig, useValue: config }] });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    edit.mockClear();
    remove.mockClear();
  });

  it('shows the initials, the title and the projected lines', () => {
    const root = setup();
    const [first] = Array.from(root.querySelectorAll('ab-admin-card'));
    expect(first.getAttribute('role')).toBe('listitem');
    expect(first.querySelector('.ab-admin-card-avatar')?.textContent).toBe('AT');
    expect(first.textContent).toContain('Ana Torres');
    expect(first.textContent).toContain('ana@empresa.com');
  });

  it('has no avatar and no menu when it has neither name nor actions', () => {
    const root = setup();
    const second = root.querySelectorAll('ab-admin-card')[1];
    expect(second.querySelector('.ab-admin-card-avatar')).toBeNull();
    expect(second.querySelector('ab-row-menu')).toBeNull();
  });

  it('runs the handler of the chosen menu action', () => {
    const root = setup();
    root
      .querySelector<HTMLButtonElement>('button[aria-label="Más acciones de Ana Torres"]')
      ?.click();
    const items = Array.from(document.querySelectorAll<HTMLElement>('.dropdown-item'));
    expect(items.map((item) => item.textContent?.trim())).toEqual(['Editar', 'Eliminar']);
    items[1].click();
    expect(remove).toHaveBeenCalledTimes(1);
    expect(edit).not.toHaveBeenCalled();
  });
});
