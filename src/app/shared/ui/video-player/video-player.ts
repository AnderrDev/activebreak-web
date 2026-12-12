import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { VideoMimeType } from '../../models';

/**
 * Responsive 16:9 player for the signed video URL. `expired` fires when the media fails to load
 * (the URL lasts 1 h): the parent asks the API for a new one and passes it back in `src`, with
 * `startAt` (the second emitted by `expired`) to continue where the user was.
 * No `autoplay` attribute and no `crossorigin`: the signature travels in the URL itself.
 * The parent drives playback with `playing` (e.g. synced with a timer). If the browser rejects
 * `play()` with sound, it retries muted and offers an «Activar sonido» button; it never throws.
 * With `controls` false the video has no native controls at all (only «Activar sonido»).
 */
@Component({
  selector: 'ab-video-player',
  template: `
    <div class="ratio ratio-16x9 bg-dark rounded overflow-hidden">
      @for (source of sources(); track source) {
        <video
          #media
          [controls]="controls()"
          [attr.disablepictureinpicture]="controls() ? null : ''"
          (contextmenu)="blockMenu($event)"
          [loop]="loop()"
          preload="metadata"
          playsinline
          [attr.aria-label]="label()"
          (error)="fail($event)"
          (loadedmetadata)="resume($event)"
        >
          <source [src]="source" [type]="mimeType()" (error)="fail($event)" />
        </video>
      }
    </div>
    @if (soundBlocked()) {
      <button type="button" class="btn btn-sm btn-outline-secondary mt-2" (click)="enableSound()">
        Activar sonido
      </button>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VideoPlayer {
  readonly src = input.required<string>();
  readonly mimeType = input<VideoMimeType>('video/mp4');
  /** Accessible name of the video. */
  readonly label = input('Video de la pausa');
  /** Second to jump to once the metadata is loaded (resume after a refresh). */
  readonly startAt = input(0);
  /** Plays while true and pauses while false (the user can still use the native controls). */
  readonly playing = input(false);
  /** Restarts the video when it ends. */
  readonly loop = input(false);
  /**
   * Native controls. Off for guided sessions: the user cannot pause or seek, and the context
   * menu (which could turn the controls back on) is disabled.
   */
  readonly controls = input(true);
  /** Emits the current time (seconds) when the media fails, so the parent can renew the URL. */
  readonly expired = output<number>();

  // Re-creating the element on a new `src` makes the browser load it from scratch.
  protected readonly sources = computed(() => [this.src()]);
  #reportedFor: string | null = null;
  private readonly media = viewChild<ElementRef<HTMLVideoElement>>('media');
  /** True when the browser only allowed muted playback. */
  protected readonly soundBlocked = signal(false);

  constructor() {
    effect(() => {
      const element = this.media()?.nativeElement;
      if (!element) return;
      if (this.playing()) this.#play(element);
      else if (!element.paused) element.pause();
    });
  }

  protected enableSound(): void {
    const element = this.media()?.nativeElement;
    if (element) element.muted = false;
    this.soundBlocked.set(false);
  }

  #play(element: HTMLVideoElement): void {
    // `play()` returns undefined in environments without media support.
    const attempt = element.play() as Promise<void> | undefined;
    attempt?.catch((error: unknown) => {
      // Only an autoplay block justifies muting; an AbortError (paused right after play) does not.
      const blocked = error instanceof DOMException && error.name === 'NotAllowedError';
      if (!blocked || element.muted) return;
      element.muted = true;
      this.soundBlocked.set(true);
      (element.play() as Promise<void> | undefined)?.catch(() => undefined);
    });
  }

  protected blockMenu(event: Event): void {
    if (!this.controls()) event.preventDefault();
  }

  protected fail(event: Event): void {
    const target = event.target as HTMLElement;
    const video = (
      target instanceof HTMLVideoElement ? target : target.parentElement
    ) as HTMLVideoElement;
    // The <source> and the <video> can both report the same failure: emit once per URL.
    if (this.#reportedFor === this.src()) return;
    this.#reportedFor = this.src();
    this.expired.emit(video?.currentTime ?? 0);
  }

  protected resume(event: Event): void {
    const start = this.startAt();
    if (start > 0) (event.target as HTMLVideoElement).currentTime = start;
    // A renewed URL re-creates the element: keep playing from where it was.
    if (this.playing()) this.#play(event.target as HTMLVideoElement);
  }
}
