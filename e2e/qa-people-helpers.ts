import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { adminCredentials, login, userCredentials, type Credentials } from './support';

const API = 'http://localhost:3000/api';
const NIT_WEIGHTS = [41, 37, 29, 23, 19, 17, 13, 7, 3];

export const rand = (length = 4): string =>
  Array.from({ length }, () => 'abcdefghijklmnopqrstuvwxyz'[Math.floor(Math.random() * 26)]).join(
    '',
  );

/** Check digit of a 9-digit NIT base (guide §13.2). */
export function nitCheckDigit(nine: string): number {
  const sum = nine.split('').reduce((acc, d, i) => acc + Number(d) * NIT_WEIGHTS[i], 0);
  const r = sum % 11;
  return r > 1 ? 11 - r : r;
}

/** A valid, practically unique NIT («123456789-x»). */
export function randomNit(): string {
  const base = String(100_000_000 + Math.floor(Math.random() * 899_999_999));
  return `${base}-${nitCheckDigit(base)}`;
}

export interface TestUser {
  id: number;
  name: string;
  email: string;
  password: string;
}

/**
 * JSON file with the users registered by earlier runs (default: the OS tmp dir; override it with
 * env QA_PEOPLE_CACHE) so re-running does not register again: the API allows 20 registrations per
 * hour per IP.
 */
const cacheFile = (): string =>
  process.env['QA_PEOPLE_CACHE'] ?? join(tmpdir(), 'qa-people-users.json');

function readCache(): Record<string, TestUser> {
  const file = cacheFile();
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as Record<string, TestUser>;
  } catch {
    return {};
  }
}

export function persistUser(key: string, user: TestUser): void {
  writeFileSync(cacheFile(), JSON.stringify({ ...readCache(), [key]: user }));
}

/**
 * Registers a user through the API (limited to 20/h per IP) or reuses the one cached by an earlier
 * run (after checking with the admin that it still exists). Pass `reuse: false` when the spec
 * changes the user's password or name, so a stale cached user can never break the next run.
 */
export async function registerUser(
  request: APIRequestContext,
  prefix: string,
  name: string,
  healthLevel: 'low' | 'medium' | 'high' = 'medium',
  reuse = true,
): Promise<TestUser> {
  const cached = reuse ? readCache()[prefix] : undefined;
  if (cached) {
    const admin = await apiToken(request, adminCredentials());
    const found = await request.get(`${API}/users/${cached.id}`, {
      headers: { Authorization: `Bearer ${admin}` },
    });
    if (found.ok()) {
      const body = (await found.json()) as { data: { email: string } };
      if (body.data.email === cached.email) return cached;
    }
  }
  const email = `${prefix}.${rand(8)}@example.com`;
  const password = 'Pausas2026';
  const res = await request.post(`${API}/users`, {
    data: { name, email, password, healthLevel },
  });
  expect(res.status()).toBe(201);
  const body = (await res.json()) as { data: { id: number } };
  const user = { id: body.data.id, name, email, password };
  if (reuse) persistUser(prefix, user);
  return user;
}

export async function apiToken(request: APIRequestContext, c: Credentials): Promise<string> {
  const res = await request.post(`${API}/login`, {
    data: { email: c.email, password: c.password },
  });
  expect(res.status()).toBe(200);
  return ((await res.json()) as { data: { token: string } }).data.token;
}

export async function adminToken(request: APIRequestContext): Promise<string> {
  return apiToken(request, adminCredentials());
}

let protectedIds: Promise<Set<number>> | undefined;

/** Ids of the shared e2e admin and user (taken from their login tokens). Specs must never write to them. */
async function protectedUserIds(request: APIRequestContext): Promise<Set<number>> {
  protectedIds ??= (async () => {
    const ids = new Set<number>();
    for (const credentials of [adminCredentials(), userCredentials()]) {
      const token = await apiToken(request, credentials);
      ids.add(
        (JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()) as { id: number }).id,
      );
    }
    return ids;
  })();
  return protectedIds;
}

/** Authenticated call with the admin token; returns status and parsed body. */
export async function apiCall(
  request: APIRequestContext,
  token: string,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  data?: unknown,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<{ status: number; body: { data?: any; message?: string } }> {
  const target = /^\/users\/(\d+)/.exec(path);
  if (method !== 'GET' && target && (await protectedUserIds(request)).has(Number(target[1]))) {
    throw new Error(`Refusing to ${method} ${path}: it is the shared e2e admin or user`);
  }
  const res = await request.fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}` },
    data,
  });
  return { status: res.status(), body: await res.json() };
}

export async function loginAs(page: Page, c: Credentials): Promise<void> {
  await login(page, c);
}

/**
 * Confirms the open ConfirmDialog with its confirm button. It targets the ngb modal window, so it
 * still finds the right dialog while a form modal (`ab-bottom-sheet`) is open behind it.
 */
export async function confirmDialog(page: Page, confirmLabel: string): Promise<void> {
  const dialog = page.locator('ngb-modal-window.show');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: confirmLabel, exact: true }).click();
}

/** Answers «Descartar» to the «¿Descartar los cambios?» question of a form modal (FE-36). */
export async function discardChanges(page: Page): Promise<void> {
  await expect(page.getByRole('dialog', { name: '¿Descartar los cambios?' })).toBeVisible();
  await confirmDialog(page, 'Descartar');
}
