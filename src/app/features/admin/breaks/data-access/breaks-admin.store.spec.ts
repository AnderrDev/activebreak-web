import { HttpErrorResponse, HttpEvent, HttpEventType } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { ToastService } from '@core/feedback/toast.service';
import { BreakVideoApi } from '@shared/data-access/break-video.api';
import { CatalogApi } from '@shared/data-access/catalog.api';
import { CatalogStore } from '@shared/data-access/catalog.store';
import { ActiveBreak, ApiError, ApiSuccess, BreakCategory, BreakVideo } from '@shared/models';
import { BreaksAdminApi } from './breaks-admin.api';
import { BreaksAdminStore } from './breaks-admin.store';

const ok = <T>(data: T, message = 'Listo'): ApiSuccess<T> => ({ success: true, message, data });
const apiError = (status: number, message: string): ApiError => ({ status, message, errors: [] });
const video: BreakVideo = {
  id: 9,
  breakId: 1,
  mimeType: 'video/mp4',
  sizeBytes: 1000,
  active: true,
  uploadedAt: '2026-12-05T15:00:00.000Z',
  url: 'https://storage.example.com/v.mp4?sig=1',
  expiresAt: '2026-12-05T16:00:00.000Z',
};
const file = (name = 'giro.mp4', type = 'video/mp4', size = 1000) => {
  const instance = new File(['x'], name, { type });
  Object.defineProperty(instance, 'size', { value: size });
  return instance;
};
const response = (): HttpEvent<ApiSuccess<BreakVideo>> =>
  ({
    type: HttpEventType.Response,
    body: ok(video, 'Video de la pausa guardado correctamente'),
  }) as HttpEvent<ApiSuccess<BreakVideo>>;
const progress = (loaded: number, total: number): HttpEvent<ApiSuccess<BreakVideo>> => ({
  type: HttpEventType.UploadProgress,
  loaded,
  total,
});

let breaks: ActiveBreak[];
let categories: BreakCategory[];

function setup() {
  breaks = [
    {
      id: 1,
      name: 'Giro',
      durationMinutes: 3,
      intensity: 'low',
      categoryId: 10,
      active: true,
      hasVideo: false,
    },
    {
      id: 2,
      name: 'Salto',
      durationMinutes: 4,
      intensity: 'high',
      categoryId: 12,
      active: false,
      hasVideo: true,
    },
  ];
  categories = [
    { id: 10, name: 'Cuello', active: true },
    { id: 11, name: 'Piernas', active: true },
    { id: 12, name: 'Espalda', active: false },
  ];
  const uploads = new Subject<HttpEvent<ApiSuccess<BreakVideo>>>();
  const api = {
    create: vi.fn(() => of(ok(breaks[0], 'Pausa activa creada exitosamente'))),
    update: vi.fn(() => of(ok(breaks[0], 'Pausa activa actualizada correctamente'))),
    deactivate: vi.fn(() => of(ok(null, 'Pausa activa eliminada correctamente'))),
    uploadVideo: vi.fn(() => uploads),
    retireVideo: vi.fn(() => of(ok(null, 'Video de la pausa retirado correctamente'))),
  };
  const catalogApi = {
    allBreaks: vi.fn(() => of(breaks)),
    categories: vi.fn(() => of(categories)),
  };
  const videoApi = { get: vi.fn(() => of(video)) };
  const catalog = { invalidate: vi.fn() };
  TestBed.configureTestingModule({
    providers: [
      BreaksAdminStore,
      { provide: BreaksAdminApi, useValue: api },
      { provide: CatalogApi, useValue: catalogApi },
      { provide: BreakVideoApi, useValue: videoApi },
      { provide: CatalogStore, useValue: catalog },
    ],
  });
  return {
    store: TestBed.inject(BreaksAdminStore),
    api,
    catalogApi,
    videoApi,
    catalog,
    uploads,
    toast: TestBed.inject(ToastService),
  };
}

const formValue = {
  name: 'Giro',
  description: '',
  durationMinutes: 3,
  intensity: 'low' as const,
  categoryId: 10,
  active: true,
};

