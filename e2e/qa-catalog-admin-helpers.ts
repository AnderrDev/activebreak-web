import { expect, type Page } from '@playwright/test';
import { adminCredentials } from './support';

const API = 'http://localhost:3000/api';

export const letters = (length = 5): string =>
  Array.from({ length }, () => 'abcdefghijklmnopqrstuvwxyz'[Math.floor(Math.random() * 26)]).join(
    '',
  );

export interface Category {
  id: number;
  name: string;
  description?: string;
  active: boolean;
}

export interface Break {
  id: number;
  name: string;
  categoryId: number;
  durationMinutes: number;
  intensity: string;
  active: boolean;
  hasVideo: boolean;
}

/** Thin API client for the e2e admin (setup and clean-up of the QA records). */
export class AdminApi {
  private constructor(private readonly token: string) {}

  static async create(): Promise<AdminApi> {
    const credentials = adminCredentials();
    const response = await fetch(`${API}/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(credentials),
    });
    expect(response.status).toBe(200);
    const json = (await response.json()) as { data: { token: string } };
    return new AdminApi(json.data.token);
  }

  async call<T>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<{ status: number; data: T }> {
    const response = await fetch(`${API}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${this.token}`,
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = (await response.json()) as { data: T };
    return { status: response.status, data: json.data };
  }

  async createCategory(name: string, description = 'Categoría de prueba QA'): Promise<Category> {
    const res = await this.call<Category>('POST', '/break-categories', { name, description });
    expect(res.status).toBe(201);
    return res.data;
  }

  async createBreak(name: string, categoryId: number, durationMinutes = 5): Promise<Break> {
    const res = await this.call<Break>('POST', '/active-breaks', {
      name,
      description: 'Pausa de prueba QA',
      categoryId,
      durationMinutes,
      intensity: 'low',
    });
    expect(res.status).toBe(201);
    return res.data;
  }

  breaks = async (): Promise<Break[]> => (await this.call<Break[]>('GET', '/active-breaks')).data;
  categories = async (): Promise<Category[]> =>
    (await this.call<Category[]>('GET', '/break-categories')).data;

  /** Deactivates every QA break and category whose name carries the run suffix. */
  async cleanup(suffix: string): Promise<void> {
    for (const item of await this.breaks()) {
      if (item.name.includes(suffix) && item.active) {
        await this.call('DELETE', `/active-breaks/${item.id}`);
      }
    }
    for (const category of await this.categories()) {
      if (category.name.includes(suffix) && category.active) {
        await this.call('DELETE', `/break-categories/${category.id}`);
      }
    }
  }
}

/**
 * Collects `console.error` messages and uncaught page errors. The browser's own
 * «Failed to load resource» lines (expected 4xx/5xx answers) are ignored.
 */
export function trackConsoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) {
      errors.push(message.text());
    }
  });
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

/**
 * Confirms the open ConfirmDialog with its confirm button. It targets the ngb modal window, so it
 * still finds the right dialog while a form modal (`ab-bottom-sheet`) is open behind it.
 */
export async function confirmDialog(page: Page, confirmLabel: string): Promise<void> {
  const dialog = page.locator('ngb-modal-window.show');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: confirmLabel, exact: true }).click();
  await expect(dialog).toBeHidden();
}

/** Answers «Descartar» to the «¿Descartar los cambios?» question of a form modal (FE-36). */
export async function discardChanges(page: Page): Promise<void> {
  await expect(page.getByRole('dialog', { name: '¿Descartar los cambios?' })).toBeVisible();
  await confirmDialog(page, 'Descartar');
}

/** In-memory video. With `valid` the bytes start like an MP4 (`ftyp` box) so the API accepts it. */
export const mp4 = (name = 'demo.mp4', type = 'video/mp4', size = 2048, valid = true) => {
  const buffer = Buffer.alloc(size, 1);
  if (valid) buffer.write('ftypisom', 4, 'latin1');
  return { name, mimeType: type, buffer };
};

export const apiVideo = (breakId: number) => ({
  success: true,
  message: 'Video de la pausa guardado correctamente',
  data: {
    id: 99,
    breakId,
    mimeType: 'video/mp4',
    sizeBytes: 2048,
    active: true,
    uploadedAt: '2026-12-05T15:42:10.123Z',
    url: 'http://localhost:3000/does-not-exist.mp4',
    expiresAt: '2099-12-05T16:42:10.456Z',
  },
});
