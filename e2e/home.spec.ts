import { expect, test, type Page } from '@playwright/test';
import {
  activeBreaks,
  addHistory,
  bogotaDate,
  bogotaDateTime,
  bogotaWeek,
  getTestUser,
  resetUserData,
  userApi,
  type CatalogBreak,
  type Level,
  type TestUser,
} from './qa-progress-helpers';
import { login } from './support';

const WEEKDAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];
const INTENSITY_LABEL: Record<Level, string> = { low: 'baja', medium: 'media', high: 'alta' };

let user: TestUser;
let breaks: CatalogBreak[];

test.beforeAll(async () => {
  user = await getTestUser('home', 'Qa Inicio', 'medium');
  breaks = await activeBreaks(user);
});

test.beforeEach(async ({ page }) => {
  await resetUserData(user);
  await login(page, user);
});

const card = (page: Page, title: string) =>
  page.locator('section.card').filter({ has: page.getByRole('heading', { name: title }) });

/** «Sábado, 5 de diciembre» for today in Bogotá. */
function longDate(): string {
  const [y, m, d] = bogotaDate().split('-').map(Number);
  const weekday = new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay();
  return `${WEEKDAYS[weekday]}, ${d} de ${MONTHS[m! - 1]}`;
}

async function createReminder(): Promise<void> {
  const api = await userApi(user);
  try {
    const created = await api.post('/reminders', {
      userId: user.id,
      frequencyMinutes: 60,
      startTime: '06:00',
      endTime: '22:00',
    });
    expect(created.status).toBe(201);
    const days = await api.post('/reminder-days', {
      reminderId: created.body.data.id,
      weekdays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'],
    });
    expect(days.status).toBe(201);
  } finally {
    await api.dispose();
  }
}

async function createGoal(target: number): Promise<void> {
  const week = bogotaWeek();
  const api = await userApi(user);
  try {
    const response = await api.post('/goals', {
      userId: user.id,
      targetBreaks: target,
      startDate: week.start,
      endDate: week.end,
    });
    expect(response.status).toBe(201);
  } finally {
    await api.dispose();
  }
}

/** Today: A completed 2 min, B completed 3 min, C not completed; plus D two days ago. */
async function seedActivity(): Promise<void> {
  const [a, b, c, d] = breaks;
  await addHistory(user, {
    breakId: d!.id,
    completed: true,
    minutes: 1,
    performedAt: bogotaDateTime(2, 8),
  });
  await addHistory(user, { breakId: a!.id, completed: true, minutes: 2 });
  await addHistory(user, { breakId: b!.id, completed: true, minutes: 3 });
  await addHistory(user, { breakId: c!.id, completed: false, minutes: 0 });
}

