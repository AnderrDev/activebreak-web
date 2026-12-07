import { request as pwRequest, type APIRequestContext } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Credentials } from './support';

const API = 'http://localhost:3000/api';
const CACHE = join(tmpdir(), 'qa-progress-users.json');

export type Level = 'low' | 'medium' | 'high';

export interface TestUser extends Credentials {
  id: number;
  token: string;
  name: string;
  healthLevel: Level;
}

interface CachedUser extends Credentials {
  name: string;
  healthLevel: Level;
}

function readCache(): Record<string, CachedUser> {
  return existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, 'utf8')) : {};
}

function decodeId(token: string): number {
  return JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8')).id;
}

/** Registration is limited (20 / hour for the whole team): users are cached by key in the tmp dir. */
export async function getTestUser(
  key: string,
  name: string,
  healthLevel: Level,
): Promise<TestUser> {
  const api = await pwRequest.newContext();
  try {
    const cached = readCache()[key];
    if (cached) {
      const response = await api.post(`${API}/login`, {
        data: { email: cached.email, password: cached.password },
      });
      if (response.ok()) {
        const token = (await response.json()).data.token as string;
        return { ...cached, id: decodeId(token), token };
      }
    }
    const random = Math.random().toString(36).slice(2, 10);
    const creds: CachedUser = {
      email: `qa-progress.${key}.${random}@example.com`,
      password: `Pausas${Math.floor(Math.random() * 9000 + 1000)}x`,
      name,
      healthLevel,
    };
    const register = await api.post(`${API}/users`, { data: { ...creds } });
    if (register.status() !== 201) throw new Error(`Register failed: ${register.status()}`);
    const cache = readCache();
    cache[key] = creds;
    writeFileSync(CACHE, JSON.stringify(cache));
    const login = await api.post(`${API}/login`, {
      data: { email: creds.email, password: creds.password },
    });
    const token = (await login.json()).data.token as string;
    return { ...creds, id: decodeId(token), token };
  } finally {
    await api.dispose();
  }
}

export interface Api {
  ctx: APIRequestContext;
  get: <T>(path: string) => Promise<T>;
  post: (
    path: string,
    data: unknown,
  ) => Promise<{ status: number; body: { data: { id: number } } }>;
  del: (path: string) => Promise<number>;
  dispose: () => Promise<void>;
}

export async function userApi(user: TestUser): Promise<Api> {
  const ctx = await pwRequest.newContext({
    extraHTTPHeaders: { Authorization: `Bearer ${user.token}` },
  });
  return {
    ctx,
    get: async <T>(path: string) => (await (await ctx.get(`${API}${path}`)).json()).data as T,
    post: async (path, data) => {
      const response = await ctx.post(`${API}${path}`, { data });
      return { status: response.status(), body: await response.json() };
    },
    del: async (path) => (await ctx.delete(`${API}${path}`)).status(),
    dispose: () => ctx.dispose(),
  };
}

/** Removes the user's goals, history and reminders so each test starts from a known state. */
export async function resetUserData(user: TestUser): Promise<void> {
  const api = await userApi(user);
  try {
    for (const g of await api.get<{ id: number; active: boolean }[]>(`/goals/user/${user.id}`)) {
      if (g.active) await api.del(`/goals/${g.id}`);
    }
    for (const r of await api.get<{ id: number }[]>(`/activity-history/user/${user.id}`)) {
      await api.del(`/activity-history/${r.id}`);
    }
    for (const r of await api.get<{ id: number; active: boolean }[]>(
      `/reminders/user/${user.id}`,
    )) {
      if (r.active) await api.del(`/reminders/${r.id}`);
    }
  } finally {
    await api.dispose();
  }
}

export interface CatalogBreak {
  id: number;
  name: string;
  durationMinutes: number;
  intensity: Level;
}

export async function activeBreaks(user: TestUser): Promise<CatalogBreak[]> {
  const api = await userApi(user);
  try {
    return await api.get<CatalogBreak[]>('/active-breaks/active');
  } finally {
    await api.dispose();
  }
}

/** Date helpers in Bogotá (UTC-5, no DST). */
const DAY = 86_400_000;
const bogota = (offsetDays = 0): Date => new Date(Date.now() - 5 * 3600_000 + offsetDays * DAY);
export const bogotaDate = (offsetDays = 0): string => bogota(offsetDays).toISOString().slice(0, 10);
export function bogotaWeek(): { start: string; end: string } {
  const daysSinceMonday = (bogota().getUTCDay() + 6) % 7;
  return { start: bogotaDate(-daysSinceMonday), end: bogotaDate(-daysSinceMonday + 6) };
}
/** 'YYYY-MM-DDTHH:mm' in Bogotá for `daysAgo` days ago at the given hour. */
export const bogotaDateTime = (daysAgo: number, hour = 9): string =>
  `${bogotaDate(-daysAgo)}T${String(hour).padStart(2, '0')}:00`;

export async function addHistory(
  user: TestUser,
  record: { breakId: number; completed: boolean; minutes: number; performedAt?: string },
): Promise<void> {
  const api = await userApi(user);
  try {
    const response = await api.post('/activity-history', {
      userId: user.id,
      breakId: record.breakId,
      completed: record.completed,
      actualDurationMinutes: record.minutes,
      ...(record.performedAt ? { performedAt: record.performedAt } : {}),
    });
    if (response.status !== 201) throw new Error(JSON.stringify(response.body));
  } finally {
    await api.dispose();
  }
}

/** Creates a break as admin (named with a random suffix) and returns it; call `retireBreak` to deactivate it. */
export async function createTempBreak(
  admin: Credentials,
  intensity: Level = 'low',
): Promise<CatalogBreak & { adminToken: string }> {
  const ctx = await pwRequest.newContext();
  try {
    const login = await ctx.post(`${API}/login`, { data: admin });
    const adminToken = (await login.json()).data.token as string;
    const headers = { Authorization: `Bearer ${adminToken}` };
    const categories = (await (await ctx.get(`${API}/break-categories/active`, { headers })).json())
      .data as { id: number }[];
    const name = `Qa Progreso ${Math.random().toString(36).slice(2, 8)}`;
    const response = await ctx.post(`${API}/active-breaks`, {
      headers,
      data: { name, durationMinutes: 3, intensity, categoryId: categories[0]!.id },
    });
    if (response.status() !== 201) throw new Error(`Create break failed ${response.status()}`);
    const created = (await response.json()).data as CatalogBreak;
    return { ...created, adminToken };
  } finally {
    await ctx.dispose();
  }
}

export async function retireBreak(adminToken: string, id: number): Promise<void> {
  const ctx = await pwRequest.newContext({
    extraHTTPHeaders: { Authorization: `Bearer ${adminToken}` },
  });
  try {
    await ctx.delete(`${API}/active-breaks/${id}`);
  } finally {
    await ctx.dispose();
  }
}