describe('BreaksAdminStore · list and form', () => {
  it('loads every break (inactive too) with its category name', async () => {
    const { store } = setup();
    await store.load();
    expect(store.rows().map((r) => [r.name, r.categoryName, r.hasVideo])).toEqual([
      ['Giro', 'Cuello', false],
      ['Salto', 'Espalda', true],
    ]);
  });

  it('offers only ACTIVE categories in the select', async () => {
    const { store } = setup();
    await store.load();
    expect(store.activeCategories().map((c) => c.name)).toEqual(['Cuello', 'Piernas']);
  });

  it('creating a break invalidates the catalog, reloads and keeps the new break selected', async () => {
    const { store, api, catalog, catalogApi } = setup();
    await store.load();
    const saved = await store.save(formValue);
    expect(api.create).toHaveBeenCalledWith({
      name: 'Giro',
      durationMinutes: 3,
      intensity: 'low',
      categoryId: 10,
      active: true,
    });
    expect(saved?.id).toBe(1);
    expect(store.selected()?.id).toBe(1);
    expect(catalog.invalidate).toHaveBeenCalledTimes(1);
    expect(catalogApi.allBreaks).toHaveBeenCalledTimes(2);
  });

  it('keeps the 400 of an inactive category next to the form', async () => {
    const { store, api, catalog } = setup();
    await store.load();
    const error = apiError(400, 'La categoría está inactiva');
    api.create.mockReturnValue(throwError(() => error));
    expect(await store.save(formValue)).toBeNull();
    expect(store.formError()).toEqual(error);
    expect(catalog.invalidate).not.toHaveBeenCalled();
  });

  it('update sends only the changes', async () => {
    const { store, api } = setup();
    await store.load();
    store.edit(1);
    await store.save({ ...formValue, durationMinutes: 10 });
    expect(api.update).toHaveBeenCalledWith(1, { durationMinutes: 10 });
  });

  it('deactivate and reactivate invalidate the catalog', async () => {
    const { store, api, catalog } = setup();
    await store.load();
    await store.deactivate(breaks[0]);
    await store.reactivate(breaks[1]);
    expect(api.deactivate).toHaveBeenCalledWith(1);
    expect(api.update).toHaveBeenCalledWith(2, { active: true });
    expect(catalog.invalidate).toHaveBeenCalledTimes(2);
  });

  it('a failed reactivation (inactive category) is shown above the table', async () => {
    const { store, api } = setup();
    await store.load();
    const error = apiError(400, 'La categoría está inactiva');
    api.update.mockReturnValue(throwError(() => error));
    await store.reactivate(breaks[1]);
    expect(store.actionError()).toEqual(error);
  });

  it('loads the preview only for breaks that have a video', async () => {
    const { store, videoApi } = setup();
    await store.load();
    store.edit(1);
    expect(videoApi.get).not.toHaveBeenCalled();
    store.edit(2);
    await Promise.resolve();
    await Promise.resolve();
    expect(videoApi.get).toHaveBeenCalledWith(2);
    expect(store.preview()).toEqual(video);
  });

  it('a 503 while loading the preview disables the upload zone', async () => {
    const { store, videoApi } = setup();
    await store.load();
    const error = apiError(503, 'El almacenamiento de videos no está configurado en el servidor');
    videoApi.get.mockReturnValue(throwError(() => error));
    store.edit(2);
    await new Promise((resolve) => setTimeout(resolve));
    expect(store.storageError()).toEqual(error);
  });
});

