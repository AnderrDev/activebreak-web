import { expect, test, type Page } from '@playwright/test';
import { adminCredentials } from './support';
import {
  adminToken,
  apiCall,
  confirmDialog,
  discardChanges,
  loginAs,
  rand,
} from './qa-people-helpers';

/** Admin · Roles (FE-20). Creates custom roles with a unique suffix and deactivates them. */
const suffix = rand(4);
const ROLE = `qa_rol_${suffix}`;
const ROLE_RENAMED = `qa_rol_${suffix}_dos`;
const ROLE_DESCRIPTION = 'Rol de prueba QA';

let token: string;

const rowOf = (page: Page, text: string) => page.locator('tr', { hasText: text });
const panel = (page: Page) => page.getByRole('dialog', { name: /Nuevo rol|Editar rol/ });
const openNew = (page: Page) => page.getByRole('button', { name: 'Nuevo rol' }).first().click();
const nextWrite = (page: Page, method: 'POST' | 'PUT' | 'DELETE') =>
  page.waitForRequest((r) => r.method() === method && /\/api\/roles(\/\d+)?$/.test(r.url()));

async function openRoles(page: Page): Promise<void> {
  await loginAs(page, adminCredentials());
  await page.goto('/admin/roles');
  await expect(page.getByRole('heading', { name: 'Roles', level: 1 })).toBeVisible();
  await expect(rowOf(page, 'admin').first()).toBeVisible();
}

