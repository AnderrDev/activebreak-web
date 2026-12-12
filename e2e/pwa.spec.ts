import { expect, test, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ALL_DAYS,
  getReminderUser,
  reminderApi,
  uniqueStart,
  type ReminderUser,
} from './qa-reminders-helpers';

const DIST = join(process.cwd(), 'dist', 'activebreak-web', 'browser');
const read = (file: string): string => readFileSync(join(DIST, file), 'utf8');

/** Width and height from the PNG IHDR chunk (independent of any image tool). */
function pngSize(file: string): { width: number; height: number; isPng: boolean } {
  const buffer = readFileSync(join(DIST, file));
  const isPng = buffer.subarray(1, 4).toString('ascii') === 'PNG';
  return { isPng, width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

test.describe('PWA: ngsw.json, manifiesto e iconos (FE-13 CA3)', () => {
  test.beforeAll(() => {
    if (!existsSync(join(DIST, 'ngsw.json'))) {
      throw new Error(
        'Run `npm run build` first: dist/activebreak-web/browser/ngsw.json is missing',
      );
    }
  });

  test('el build genera ngsw.json con el catálogo en «freshness» y sin login ni video', () => {
    const ngsw = JSON.parse(read('ngsw.json'));
    expect(ngsw.index).toBe('/index.html');
    expect(Object.keys(ngsw.hashTable)).toContain('/manifest.webmanifest');
    expect(Object.keys(ngsw.hashTable)).toContain('/icons/icon-192x192.png');

    const groups = ngsw.dataGroups as { name: string; patterns: string[]; strategy: string }[];
    expect(groups).toHaveLength(1);
    const [catalog] = groups;
    expect(catalog.strategy).toBe('freshness');
    expect(catalog.patterns.join(' ')).toContain('active-breaks');
    expect(catalog.patterns.join(' ')).toContain('break-categories');
    // `/api/active-breaks/active` and `/api/break-categories` match the cached patterns.
    for (const url of ['/api/active-breaks/active', '/api/break-categories']) {
      expect(catalog.patterns.some((p) => new RegExp(`^${p}$`).test(url))).toBe(true);
    }
    // Never cached: login, any other API route and the signed video URL.
    for (const url of [
      '/api/login',
      '/api/users',
      '/api/reminders/user/1',
      '/api/active-breaks/1/video',
      '/api/active-breaks',
    ]) {
      expect(catalog.patterns.some((p) => new RegExp(`^${p}$`).test(url))).toBe(false);
    }
    expect(JSON.stringify(ngsw.dataGroups)).not.toMatch(/login|video|supabase|amazonaws/i);
    // The API is never served as a navigation fallback.
    const navigation = ngsw.navigationUrls as { positive: boolean; regex: string }[];
    expect(
      navigation.some((rule) => !rule.positive && new RegExp(rule.regex).test('/api/login')),
    ).toBe(true);
  });

  test('manifest.webmanifest: marca, colores, idioma e iconos', () => {
    const manifest = JSON.parse(read('manifest.webmanifest'));
    expect(manifest.name).toBe('ActiveBreak');
    expect(manifest.theme_color).toBe('#0d7068');
    expect(manifest.background_color).toBe('#f4f7f6');
    expect(manifest.lang).toBe('es-CO');
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toBeTruthy();

    const icons = manifest.icons as { src: string; sizes: string; type: string; purpose: string }[];
    for (const size of [192, 512]) {
      for (const purpose of ['any', 'maskable']) {
        const icon = icons.find((i) => i.sizes === `${size}x${size}` && i.purpose === purpose);
        expect(icon, `${purpose} ${size}`).toBeDefined();
        expect(existsSync(join(DIST, icon!.src))).toBe(true);
        expect(pngSize(icon!.src)).toEqual({ isPng: true, width: size, height: size });
      }
    }
    for (const icon of icons) {
      const [w, h] = icon.sizes.split('x').map(Number);
      expect(pngSize(icon.src), icon.src).toEqual({ isPng: true, width: w, height: h });
    }
  });

  test('manifest.webmanifest: id, scope y capturas ancha y estrecha (FE-28 CA1)', () => {
    const manifest = JSON.parse(read('manifest.webmanifest'));
    expect(manifest.id).toBe('/');
    expect(manifest.scope).toBeTruthy();
    const shots = manifest.screenshots as {
      src: string;
      sizes: string;
      type: string;
      form_factor: string;
      label: string;
    }[];
    for (const formFactor of ['wide', 'narrow']) {
      expect(shots.filter((s) => s.form_factor === formFactor).length).toBeGreaterThanOrEqual(1);
    }
    for (const shot of shots) {
      const [w, h] = shot.sizes.split('x').map(Number);
      expect(shot.type).toBe('image/png');
      expect(shot.label).toBeTruthy();
      expect(pngSize(shot.src), shot.src).toEqual({ isPng: true, width: w, height: h });
      // Chrome rejects ratios above 2.3:1 and sides outside 320-3840 px.
      expect(Math.max(w, h) / Math.min(w, h)).toBeLessThanOrEqual(2.3);
      expect(Math.min(w, h)).toBeGreaterThanOrEqual(320);
      expect(Math.max(w, h)).toBeLessThanOrEqual(3840);
      expect(shot.form_factor === 'wide' ? w > h : h > w).toBe(true);
    }
  });

  test('index.html enlaza el manifiesto, el theme-color y el icono de Apple', () => {
    const html = read('index.html');
    expect(html).toContain('rel="manifest" href="manifest.webmanifest"');
    expect(html).toContain('<meta name="theme-color" content="#0d7068">');
    expect(html).toContain('rel="apple-touch-icon" href="icons/icon-192x192.png"');
  });

  test('index.html tiene las metas de iOS para instalarla desde Safari (FE-28 CA4)', () => {
    const html = read('index.html');
    expect(html).toContain('<meta name="apple-mobile-web-app-capable" content="yes">');
    expect(html).toContain('<meta name="apple-mobile-web-app-title" content="ActiveBreak">');
    expect(html).toMatch(/<meta name="apple-mobile-web-app-status-bar-style" content="[a-z-]+">/);
  });
});

test.describe('Service worker y sin conexión (FE-28 CA5)', () => {
  // The global config blocks service workers (a production worker bypasses page.route mocks).
  // This spec only reads: login with a throwaway user, navigate and go offline. It never writes.
  test.use({ serviceWorkers: 'allow' });
  test.setTimeout(120_000);

  test('registra ngsw-worker.js y muestra el aviso «Sin conexión» sin toasts', async ({
    page,
    context,
  }) => {
    const pwaUser = await getReminderUser('pwa', 'Qa Pwa');
    await page.goto('/login');
    await page.getByLabel('Correo electrónico').fill(pwaUser.email);
    await page.getByLabel('Contraseña', { exact: true }).fill(pwaUser.password);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/inicio/, { timeout: 20_000 });
    await expect(page.getByText('Sin conexión')).toHaveCount(0);

    // `registerWhenStable:30000` registers it once the app is stable (at most 30 s after start).
    await expect
      .poll(
        () =>
          page.evaluate(async () => {
            const registration = await navigator.serviceWorker.getRegistration();
            return registration?.active?.scriptURL ?? '';
          }),
        { timeout: 60_000, intervals: [500, 1000] },
      )
      .toMatch(/\/ngsw-worker\.js$/);
    // Wait until the worker controls the page and has the app cached (needed to load offline).
    await page.reload();
    await expect(page).toHaveURL(/\/inicio/);
    await expect
      .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), {
        timeout: 30_000,
      })
      .toBe(true);
    await page.waitForTimeout(3000);

    await context.setOffline(true);
    await expect(page.getByRole('status').filter({ hasText: 'Sin conexión' })).toBeVisible();
    expect(await page.evaluate(() => navigator.onLine)).toBe(false);

    // The shell still loads from the service worker cache, with the banner and without toasts.
    await page.reload();
    await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByRole('status').filter({ hasText: 'Sin conexión' })).toBeVisible();
    await expect(page.locator('ngb-toast')).toHaveCount(0);

    await context.setOffline(false);
    await expect(page.getByRole('status').filter({ hasText: 'Sin conexión' })).toHaveCount(0);
  });
});

