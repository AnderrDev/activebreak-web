import { expect, test, type Page, type Request } from '@playwright/test';
import {
  getReminderUser,
  reminderApi,
  uniqueStart,
  WEEK_DAYS,
  type ReminderUser,
} from './qa-reminders-helpers';
import type { Credentials } from './support';

let user: ReminderUser;

test.beforeAll(async () => {
  user = await getReminderUser('crud', 'Qa Recordatorios');
});

test.beforeEach(async ({ page }) => {
  const api = await reminderApi(user);
  await api.reset();
  await api.dispose();
  await login(page, user);
});

/** The day toggles are visually hidden `btn-check` inputs: click their label. */
async function toggleDay(page: Page, day: string): Promise<void> {
  await form(page).getByTitle(day, { exact: true }).click();
}

const form = (page: Page) => page.locator('ab-reminder-form');

async function login(page: Page, credentials: Credentials): Promise<void> {
  // Same as support.login but tolerant to a slow API when several suites run at once.
  await page.goto('/login');
  await page.getByLabel('Correo electrónico').fill(credentials.email);
  await page.getByLabel('Contraseña', { exact: true }).fill(credentials.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio/, { timeout: 20_000 });
}

async function openReminders(page: Page): Promise<void> {
  await page.goto('/recordatorios');
  await expect(page.getByRole('heading', { level: 1, name: 'Recordatorios' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Mis recordatorios/ })).toBeVisible();
}

function track(page: Page): { requests: Request[]; consoleErrors: string[] } {
  const requests: Request[] = [];
  const consoleErrors: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/') && request.method() !== 'GET') requests.push(request);
  });
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => consoleErrors.push(error.message));
  return { requests, consoleErrors };
}

async function fillForm(
  page: Page,
  opts: { frequency?: number; start?: string; end?: string; active?: boolean },
): Promise<void> {
  if (opts.frequency !== undefined) {
    await form(page)
      .getByLabel('Frecuencia')
      .selectOption({ label: `Cada ${opts.frequency} minutos` });
  }
  if (opts.start) await form(page).getByLabel('Desde').fill(opts.start);
  if (opts.end) await form(page).getByLabel('Hasta').fill(opts.end);
  if (opts.active !== undefined)
    await form(page).getByRole('switch', { name: 'Activo', exact: true }).setChecked(opts.active);
}

function card(page: Page, start: string, end = '17:00') {
  return page.getByRole('article').filter({ hasText: `${start} – ${end}` });
}

