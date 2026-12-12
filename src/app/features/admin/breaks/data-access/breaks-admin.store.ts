import { HttpEventType } from '@angular/common/http';
import { computed, inject, Injectable } from '@angular/core';
import { firstValueFrom, Observable, Subscription } from 'rxjs';
import { ToastService } from '@core/feedback/toast.service';
import { validateFile } from '@shared/forms';
import { CatalogApi } from '@shared/data-access/catalog.api';
import { CatalogStore } from '@shared/data-access/catalog.store';
import { BreakVideoApi } from '@shared/data-access/break-video.api';
import {
  ActiveBreak,
  ApiError,
  ApiSuccess,
  asApiError,
  BreakCategory,
  BreakVideo,
  VALIDATION,
} from '@shared/models';
import { RequestStatus, Store } from '@shared/utils/store';
import {
  breakChanges,
  BreakFormValue,
  toCreateRequest,
} from '../components/break-form/break-form.rules';
import { BreaksAdminApi } from './breaks-admin.api';

interface UploadState {
  /** File being sent, or the one that failed (kept so «Reintentar» can send it again). */
  file: File | null;
  /** 0-100. */
  progress: number;
  uploading: boolean;
}

interface BreaksAdminState {
  breaks: ActiveBreak[];
  /** Every category (inactive ones too) so that every row can show its category name. */
  categories: BreakCategory[];
  status: RequestStatus;
  error: ApiError | null;
  /** Break being edited; null = the form creates a new one. */
  selectedId: number | null;
  saving: boolean;
  formError: ApiError | null;
  /** Error of a row action (retire / reactivate), shown above the table. */
  actionError: ApiError | null;
  /** Current video with its signed URL (loaded on demand or returned by the upload). */
  preview: BreakVideo | null;
  /** Second where the player must resume after the signed URL was renewed. */
  previewStartAt: number;
  upload: UploadState;
  /** Validation / upload / retire error of the video zone. */
  videoError: ApiError | null;
  /** Set on a 503: the storage is not configured, so the upload zone is disabled. */
  storageError: ApiError | null;
  retiring: boolean;
}

export interface BreakRow extends ActiveBreak {
  categoryName: string;
}

const NO_UPLOAD: UploadState = { file: null, progress: 0, uploading: false };

@Injectable()
export class BreaksAdminStore extends Store<BreaksAdminState> {
  readonly #catalogApi = inject(CatalogApi);
  readonly #api = inject(BreaksAdminApi);
  readonly #videoApi = inject(BreakVideoApi);
  readonly #catalog = inject(CatalogStore);
  readonly #toast = inject(ToastService);
  #uploadSubscription: Subscription | null = null;
  #finishUpload: ((ok: boolean) => void) | null = null;

  readonly loading = this.select((s) => s.status === 'loading');
  readonly error = this.select((s) => s.error);
  readonly saving = this.select((s) => s.saving);
  readonly formError = this.select((s) => s.formError);
  readonly actionError = this.select((s) => s.actionError);
  readonly preview = this.select((s) => s.preview);
  readonly previewStartAt = this.select((s) => s.previewStartAt);
  readonly upload = this.select((s) => s.upload);
  readonly videoError = this.select((s) => s.videoError);
  readonly storageError = this.select((s) => s.storageError);
  readonly retiring = this.select((s) => s.retiring);
  readonly selected = this.select((s) => s.breaks.find((item) => item.id === s.selectedId) ?? null);

  /** Only ACTIVE categories can be chosen (the API answers 400 «La categoría está inactiva»). */
  readonly activeCategories = this.select((s) => s.categories.filter((c) => c.active));

  readonly rows = computed<BreakRow[]>(() => {
    const names = new Map(this.state().categories.map((c) => [c.id, c.name]));
    return this.state().breaks.map((item) => ({
      ...item,
      categoryName: names.get(item.categoryId) ?? '',
    }));
  });

  constructor() {
    super({
      breaks: [],
      categories: [],
      status: 'idle',
      error: null,
      selectedId: null,
      saving: false,
      formError: null,
      actionError: null,
      preview: null,
      previewStartAt: 0,
      upload: NO_UPLOAD,
      videoError: null,
      storageError: null,
      retiring: false,
    });
  }

  async load(): Promise<void> {
    this.patch({ status: 'loading', error: null });
    await this.#fetch();
  }

  /** Edit a break, or pass null to go back to creating a new one. */
  edit(id: number | null): void {
    this.cancelUpload();
    this.patch({
      selectedId: id,
      formError: null,
      actionError: null,
      preview: null,
      previewStartAt: 0,
      upload: NO_UPLOAD,
      videoError: null,
    });
    const item = this.selected();
    if (item?.hasVideo) void this.#loadPreview(item.id);
  }

  /**
   * Creates or updates (depending on the selection). Returns the saved break, or null when the API
   * refused it. A new break stays selected so its video can be uploaded right away.
   */
  async save(value: BreakFormValue): Promise<ActiveBreak | null> {
    const current = this.selected();
    this.patch({ saving: true, formError: null, actionError: null });
    try {
      if (current) {
        const changes = breakChanges(current, value);
        if (Object.keys(changes).length === 0) {
          this.#toast.info('No hay cambios que guardar.');
          return current;
        }
        await this.#send(this.#api.update(current.id, changes));
        return this.selected();
      }
      const response = await this.#send(this.#api.create(toCreateRequest(value)));
      this.patch({ selectedId: response.data.id });
      return this.selected();
    } catch (error) {
      this.patch({ formError: asApiError(error) });
      return null;
    } finally {
      this.patch({ saving: false });
    }
  }

