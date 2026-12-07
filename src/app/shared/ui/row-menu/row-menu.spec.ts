import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NgbConfig } from '@ng-bootstrap/ng-bootstrap/config';
import { RowMenu, RowMenuAction } from './row-menu';

const edit = vi.fn();
const remove = vi.fn();
const emitted: RowMenuAction[] = [];

@Component({
  imports: [RowMenu],
  template: `<ab-row-menu [actions]="actions" (action)="emitted.push($event)" />`,
})
class Host {
  readonly emitted = emitted;
  readonly actions: RowMenuAction[] = [
    { label: 'Editar', handler: edit },
    { label: 'Eliminar', danger: true, handler: remove },
  ];
}

describe('RowMenu', () => {
  function setup() {
    const config = new NgbConfig();
    config.animation = false;
    TestBed.configureTestingModule({ providers: [{ provide: NgbConfig, useValue: config }] });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const button = (fixture.nativeElement as HTMLElement).querySelector(
      'button',
    ) as HTMLButtonElement;
    return { fixture, button };
  }

  beforeEach(() => {
    edit.mockClear();
    remove.mockClear();
    emitted.length = 0;
  });

  it('has the accessible name «Más acciones» and starts closed', () => {
    const { button } = setup();
    expect(button.getAttribute('aria-label')).toBe('Más acciones');
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  it('opens a right-aligned menu with the actions, the danger one in red', () => {
    const { fixture, button } = setup();
    button.click();
    fixture.detectChanges();
    const menu = document.body.querySelector('.dropdown-menu') as HTMLElement;
    expect(menu.classList).toContain('dropdown-menu-end');
    const items = Array.from(menu.querySelectorAll<HTMLButtonElement>('.dropdown-item'));
    expect(items.map((i) => i.textContent?.trim())).toEqual(['Editar', 'Eliminar']);
    expect(items[1].classList).toContain('text-danger');
    expect(items[0].classList).not.toContain('text-danger');
  });

  it('runs the handler and emits the chosen action', () => {
    const { fixture, button } = setup();
    button.click();
    fixture.detectChanges();
    const items = document.body.querySelectorAll<HTMLButtonElement>('.dropdown-item');
    items[1].click();
    expect(remove).toHaveBeenCalledOnce();
    expect(edit).not.toHaveBeenCalled();
    expect(emitted.map((a) => a.label)).toEqual(['Eliminar']);
  });

  it('closes the menu before running the action, so it never stays over a sheet', () => {
    const { fixture, button } = setup();
    let expandedWhenRun: string | null = null;
    edit.mockImplementation(() => (expandedWhenRun = button.getAttribute('aria-expanded')));
    button.click();
    fixture.detectChanges();
    document.body.querySelectorAll<HTMLButtonElement>('.dropdown-item')[0].click();
    fixture.detectChanges();
    expect(edit).toHaveBeenCalledOnce();
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(document.body.querySelector('.dropdown-menu.show')).toBeNull();
    expect(expandedWhenRun).not.toBeNull();
  });
});
