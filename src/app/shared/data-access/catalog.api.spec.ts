import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActiveBreak, BreakCategory } from '../models';
import { BreakVideoApi } from './break-video.api';
import { CatalogApi } from './catalog.api';

const item: ActiveBreak = {
  id: 1,
  name: 'Estiramiento cervical',
  durationMinutes: 5,
  intensity: 'low',
  categoryId: 2,
  active: true,
  hasVideo: false,
};
const category: BreakCategory = { id: 2, name: 'Cuello', active: true };
const ok = <T>(data: T) => ({ success: true, message: 'ok', data });

describe('CatalogApi', () => {
  let api: CatalogApi;
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(CatalogApi);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('GET /active-breaks/active without filters sends no query string', () => {
    let result: ActiveBreak[] = [];
    api.activeBreaks().subscribe((value) => (result = value));
    const request = controller.expectOne('/active-breaks/active');
    expect(request.request.params.keys()).toEqual([]);
    request.flush(ok([item]));
    expect(result).toEqual([item]);
  });

  it('sends only the filters that have a value', () => {
    api.activeBreaks({ categoryId: 3, intensity: 'low', maxDuration: 5 }).subscribe();
    const request = controller.expectOne((r) => r.url === '/active-breaks/active');
    expect(request.request.params.get('categoryId')).toBe('3');
    expect(request.request.params.get('intensity')).toBe('low');
    expect(request.request.params.get('maxDuration')).toBe('5');
    request.flush(ok([]));
  });

  it('never sends empty or undefined filters (an empty param is a 400)', () => {
    api
      .activeBreaks({ categoryId: undefined, intensity: '' as never, maxDuration: undefined })
      .subscribe();
    const request = controller.expectOne('/active-breaks/active');
    expect(request.request.params.keys()).toEqual([]);
    request.flush(ok([]));
  });

  it('GET /active-breaks, /active-breaks/:id, /break-categories and /break-categories/active', () => {
    const results: unknown[] = [];
    api.allBreaks().subscribe((v) => results.push(v));
    api.breakById(1).subscribe((v) => results.push(v));
    api.categories().subscribe((v) => results.push(v));
    api.activeCategories().subscribe((v) => results.push(v));
    controller.expectOne('/active-breaks').flush(ok([item]));
    controller.expectOne('/active-breaks/1').flush(ok(item));
    controller.expectOne('/break-categories').flush(ok([category]));
    controller.expectOne('/break-categories/active').flush(ok([category]));
    expect(results).toEqual([[item], item, [category], [category]]);
  });
});

describe('BreakVideoApi', () => {
  it('GET /active-breaks/:id/video unwraps data', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const api = TestBed.inject(BreakVideoApi);
    const controller = TestBed.inject(HttpTestingController);
    const video = {
      id: 1,
      breakId: 5,
      mimeType: 'video/mp4',
      sizeBytes: 100,
      active: true,
      uploadedAt: '2026-12-05T15:00:00.000Z',
      url: 'https://storage.example.com/x.mp4?sig=1',
      expiresAt: '2026-12-05T16:00:00.000Z',
    };
    let result: unknown;
    api.get(5).subscribe((value) => (result = value));
    const request = controller.expectOne('/active-breaks/5/video');
    expect(request.request.method).toBe('GET');
    request.flush(ok(video));
    expect(result).toEqual(video);
    controller.verify();
  });
});
