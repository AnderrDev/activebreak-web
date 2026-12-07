import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PwaUpdateService } from './pwa-update.service';
import { UpdateNotice } from './update-notice';

describe('UpdateNotice', () => {
  function setup() {
    const updateAvailable = signal(false);
    const update = vi.fn().mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      providers: [{ provide: PwaUpdateService, useValue: { updateAvailable, update } }],
    });
    const fixture = TestBed.createComponent(UpdateNotice);
    fixture.detectChanges();
    return { fixture, root: fixture.nativeElement as HTMLElement, updateAvailable, update };
  }

  it('shows nothing while there is no new version', () => {
    expect(setup().root.querySelector('[role="status"]')).toBeNull();
  });

  it('shows «Hay una nueva versión» and updates on «Actualizar»', () => {
    const { fixture, root, updateAvailable, update } = setup();
    updateAvailable.set(true);
    fixture.detectChanges();
    expect(root.querySelector('[role="status"]')?.textContent).toContain('Hay una nueva versión');
    const button = Array.from(root.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Actualizar',
    );
    button?.click();
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('can be closed until the page is reloaded', () => {
    const { fixture, root, updateAvailable } = setup();
    updateAvailable.set(true);
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('button[aria-label="Cerrar aviso"]')?.click();
    fixture.detectChanges();
    expect(root.querySelector('[role="status"]')).toBeNull();
  });
});