describe('BreaksAdminStore · video upload', () => {
  async function selected() {
    const ctx = setup();
    await ctx.store.load();
    ctx.store.edit(1);
    return ctx;
  }

  it('rejects a wrong type or size before sending anything', async () => {
    const { store, api } = await selected();
    expect(await store.uploadVideo(file('a.mov', 'video/quicktime'))).toBe(false);
    expect(store.videoError()?.message).toBe(
      'Formato no permitido: el archivo debe ser MP4 o WebM.',
    );
    expect(await store.uploadVideo(file('big.mp4', 'video/mp4', 51 * 1024 * 1024))).toBe(false);
    expect(store.videoError()?.message).toBe('El archivo debe pesar como máximo 50 MB.');
    expect(api.uploadVideo).not.toHaveBeenCalled();
  });

  it('does nothing while the break is new (no id yet)', async () => {
    const { store, api } = setup();
    await store.load();
    expect(await store.uploadVideo(file())).toBe(false);
    expect(api.uploadVideo).not.toHaveBeenCalled();
  });

  it('updates the progress and finishes with the new video, a toast and a reload', async () => {
    const { store, api, uploads, catalog, catalogApi, toast } = await selected();
    const done = store.uploadVideo(file());
    expect(api.uploadVideo).toHaveBeenCalledWith(1, expect.any(File));
    expect(store.upload().uploading).toBe(true);

    uploads.next(progress(25, 100));
    expect(store.upload().progress).toBe(25);
    uploads.next(progress(70, 100));
    expect(store.upload().progress).toBe(70);

    uploads.next(response());
    expect(await done).toBe(true);
    expect(store.upload().uploading).toBe(false);
    expect(store.preview()).toEqual(video);
    expect(toast.toasts().at(-1)?.message).toBe('Video de la pausa guardado correctamente');
    expect(catalog.invalidate).toHaveBeenCalledTimes(1);
    expect(catalogApi.allBreaks).toHaveBeenCalledTimes(2);
  });

  it('a 503 disables the zone and shows the storage notice (no field error)', async () => {
    const { store, uploads } = await selected();
    const error = apiError(503, 'El almacenamiento de videos no está configurado en el servidor');
    const done = store.uploadVideo(file());
    uploads.error(error);
    expect(await done).toBe(false);
    expect(store.storageError()).toEqual(error);
    expect(store.videoError()).toBeNull();
    expect(store.upload().uploading).toBe(false);
  });

  it.each([
    [400, 'El archivo no es un video MP4 o WebM válido'],
    [413, 'El archivo es demasiado grande'],
    [500, 'Error interno del servidor'],
  ])('keeps the %i error and allows retrying with the same file', async (status, message) => {
    const { store, api, uploads } = await selected();
    const error = apiError(status, message);
    const done = store.uploadVideo(file('giro.mp4'));
    uploads.error(error);
    expect(await done).toBe(false);
    expect(store.videoError()).toEqual(error);
    expect(store.storageError()).toBeNull();
    expect(store.upload().file?.name).toBe('giro.mp4');

    // A Subject that already errored would replay the error: the retry gets a fresh request.
    const second = new Subject<HttpEvent<ApiSuccess<BreakVideo>>>();
    api.uploadVideo.mockReturnValue(second);
    const retry = store.retryUpload();
    expect(api.uploadVideo).toHaveBeenCalledTimes(2);
    expect(store.videoError()).toBeNull();
    expect(store.upload().uploading).toBe(true);
    second.next(response());
    expect(await retry).toBe(true);
  });

  it('cancelling unsubscribes from the request and clears the progress', async () => {
    const { store, uploads } = await selected();
    const done = store.uploadVideo(file());
    uploads.next(progress(10, 100));
    expect(uploads.observed).toBe(true);
    store.cancelUpload();
    expect(await done).toBe(false);
    expect(uploads.observed).toBe(false);
    expect(store.upload()).toEqual({ file: null, progress: 0, uploading: false });
    expect(store.videoError()).toBeNull();
  });

  it('changing the selected break cancels a running upload', async () => {
    const { store, uploads } = await selected();
    const done = store.uploadVideo(file());
    store.edit(null);
    expect(await done).toBe(false);
    expect(uploads.observed).toBe(false);
  });

  it('retiring the video deletes it, toasts, clears the preview and invalidates the catalog', async () => {
    const { store, api, catalog, toast } = await selected();
    await store.retireVideo();
    expect(api.retireVideo).toHaveBeenCalledWith(1);
    expect(toast.toasts().at(-1)?.message).toBe('Video de la pausa retirado correctamente');
    expect(store.preview()).toBeNull();
    expect(catalog.invalidate).toHaveBeenCalledTimes(1);
    expect(store.retiring()).toBe(false);
  });

  it('shows the error when retiring fails', async () => {
    const { store, api } = await selected();
    const error = apiError(404, 'La pausa no tiene video');
    api.retireVideo.mockReturnValue(throwError(() => error));
    await store.retireVideo();
    expect(store.videoError()).toEqual(error);
  });

  it('normalizes unknown failures (HttpErrorResponse) to a generic ApiError', async () => {
    const { store, uploads } = await selected();
    const done = store.uploadVideo(file());
    uploads.error(new HttpErrorResponse({ status: 500 }));
    await done;
    expect(store.videoError()?.status).toBe(500);
  });
});
