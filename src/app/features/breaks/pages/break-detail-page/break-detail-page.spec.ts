import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Fullscreen } from '@core/layout/fullscreen/fullscreen.service';
import { CatalogStore } from '@shared/data-access/catalog.store';
import { ActiveBreak } from '@shared/models';
import { BreakDetailStore } from '../../data-access/break-detail.store';
import BreakDetailPage, { howToSteps } from './break-detail-page';

const item: ActiveBreak = {
  id: 7,
  name: 'Estiramiento cervical',
  description: 'Inclina la cabeza',
  durationMinutes: 5,
  intensity: 'low',
  categoryId: 1,
  active: true,
  hasVideo: true,
};

function setup(notFound = false, hasVideo = true) {
  const store = {
    load: vi.fn(() => Promise.resolve()),
    activeBreak: signal(notFound ? null : { ...item, hasVideo }),
    status: signal(notFound ? 'error' : 'success'),
    error: signal(null),
    notFound: signal(notFound),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: BreakDetailStore, useValue: store },
      {
        provide: CatalogStore,
        useValue: { load: () => Promise.resolve(), categoryName: () => 'Cuello' },
      },
    ],
  });
  const fixture = TestBed.createComponent(BreakDetailPage);
  fixture.componentRef.setInput('id', '7');
  fixture.detectChanges();
  return { fixture, store, root: fixture.nativeElement as HTMLElement };
}

describe('BreakDetailPage', () => {
  it('loads the break by the route id and shows its data and the start button', () => {
    const { store, root } = setup();
    expect(store.load).toHaveBeenCalledWith(7);
    expect(root.querySelector('h1')?.textContent).toContain('Estiramiento cervical');
    expect(root.textContent).toContain('Inclina la cabeza');
    const start = [...root.querySelectorAll('a')].find((a) =>
      a.textContent?.includes('Empezar pausa'),
    );
    expect(start?.getAttribute('href')).toBe('/pausas/7/en-curso');
    expect(root.textContent).not.toContain('Iniciar pausa');
  });

  it('asks for fullscreen from the «Empezar pausa» click (the user gesture)', () => {
    const { root } = setup();
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const enter = vi.spyOn(TestBed.inject(Fullscreen), 'enter').mockResolvedValue();
    const start = [...root.querySelectorAll('a')].find((a) =>
      a.textContent?.includes('Empezar pausa'),
    );
    start?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(enter).toHaveBeenCalledTimes(1);
  });

  it('does not show a video player and says the video plays with the timer', () => {
    const { root } = setup();
    expect(root.querySelector('video, ab-video-player')).toBeNull();
    expect(root.textContent).toContain(
      'Al iniciar, el video guía se reproduce junto al cronómetro de 5 min.',
    );
    expect(root.textContent).not.toContain('Mira el video');
  });

  it('tells the user to follow the text instructions when the break has no video', () => {
    const { root } = setup(false, false);
    expect(root.textContent).toContain(
      'Esta pausa no tiene video: sigue las instrucciones en texto mientras corre el cronómetro de 5 min.',
    );
    expect(root.querySelector('.alert')).toBeNull();
  });

  it('has a sticky «Empezar pausa · N min» bar for phones that starts the break', () => {
    const { root } = setup();
    const bar = root.querySelector('ab-sticky-action-bar');
    expect(bar?.classList).toContain('d-sm-none');
    const start = bar?.querySelector('a');
    expect(start?.textContent?.trim()).toBe('Empezar pausa · 5 min');
    expect(start?.getAttribute('href')).toBe('/pausas/7/en-curso');
  });

  it('shows the highlighted «Cómo hacerla» block on phones only when there is no video', () => {
    const noVideo = setup(false, false);
    const block = noVideo.root.querySelector('[data-testid="howto"]');
    expect(block?.classList).toContain('d-sm-none');
    expect(block?.textContent).toContain('Cómo hacerla');
    expect(block?.textContent).toContain('5 min');
    TestBed.resetTestingModule();
    const withVideo = setup(false, true);
    expect(withVideo.root.querySelector('[data-testid="howto"]')).toBeNull();
  });

  it('splits the description into numbered steps by line or by sentence', () => {
    expect(howToSteps('Estira el brazo. Mantén 20 segundos. Cambia de lado.')).toEqual([
      'Estira el brazo.',
      'Mantén 20 segundos.',
      'Cambia de lado.',
    ]);
    expect(howToSteps('Uno\nDos')).toEqual(['Uno', 'Dos']);
    expect(howToSteps('Solo una frase.')).toEqual([]);
    expect(howToSteps(undefined)).toEqual([]);
  });

  it('shows the not-found page for an unknown break', () => {
    const { root } = setup(true);
    expect(root.textContent).toContain('No encontramos lo que buscas');
  });
});