test.describe('Admin · Roles (FE-20)', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async ({ request }) => {
    token = await adminToken(request);
  });

  test.afterAll(async ({ request }) => {
    const roles = await apiCall(request, token, 'GET', '/roles');
    for (const role of roles.body.data as { id: number; name: string; active: boolean }[]) {
      if (role.name.startsWith(`qa_rol_${suffix}`) && role.active) {
        await apiCall(request, token, 'DELETE', `/roles/${role.id}`);
      }
    }
  });

  test('muestra cabecera, columnas, roles del sistema y el aviso informativo (CA2, CA3)', async ({
    page,
  }) => {
    await openRoles(page);
    await expect(page.getByRole('button', { name: 'Nuevo rol' }).first()).toBeVisible();
    await expect(page.getByRole('columnheader')).toHaveText([
      'Nombre',
      'Descripción',
      'Tipo',
      'Estado',
      'Acciones',
    ]);
    for (const name of ['user', 'admin']) {
      const row = page
        .locator('tbody tr')
        .filter({ has: page.getByRole('cell', { name, exact: true }) });
      await expect(row).toContainText('Sistema');
      await expect(row).toContainText('Activo');
      await expect(row.getByRole('button', { name: `Editar el rol ${name}` })).toBeVisible();
      await expect(row.getByRole('button', { name: /Desactivar/ })).toHaveCount(0);
    }
    await expect(
      page.getByRole('note').filter({ hasText: 'Los roles personalizados' }),
    ).toContainText('un wellness_manager se comporta como user');
    // The form is a modal opened by «Nuevo rol»: the table keeps the full width.
    await expect(panel(page)).toHaveCount(0);
    await openNew(page);
    await expect(panel(page).getByRole('heading', { name: 'Nuevo rol' })).toBeVisible();
    await expect(panel(page).getByRole('button', { name: 'Guardar rol' })).toBeVisible();
  });

  test('un rol del sistema tiene nombre y switch deshabilitados (CA2)', async ({ page }) => {
    await openRoles(page);
    await page.getByRole('button', { name: 'Editar el rol admin' }).click();
    await expect(panel(page).getByRole('heading', { name: 'Editar rol' })).toBeVisible();
    await expect(page.getByLabel('Nombre', { exact: true })).toBeDisabled();
    await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue('admin');
    await expect(page.getByRole('switch', { name: 'Activo' })).toBeDisabled();
    await expect(page.getByLabel('Descripción')).toBeEnabled();
    await expect(page.getByRole('note').filter({ hasText: 'Es un rol del sistema' })).toBeVisible();
    // Saving without changes sends nothing.
    let writes = 0;
    page.on('request', (r) => {
      if (r.method() !== 'GET') writes += 1;
    });
    await page.getByRole('button', { name: 'Guardar rol' }).click();
    await expect(page.locator('.toast')).toContainText('No hay cambios para guardar.');
    expect(writes).toBe(0);
  });

  test('el nombre exige minúsculas con guion bajo y no llama a la API si es inválido (CA1)', async ({
    page,
  }) => {
    await openRoles(page);
    await openNew(page);
    let posts = 0;
    page.on('request', (r) => {
      if (r.method() === 'POST') posts += 1;
    });
    const name = page.getByLabel('Nombre', { exact: true });
    await page.getByRole('button', { name: 'Guardar rol' }).click();
    await expect(name).toHaveClass(/is-invalid/);
    for (const invalid of [
      'Mayusculas',
      'con espacio',
      'con_tílde',
      'ab',
      '_inicio',
      'fin_',
      'a1b2c',
    ]) {
      await name.fill(invalid);
      await page.getByRole('button', { name: 'Guardar rol' }).click();
      await expect(name, `«${invalid}» debe ser inválido`).toHaveClass(/is-invalid/);
    }
    await name.fill('x'.repeat(41));
    await page.getByRole('button', { name: 'Guardar rol' }).click();
    await expect(name).toHaveClass(/is-invalid/);
    await name.fill('wellness_manager');
    await expect(name).not.toHaveClass(/is-invalid/);
    expect(posts).toBe(0);
  });

  test('crea un rol personalizado: cuerpo, toast y fila «Personalizado» (CA1)', async ({
    page,
  }) => {
    await openRoles(page);
    await page.getByRole('button', { name: 'Nuevo rol' }).first().click();
    await page.getByLabel('Nombre', { exact: true }).fill(ROLE);
    await page.getByLabel('Descripción').fill(ROLE_DESCRIPTION);
    const [req] = await Promise.all([
      nextWrite(page, 'POST'),
      page.getByRole('button', { name: 'Guardar rol' }).click(),
    ]);
    expect(req.postDataJSON()).toEqual({ name: ROLE, description: ROLE_DESCRIPTION, active: true });
    await expect(page.locator('.toast')).toContainText('Rol creado exitosamente');
    const row = rowOf(page, ROLE);
    await expect(row).toContainText(ROLE_DESCRIPTION);
    await expect(row).toContainText('Personalizado');
    await expect(row).toContainText('Activo');
    await expect(row.getByRole('button', { name: `Desactivar el rol ${ROLE}` })).toBeVisible();
    // The modal closes after saving.
    await expect(panel(page)).toBeHidden();
  });

  test('un nombre repetido (409) se muestra tal cual en una alerta (CA1)', async ({ page }) => {
    await openRoles(page);
    await openNew(page);
    await page.getByLabel('Nombre', { exact: true }).fill(ROLE.toUpperCase().toLowerCase());
    await page.getByRole('button', { name: 'Guardar rol' }).click();
    // The modal stays open with the server message.
    await expect(panel(page).getByRole('alert')).toContainText('Ya existe un rol con ese nombre');
    await expect(rowOf(page, ROLE)).toHaveCount(1);
  });

  test('el modal pide confirmar al descartar cambios y no se cierra con el fondo (FE-36)', async ({
    page,
  }, testInfo) => {
    await openRoles(page);
    await openNew(page);
    await expect(panel(page)).toBeVisible();
    // A pristine form closes without asking.
    await panel(page).getByRole('button', { name: 'Cancelar' }).click();
    await expect(panel(page)).toBeHidden();

    await openNew(page);
    await page.getByLabel('Nombre', { exact: true }).fill('borrador_qa');
    if (testInfo.project.name === 'desktop') {
      await page.mouse.click(5, 5); // on the dimmed backdrop
      await expect(panel(page)).toBeVisible();
    }
    await panel(page).getByRole('button', { name: 'Cancelar' }).click();
    const discard = page.getByRole('dialog', { name: '¿Descartar los cambios?' });
    await expect(discard).toBeVisible();
    await discard.getByRole('button', { name: 'Seguir editando' }).click();
    await expect(discard).toBeHidden();
    await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue('borrador_qa');
    await page.keyboard.press('Escape');
    await discardChanges(page);
    await expect(panel(page)).toBeHidden();
  });

  test('editar solo la descripción envía solo description (CA1)', async ({ page }) => {
    await openRoles(page);
    await page.getByRole('button', { name: `Editar el rol ${ROLE}` }).click();
    await expect(page.getByLabel('Nombre', { exact: true })).toBeEnabled();
    await expect(page.getByRole('switch', { name: 'Activo' })).toBeEnabled();
    await page.getByLabel('Descripción').fill('Descripción cambiada');
    const [req] = await Promise.all([
      nextWrite(page, 'PUT'),
      page.getByRole('button', { name: 'Guardar rol' }).click(),
    ]);
    expect(req.postDataJSON()).toEqual({ description: 'Descripción cambiada' });
    await expect(page.locator('.toast')).toContainText('Rol actualizado correctamente');
    await expect(rowOf(page, ROLE)).toContainText('Descripción cambiada');
  });

  test('renombrar envía solo name (CA1)', async ({ page }) => {
    await openRoles(page);
    await page.getByRole('button', { name: `Editar el rol ${ROLE}` }).click();
    await page.getByLabel('Nombre', { exact: true }).fill(ROLE_RENAMED);
    const [req] = await Promise.all([
      nextWrite(page, 'PUT'),
      page.getByRole('button', { name: 'Guardar rol' }).click(),
    ]);
    expect(req.postDataJSON()).toEqual({ name: ROLE_RENAMED });
    await expect(rowOf(page, ROLE_RENAMED)).toBeVisible();
  });

  test('renombrar a un nombre existente (409) se muestra tal cual y no cambia la fila (CA1)', async ({
    page,
  }) => {
    await openRoles(page);
    await page.getByRole('button', { name: `Editar el rol ${ROLE_RENAMED}` }).click();
    await page.getByLabel('Nombre', { exact: true }).fill('user');
    await page.getByRole('button', { name: 'Guardar rol' }).click();
    await expect(panel(page).getByRole('alert')).toBeVisible();
    await expect(rowOf(page, ROLE_RENAMED)).toBeVisible();
  });

  test('Desactivar: cancelar no hace nada; confirmar llama a DELETE (CA1)', async ({ page }) => {
    await openRoles(page);
    let deletes = 0;
    page.on('request', (r) => {
      if (r.method() === 'DELETE') deletes += 1;
    });
    await page.getByRole('button', { name: `Desactivar el rol ${ROLE_RENAMED}` }).click();
    const dialog = page.getByRole('dialog', { name: `¿Desactivar el rol ${ROLE_RENAMED}?` });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toBeHidden();
    expect(deletes).toBe(0);

    await page.getByRole('button', { name: `Desactivar el rol ${ROLE_RENAMED}` }).click();
    const [req] = await Promise.all([nextWrite(page, 'DELETE'), confirmDialog(page, 'Desactivar')]);
    expect(req.method()).toBe('DELETE');
    await expect(page.locator('.toast')).toContainText('Rol eliminado correctamente');
    await expect(rowOf(page, ROLE_RENAMED)).toContainText('Inactivo');
  });

  test('Activar un rol inactivo envía active:true (CA1)', async ({ page }) => {
    await openRoles(page);
    const [req] = await Promise.all([
      nextWrite(page, 'PUT'),
      page.getByRole('button', { name: `Activar el rol ${ROLE_RENAMED}` }).click(),
    ]);
    expect(req.postDataJSON()).toEqual({ active: true });
    await expect(page.locator('.toast')).toContainText('Rol actualizado correctamente');
    await expect(rowOf(page, ROLE_RENAMED)).toContainText('Activo');
  });

  test('el switch Activo desactiva desde el panel (CA1)', async ({ page }) => {
    await openRoles(page);
    await page.getByRole('button', { name: `Editar el rol ${ROLE_RENAMED}` }).click();
    await page.getByRole('switch', { name: 'Activo' }).uncheck();
    const [req] = await Promise.all([
      nextWrite(page, 'PUT'),
      page.getByRole('button', { name: 'Guardar rol' }).click(),
    ]);
    expect(req.postDataJSON()).toEqual({ active: false });
    await expect(rowOf(page, ROLE_RENAMED)).toContainText('Inactivo');
  });

  test('el 409 «tiene usuarios activos» se muestra tal cual (CA1, simulado)', async ({ page }) => {
    await openRoles(page);
    const message = 'No se puede desactivar el rol: tiene 2 usuario(s) activo(s)';
    await page.route('**/api/roles/*', (route) =>
      route.request().method() === 'DELETE'
        ? route.fulfill({
            status: 409,
            contentType: 'application/json',
            body: JSON.stringify({ success: false, message, errors: [] }),
          })
        : route.fallback(),
    );
    // The renamed role is inactive; create a fresh active one through the API for this check.
    const extra = `qa_rol_${suffix}_tres`;
    const created = await page.request.post('http://localhost:3000/api/roles', {
      headers: { Authorization: `Bearer ${token}` },
      data: { name: extra },
    });
    expect(created.status()).toBe(201);
    await page.reload();
    await page.getByRole('button', { name: `Desactivar el rol ${extra}` }).click();
    await confirmDialog(page, 'Desactivar');
    await expect(page.getByRole('alert').filter({ hasText: message })).toBeVisible();
    await expect(rowOf(page, extra)).toContainText('Activo');
  });

  test('un 500 al cargar muestra el error y Reintentar recupera (CA1)', async ({ page }) => {
    await loginAs(page, adminCredentials());
    let fail = true;
    await page.route('**/api/roles', (route) =>
      route.request().method() === 'GET' && fail
        ? route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({
              success: false,
              message: 'Error interno del servidor',
              errors: [],
            }),
          })
        : route.fallback(),
    );
    await page.goto('/admin/roles');
    await expect(page.locator('.alert-danger')).toContainText('Error interno del servidor');
    fail = false;
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(rowOf(page, 'admin').first()).toBeVisible();
  });

  test('en móvil los roles se listan y se crea desde el botón «Nuevo rol» @mobile', async ({
    page,
  }) => {
    await loginAs(page, adminCredentials());
    await page.goto('/admin/roles');
    await expect(page.getByRole('heading', { name: 'Roles', level: 1 })).toBeVisible();
    if (page.viewportSize()!.width < 576) {
      await expect(page.locator('table')).toBeHidden();
      await expect(page.getByRole('list', { name: 'Roles del sistema' })).toBeVisible();
    }
    await expect(
      page.getByRole('note').filter({ hasText: 'Los roles personalizados' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Nuevo rol' }).first().click();
    await expect(page.getByLabel('Nombre', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Guardar rol' })).toBeVisible();
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(page.viewportSize()!.width);
  });
});