interface FakeWindow {
  __notifications: { title: string; options: Record<string, unknown> }[];
  __permissionCalls: number;
}

/** Replaces `Notification` before the app starts so every call is recorded. */
async function stubNotifications(page: Page, permission: 'granted' | 'default'): Promise<void> {
  await page.addInitScript((initial) => {
    const w = window as unknown as FakeWindow & { Notification: unknown };
    w.__notifications = [];
    w.__permissionCalls = 0;
    class FakeNotification {
      static permission = initial;
      static requestPermission(): Promise<string> {
        w.__permissionCalls += 1;
        return Promise.resolve('granted');
      }
      onclick: (() => void) | null = null;
      constructor(
        public title: string,
        public options: Record<string, unknown>,
      ) {
        w.__notifications.push({ title, options });
      }
      close(): void {
        // no-op stub
      }
    }
    w.Notification = FakeNotification;
  }, permission);
}

const notifications = (page: Page) =>
  page.evaluate(() => (window as unknown as FakeWindow).__notifications);

let user: ReminderUser;

test.describe('Avisos locales (FE-13 CA1)', () => {
  test.beforeAll(async () => {
    user = await getReminderUser('sched', 'Qa Avisos');
  });

  test.beforeEach(async () => {
    const api = await reminderApi(user);
    await api.reset();
    await api.dispose();
  });

  async function loginWithClock(page: Page): Promise<void> {
    await page.clock.install({ time: new Date() });
    await page.goto('/login');
    await page.getByLabel('Correo electrónico').fill(user.email);
    await page.getByLabel('Contraseña', { exact: true }).fill(user.password);
    const days = page.waitForResponse(/\/api\/reminder-days\/reminder\/\d+/, { timeout: 20_000 });
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/inicio/, { timeout: 20_000 });
    await days;
  }

  async function createAllDayReminder(): Promise<void> {
    const api = await reminderApi(user);
    // Covers the whole Bogotá day, every weekday: «now» is always inside it.
    await api.create({ frequencyMinutes: 15, startTime: '00:00', endTime: '23:59' }, ALL_DAYS);
    await api.dispose();
  }

  test('programa el aviso app-wide, se repite, sobrevive a recargar y se cancela al salir', async ({
    page,
  }) => {
    await createAllDayReminder();
    await stubNotifications(page, 'granted');
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await loginWithClock(page);
    // On /inicio, never on /recordatorios: the scheduler runs app-wide after login.
    await expect(page).toHaveURL(/\/inicio/);
    expect(await notifications(page)).toHaveLength(0);

    await page.clock.runFor(16 * 60 * 1000);
    await expect.poll(async () => (await notifications(page)).length).toBeGreaterThanOrEqual(1);
    const [first] = await notifications(page);
    expect(first.title).toBe('Es hora de tu pausa activa');
    expect(String(first.options['body'])).toContain('moverte');
    expect(String(first.options['tag'])).toMatch(/^activebreak-reminder-\d+$/);

    // It re-arms itself: another 15-minute slot, another notification.
    const before = (await notifications(page)).length;
    await page.clock.runFor(16 * 60 * 1000);
    await expect.poll(async () => (await notifications(page)).length).toBeGreaterThan(before);

    // Reload without ever opening /recordatorios: it is scheduled again from the session.
    await page.clock.install({ time: new Date() });
    const reloaded = page.waitForResponse(/\/api\/reminder-days\/reminder\/\d+/, {
      timeout: 20_000,
    });
    await page.reload();
    await reloaded;
    await expect(page).toHaveURL(/\/inicio/);
    expect(await notifications(page)).toHaveLength(0);
    await page.clock.runFor(16 * 60 * 1000);
    await expect.poll(async () => (await notifications(page)).length).toBeGreaterThanOrEqual(1);

    // Logout cancels every timer.
    const navbar = page.getByRole('navigation', { name: 'Principal' });
    await navbar.getByRole('button').last().click();
    await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    await expect(page).toHaveURL(/\/login/);
    const afterLogout = (await notifications(page)).length;
    await page.clock.runFor(60 * 60 * 1000);
    await page.waitForTimeout(500);
    expect((await notifications(page)).length).toBe(afterLogout);
    expect(errors).toEqual([]);
  });

  test('no avisa si el permiso no está concedido', async ({ page }) => {
    await createAllDayReminder();
    await stubNotifications(page, 'default');
    await loginWithClock(page);
    await page.clock.runFor(31 * 60 * 1000);
    await page.waitForTimeout(500);
    expect(await notifications(page)).toHaveLength(0);
  });

  test('el permiso se pide una sola vez, al guardar el primer recordatorio activo', async ({
    page,
  }) => {
    await stubNotifications(page, 'default');
    await page.goto('/login');
    await page.getByLabel('Correo electrónico').fill(user.email);
    await page.getByLabel('Contraseña', { exact: true }).fill(user.password);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/inicio/, { timeout: 20_000 });
    await page.goto('/recordatorios');
    await expect(page.getByRole('heading', { name: /Mis recordatorios/ })).toBeVisible();
    const calls = () => page.evaluate(() => (window as unknown as FakeWindow).__permissionCalls);
    expect(await calls()).toBe(0);

    const form = page.locator('ab-reminder-form');
    // Inactive reminder: no permission prompt.
    await form.getByLabel('Desde').fill(uniqueStart());
    await form.getByRole('switch', { name: 'Activo', exact: true }).setChecked(false);
    await form.getByRole('button', { name: 'Guardar recordatorio' }).click();
    await expect(page.locator('.toast').first()).toBeVisible();
    expect(await calls()).toBe(0);

    // First active one: asked once.
    await expect(form.getByRole('button', { name: 'Cancelar' })).toHaveCount(0);
    // The form resets to its defaults (Activo on) after the previous save: wait for it, then fill.
    await expect(form.getByRole('switch', { name: 'Activo', exact: true })).toBeChecked();
    await form.getByLabel('Desde').fill(uniqueStart());
    await form.getByRole('button', { name: 'Guardar recordatorio' }).click();
    await expect.poll(calls).toBe(1);
    await expect(
      page.getByRole('heading', { name: 'Mis recordatorios (1 de 3 activos)' }),
    ).toBeVisible();

    // A second active one does not ask again (the stub keeps the permission at «default»).
    await form.getByLabel('Desde').fill(uniqueStart());
    await form.getByRole('button', { name: 'Guardar recordatorio' }).click();
    await expect(
      page.getByRole('heading', { name: 'Mis recordatorios (2 de 3 activos)' }),
    ).toBeVisible();
    expect(await calls()).toBe(1);
  });
});