test.describe('Inicio (FE-17)', () => {
  test('usuario nuevo: saludo, fecha de Bogotá y estados vacíos con su enlace (CA1, CA4)', async ({
    page,
  }) => {
    await page.goto('/inicio');
    await expect(page.getByRole('heading', { level: 1, name: 'Hola, Qa' })).toBeVisible();
    await expect(page.getByText(`${longDate()} · hora de Bogotá`)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Hacer una pausa' }).first()).toHaveAttribute(
      'href',
      '/pausas',
    );

    const goal = card(page, 'Meta de la semana');
    await expect(goal).toContainText('Aún no tienes una meta para esta semana.');
    await expect(goal.getByRole('link', { name: 'Crear una meta' })).toHaveAttribute(
      'href',
      '/metas',
    );

    const reminder = card(page, 'Próximo aviso');
    await expect(reminder).toContainText('No tienes recordatorios activos con días asignados.');
    await expect(reminder.getByRole('link', { name: 'Configurar recordatorios' })).toHaveAttribute(
      'href',
      '/recordatorios',
    );

    const today = card(page, 'Hoy');
    await expect(today).toContainText('Aún no registras pausas hoy.');
    await expect(today.getByRole('link', { name: 'Hacer una pausa' })).toBeVisible();
    await expect(today).toContainText('Tu nivel de actividad:');
    await expect(today).toContainText('Medio');

    const recent = card(page, 'Actividad reciente');
    await expect(recent).toContainText('Todavía no tienes actividad registrada.');
    await expect(recent.getByRole('link', { name: 'Hacer una pausa' })).toBeVisible();
    await expect(recent.getByRole('link', { name: 'Ver historial' })).toHaveAttribute(
      'href',
      '/historial',
    );
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.screenshot({ path: test.info().outputPath(`d-inicio-vacio.png`), fullPage: true });
  });

  test('con datos: meta, recordatorio, totales de hoy y 3 últimas actividades (CA1, CA3)', async ({
    page,
  }) => {
    await createGoal(4);
    await createReminder();
    await seedActivity();
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/inicio');
    await expect(page.getByRole('heading', { level: 1, name: 'Hola, Qa' })).toBeVisible();

    // Goal: 2 completed of 4 (D is two days ago, inside the week or not: compute from the week).
    const week = bogotaWeek();
    const dInWeek = bogotaDate(-2) >= week.start;
    const done = 2 + (dInWeek ? 1 : 0);
    const goal = card(page, 'Meta de la semana');
    await expect(goal).toContainText('En curso');
    await expect(goal).toContainText(
      `${done} ${done === 1 ? 'pausa completada' : 'pausas completadas'}`,
    );
    await expect(goal.getByRole('progressbar')).toBeVisible();
    await expect(goal).toContainText(/falt(an|a) \d+ pausas? completadas?|meta alcanzada/);

    // Reminder: the next hourly slot between 06:00 and 22:00, every day.
    const now = new Date(Date.now() - 5 * 3600_000);
    const minutes = now.getUTCHours() * 60 + now.getUTCMinutes();
    let slot = 360 + Math.max(0, Math.floor((minutes - 360) / 60) + 1) * 60;
    let when = 'Hoy';
    if (minutes < 360) slot = 360;
    if (slot > 22 * 60 - 1) {
      slot = 360;
      when = 'Mañana';
    }
    const hh = String(Math.floor(slot / 60)).padStart(2, '0');
    const reminder = card(page, 'Próximo aviso');
    await expect(reminder).toContainText(`${hh}:00`);
    await expect(reminder).toContainText(when);
    await expect(reminder).toContainText('Cada 60 min · 06:00 – 22:00 · Todos los días');
    await expect(reminder.getByRole('link', { name: 'Ver recordatorios' })).toHaveAttribute(
      'href',
      '/recordatorios',
    );

    // Today: 2 completed, 5 minutes (2 + 3 + 0).
    const today = card(page, 'Hoy');
    await expect(today).toContainText('2 pausas');
    await expect(today).toContainText('5 min en total');
    await expect(today).toContainText('Tu nivel de actividad:');

    // Recent: the 3 newest, with names; D (two days ago) is left out.
    const [a, b, c, d] = breaks;
    const items = card(page, 'Actividad reciente').locator('li');
    await expect(items).toHaveCount(3);
    await expect(items.nth(0)).toContainText(c!.name);
    await expect(items.nth(0)).toContainText('No completada');
    await expect(items.nth(1)).toContainText(b!.name);
    await expect(items.nth(1)).toContainText('3 min');
    await expect(items.nth(2)).toContainText(a!.name);
    await expect(items.nth(2)).toContainText('Hoy');
    await expect(card(page, 'Actividad reciente')).not.toContainText(d!.name);
    await page.screenshot({ path: test.info().outputPath(`d-inicio-datos.png`), fullPage: true });
  });

  test('una meta ya cumplida de esta semana se sigue mostrando como «Cumplida»', async ({
    page,
  }) => {
    await createGoal(1);
    await addHistory(user, { breakId: breaks[0]!.id, completed: true, minutes: 2 });
    await page.goto('/inicio');
    const goal = card(page, 'Meta de la semana');
    await expect(goal).toContainText('Cumplida');
    await expect(goal).toContainText('1 pausa completada');
    await expect(goal).not.toContainText('Aún no tienes una meta para esta semana.');
    await expect(goal.getByRole('progressbar')).toBeVisible();
  });

  for (const level of ['low', 'medium', 'high'] as const) {
    test(`la pausa sugerida sigue el nivel ${level} y «Otra sugerencia» rota (CA2)`, async ({
      page,
    }) => {
      // The level comes from GET /users/:id: patch it to cover the three levels with one account.
      await page.route(`**/api/users/${user.id}`, async (route) => {
        if (route.request().method() !== 'GET') return route.continue();
        const response = await route.fetch();
        const json = await response.json();
        json.data.healthLevel = level;
        return route.fulfill({ response, json });
      });
      await page.goto('/inicio');
      const suggestion = page.locator('section[aria-labelledby="home-suggestion-title"]');
      await expect(page.locator('#home-suggestion-title')).toContainText('Sugerida para ti');
      const matching = breaks.filter((item) => item.intensity === level);
      const pool = matching.length > 0 ? matching : breaks;
      const first = await suggestion.locator('article h3:visible').innerText();
      expect(pool.map((item) => item.name)).toContain(first);
      if (matching.length > 0) {
        await expect(suggestion.locator('article')).toContainText(
          `Intensidad ${INTENSITY_LABEL[level]}`,
        );
      }
      const other = suggestion.getByRole('button', { name: 'Otra sugerencia' });
      if (pool.length > 1) {
        await other.click();
        await expect(suggestion.locator('article h3:visible')).not.toHaveText(first);
        const second = await suggestion.locator('article h3:visible').innerText();
        expect(pool.map((item) => item.name)).toContain(second);
      } else {
        await expect(other).toHaveCount(0);
      }
      await suggestion.getByRole('button', { name: 'Empezar pausa' }).click();
      await expect(page).toHaveURL(/\/pausas\/\d+$/);
    });
  }

  test('«Ver historial» y «Crear una meta» llevan a su sección (CA4)', async ({ page }) => {
    await page.goto('/inicio');
    await card(page, 'Actividad reciente').getByRole('link', { name: 'Ver historial' }).click();
    await expect(page).toHaveURL(/\/historial$/);
    await page.goto('/inicio');
    await card(page, 'Meta de la semana').getByRole('link', { name: 'Crear una meta' }).click();
    await expect(page).toHaveURL(/\/metas$/);
  });

  test('un 500 en el historial muestra el aviso y «Reintentar» recupera (error simulado)', async ({
    page,
  }) => {
    await seedActivity();
    let fail = true;
    await page.route('**/api/activity-history/user/*', (route) =>
      fail
        ? route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ success: false, message: 'Error interno', errors: [] }),
          })
        : route.continue(),
    );
    await page.goto('/inicio');
    await expect(page.locator('ab-api-alert .alert-danger')).toBeVisible();
    fail = false;
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(card(page, 'Hoy')).toContainText('2 pausas');
  });

  test('@mobile las tarjetas se apilan sin desbordar el ancho', async ({ page }) => {
    await page.setViewportSize({ width: 393, height: 851 });
    await createGoal(4);
    await createReminder();
    await seedActivity();
    await page.goto('/inicio');
    await expect(page.getByRole('heading', { level: 1, name: 'Hola, Qa' })).toBeVisible();
    await expect(card(page, 'Hoy')).toContainText('2 pausas');
    await expect(card(page, 'Actividad reciente').locator('li')).toHaveCount(3);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
    await page.screenshot({ path: test.info().outputPath(`m-inicio.png`), fullPage: true });
  });
});
