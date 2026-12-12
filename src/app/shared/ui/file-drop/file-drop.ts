import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { parseAccept, validateFile } from '../../forms/file-rules';
import { VALIDATION } from '../../models';
import { formatBytes } from '../../utils/format-bytes';
import { uniqueId } from '../../utils/unique-id';

/**
 * Drop zone / file picker for the break video. It checks type and size in the browser:
 * `fileSelected` emits the valid `File`, `fileRejected` emits the Spanish error message.
 */
@Component({
  selector: 'ab-file-drop',
  templateUrl: './file-drop.html',
  styleUrl: './file-drop.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FileDrop {
  readonly accept = input<string>(VALIDATION.breakVideo.accept);
  readonly maxBytes = input<number>(VALIDATION.breakVideo.maxBytes);
  readonly disabled = input(false);
  readonly title = input('Arrastra el video o haz clic para elegirlo');
  /** Defaults to «MP4 o WebM · máximo 50 MB». */
  readonly hint = input<string>();

  readonly fileSelected = output<File>();
  /** Not named `invalid`: that is a native DOM event. Emits the Spanish error message. */
  readonly fileRejected = output<string>();

  protected readonly inputId = uniqueId('ab-file');
  protected readonly dragging = signal(false);
  protected readonly hintText = computed(
    () => this.hint() ?? `${this.#typeNames()} · máximo ${formatBytes(this.maxBytes())}`,
  );

  readonly #typeNames = computed(() =>
    parseAccept(this.accept())
      .map((type) => (type === 'video/mp4' ? 'MP4' : type === 'video/webm' ? 'WebM' : type))
      .join(' o '),
  );

  protected onChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.handle(input.files?.[0]);
    // Lets the user pick the same file again after fixing it.
    input.value = '';
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    if (!this.disabled()) this.dragging.set(true);
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    if (!this.disabled()) this.handle(event.dataTransfer?.files?.[0]);
  }

  private handle(file: File | undefined): void {
    if (!file) return;
    const allowed = parseAccept(this.accept());
    const message = validateFile(file, allowed.length > 0 ? allowed : [file.type], this.maxBytes());
    if (message) {
      this.fileRejected.emit(message);
    } else {
      this.fileSelected.emit(file);
    }
  }
}
