import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ApiError, BreakVideo, VALIDATION } from '@shared/models';
import { ApiAlert, FileDrop, Progress, VideoPlayer } from '@shared/ui';
import { formatBytes } from '@shared/utils/format-bytes';

/**
 * Video zone of the break dialog: drop zone, progress bar, errors, a preview of the current video
 * and «Retirar video». Presentational: the page forwards the events to the store.
 */
@Component({
  selector: 'ab-break-video-panel',
  imports: [ApiAlert, FileDrop, Progress, VideoPlayer],
  templateUrl: './break-video-panel.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BreakVideoPanel {
  /** False while the break is new: the video needs the id of a saved break. */
  readonly saved = input(false);
  readonly hasVideo = input(false);
  readonly uploading = input(false);
  /** 0-100. */
  readonly progress = input(0);
  /** File being sent, or the one that failed. */
  readonly file = input<File | null>(null);
  readonly error = input<ApiError | null>(null);
  /** Set when the API answered 503: the zone is disabled and the notice is shown. */
  readonly storageError = input<ApiError | null>(null);
  readonly preview = input<BreakVideo | null>(null);
  readonly previewStartAt = input(0);
  /** Disables «Retirar video» while a video request is running. */
  readonly busy = input(false);

  readonly fileSelected = output<File>();
  readonly fileRejected = output<string>();
  readonly cancelled = output();
  readonly retried = output();
  /** «Retirar video» was clicked (the page confirms and calls the store). */
  readonly retire = output();
  /** The signed URL of the preview expired; carries the second to resume at. */
  readonly previewExpired = output<number>();

  protected readonly accept = VALIDATION.breakVideo.accept;
  protected readonly maxBytes = VALIDATION.breakVideo.maxBytes;
  protected readonly disabled = computed(
    () => !this.saved() || this.uploading() || this.storageError() !== null,
  );
  protected readonly fileLabel = computed(() => {
    const file = this.file();
    return file ? `${file.name} · ${formatBytes(file.size)}` : '';
  });
  protected readonly canRetry = computed(
    () => this.file() !== null && this.error() !== null && !this.uploading(),
  );
  protected readonly hint = computed(() =>
    this.hasVideo()
      ? 'MP4 o WebM · máximo 50 MB · reemplaza el video actual'
      : 'MP4 o WebM · máximo 50 MB',
  );
}
