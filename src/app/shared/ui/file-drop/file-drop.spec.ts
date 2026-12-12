import { TestBed } from '@angular/core/testing';
import { FileDrop } from './file-drop';

const MB = 1024 * 1024;

function fileOf(type: string, size: number, name = 'video'): File {
  const file = new File(['x'], name, { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

describe('FileDrop', () => {
  function setup(inputs: Record<string, unknown> = {}) {
    const fixture = TestBed.createComponent(FileDrop);
    for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const selected: File[] = [];
    const invalid: string[] = [];
    fixture.componentInstance.fileSelected.subscribe((f) => selected.push(f));
    fixture.componentInstance.fileRejected.subscribe((m) => invalid.push(m));
    const input = element.querySelector('input[type=file]') as HTMLInputElement;
    const choose = (file: File) => {
      Object.defineProperty(input, 'files', { value: [file], configurable: true });
      input.dispatchEvent(new Event('change'));
    };
    const zone = element.querySelector('.ab-file-drop') as HTMLElement;
    const drop = (file: File) => {
      const event = new Event('drop', { cancelable: true }) as Event & { dataTransfer: unknown };
      event.dataTransfer = { files: [file] };
      zone.dispatchEvent(event);
    };
    return { fixture, element, input, zone, selected, invalid, choose, drop };
  }

  it('shows the title, the default hint and accepts MP4/WebM', () => {
    const { element, input } = setup();
    expect(element.textContent).toContain('Arrastra el video o haz clic para elegirlo');
    expect(element.textContent).toContain('MP4 o WebM · máximo 50 MB');
    expect(input.accept).toBe('video/mp4,video/webm');
    expect(element.querySelector('label')?.getAttribute('for')).toBe(input.id);
  });

  it('emits fileSelected for a valid file', () => {
    const { selected, invalid, choose } = setup();
    const file = fileOf('video/mp4', 12 * MB);
    choose(file);
    expect(selected).toEqual([file]);
    expect(invalid).toEqual([]);
  });

  it('emits fileRejected for a wrong type', () => {
    const { selected, invalid, choose } = setup();
    choose(fileOf('video/quicktime', MB));
    expect(selected).toEqual([]);
    expect(invalid).toEqual(['Formato no permitido: el archivo debe ser MP4 o WebM.']);
  });

  it('emits fileRejected for a file over the limit', () => {
    const { invalid, choose } = setup();
    choose(fileOf('video/webm', 51 * MB));
    expect(invalid).toEqual(['El archivo debe pesar como máximo 50 MB.']);
  });

  it('honours custom accept and maxBytes', () => {
    const { selected, invalid, choose, element } = setup({ accept: 'video/mp4', maxBytes: 2 * MB });
    expect(element.textContent).toContain('MP4 · máximo 2 MB');
    choose(fileOf('video/webm', MB));
    choose(fileOf('video/mp4', 3 * MB));
    choose(fileOf('video/mp4', MB));
    expect(invalid).toHaveLength(2);
    expect(selected).toHaveLength(1);
  });

  it('accepts files dropped on the zone and prevents the browser default', () => {
    const { selected, zone, drop } = setup();
    const file = fileOf('video/webm', MB);
    drop(file);
    expect(selected).toEqual([file]);
    const event = new Event('dragover', { cancelable: true });
    zone.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it('highlights the zone while dragging and clears on leave', () => {
    const { fixture, zone } = setup();
    zone.dispatchEvent(new Event('dragover', { cancelable: true }));
    fixture.detectChanges();
    expect(zone.classList).toContain('is-dragging');
    zone.dispatchEvent(new Event('dragleave'));
    fixture.detectChanges();
    expect(zone.classList).not.toContain('is-dragging');
  });

  it('ignores drops and disables the input when disabled', () => {
    const { selected, input, zone, drop } = setup({ disabled: true });
    expect(input.disabled).toBe(true);
    drop(fileOf('video/mp4', MB));
    expect(selected).toEqual([]);
    expect(zone.classList).toContain('is-disabled');
  });
});
