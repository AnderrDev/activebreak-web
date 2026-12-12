import { expect, test, type Page } from '@playwright/test';
import {
  activeBreaks,
  addHistory,
  bogotaDate,
  bogotaWeek,
  getTestUser,
  resetUserData,
  userApi,
  type TestUser,
} from './qa-progress-helpers';
import { login } from './support';

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** Expected «1 – 7 dic 2026» style label of a goal (independent of the app helper). */
function range(start: string, end: string): string {
  const [sy, sm, sd] = start.split('-').map(Number);
  const [ey, em, ed] = end.split('-').map(Number);
  if (sy !== ey) return `${sd} ${MONTHS[sm! - 1]} ${sy} – ${ed} ${MONTHS[em! - 1]} ${ey}`;
  if (sm !== em) return `${sd} ${MONTHS[sm! - 1]} – ${ed} ${MONTHS[em! - 1]} ${ey}`;
  return `${sd} – ${ed} ${MONTHS[em! - 1]} ${ey}`;
}

let user: TestUser;

test.beforeAll(async () => {
  user = await getTestUser('goals', 'Qa Metas', 'medium');
});

test.beforeEach(async ({ page }) => {
  await resetUserData(user);
  await login(page, user);
});

async function openGoals(page: Page): Promise<void> {
  await page.goto('/metas');
  await expect(page.getByRole('heading', { level: 1, name: 'Metas semanales' })).toBeVisible();
}

async function createGoalViaApi(target: number, start: string, end: string): Promise<number> {
  const api = await userApi(user);
  try {
    const response = await api.post('/goals', {
      userId: user.id,
      targetBreaks: target,
      startDate: start,
      endDate: end,
    });
    expect(response.status).toBe(201);
    return response.body.data.id as number;
  } finally {
    await api.dispose();
  }
}

