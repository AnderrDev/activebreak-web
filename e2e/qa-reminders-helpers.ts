import { request as pwRequest } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Credentials } from './support';

const API = 'http://localhost:3000/api';
const CACHE = join(tmpdir(), 'qa-reminders-users.json');

export interface ReminderUser extends Credentials {
  id: number;
  token: string;
}

type Cached = Credentials & { name: string };

function readCache(): Record<string, Cached> {
  return existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, 'utf8')) : {};
}

function decodeId(token: string): number {
  return JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8')).id;
}

/** Registration is limited for the whole team: users are cached by key in the tmp dir. */
export async function getReminderUser(key: string, name: string): Promise<ReminderUser> {
  const api = await pwRequest.newContext();
  try {
    const cached = readCache()[key];
    if (cached) {
      const response = await api.post(`${API}/login`, {
        data: { email: cached.email, password: cached.password },
      });
      if (response.ok()) {
        const token = (await response.json()).data.token as string;
        return { email: cached.email, password: cached.password, id: decodeId(token), token };
      }
    }
    const random = Math.random().toString(36).slice(2, 10);
    const creds: Cached = {
      email: `qa-reminders.${key}.${random}@example.com`,
      password: `Pausas${Math.floor(Math.random() * 9000 + 1000)}x`,
      name,
    };
    const register = await api.post(`${API}/users`, {
      data: { ...creds, healthLevel: 'medium' },
    });
    if (register.status() !== 201) throw new Error(`Register failed: ${register.status()}`);
    const cache = readCache();
    cache[key] = creds;
    writeFileSync(CACHE, JSON.stringify(cache));
    const login = await api.post(`${API}/login`, {
      data: { email: creds.email, password: creds.password },
    });
    const token = (await login.json()).data.token as string;
    return { email: creds.email, password: creds.password, id: decodeId(token), token };
  } finally {
    await api.dispose();
  }
}

export interface ApiReminder {
  id: number;
  frequencyMinutes: number;
  startTime: string;
  endTime: string;
  active: boolean;
}

/** Thin authenticated API client for test data. */
export async function reminderApi(user: ReminderUser) {
  const ctx = await pwRequest.newContext({
    extraHTTPHeaders: { Authorization: `Bearer ${user.token}` },
  });
  // Reminders are only deleted logically: keep new start times away from the ones already stored.
  const existing = (await (await ctx.get(`${API}/reminders/user/${user.id}`)).json()).data as
    ApiReminder[] | undefined;
  for (const reminder of existing ?? []) usedStarts.add(reminder.startTime.slice(0, 5));
  return {
    async list(): Promise<ApiReminder[]> {
      return (await (await ctx.get(`${API}/reminders/user/${user.id}`)).json()).data;
    },
    /** Deactivates every active reminder (the API only deletes logically). */
    async reset(): Promise<void> {
      for (const reminder of await this.list()) {
        if (reminder.active) await ctx.delete(`${API}/reminders/${reminder.id}`);
      }
    },
    async create(
      data: { frequencyMinutes: number; startTime: string; endTime: string; active?: boolean },
      weekdays: string[],
    ): Promise<number> {
      const created = await ctx.post(`${API}/reminders`, {
        data: { userId: user.id, active: true, ...data },
      });
      if (created.status() !== 201) throw new Error(`create reminder: ${created.status()}`);
      const id = (await created.json()).data.id as number;
      const days = await ctx.post(`${API}/reminder-days`, { data: { reminderId: id, weekdays } });
      if (days.status() !== 201) throw new Error(`create days: ${days.status()}`);
      return id;
    },
    dispose: () => ctx.dispose(),
  };
}

export const ALL_DAYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
];
export const WEEK_DAYS = ALL_DAYS.slice(0, 5);

/** Start times already taken (by this run or by reminders left over from earlier runs of the cached user). */
const usedStarts = new Set<string>();

/** Random HH:mm start in 00:00–05:59 that no reminder of the user has, so cards can be told apart. */
export function uniqueStart(): string {
  for (;;) {
    const hour = Math.floor(Math.random() * 6);
    const minute = Math.floor(Math.random() * 60);
    const value = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    if (!usedStarts.has(value)) {
      usedStarts.add(value);
      return value;
    }
  }
}
