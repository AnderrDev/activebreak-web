import { TestBed } from '@angular/core/testing';
import { VideoPlayer } from './video-player';

describe('VideoPlayer', () => {
  function setup(src = 'https://storage.example.com/a.mp4?sig=1') {
    const fixture = TestBed.createComponent(VideoPlayer);
    fixture.componentRef.setInput('src', src);
    fixture.componentRef.setInput('mimeType', 'video/webm');
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const expired: number[] = [];
    fixture.componentInstance.expired.subscribe((t) => expired.push(t));
    const video = () => element.querySelector('video') as HTMLVideoElement;
    const source = () => element.querySelector('source') as HTMLSourceElement;
    return { fixture, element, expired, video, source };
  }

  it('wraps a native video in a 16:9 ratio box with the required attributes', () => {
    const { element, video } = setup();
    expect(element.querySelector('.ratio.ratio-16x9')).not.toBeNull();
    expect(video().controls).toBe(true);
    expect(video().getAttribute('preload')).toBe('metadata');
    expect(video().hasAttribute('playsinline')).toBe(true);
    expect(video().hasAttribute('autoplay')).toBe(false);
    expect(video().hasAttribute('crossorigin')).toBe(false);
    expect(video().getAttribute('aria-label')).toBe('Video de la pausa');
  });

  it('without controls it has none, and its context menu is blocked', () => {
    const { fixture, video } = setup();
    fixture.componentRef.setInput('controls', false);
    fixture.detectChanges();
    expect(video().controls).toBe(false);
    expect(video().hasAttribute('disablepictureinpicture')).toBe(true);
    const menu = new Event('contextmenu', { cancelable: true });
    video().dispatchEvent(menu);
    expect(menu.defaultPrevented).toBe(true);
  });

  it('with controls the context menu keeps working', () => {
    const { video } = setup();
    const menu = new Event('contextmenu', { cancelable: true });
    video().dispatchEvent(menu);
    expect(menu.defaultPrevented).toBe(false);
  });

  it('uses src and mimeType on the source', () => {
    const { source } = setup();
    expect(source().getAttribute('src')).toBe('https://storage.example.com/a.mp4?sig=1');
    expect(source().getAttribute('type')).toBe('video/webm');
  });

  it('emits expired when the media fails (video or source error)', () => {
    const { video, expired } = setup();
    video().dispatchEvent(new Event('error'));
    expect(expired).toEqual([0]);
  });

  it('emits expired only once per URL even if video and source both fail', () => {
    const { video, source, expired } = setup();
    source().dispatchEvent(new Event('error'));
    video().dispatchEvent(new Event('error'));
    expect(expired).toHaveLength(1);
  });

  it('reports the playback position and can fail again with a renewed URL', () => {
    const { fixture, video, expired } = setup();
    Object.defineProperty(video(), 'currentTime', { value: 12.5, writable: true });
    video().dispatchEvent(new Event('error'));
    expect(expired).toEqual([12.5]);

    fixture.componentRef.setInput('src', 'https://storage.example.com/a.mp4?sig=2');
    fixture.detectChanges();
    video().dispatchEvent(new Event('error'));
    expect(expired).toHaveLength(2);
  });

  it('re-creates the video element when src changes', () => {
    const { fixture, video } = setup();
    const first = video();
    fixture.componentRef.setInput('src', 'https://storage.example.com/a.mp4?sig=2');
    fixture.detectChanges();
    expect(video()).not.toBe(first);
  });

  it('jumps to startAt once the metadata is loaded', () => {
    const fixture = TestBed.createComponent(VideoPlayer);
    fixture.componentRef.setInput('src', 'x.mp4');
    fixture.componentRef.setInput('startAt', 30);
    fixture.detectChanges();
    const video = (fixture.nativeElement as HTMLElement).querySelector('video') as HTMLVideoElement;
    video.dispatchEvent(new Event('loadedmetadata'));
    expect(video.currentTime).toBe(30);
  });

  describe('playing input', () => {
    function playerWithMocks() {
      const fixture = TestBed.createComponent(VideoPlayer);
      fixture.componentRef.setInput('src', 'x.mp4');
      fixture.detectChanges();
      const element = fixture.nativeElement as HTMLElement;
      const video = element.querySelector('video') as HTMLVideoElement;
      const play = vi.fn(() => Promise.resolve());
      const pause = vi.fn();
      Object.assign(video, { play, pause });
      Object.defineProperty(video, 'paused', { value: false });
      return { fixture, element, video, play, pause };
    }

    it('plays when `playing` becomes true and pauses when it becomes false', async () => {
      const { fixture, play, pause } = playerWithMocks();
      fixture.componentRef.setInput('playing', true);
      fixture.detectChanges();
      expect(play).toHaveBeenCalledTimes(1);
      fixture.componentRef.setInput('playing', false);
      fixture.detectChanges();
      expect(pause).toHaveBeenCalled();
    });

    it('loops only when asked', () => {
      const { fixture, video } = playerWithMocks();
      expect(video.loop).toBe(false);
      fixture.componentRef.setInput('loop', true);
      fixture.detectChanges();
      expect(video.loop).toBe(true);
    });

    it('retries muted when the browser rejects play() and offers «Activar sonido»', async () => {
      const { fixture, element, video, play } = playerWithMocks();
      play.mockRejectedValueOnce(new DOMException('blocked', 'NotAllowedError'));
      fixture.componentRef.setInput('playing', true);
      fixture.detectChanges();
      await fixture.whenStable();
      await Promise.resolve();
      fixture.detectChanges();
      expect(play).toHaveBeenCalledTimes(2);
      expect(video.muted).toBe(true);
      const hint = element.querySelector('button');
      expect(hint?.textContent).toContain('Activar sonido');
      hint?.click();
      fixture.detectChanges();
      expect(video.muted).toBe(false);
      expect(element.querySelector('button')).toBeNull();
    });

    it('does not throw when the muted retry is also rejected', async () => {
      const { fixture, play } = playerWithMocks();
      play.mockRejectedValue(new DOMException('blocked', 'NotAllowedError'));
      fixture.componentRef.setInput('playing', true);
      fixture.detectChanges();
      await fixture.whenStable();
      await Promise.resolve();
      expect(play).toHaveBeenCalledTimes(2);
    });

    it('does not mute when play() is aborted by a pause', async () => {
      const { fixture, element, video, play } = playerWithMocks();
      play.mockRejectedValueOnce(new DOMException('aborted', 'AbortError'));
      fixture.componentRef.setInput('playing', true);
      fixture.detectChanges();
      await fixture.whenStable();
      await Promise.resolve();
      fixture.detectChanges();
      expect(play).toHaveBeenCalledTimes(1);
      expect(video.muted).toBe(false);
      expect(element.querySelector('button')).toBeNull();
    });
  });
});
