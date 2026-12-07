import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BottomSheet } from './bottom-sheet';

@Component({
  imports: [BottomSheet],
  template: `
    <button id="opener" type="button" (click)="open.set(true)">Abrir</button>
    <ab-bottom-sheet
      #sheet
      title="Nuevo recordatorio"
      [subtitle]="subtitle()"
      [size]="size()"
      [beforeClose]="guard()"
      [(open)]="open"
    >
      <input id="first" />
      <div sheetFooter>
        <button id="save" type="button">Guardar</button>
        <button id="cancel" type="button" (click)="sheet.requestClose()">Cancelar</button>
      </div>
    </ab-bottom-sheet>
  `,
})
class Host {
  readonly open = signal(false);
  readonly subtitle = signal<string | undefined>(undefined);
  readonly size = signal<'md' | 'lg' | 'xl'>('md');
  readonly guard = signal<(() => boolean | Promise<boolean>) | undefined>(undefined);
}

function stubPhone(phone: boolean): void {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: () => ({ matches: phone }),
  });
}

describe('BottomSheet', () => {
  async function setup() {
    const fixture = TestBed.createComponent(Host);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const show = async () => {
      (root.querySelector('#opener') as HTMLButtonElement).focus();
      fixture.componentInstance.open.set(true);
      await fixture.whenStable();
    };
    const key = async (target: Element, init: KeyboardEventInit) => {
      target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, ...init }));
      await fixture.whenStable();
    };
    return { fixture, root, show, key };
  }

  afterEach(() => {
    document.body.replaceChildren();
    document.body.classList.remove('ab-sheet-open');
    Reflect.deleteProperty(window, 'matchMedia');
  });

  it('renders nothing while closed', async () => {
    const { root } = await setup();
    expect(root.querySelector('[role="dialog"]')).toBeNull();
  });

  it('opens as a labelled modal dialog with title, close button, body and footer', async () => {
    const { root, show } = await setup();
    await show();
    const dialog = root.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(root.querySelector('#' + dialog.getAttribute('aria-labelledby'))?.textContent).toBe(
      'Nuevo recordatorio',
    );
    expect(root.querySelector('.ab-sheet-handle')).not.toBeNull();
    expect(root.querySelector('.ab-sheet-body #first')).not.toBeNull();
    expect(root.querySelector('.ab-sheet-footer #save')).not.toBeNull();
    expect(root.querySelector('button[aria-label="Cerrar"]')).not.toBeNull();
    expect(document.body.classList).toContain('ab-sheet-open');
  });

  it('moves focus inside and restores it to the opener on close', async () => {
    const { fixture, root, show } = await setup();
    await show();
    expect(root.querySelector('[role="dialog"]')?.contains(document.activeElement)).toBe(true);
    (root.querySelector('button[aria-label="Cerrar"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(fixture.componentInstance.open()).toBe(false);
    expect(root.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(root.querySelector('#opener'));
    expect(document.body.classList).not.toContain('ab-sheet-open');
  });

  it('closes with Esc', async () => {
    const { fixture, root, show, key } = await setup();
    await show();
    await key(root.querySelector('[role="dialog"]') as Element, { key: 'Escape' });
    expect(fixture.componentInstance.open()).toBe(false);
  });

  it('closes when the backdrop is tapped on a phone', async () => {
    stubPhone(true);
    const { fixture, root, show } = await setup();
    await show();
    (root.querySelector('.ab-sheet-backdrop') as HTMLElement).click();
    await fixture.whenStable();
    expect(fixture.componentInstance.open()).toBe(false);
  });

  it('keeps the dialog open when the backdrop is clicked on desktop', async () => {
    stubPhone(false);
    const { fixture, root, show } = await setup();
    await show();
    (root.querySelector('.ab-sheet-backdrop') as HTMLElement).click();
    await fixture.whenStable();
    expect(fixture.componentInstance.open()).toBe(true);
    expect(root.querySelector('[role="dialog"]')).not.toBeNull();
    // Esc and the close button still work.
    (root.querySelector('button[aria-label="Cerrar"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(fixture.componentInstance.open()).toBe(false);
  });

  it('renders the subtitle and describes the dialog with it', async () => {
    const { fixture, root, show } = await setup();
    fixture.componentInstance.subtitle.set('Cuello · 5 min');
    await show();
    const dialog = root.querySelector('[role="dialog"]') as HTMLElement;
    const subtitle = root.querySelector('.ab-sheet-subtitle') as HTMLElement;
    expect(subtitle.textContent).toBe('Cuello · 5 min');
    expect(dialog.getAttribute('aria-describedby')).toBe(subtitle.id);
  });

  it('has no subtitle and no description by default', async () => {
    const { root, show } = await setup();
    await show();
    expect(root.querySelector('.ab-sheet-subtitle')).toBeNull();
    expect(root.querySelector('[role="dialog"]')?.hasAttribute('aria-describedby')).toBe(false);
  });

  it('defaults to the md size and exposes lg and xl', async () => {
    const { fixture, root, show } = await setup();
    await show();
    const dialog = root.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog.dataset['size']).toBe('md');
    fixture.componentInstance.size.set('xl');
    await fixture.whenStable();
    expect(dialog.dataset['size']).toBe('xl');
  });

  it('asks beforeClose and stays open while it answers false', async () => {
    const { fixture, root, show, key } = await setup();
    const guard = vi.fn(() => false);
    fixture.componentInstance.guard.set(guard);
    await show();
    (root.querySelector('button[aria-label="Cerrar"]') as HTMLButtonElement).click();
    await key(root.querySelector('[role="dialog"]') as Element, { key: 'Escape' });
    (root.querySelector('#cancel') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(guard).toHaveBeenCalledTimes(3);
    expect(fixture.componentInstance.open()).toBe(true);
  });

  it('closes once an asynchronous beforeClose resolves true, asking only once at a time', async () => {
    const { fixture, root, show } = await setup();
    let answer!: (value: boolean) => void;
    const guard = vi.fn(() => new Promise<boolean>((resolve) => (answer = resolve)));
    fixture.componentInstance.guard.set(guard);
    await show();
    const cancel = root.querySelector('#cancel') as HTMLButtonElement;
    cancel.click();
    cancel.click();
    expect(guard).toHaveBeenCalledTimes(1);
    answer(true);
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    expect(fixture.componentInstance.open()).toBe(false);
  });

  it('keeps Tab inside the sheet', async () => {
    const { root, show, key } = await setup();
    await show();
    const dialog = root.querySelector('[role="dialog"]') as HTMLElement;
    const save = root.querySelector('#cancel') as HTMLButtonElement;
    const close = root.querySelector('button[aria-label="Cerrar"]') as HTMLButtonElement;
    save.focus();
    await key(dialog, { key: 'Tab' });
    expect(document.activeElement).toBe(close);
    await key(dialog, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(save);
  });
});
