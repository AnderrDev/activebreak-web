import { request as pwRequest, type Page } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Credentials } from './support';

const API = 'http://localhost:3000/api';
const CACHE = join(tmpdir(), 'qa-breaks-user.json');
const VIDEO_FIXTURE = join(process.cwd(), 'e2e', 'fixtures', 'qa-breaks-demo.webm');

export interface BreaksUser extends Credentials {
  id: number;
  token: string;
}

export interface CatalogBreak {
  id: number;
  name: string;
  durationMinutes: number;
  intensity: 'low' | 'medium' | 'high';
  categoryId: number;
  hasVideo: boolean;
}

const decodeId = (token: string): number =>
  JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8')).id;

/** Dedicated user of this suite (registered once, cached in the tmp dir; registrations are limited). */
export async function getBreaksUser(): Promise<BreaksUser> {
  const api = await pwRequest.newContext();
  try {
    let creds: Credentials | undefined = existsSync(CACHE)
      ? JSON.parse(readFileSync(CACHE, 'utf8'))
      : undefined;
    if (creds) {
      const response = await api.post(`${API}/login`, { data: creds });
      if (response.ok()) {
        const token = (await response.json()).data.token as string;
        return { ...creds, id: decodeId(token), token };
      }
    }
    const random = Math.random().toString(36).slice(2, 10);
    creds = {
      email: `qa-breaks.${random}@example.com`,
      password: `Pausas${Math.floor(Math.random() * 9000 + 1000)}x`,
    };
    const register = await api.post(`${API}/users`, {
      data: { name: 'Qa Pausas', ...creds, healthLevel: 'medium' },
    });
    if (register.status() !== 201) throw new Error(`Register failed: ${register.status()}`);
    writeFileSync(CACHE, JSON.stringify(creds));
    const login = await api.post(`${API}/login`, { data: creds });
    const token = (await login.json()).data.token as string;
    return { ...creds, id: decodeId(token), token };
  } finally {
    await api.dispose();
  }
}

async function withUserApi<T>(
  user: BreaksUser,
  fn: (ctx: Awaited<ReturnType<typeof pwRequest.newContext>>) => Promise<T>,
): Promise<T> {
  const ctx = await pwRequest.newContext({
    extraHTTPHeaders: { Authorization: `Bearer ${user.token}` },
  });
  try {
    return await fn(ctx);
  } finally {
    await ctx.dispose();
  }
}

export const catalogOf = (user: BreaksUser): Promise<CatalogBreak[]> =>
  withUserApi(
    user,
    async (ctx) => (await (await ctx.get(`${API}/active-breaks/active`)).json()).data,
  );

export interface HistoryRecord {
  id: number;
  userId: number;
  breakId: number;
  completed: boolean;
  actualDurationMinutes: number;
}

export const historyOf = (user: BreaksUser): Promise<HistoryRecord[]> =>
  withUserApi(
    user,
    async (ctx) => (await (await ctx.get(`${API}/activity-history/user/${user.id}`)).json()).data,
  );

/** Deletes every history record of the dedicated user (they were all created by this suite). */
export async function cleanHistory(user: BreaksUser): Promise<void> {
  await withUserApi(user, async (ctx) => {
    const list = (await (await ctx.get(`${API}/activity-history/user/${user.id}`)).json()).data as {
      id: number;
    }[];
    for (const record of list) await ctx.delete(`${API}/activity-history/${record.id}`);
  });
}

/** Makes `GET /active-breaks/:id` answer `hasVideo: true` (the seed has no videos). */
export async function forceHasVideo(page: Page, breakId: number): Promise<void> {
  await page.route(new RegExp(`/api/active-breaks/${breakId}$`), async (route) => {
    try {
      const response = await route.fetch();
      const body = await response.json();
      body.data.hasVideo = true;
      await route.fulfill({ response, json: body });
    } catch {
      // The test (or the page) ended while the request was in flight.
    }
  });
}

export interface VideoResponse {
  status?: number;
  /** Replaces the `expiresAt` of the 200 response. */
  expiresAt?: string;
  /** Replaces the `url`: by default a local WebM served by a route. */
  url?: string;
  message?: string;
}

/** Serves the fixture WebM at `/qa-breaks/<name>.webm`, to be used as a signed URL. */
export async function serveVideoFile(page: Page): Promise<void> {
  const body = readFileSync(VIDEO_FIXTURE);
  await page.route('**/qa-breaks/*.webm', (route) =>
    route.fulfill({ status: 200, contentType: 'video/webm', body }),
  );
}

/** Stubs `GET /active-breaks/:id/video`. Returns the list where each request is recorded. */
export async function stubVideo(
  page: Page,
  breakId: number,
  respond: (callNumber: number) => VideoResponse,
): Promise<{ calls: number }> {
  const counter = { calls: 0 };
  await page.route(`**/api/active-breaks/${breakId}/video`, async (route) => {
    counter.calls++;
    const r = respond(counter.calls);
    const status = r.status ?? 200;
    if (status !== 200) {
      await route.fulfill({
        status,
        json: { success: false, message: r.message ?? 'Error simulado', errors: [] },
      });
      return;
    }
    await route.fulfill({
      status: 200,
      json: {
        success: true,
        message: 'Video de la pausa',
        data: {
          id: 99,
          breakId,
          mimeType: 'video/webm',
          sizeBytes: 1091,
          active: true,
          uploadedAt: '2026-12-05T15:42:10.123Z',
          url: r.url ?? `http://localhost/qa-breaks/call-${counter.calls}.webm`,
          expiresAt: r.expiresAt ?? new Date(Date.now() + 3_600_000).toISOString(),
        },
      },
    });
  });
  return counter;
}
