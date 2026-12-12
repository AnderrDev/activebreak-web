import { expect, test, type Page } from '@playwright/test';
import {
  activeBreaks,
  addHistory,
  bogotaDate,
  bogotaDateTime,
  createTempBreak,
  getTestUser,
  resetUserData,
  retireBreak,
  userApi,
  type CatalogBreak,
  type TestUser,
} from './qa-progress-helpers';
import { adminCredentials, login } from './support';

let user: TestUser;
let breaks: CatalogBreak[];

test.beforeAll(async () => {
  user = await getTestUser('history', 'Qa Historial', 'low');
  breaks = await activeBreaks(user);
});

test.beforeEach(async ({ page }) => {
  await resetUserData(user);
  await login(page, user);
});

async function openHistory(page: Page): Promise<void> {
  await page.goto('/historial');
  await expect(page.getByRole('heading', { level: 1, name: 'Historial' })).toBeVisible();
}

/** Four records: today, 2, 20 and 60 days ago (desktop table rows are newest first). */
async function seedFour(): Promise<void> {
  const [a, b, c] = breaks;
  await addHistory(user, { breakId: a!.id, completed: true, minutes: 2 });
  await addHistory(user, {
    breakId: b!.id,
    completed: true,
    minutes: 3,
    performedAt: bogotaDateTime(2, 8),
  });
  await addHistory(user, {
    breakId: c!.id,
    completed: false,
    minutes: 0,
    performedAt: bogotaDateTime(20, 8),
  });
  await addHistory(user, {
    breakId: a!.id,
    completed: true,
    minutes: 1,
    performedAt: bogotaDateTime(60, 8),
  });
}

const stat = (page: Page, label: string) => page.locator('ab-stat-card').filter({ hasText: label });