test.describe('Metas semanales (FE-15)', () => {
  test('estado vacío y formulario con la semana actual propuesta (CA2)', async ({ page }) => {
    await openGoals(page);
    await expect(page).toHaveTitle(/Metas/);
    await expect(page.getByRole('heading', { name: 'Aún no tienes metas' })).toBeVisible();
    await page.getByRole('button', { name: 'Crear mi primera meta' }).click();
    const week = bogotaWeek();
    await expect(page.getByRole('heading', { level: 2, name: 'Nueva meta' })).toBeVisible();
    await expect(page.getByLabel('Pausas completadas objetivo')).toHaveValue('10');
    await expect(page.getByLabel('Inicio', { exact: true })).toHaveValue(week.start);
    await expect(page.getByLabel('Fin', { exact: true })).toHaveValue(week.end);
    await expect(page.getByRole('button', { name: 'Guardar meta' })).toBeVisible();
    await page.getByRole('button', { name: 'Cancelar' }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Nueva meta' })).toHaveCount(0);
  });

  test('crear una meta la muestra con su progreso y las pestañas filtran (CA1, CA2, CA3)', async ({
    page,
  }) => {
    await openGoals(page);
    await page.getByRole('button', { name: 'Nueva meta' }).click();
    await page.getByRole('button', { name: 'Guardar meta' }).click();
    const week = bogotaWeek();
    const card = page.locator('ab-goal-card');
    await expect(card).toHaveCount(1);
    await expect(card.getByRole('heading', { name: 'Meta: 10 pausas' })).toBeVisible();
    await expect(card).toContainText(range(week.start, week.end));
    await expect(card).toContainText('En curso');
    await expect(card).toContainText('0 completadas · 0 %');
    await expect(card.getByRole('progressbar')).toBeVisible();
    await expect(card.getByRole('button', { name: /^Editar/ })).toBeVisible();
    await expect(card.getByRole('button', { name: /^Eliminar/ })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Nueva meta' })).toHaveCount(0);

    // Tabs filter on the client.
    const tabs = ['Todas', 'En curso', 'Cumplidas', 'Vencidas'];
    for (const name of tabs) await expect(page.getByRole('button', { name })).toBeVisible();
    await page.getByRole('button', { name: 'Cumplidas' }).click();
    await expect(page.getByRole('heading', { name: 'No hay metas en este estado' })).toBeVisible();
    await expect(card).toHaveCount(0);
    await page.getByRole('button', { name: 'En curso' }).click();
    await expect(card).toHaveCount(1);
    await page.getByRole('button', { name: 'Todas' }).click();
    await expect(card).toHaveCount(1);
  });

  test('una meta cumplida se ve en «Cumplidas» y no ofrece «Editar» (CA1, CA3)', async ({
    page,
  }) => {
    const week = bogotaWeek();
    await createGoalViaApi(1, week.start, week.end);
    const [first] = await activeBreaks(user);
    await addHistory(user, {
      breakId: first!.id,
      completed: true,
      minutes: Math.min(first!.durationMinutes, 3),
    });
    await openGoals(page);
    const card = page.locator('ab-goal-card');
    await expect(card).toContainText('Meta: 1 pausa');
    await expect(card).toContainText('Cumplida');
    await expect(card).toContainText('1 completada · 100 %');
    await expect(card.getByRole('button', { name: /^Editar/ })).toHaveCount(0);
    await expect(card.getByRole('button', { name: /^Eliminar/ })).toBeVisible();
    await page.getByRole('button', { name: 'Cumplidas' }).click();
    await expect(card).toHaveCount(1);
    await page.getByRole('button', { name: 'En curso' }).click();
    await expect(card).toHaveCount(0);
  });

  test('las metas vencidas aparecen en «Vencidas» sin «Editar» (CA1, CA3; respuesta simulada)', async ({
    page,
  }) => {
    const goal = (id: number, status: string, completed: number, pct: number) => ({
      id,
      userId: user.id,
      targetBreaks: 5,
      startDate: '2026-11-02',
      endDate: '2026-11-08',
      status,
      active: true,
      completedBreaks: completed,
      progressPercentage: pct,
    });
    await page.route('**/api/goals/user/*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          message: 'Metas del usuario',
          data: [goal(901, 'expired', 2, 40), goal(902, 'completed', 5, 100)],
        }),
      }),
    );
    await openGoals(page);
    const card = page.locator('ab-goal-card');
    await expect(card).toHaveCount(2);
    await page.getByRole('button', { name: 'Vencidas' }).click();
    await expect(card).toHaveCount(1);
    await expect(card).toContainText('Vencida');
    await expect(card).toContainText('2 completadas · 40 %');
    await expect(card).toContainText('2 – 8 nov 2026');
    await expect(card.getByRole('button', { name: /^Editar/ })).toHaveCount(0);
  });

  test('una meta que se cruza con otra muestra el 409 en el formulario (CA3)', async ({ page }) => {
    const week = bogotaWeek();
    await createGoalViaApi(10, week.start, week.end);
    await openGoals(page);
    await page.getByRole('button', { name: 'Nueva meta' }).click();
    await page.getByRole('button', { name: 'Guardar meta' }).click();
    await expect(
      page.getByRole('alert').filter({ hasText: 'Ya tienes una meta activa' }),
    ).toBeVisible();
    // The form stays open and no second card is created.
    await expect(page.getByRole('heading', { level: 2, name: 'Nueva meta' })).toBeVisible();
    await expect(page.locator('ab-goal-card')).toHaveCount(1);
  });

  test('valida en el cliente: fin en el pasado, más de 7 días y objetivo fuera de rango (CA2)', async ({
    page,
  }) => {
    let posts = 0;
    await page.route('**/api/goals', (route) => {
      if (route.request().method() === 'POST') posts += 1;
      return route.continue();
    });
    await openGoals(page);
    await page.getByRole('button', { name: 'Nueva meta' }).click();
    const form = page.locator('ab-goal-form');
    const save = page.getByRole('button', { name: 'Guardar meta' });
    const week = bogotaWeek();

    // End date in the past.
    await form.getByLabel('Inicio', { exact: true }).fill(bogotaDate(-3));
    await form.getByLabel('Fin', { exact: true }).fill(bogotaDate(-1));
    await save.click();
    await expect(form.locator('.invalid-feedback, .text-danger').first()).toBeVisible();
    await expect(form).toContainText(/pasado/i);

    // More than 7 days.
    await form.getByLabel('Inicio', { exact: true }).fill(week.start);
    const tooLong = new Date(Date.parse(`${week.start}T00:00:00Z`) + 7 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    await form.getByLabel('Fin', { exact: true }).fill(tooLong);
    await save.click();
    await expect(form).toContainText(/7 días/);

    // Target out of range (0 and 51).
    await form.getByLabel('Fin', { exact: true }).fill(week.end);
    for (const value of ['0', '51']) {
      await form.getByLabel('Pausas completadas objetivo').fill(value);
      await save.click();
      await expect(form.locator('.invalid-feedback, .text-danger').first()).toBeVisible();
    }
    expect(posts).toBe(0);
  });

  test('editar una meta en curso cambia el objetivo y solo envía lo modificado (CA3)', async ({
    page,
  }) => {
    const week = bogotaWeek();
    await createGoalViaApi(10, week.start, week.end);
    let body: unknown;
    await page.route('**/api/goals/*', (route) => {
      if (route.request().method() === 'PUT') body = route.request().postDataJSON();
      return route.continue();
    });
    await openGoals(page);
    await page
      .locator('ab-goal-card')
      .getByRole('button', { name: /^Editar/ })
      .click();
    await expect(page.getByRole('heading', { level: 2, name: 'Editar meta' })).toBeVisible();
    await expect(page.getByLabel('Pausas completadas objetivo')).toHaveValue('10');
    await page.getByLabel('Pausas completadas objetivo').fill('12');
    await page.getByRole('button', { name: 'Guardar meta' }).click();
    await expect(page.locator('ab-goal-card')).toContainText('Meta: 12 pausas');
    await expect(page.locator('ab-goal-card')).toContainText('0 completadas');
    expect(body).toEqual({ targetBreaks: 12 });
  });

  test('eliminar pide confirmación; cancelar conserva la meta y confirmar la quita (CA4)', async ({
    page,
  }) => {
    const week = bogotaWeek();
    const id = await createGoalViaApi(7, week.start, week.end);
    await openGoals(page);
    const card = page.locator('ab-goal-card');
    await card.getByRole('button', { name: /^Eliminar/ }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: '¿Eliminar esta meta?' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(card).toHaveCount(1);

    await card.getByRole('button', { name: /^Eliminar/ }).click();
    const deleted = page.waitForResponse(
      (r) => r.url().endsWith(`/api/goals/${id}`) && r.request().method() === 'DELETE',
    );
    await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click();
    expect((await deleted).status()).toBe(200);
    await expect(card).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Aún no tienes metas' })).toBeVisible();
  });

  test('un error del servidor al cargar muestra el aviso y «Reintentar» recupera la lista', async ({
    page,
  }) => {
    const week = bogotaWeek();
    await createGoalViaApi(4, week.start, week.end);
    let fail = true;
    await page.route('**/api/goals/user/*', (route) =>
      fail
        ? route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ success: false, message: 'Error interno', errors: [] }),
          })
        : route.continue(),
    );
    await openGoals(page);
    await expect(page.locator('ab-api-alert .alert-danger')).toBeVisible();
    fail = false;
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.locator('ab-goal-card')).toContainText('Meta: 4 pausas');
  });

  test('@mobile lista, chips y hoja de «Nueva» sin desbordar', async ({ page }) => {
    await page.setViewportSize({ width: 393, height: 851 });
    const week = bogotaWeek();
    await createGoalViaApi(5, week.start, week.end);
    await openGoals(page);
    await expect(page.locator('ab-goal-card')).toContainText('Meta: 5 pausas');
    // Chips on one line.
    const chips = page.locator('ab-filter-chips .ab-chip');
    await expect(chips).toHaveCount(4);
    const tops = await chips.evaluateAll((items) =>
      items.map((item) => Math.round(item.getBoundingClientRect().top)),
    );
    expect(new Set(tops).size).toBe(1);
    await page.screenshot({
      path: test.info().outputPath('m-metas.png'),
      fullPage: true,
    });
    // The create form is a bottom sheet, not an inline card.
    await page.getByRole('button', { name: 'Nueva meta' }).click();
    const sheet = page.getByRole('dialog');
    await expect(sheet.getByRole('heading', { name: 'Nueva meta' })).toBeVisible();
    await expect(sheet.locator('ab-goal-form')).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Crear meta' })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
    await page.screenshot({
      path: test.info().outputPath('m-metas-form.png'),
      fullPage: true,
    });
    await sheet.getByRole('button', { name: 'Cancelar' }).click();
    await expect(sheet).toBeHidden();

    // Delete from the «⋯» menu keeps the confirmation.
    await page
      .locator('ab-goal-card')
      .getByRole('button', { name: /^Más acciones/ })
      .click();
    await page.locator('.dropdown-menu.show .dropdown-item', { hasText: 'Eliminar' }).click();
    await expect(
      page.getByRole('dialog').getByRole('heading', { name: '¿Eliminar esta meta?' }),
    ).toBeVisible();
  });
});
