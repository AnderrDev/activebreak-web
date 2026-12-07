import { expect, test, type Page } from '@playwright/test';
import {
  AdminApi,
  confirmDialog,
  discardChanges,
  letters,
  trackConsoleErrors,
} from './qa-catalog-admin-helpers';
import { adminCredentials, login } from './support';

const SUFFIX = `Qaca${letters(5)}`;
const nameOf = (label: string): string => `${label} ${SUFFIX}`;

let api: AdminApi;

test.beforeAll(async () => {
  api = await AdminApi.create();
});

test.afterAll(async () => {
  await api.cleanup(SUFFIX);
});

test.beforeEach(async ({ page }) => {
  await login(page, adminCredentials());
});

async function openCategories(page: Page): Promise<void> {
  await page.goto('/admin/categorias');
  await expect(page.getByRole('heading', { level: 1, name: 'Categorías de pausa' })).toBeVisible();
  await expect(page.getByRole('table').getByRole('row').nth(1)).toBeVisible();
}

const row = (page: Page, name: string) => page.getByRole('row').filter({ hasText: name });
const formDialog = (page: Page) =>
  page.getByRole('dialog', { name: /Nueva categoría|Editar categoría/ });
const openNew = (page: Page) =>
  page.getByRole('button', { name: 'Nueva categoría' }).first().click();

async function fillCategory(page: Page, name: string, description?: string): Promise<void> {
  await page.getByLabel('Nombre', { exact: true }).fill(name);
  if (description !== undefined) await page.getByLabel('Descripción (opcional)').fill(description);
}