test.describe('Historial (FE-16)', () => {
  test('sin registros muestra el estado vacío con «Hacer una pausa» (CA1)', async ({ page }) => {
    await openHistory(page);
    await expect(page.getByRole('heading', { name: 'Aún no hay pausas aquí' })).toBeVisible();
    // One «Hacer una pausa» only: the empty state's (the header one needs records).
    await expect(page.getByRole('link', { name: 'Hacer una pausa' })).toHaveAttribute(
      'href',
      '/pausas',
    );
    await expect(page.getByRole('link', { name: 'Registrar una pausa' })).toHaveCount(0);
    await page.getByRole('link', { name: 'Hacer una pausa' }).click();
    await expect(page).toHaveURL(/\/pausas$/);
  });

  test('rangos 7 días / 30 días / Todo recalculan las cuatro estadísticas (CA1)', async ({
    page,
  }) => {
    await seedFour();
    await openHistory(page);
    for (const name of ['7 días', '30 días', 'Todo']) {
      await expect(page.getByRole('button', { name })).toBeVisible();
    }
    // Default range: 7 days (today + 2 days ago).
    await expect(page.locator('tbody tr')).toHaveCount(2);
    await expect(stat(page, 'Pausas registradas')).toContainText('2');
    await expect(stat(page, 'Completadas')).toContainText('2');
    await expect(stat(page, 'Completadas')).toContainText('100 %');
    await expect(stat(page, 'Minutos en movimiento')).toContainText('5');
    await expect(stat(page, 'Días activos')).toContainText('2 de 7');

    await page.getByRole('button', { name: '30 días' }).click();
    await expect(page.locator('tbody tr')).toHaveCount(3);
    await expect(stat(page, 'Pausas registradas')).toContainText('3');
    await expect(stat(page, 'Completadas')).toContainText('67 %');
    await expect(stat(page, 'Minutos en movimiento')).toContainText('5');
    await expect(stat(page, 'Días activos')).toContainText('3 de 30');

    await page.getByRole('button', { name: 'Todo' }).click();
    await expect(page.getByRole('button', { name: 'Todo' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByRole('button', { name: '7 días' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await expect(page.locator('tbody tr')).toHaveCount(4);
    await expect(stat(page, 'Pausas registradas')).toContainText('4');
    await expect(stat(page, 'Completadas')).toContainText('75 %');
    await expect(stat(page, 'Minutos en movimiento')).toContainText('6');
    await expect(stat(page, 'Días activos')).toContainText('4 de 61');
  });

  test('la tabla muestra fecha de Bogotá, nombre, duración y estado, de más reciente a más antigua (CA1, CA2)', async ({
    page,
  }) => {
    await seedFour();
    await openHistory(page);
    await page.getByRole('button', { name: 'Todo' }).click();
    for (const column of ['Fecha y hora', 'Pausa', 'Duración real', 'Estado']) {
      await expect(page.getByRole('columnheader', { name: column })).toBeVisible();
    }
    const rows = page.locator('tbody tr');
    await expect(rows).toHaveCount(4);
    const [a, b, c] = breaks;
    await expect(rows.nth(0)).toContainText(a!.name);
    await expect(rows.nth(0)).toContainText('2 min');
    await expect(rows.nth(0)).toContainText('Completada');
    await expect(rows.nth(1)).toContainText(b!.name);
    await expect(rows.nth(2)).toContainText(c!.name);
    await expect(rows.nth(2)).toContainText('0 min');
    await expect(rows.nth(2)).toContainText('No completada');
    // 2 days ago at 08:00 Bogotá, regardless of the machine time zone.
    const [y, m, d] = bogotaDate(-2).split('-');
    await expect(rows.nth(1)).toContainText(`${d}/${m}/${y} 08:00`);
    const [y2, m2, d2] = bogotaDate(-60).split('-');
    await expect(rows.nth(3)).toContainText(`${d2}/${m2}/${y2} 08:00`);
  });

  test('el nombre de una pausa retirada (inactiva) no se pierde (CA2)', async ({ page }) => {
    const temp = await createTempBreak(adminCredentials());
    try {
      await addHistory(user, { breakId: temp.id, completed: true, minutes: 2 });
    } finally {
      await retireBreak(temp.adminToken, temp.id);
    }
    await openHistory(page);
    await expect(page.locator('tbody tr')).toContainText(temp.name);
  });

  test('un rango sin registros muestra «Sin pausas en este rango» (CA1)', async ({ page }) => {
    await addHistory(user, {
      breakId: breaks[0]!.id,
      completed: true,
      minutes: 1,
      performedAt: bogotaDateTime(40, 8),
    });
    await openHistory(page);
    await expect(page.getByRole('heading', { name: 'Sin pausas en este rango' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Hacer una pausa' })).toBeVisible();
    await page.getByRole('button', { name: 'Todo' }).click();
    await expect(page.locator('tbody tr')).toHaveCount(1);
  });

  test('eliminar pide confirmación y es un borrado físico (CA3)', async ({ page }) => {
    await seedFour();
    await openHistory(page);
    const rows = page.locator('tbody tr');
    await expect(rows).toHaveCount(2);
    const name = breaks[0]!.name;
    await rows
      .first()
      .getByRole('button', { name: /^Eliminar/ })
      .click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: '¿Eliminar este registro?' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(rows).toHaveCount(2);

    await rows
      .first()
      .getByRole('button', { name: /^Eliminar/ })
      .click();
    const deleted = page.waitForResponse(
      (r) => /\/api\/activity-history\/\d+$/.test(r.url()) && r.request().method() === 'DELETE',
    );
    await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click();
    expect((await deleted).status()).toBe(200);
    await expect(rows).toHaveCount(1);
    await expect(stat(page, 'Pausas registradas')).toContainText('1');
    // Physically gone from the API.
    const api = await userApi(user);
    const all = await api.get<{ breakId: number }[]>(`/activity-history/user/${user.id}`);
    await api.dispose();
    expect(all).toHaveLength(3);
    expect(name).toBeTruthy();
  });

  test('un 500 al cargar muestra el aviso y «Reintentar» recupera (error simulado)', async ({
    page,
  }) => {
    await addHistory(user, { breakId: breaks[0]!.id, completed: true, minutes: 1 });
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
    await openHistory(page);
    await expect(page.locator('ab-api-alert .alert-danger')).toBeVisible();
    fail = false;
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.locator('tbody tr')).toHaveCount(1);
  });

  test('desktop: captura de referencia', async ({ page }) => {
    await seedFour();
    await openHistory(page);
    await page.getByRole('button', { name: 'Todo' }).click();
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.screenshot({ path: test.info().outputPath(`d-historial.png`), fullPage: true });
  });

  test('con registros el encabezado ofrece «Hacer una pausa» hacia el catálogo (M-07)', async ({
    page,
  }) => {
    await seedFour();
    await openHistory(page);
    await expect(page.getByRole('link', { name: 'Hacer una pausa' })).toHaveAttribute(
      'href',
      '/pausas',
    );
  });

  test('@mobile usa chips, agrupa por día, oculta «Días activos» y elimina desde el menú ⋯', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await seedFour();
    await openHistory(page);
    await expect(page.locator('table')).toBeHidden();
    await expect(page.getByRole('radio', { name: '7 días' })).toBeChecked();
    // Today and 2 days ago: two day groups with one row each.
    await expect(page.getByRole('heading', { level: 2, name: 'Hoy' })).toBeVisible();
    const items = page.locator('ul.list-group > li');
    await expect(items).toHaveCount(2);
    await expect(items.first()).toContainText(breaks[0]!.name);
    await expect(items.first()).toContainText('2 min');
    await expect(items.first()).toContainText('Completada');
    await expect(items.first().getByRole('button', { name: /^Eliminar/ })).toHaveCount(0);
    await expect(stat(page, 'Días activos')).toBeHidden();
    await expect(stat(page, 'Registradas')).toBeVisible();
    // M-17: no tile text spills out of its tile.
    const spills = await page.evaluate(() =>
      Array.from(document.querySelectorAll('ab-stat-card .card')).some((card) =>
        Array.from(card.querySelectorAll('p')).some((p) => p.scrollWidth > card.clientWidth),
      ),
    );
    expect(spills).toBe(false);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
    await page.screenshot({ path: test.info().outputPath(`m-historial.png`), fullPage: true });
    await items
      .first()
      .getByRole('button', { name: /^Más acciones/ })
      .click();
    await page.locator('.dropdown-menu.show .dropdown-item', { hasText: 'Eliminar' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click();
    await expect(items).toHaveCount(1);
  });
});