  async deactivate(item: ActiveBreak): Promise<void> {
    this.patch({ actionError: null });
    try {
      await this.#send(this.#api.deactivate(item.id));
    } catch (error) {
      this.patch({ actionError: asApiError(error) });
    }
  }

  async reactivate(item: ActiveBreak): Promise<void> {
    this.patch({ actionError: null });
    try {
      await this.#send(this.#api.update(item.id, { active: true }));
    } catch (error) {
      this.patch({ actionError: asApiError(error) });
    }
  }

  // ---- Video ----

  /** The drop zone refused the file (type or size): show its message. */
  rejectFile(message: string): void {
    this.patch({ videoError: { status: 400, message, errors: [] }, upload: NO_UPLOAD });
  }

  /**
   * Validates the file in the browser and sends it. Resolves true when the API stored it.
   * Resolves false when it was refused, failed or was cancelled.
   */
  uploadVideo(file: File): Promise<boolean> {
    const breakId = this.state().selectedId;
    if (breakId === null || this.state().upload.uploading) return Promise.resolve(false);
    const message = validateFile(
      file,
      VALIDATION.breakVideo.mimeTypes,
      VALIDATION.breakVideo.maxBytes,
    );
    if (message) {
      this.rejectFile(message);
      return Promise.resolve(false);
    }

    this.patch({ upload: { file, progress: 0, uploading: true }, videoError: null });
    return new Promise<boolean>((resolve) => {
      this.#finishUpload = resolve;
      this.#uploadSubscription = this.#api.uploadVideo(breakId, file).subscribe({
        next: (event) => {
          if (event.type === HttpEventType.UploadProgress && event.total) {
            const progress = Math.round((event.loaded / event.total) * 100);
            this.patch({ upload: { file, progress, uploading: true } });
          } else if (event.type === HttpEventType.Response && event.body) {
            this.#toast.success(event.body.message);
            this.patch({ upload: NO_UPLOAD, preview: event.body.data, previewStartAt: 0 });
            this.#catalog.invalidate();
            void this.#fetch();
            this.#settle(true);
          }
        },
        error: (error: unknown) => {
          const apiError = asApiError(error);
          if (apiError.status === 503) {
            this.patch({ upload: { file, progress: 0, uploading: false }, storageError: apiError });
          } else {
            this.patch({
              upload: { file, progress: 0, uploading: false },
              videoError: apiError,
            });
          }
          this.#settle(false);
        },
      });
    });
  }

  /** Sends again the file that failed. */
  retryUpload(): Promise<boolean> {
    const file = this.state().upload.file;
    return file ? this.uploadVideo(file) : Promise.resolve(false);
  }

  /** Stops the request that is in flight (the browser aborts the transfer). */
  cancelUpload(): void {
    this.#uploadSubscription?.unsubscribe();
    this.#uploadSubscription = null;
    if (this.state().upload.uploading) this.patch({ upload: NO_UPLOAD });
    this.#settle(false);
  }

  /** Retires the active video of the selected break (the page asks for confirmation first). */
  async retireVideo(): Promise<void> {
    const breakId = this.state().selectedId;
    if (breakId === null) return;
    this.patch({ retiring: true, videoError: null });
    try {
      const response = await firstValueFrom(this.#api.retireVideo(breakId));
      this.#toast.success(response.message);
      this.patch({ preview: null, previewStartAt: 0 });
      this.#catalog.invalidate();
      await this.#fetch();
    } catch (error) {
      this.patch({ videoError: asApiError(error) });
    } finally {
      this.patch({ retiring: false });
    }
  }

  /** The signed URL expired while the admin was watching: ask for a new one and resume. */
  async refreshPreview(startAt: number): Promise<void> {
    const id = this.state().selectedId;
    if (id === null) return;
    this.patch({ previewStartAt: startAt });
    await this.#loadPreview(id);
  }

  async #loadPreview(breakId: number): Promise<void> {
    try {
      const preview = await firstValueFrom(this.#videoApi.get(breakId));
      if (this.state().selectedId === breakId) this.patch({ preview });
    } catch (error) {
      if (this.state().selectedId !== breakId) return;
      const apiError = asApiError(error);
      // 503: storage not configured. 404 / others: no preview, the rest of the form still works.
      this.patch(
        apiError.status === 503 ? { storageError: apiError, preview: null } : { preview: null },
      );
    }
  }

  #settle(ok: boolean): void {
    const finish = this.#finishUpload;
    this.#finishUpload = null;
    this.#uploadSubscription = null;
    finish?.(ok);
  }

  /** Runs a mutation, then refreshes the shared catalog cache and this list from the API. */
  async #send<T>(request: Observable<ApiSuccess<T>>): Promise<ApiSuccess<T>> {
    const response = await firstValueFrom(request);
    this.#toast.success(response.message);
    this.#catalog.invalidate();
    await this.#fetch();
    return response;
  }

  async #fetch(): Promise<void> {
    try {
      const [breaks, categories] = await Promise.all([
        firstValueFrom(this.#catalogApi.allBreaks()),
        firstValueFrom(this.#catalogApi.categories()),
      ]);
      this.patch({ breaks, categories, status: 'success', error: null });
    } catch (error) {
      this.patch({ status: 'error', error: asApiError(error) });
    }
  }
}