test.describe('Recordatorios (FE-12)', () => {
  test('lista, nota de limitación y contador (CA1, FE-13 CA2)', async ({ page }) => {
    const api = await reminderApi(user);
    const start = uniqueStart();
    await api.create({ frequencyMinutes: 60, startTime: start, endTime: '18:00' }, WEEK_DAYS);
    await api.dispose();
    await openReminders(page);

    await expect(page).toHaveTitle(/Recordatorios/);
    await expect(page.getByRole('note')).toContainText(
      'Te avisaremos mientras ActiveBreak esté abierta o en segundo plano. Para recibir avisos con la app cerrada, instálala en tu teléfono.',
    );
    await expect(
      page.getByRole('heading', { name: 'Mis recordatorios (1 de 3 activos)' }),
    ).toBeVisible();
    const item = card(page, start, '18:00');
    await expect(item).toContainText(`Cada 60 min · ${start} – 18:00`);
    await expect(item).toContainText('Lunes a viernes');
    await expect(item.getByRole('switch', { name: 'Activo' })).toBeChecked();
    await expect(item.getByRole('button', { name: 'Editar' })).toBeVisible();
    await expect(item.getByRole('button', { name: 'Eliminar' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Nuevo recordatorio' })).toBeVisible();
    await page.screenshot({
      path: test.info().outputPath('desktop-list.png'),
      fullPage: true,
    });
  });

  test('estado vacío con acción «Crear recordatorio» (CA1)', async ({ page }) => {
    await page.route(`**/api/reminders/user/${user.id}`, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, message: 'ok', data: [] }),
      }),
    );
    await openReminders(page);
    await expect(page.getByText('Aún no tienes recordatorios')).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Mis recordatorios (0 de 3 activos)' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Crear recordatorio' }).click();
    await expect(form(page).getByRole('button', { name: 'Guardar recordatorio' })).toBeVisible();
    await expect(form(page).getByRole('button', { name: 'Cancelar' })).toHaveCount(0);
  });

  test('error de carga con reintento (CA1)', async ({ page }) => {
    let fail = true;
    await page.route(`**/api/reminders/user/${user.id}`, (route) =>
      fail
        ? route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ success: false, message: 'Error interno', errors: [] }),
          })
        : route.continue(),
    );
    await page.goto('/recordatorios');
    await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();
    fail = false;
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByRole('heading', { name: /Mis recordatorios/ })).toBeVisible();
  });

  test('formulario: opciones de frecuencia 15–240 y valores por defecto (CA2)', async ({
    page,
  }) => {
    await openReminders(page);
    const values = await page
      .getByLabel('Frecuencia')
      .locator('option')
      .evaluateAll((options) => options.map((option) => option.textContent?.trim()));
    expect(values[0]).toBe('Cada 15 minutos');
    expect(values[values.length - 1]).toBe('Cada 240 minutos');
    const minutes = values.map((text) => Number(text?.match(/\d+/)?.[0]));
    expect(Math.min(...minutes)).toBe(15);
    expect(Math.max(...minutes)).toBe(240);
    await expect(form(page).getByLabel('Desde')).toHaveValue('08:00');
    await expect(form(page).getByLabel('Hasta')).toHaveValue('17:00');
    await expect(form(page).getByRole('switch', { name: 'Activo', exact: true })).toBeChecked();
    await expect(form(page).locator('fieldset legend')).toHaveText('Días de la semana');
    await expect(page.getByText('5 días seleccionados')).toBeVisible();
  });

  test('validaciones del cliente: fin posterior al inicio y al menos un día (CA2)', async ({
    page,
  }) => {
    const { requests } = track(page);
    await openReminders(page);
    await fillForm(page, { start: '10:00', end: '09:00' });
    await form(page).getByRole('button', { name: 'Guardar recordatorio' }).click();
    await expect(
      page.getByText('La hora de fin debe ser posterior a la hora de inicio.'),
    ).toBeVisible();

    await fillForm(page, { start: '10:00', end: '10:00' });
    await form(page).getByRole('button', { name: 'Guardar recordatorio' }).click();
    await expect(
      page.getByText('La hora de fin debe ser posterior a la hora de inicio.'),
    ).toBeVisible();

    await fillForm(page, { start: '08:00', end: '17:00' });
    for (const day of ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes']) {
      await toggleDay(page, day);
    }
    await form(page).getByRole('button', { name: 'Guardar recordatorio' }).click();
    await expect(page.getByText('Elige al menos un día.')).toBeVisible();
    expect(requests).toHaveLength(0);
  });

  test('crear: POST /reminders y UN POST /reminder-days; toast sin errores de consola (CA2, CA3)', async ({
    page,
  }) => {
    const { requests, consoleErrors } = track(page);
    await openReminders(page);
    const start = uniqueStart();
    await fillForm(page, { frequency: 45, start, end: '17:00' });
    // Default Mon–Fri; swap Friday for Saturday.
    await toggleDay(page, 'Viernes');
    await toggleDay(page, 'Sábado');

    const create = page.waitForRequest(
      (r) => r.url().endsWith('/api/reminders') && r.method() === 'POST',
    );
    const days = page.waitForRequest(
      (r) => r.url().endsWith('/api/reminder-days') && r.method() === 'POST',
    );
    await form(page).getByRole('button', { name: 'Guardar recordatorio' }).click();
    const createBody = (await create).postDataJSON();
    const daysBody = (await days).postDataJSON();

    expect(createBody).toMatchObject({
      userId: user.id,
      frequencyMinutes: 45,
      startTime: start,
      endTime: '17:00',
      active: true,
    });
    expect(daysBody.weekdays).toEqual(['monday', 'tuesday', 'wednesday', 'thursday', 'saturday']);
    await expect(page.locator('.toast').first()).toBeVisible();
    await expect(card(page, start)).toContainText('Cada 45 min');
    await expect(card(page, start)).toContainText('Lunes, martes, miércoles, jueves y sábado');
    await expect(
      page.getByRole('heading', { name: 'Mis recordatorios (1 de 3 activos)' }),
    ).toBeVisible();
    // Order: reminder first, then exactly one bulk of days.
    const posts = requests
      .filter((r) => r.method() === 'POST')
      .map((r) => new URL(r.url()).pathname);
    expect(posts).toEqual(['/api/reminders', '/api/reminder-days']);
    expect(consoleErrors).toEqual([]);
  });

  test('límite de 3 activos: el cuarto devuelve 409 con aviso amarillo (CA4)', async ({ page }) => {
    const api = await reminderApi(user);
    for (let i = 0; i < 3; i += 1) {
      await api.create(
        { frequencyMinutes: 60, startTime: `0${5 + i}:00`, endTime: '12:00' },
        WEEK_DAYS,
      );
    }
    await api.dispose();
    await openReminders(page);
    await expect(
      page.getByRole('heading', { name: 'Mis recordatorios (3 de 3 activos)' }),
    ).toBeVisible();

    const start = uniqueStart();
    await fillForm(page, { start, end: '17:00' });
    await form(page).getByRole('button', { name: 'Guardar recordatorio' }).click();
    const alert = page.locator('.alert-warning').first();
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/3 recordatorios activos|máximo/i);
    await page.screenshot({
      path: test.info().outputPath('desktop-409.png'),
      fullPage: true,
    });
    await expect(
      page.getByRole('heading', { name: 'Mis recordatorios (3 de 3 activos)' }),
    ).toBeVisible();

    // Same record as inactive is allowed.
    await fillForm(page, { active: false });
    await form(page).getByRole('button', { name: 'Guardar recordatorio' }).click();
    await expect(
      card(page, start).getByRole('switch', { name: 'Inactivo', exact: true }),
    ).toBeVisible({ timeout: 15_000 });
    await expect(card(page, start).getByRole('button', { name: 'Eliminar' })).toHaveCount(0);
    await expect(card(page, start).getByRole('button', { name: 'Editar' })).toBeVisible();

    // Turning on a fourth one with the card switch is also a 409.
    await card(page, start).getByRole('switch', { name: 'Inactivo', exact: true }).check();
    await expect(page.locator('.alert-warning').first()).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Mis recordatorios (3 de 3 activos)' }),
    ).toBeVisible();
  });

  test('editar: PUT solo con los campos cambiados y días por diferencias (CA3)', async ({
    page,
  }) => {
    const api = await reminderApi(user);
    const start = uniqueStart();
    const id = await api.create(
      { frequencyMinutes: 60, startTime: start, endTime: '17:00' },
      WEEK_DAYS,
    );
    await api.dispose();
    await openReminders(page);
    const { requests } = track(page);

    // 1) Only days: Wed, Thu, Fri out and Saturday in -> 3 DELETE + 1 POST, no PUT.
    await card(page, start).getByRole('button', { name: 'Editar' }).click();
    await expect(
      page.getByRole('heading', { level: 2, name: 'Editar recordatorio' }),
    ).toBeVisible();
    await expect(form(page).getByLabel('Desde')).toHaveValue(start);
    for (const day of ['Miércoles', 'Jueves', 'Viernes']) {
      await toggleDay(page, day);
    }
    await toggleDay(page, 'Sábado');
    await form(page).getByRole('button', { name: 'Guardar recordatorio' }).click();
    await expect(card(page, start)).toContainText('Lunes, martes y sábado');
    const methods = requests.map(
      (r) => `${r.method()} ${new URL(r.url()).pathname.replace(/\d+$/, ':id')}`,
    );
    expect(methods.filter((m) => m === 'DELETE /api/reminder-days/:id')).toHaveLength(3);
    expect(methods.filter((m) => m === 'POST /api/reminder-days')).toHaveLength(1);
    expect(methods.some((m) => m.startsWith('PUT'))).toBe(false);
    const post = requests.find((r) => r.method() === 'POST')!;
    expect(post.postDataJSON()).toEqual({ reminderId: id, weekdays: ['saturday'] });

    await expect(page.getByRole('heading', { level: 2, name: 'Nuevo recordatorio' })).toBeVisible();
    // 2) Only frequency -> PUT with that field only, no day requests.
    requests.length = 0;
    await card(page, start).getByRole('button', { name: 'Editar' }).click();
    await expect(
      page.getByRole('heading', { level: 2, name: 'Editar recordatorio' }),
    ).toBeVisible();
    await expect(form(page).getByLabel('Desde')).toHaveValue(start);
    await fillForm(page, { frequency: 120 });
    const put = page.waitForRequest(
      (r) => r.method() === 'PUT' && r.url().endsWith(`/api/reminders/${id}`),
    );
    await form(page).getByRole('button', { name: 'Guardar recordatorio' }).click();
    expect((await put).postDataJSON()).toEqual({ frequencyMinutes: 120 });
    await expect(card(page, start)).toContainText('Cada 120 min');
    expect(requests.filter((r) => r.url().includes('reminder-days'))).toHaveLength(0);

    await expect(page.getByRole('heading', { level: 2, name: 'Nuevo recordatorio' })).toBeVisible();
    // 3) Nothing changed -> no request at all; «Cancelar» resets to «Nuevo recordatorio».
    requests.length = 0;
    await card(page, start).getByRole('button', { name: 'Editar' }).click();
    await form(page).getByRole('button', { name: 'Guardar recordatorio' }).click();
    await expect(page.locator('.toast').first()).toBeVisible();
    expect(requests).toHaveLength(0);
    await card(page, start).getByRole('button', { name: 'Editar' }).click();
    await form(page).getByRole('button', { name: 'Cancelar' }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Nuevo recordatorio' })).toBeVisible();
  });

  test('switch de la tarjeta y eliminar con confirmación; toasts sin errores (CA5)', async ({
    page,
  }) => {
    const api = await reminderApi(user);
    const start = uniqueStart();
    const id = await api.create(
      { frequencyMinutes: 30, startTime: start, endTime: '17:00' },
      WEEK_DAYS,
    );
    await api.dispose();
    await openReminders(page);
    const { requests, consoleErrors } = track(page);

    // Cancel keeps it.
    await card(page, start).getByRole('button', { name: 'Eliminar' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('¿Eliminar este recordatorio?');
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toBeHidden();
    expect(requests).toHaveLength(0);
    await expect(
      page.getByRole('heading', { name: 'Mis recordatorios (1 de 3 activos)' }),
    ).toBeVisible();

    // Confirm: DELETE, card stays as inactive.
    await card(page, start).getByRole('button', { name: 'Eliminar' }).click();
    const del = page.waitForRequest(
      (r) => r.method() === 'DELETE' && r.url().endsWith(`/api/reminders/${id}`),
    );
    await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click();
    await del;
    await expect(page.locator('.toast').first()).toBeVisible();
    await expect(
      card(page, start).getByRole('switch', { name: 'Inactivo', exact: true }),
    ).toBeVisible();
    await expect(card(page, start).getByRole('button', { name: 'Eliminar' })).toHaveCount(0);
    await expect(
      page.getByRole('heading', { name: 'Mis recordatorios (0 de 3 activos)' }),
    ).toBeVisible();

    // Reactivate with the switch: PUT { active: true }.
    const put = page.waitForRequest(
      (r) => r.method() === 'PUT' && r.url().endsWith(`/api/reminders/${id}`),
    );
    await card(page, start).getByRole('switch', { name: 'Inactivo', exact: true }).check();
    expect((await put).postDataJSON()).toEqual({ active: true });
    await expect(
      page.getByRole('heading', { name: 'Mis recordatorios (1 de 3 activos)' }),
    ).toBeVisible();
    expect(consoleErrors).toEqual([]);
  });

  test('@mobile el formulario se abre en una hoja inferior y el layout cabe', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'Only runs in the mobile project');
    const api = await reminderApi(user);
    const start = uniqueStart();
    await api.create({ frequencyMinutes: 60, startTime: start, endTime: '17:00' }, WEEK_DAYS);
    await api.dispose();
    await openReminders(page);
    await page.screenshot({
      path: test.info().outputPath('mobile-list.png'),
      fullPage: true,
    });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    // No inline form on phones; the counter sits under the title.
    await expect(form(page).getByRole('button', { name: 'Guardar recordatorio' })).toHaveCount(0);
    await expect(page.getByText('1 de 3 activos').first()).toBeVisible();

    await page.getByRole('button', { name: 'Nuevo recordatorio' }).click();
    const sheet = page.getByRole('dialog');
    await expect(sheet.getByRole('heading', { name: 'Nuevo recordatorio' })).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Guardar recordatorio' })).toBeVisible();
    await page.screenshot({
      path: test.info().outputPath('mobile-sheet.png'),
    });
    await sheet.getByRole('button', { name: 'Cerrar' }).click();
    await expect(sheet).toBeHidden();

    // Edit from the «⋯» menu and save from the sheet footer.
    await card(page, start)
      .getByRole('button', { name: /^Más acciones/ })
      .click();
    await page.locator('.dropdown-menu.show .dropdown-item', { hasText: 'Editar' }).click();
    await expect(sheet.getByRole('heading', { name: 'Editar recordatorio' })).toBeVisible();
    await sheet.getByLabel('Frecuencia').selectOption({ label: 'Cada 90 minutos' });
    await sheet.getByRole('button', { name: 'Guardar recordatorio' }).click();
    await expect(sheet).toBeHidden();
    await expect(card(page, start)).toContainText('Cada 90 min');
  });
});
