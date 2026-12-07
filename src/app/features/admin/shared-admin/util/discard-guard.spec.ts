import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ConfirmDialog } from '@core/feedback/confirm-dialog';
import { injectDiscardGuard } from './discard-guard';

describe('injectDiscardGuard', () => {
  function setup(answer: boolean) {
    const confirm = vi.fn(() => Promise.resolve(answer));
    let dirty = false;
    @Component({ template: '' })
    class Host {
      readonly guard = injectDiscardGuard(() => dirty);
    }
    TestBed.configureTestingModule({
      providers: [{ provide: ConfirmDialog, useValue: { confirm } }],
    });
    const host = TestBed.createComponent(Host).componentInstance;
    return { host, confirm, setDirty: (value: boolean) => (dirty = value) };
  }

  it('lets a pristine form close without asking', () => {
    const { host, confirm } = setup(true);
    expect(host.guard()).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('asks «¿Descartar los cambios?» when the form is dirty and follows the answer', async () => {
    const discard = setup(true);
    discard.setDirty(true);
    expect(await discard.host.guard()).toBe(true);
    expect(discard.confirm).toHaveBeenCalledWith(
      expect.objectContaining({ title: '¿Descartar los cambios?', confirmLabel: 'Descartar' }),
    );
  });

  it('keeps the dialog open when the user keeps editing', async () => {
    const keep = setup(false);
    keep.setDirty(true);
    expect(await keep.host.guard()).toBe(false);
  });
});
