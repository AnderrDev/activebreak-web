import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NgbConfig, NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { ConfirmDialog, ConfirmOptions, NgbConfirmDialog } from './confirm-dialog';

describe('NgbConfirmDialog', () => {
  let dialog: ConfirmDialog;
  let modal: NgbModal;

  const options: ConfirmOptions = {
    title: '¿Retirar esta pausa?',
    body: 'Dejará de verse en el catálogo.',
    confirmLabel: 'Retirar',
    danger: true,
  };

  /** Opens the dialog and renders it (zoneless: the app must tick by hand). */
  async function open(config = options): Promise<{ result: Promise<boolean> }> {
    const result = dialog.confirm(config);
    // The modal code is lazy loaded: wait until its window is in the DOM.
    await vi.waitFor(() => {
      TestBed.inject(ApplicationRef).tick();
      expect(document.querySelector('ngb-modal-window')).not.toBeNull();
    });
    return { result };
  }

  function button(label: string): HTMLButtonElement | undefined {
    return Array.from(document.querySelectorAll<HTMLButtonElement>('ngb-modal-window button')).find(
      (b) => b.textContent?.trim() === label,
    );
  }

  beforeEach(() => {
    const config = new NgbConfig();
    config.animation = false;
    TestBed.configureTestingModule({
      providers: [
        { provide: NgbConfig, useValue: config },
        { provide: ConfirmDialog, useClass: NgbConfirmDialog },
      ],
    });
    dialog = TestBed.inject(ConfirmDialog);
    modal = TestBed.inject(NgbModal);
  });

  afterEach(() => {
    modal.dismissAll();
    TestBed.inject(ApplicationRef).tick();
  });

  it('renders title, body and labels in the modal', async () => {
    const { result } = await open();
    const text = document.querySelector('ngb-modal-window')?.textContent ?? '';
    expect(text).toContain('¿Retirar esta pausa?');
    expect(text).toContain('Dejará de verse en el catálogo.');
    expect(button('Cancelar')).toBeDefined();
    expect(button('Retirar')?.className).toContain('btn-danger');
    modal.dismissAll();
    expect(await result).toBe(false);
  });

  it('uses a primary confirm button when it is not dangerous', async () => {
    const { result } = await open({ ...options, danger: false });
    expect(button('Retirar')?.className).toContain('btn-primary');
    modal.dismissAll();
    await result;
  });

  it('focuses the cancel button when asked to', async () => {
    const { result } = await open({ ...options, focusCancel: true });
    await vi.waitFor(() => expect(document.activeElement).toBe(button('Cancelar')));
    modal.dismissAll();
    await result;
  });

  it('resolves true when the user confirms', async () => {
    const { result } = await open();
    button('Retirar')?.click();
    expect(await result).toBe(true);
  });

  it('resolves false on cancel', async () => {
    const { result } = await open({ ...options, cancelLabel: 'No' });
    button('No')?.click();
    expect(await result).toBe(false);
  });

  it('resolves false when the modal is dismissed', async () => {
    const { result } = await open();
    modal.dismissAll();
    expect(await result).toBe(false);
  });
});