test.describe('FE-22 · Admin · Categorías', () => {
  test('lists categories with the documented columns and the active break count per category', async ({
    page,
  }) => {
    const errors = trackConsoleErrors(page);
    await openCategories(page);
    const headers = page.getByRole('columnheader');
    for (const text of ['Nombre', 'Descripción', 'Pausas activas', 'Estado']) {
      await expect(headers.filter({ hasText: text })).toHaveCount(1);
    }
    // The form is a modal opened by «Nueva categoría»: the table keeps the full width.
    await expect(page.getByRole('button', { name: 'Nueva categoría' })).toBeVisible();
    await expect(formDialog(page)).toHaveCount(0);

    // «Pausas activas» is counted in the client: compare with the API.
    const [categories, breaks] = await Promise.all([api.categories(), api.breaks()]);
    expect(categories.length).toBeGreaterThanOrEqual(4);
    for (const category of categories.filter((c) => !c.name.includes('Qaca'))) {
      const expected = breaks.filter((b) => b.categoryId === category.id && b.active).length;
      const cells = row(page, category.name).first().getByRole('cell');
      await expect(cells.nth(1)).toHaveText(String(expected));
    }
    await page.screenshot({
      path: test.info().outputPath('categories-desktop.png'),
      fullPage: true,
    });
    expect(errors).toEqual([]);
  });

  test('client validation: name pattern and length, description length', async ({ page }) => {
    await openCategories(page);
    await openNew(page);
    const save = page.getByRole('button', { name: 'Guardar categoría' });
    await save.click();
    await expect(page.locator('.invalid-feedback').filter({ hasText: /\S/ }).first()).toBeVisible();
    await fillCategory(page, 'Ab');
    await save.click();
    await expect(page.locator('.invalid-feedback').filter({ hasText: /\S/ }).first()).toBeVisible();
    await fillCategory(page, 'Cuello 123');
    await save.click();
    await expect(page.locator('.invalid-feedback').filter({ hasText: /\S/ }).first()).toBeVisible();
    await fillCategory(page, nameOf('Valida'), 'x'.repeat(501));
    await save.click();
    await expect(page.locator('.invalid-feedback').filter({ hasText: /\S/ }).first()).toBeVisible();
  });

  test('creates, edits, rejects a duplicate (409) and the catalog reflects it', async ({
    page,
  }) => {
    const errors = trackConsoleErrors(page);
    await openCategories(page);
    await openNew(page);
    const name = nameOf('Nueva');
    await fillCategory(page, name, 'Descripción de prueba');
    await page.getByRole('button', { name: 'Guardar categoría' }).click();

    // Toast (the $localize crash was fixed: it must render and not log errors).
    await expect(page.getByText(/Categoría creada exitosamente/)).toBeVisible();
    await expect(row(page, name)).toBeVisible();
    await expect(row(page, name).getByRole('cell').nth(1)).toHaveText('0');
    await expect(row(page, name).getByText('Activo', { exact: true })).toBeVisible();
    // The modal closes after saving.
    await expect(formDialog(page)).toBeHidden();

    // Duplicate, different case (API: case-insensitive): the modal stays open with the error.
    await openNew(page);
    await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue('');
    await fillCategory(page, name.toUpperCase());
    await page.getByRole('button', { name: 'Guardar categoría' }).click();
    await expect(
      page.getByRole('alert').filter({ hasText: 'Ya existe una categoría con ese nombre' }),
    ).toBeVisible();

    // Same with the seeded «Cuello» in lower case.
    await fillCategory(page, 'cuello');
    await page.getByRole('button', { name: 'Guardar categoría' }).click();
    await expect(
      page.getByRole('alert').filter({ hasText: 'Ya existe una categoría con ese nombre' }),
    ).toBeVisible();

    // Close the modal (it has unsaved changes), then edit: change the description.
    await formDialog(page).getByRole('button', { name: 'Cancelar' }).click();
    await discardChanges(page);
    await expect(formDialog(page)).toBeHidden();
    await page.getByRole('button', { name: `Editar ${name}` }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Editar categoría' })).toBeVisible();
    await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue(name);
    await page.getByLabel('Descripción (opcional)').fill('Descripción editada QA');
    await page.getByRole('button', { name: 'Guardar categoría' }).click();
    await expect(page.getByText(/actualizada correctamente/i)).toBeVisible();
    await expect(row(page, name)).toContainText('Descripción editada QA');
    // After saving, the modal closes.
    await expect(formDialog(page)).toBeHidden();
    // «Cancelar» with unsaved changes asks first; «Descartar» closes without saving.
    await page.getByRole('button', { name: `Editar ${name}` }).click();
    await page.getByLabel('Descripción (opcional)').fill('No debe guardarse');
    await formDialog(page).getByRole('button', { name: 'Cancelar' }).click();
    await discardChanges(page);
    await expect(formDialog(page)).toBeHidden();
    await expect(row(page, name)).not.toContainText('No debe guardarse');

    // The user-facing catalog (SPA navigation, CatalogStore already loaded) lists it.
    await page.getByRole('link', { name: 'Pausas', exact: true }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: 'Pausas activas' })).toBeVisible();
    await expect(
      page.getByLabel('Categoría', { exact: true }).locator('option', { hasText: name }),
    ).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test('the modal ignores a backdrop click and shows the unsaved-changes question on Esc (FE-36)', async ({
    page,
  }, testInfo) => {
    await openCategories(page);
    await openNew(page);
    await fillCategory(page, nameOf('Borrador'));
    if (testInfo.project.name === 'desktop') {
      await page.mouse.click(5, 5); // on the dimmed backdrop
      await expect(formDialog(page)).toBeVisible();
    }
    await page.keyboard.press('Escape');
    const discard = page.getByRole('dialog', { name: '¿Descartar los cambios?' });
    await expect(discard).toBeVisible();
    await discard.getByRole('button', { name: 'Seguir editando' }).click();
    await expect(formDialog(page)).toBeVisible();
    await formDialog(page).getByRole('button', { name: 'Cerrar' }).click();
    await discardChanges(page);
    await expect(formDialog(page)).toBeHidden();
  });

  test('deactivating a category with active breaks gives 409; without them it deactivates and reactivates', async ({
    page,
  }) => {
    const category = await api.createCategory(nameOf('Conpausa'));
    const item = await api.createBreak(`Pausa uno ${SUFFIX}`, category.id);
    await openCategories(page);

    await expect(row(page, category.name).getByRole('cell').nth(1)).toHaveText('1');

    // Cancel keeps it.
    await page.getByRole('button', { name: `Desactivar ${category.name}` }).click();
    const deactivate = page.getByRole('dialog', {
      name: `¿Desactivar la categoría «${category.name}»?`,
    });
    await expect(deactivate).toBeVisible();
    await deactivate.getByRole('button', { name: 'Cancelar' }).click();
    await expect(deactivate).toBeHidden();
    await expect(row(page, category.name).getByText('Activo', { exact: true })).toBeVisible();

    // Confirm → 409 shown as is.
    await page.getByRole('button', { name: `Desactivar ${category.name}` }).click();
    await confirmDialog(page, 'Desactivar');
    await expect(
      page
        .getByRole('alert')
        .filter({ hasText: /No se puede desactivar la categoría: tiene 1 pausa\(s\) activa\(s\)/ }),
    ).toBeVisible();
    await expect(row(page, category.name).getByText('Activo', { exact: true })).toBeVisible();

    // Retire the break (API), reload, now it can be deactivated.
    expect((await api.call('DELETE', `/active-breaks/${item.id}`)).status).toBe(200);
    await openCategories(page);
    await expect(row(page, category.name).getByRole('cell').nth(1)).toHaveText('0');
    await page.getByRole('button', { name: `Desactivar ${category.name}` }).click();
    await confirmDialog(page, 'Desactivar');
    await expect(page.getByText(/Categoría eliminada correctamente/)).toBeVisible();
    await expect(row(page, category.name).getByText('Inactivo', { exact: true })).toBeVisible();

    // Catalog no longer lists it.
    await page.getByRole('link', { name: 'Pausas', exact: true }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: 'Pausas activas' })).toBeVisible();
    await expect(page.getByLabel('Categoría', { exact: true }).locator('option')).not.toHaveText([
      category.name,
    ]);
    await expect(
      page.getByLabel('Categoría', { exact: true }).locator('option', { hasText: category.name }),
    ).toHaveCount(0);

    // Reactivate from the admin list.
    await page.goto('/admin/categorias');
    await page.getByRole('button', { name: `Reactivar ${category.name}` }).click();
    await expect(row(page, category.name).getByText('Activo', { exact: true })).toBeVisible();
  });

  test('shows the API error with a retry button when the list fails (500)', async ({ page }) => {
    await page.route('**/api/break-categories', (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ success: false, message: 'Error interno', errors: [] }),
          })
        : route.continue(),
    );
    await page.goto('/admin/categorias');
    await expect(page.getByRole('alert').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();
    await page.unroute('**/api/break-categories');
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByRole('table')).toBeVisible();
  });

  test('empty list shows «Aún no hay categorías»', async ({ page }) => {
    await page.route('**/api/break-categories', (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ success: true, message: 'ok', data: [] }),
          })
        : route.continue(),
    );
    await page.goto('/admin/categorias');
    await expect(page.getByText('Aún no hay categorías')).toBeVisible();
  });

  test('regular users cannot open the admin screen', async ({ page, context }) => {
    await context.clearCookies();
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });
    const { userCredentials } = await import('./support');
    await page.goto('/login');
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });
    await login(page, userCredentials());
    await page.goto('/admin/categorias');
    await expect(page.getByRole('heading', { level: 1, name: 'Categorías de pausa' })).toBeHidden();
  });

  test('@mobile renders a list instead of the table and keeps the form usable', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'mobile layout only');
    await page.goto('/admin/categorias');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Categorías de pausa' }),
    ).toBeVisible();
    await expect(page.getByRole('list', { name: 'Categorías de pausa' })).toBeVisible();
    await expect(page.getByRole('table')).toBeHidden();
    await expect(page.getByText(/Pausas activas: \d+/).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /^Más acciones de / }).first()).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
    await page.screenshot({
      path: test.info().outputPath('categories-mobile.png'),
      fullPage: true,
    });
  });
});
