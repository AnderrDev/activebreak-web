import { TestBed } from '@angular/core/testing';
import { ApiError } from '@shared/models';
import { BreakVideoPanel } from './break-video-panel';

function setup(inputs: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(BreakVideoPanel);
  fixture.componentRef.setInput('saved', true);
  for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  const fileInput = () => element.querySelector<HTMLInputElement>('input[type="file"]');
  return { fixture, element, fileInput };
}

const storage: ApiError = {
  status: 503,
  message: 'El almacenamiento de videos no está configurado en el servidor',
  errors: [],
};

describe('BreakVideoPanel', () => {
  it('accepts MP4 and WebM only and enables the zone for a saved break', () => {
    const { fileInput } = setup();
    expect(fileInput()?.accept).toBe('video/mp4,video/webm');
    expect(fileInput()?.disabled).toBe(false);
  });

  it('offers «Retirar video» only for a saved break with video and disables it while busy', () => {
    const none = setup({ hasVideo: false });
    expect(none.element.textContent).not.toContain('Retirar video');
    const unsaved = setup({ saved: false, hasVideo: true });
    expect(unsaved.element.textContent).not.toContain('Retirar video');

    const { fixture, element } = setup({ hasVideo: true });
    const retired: unknown[] = [];
    fixture.componentInstance.retire.subscribe(() => retired.push(true));
    const button = Array.from(element.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Retirar video'),
    ) as HTMLButtonElement;
    button.click();
    expect(retired).toHaveLength(1);
    fixture.componentRef.setInput('busy', true);
    fixture.detectChanges();
    expect(button.disabled).toBe(true);
  });

  it('is disabled for a new break and explains why', () => {
    const { fileInput, element } = setup({ saved: false });
    expect(fileInput()?.disabled).toBe(true);
    expect(element.textContent).toContain('Guarda la pausa primero');
  });

  it('is disabled with the notice when the storage is not configured (503)', () => {
    const { fileInput, element } = setup({ storageError: storage });
    expect(fileInput()?.disabled).toBe(true);
    expect(element.textContent).toContain(storage.message);
  });

  it('shows the progress bar and a cancel button while uploading', () => {
    const { fixture, element } = setup({
      uploading: true,
      progress: 70,
      file: new File(['x'], 'muñecas.mp4', { type: 'video/mp4' }),
    });
    const bar = element.querySelector('[role="progressbar"]');
    expect(bar?.getAttribute('aria-valuenow')).toBe('70');
    expect(element.textContent).toContain('muñecas.mp4');
    expect(element.textContent).toContain('70 %');
    const cancelled: unknown[] = [];
    fixture.componentInstance.cancelled.subscribe(() => cancelled.push(true));
    Array.from(element.querySelectorAll('button'))
      .find((b) => b.textContent?.includes('Cancelar subida'))
      ?.click();
    expect(cancelled).toHaveLength(1);
  });

  it('shows the error with a retry button when a file failed', () => {
    const { fixture, element } = setup({
      file: new File(['x'], 'a.mp4', { type: 'video/mp4' }),
      error: { status: 500, message: 'Error interno del servidor', errors: [] },
    });
    expect(element.textContent).toContain('Error interno del servidor');
    const retried: unknown[] = [];
    fixture.componentInstance.retried.subscribe(() => retried.push(true));
    Array.from(element.querySelectorAll('button'))
      .find((b) => b.textContent?.includes('Reintentar'))
      ?.click();
    expect(retried).toHaveLength(1);
  });

  it('shows a rejection message but no retry when there is no file', () => {
    const { element } = setup({
      error: { status: 400, message: 'Formato no permitido', errors: [] },
    });
    expect(element.textContent).toContain('Formato no permitido');
    expect(element.textContent).not.toContain('Reintentar');
  });

  it('renders the preview player when there is a video', () => {
    const { element } = setup({
      preview: {
        id: 1,
        breakId: 1,
        mimeType: 'video/mp4',
        sizeBytes: 10,
        active: true,
        uploadedAt: '',
        url: 'https://storage.example.com/v.mp4',
        expiresAt: '',
      },
    });
    expect(element.querySelector('video')).not.toBeNull();
  });
});
