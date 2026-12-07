import { expect, test, type Page } from '@playwright/test';
import { adminCredentials, userCredentials } from './support';
import {
  adminToken,
  apiCall,
  confirmDialog,
  discardChanges,
  loginAs,
  rand,
  randomNit,
  registerUser,
  type TestUser,
} from './qa-people-helpers';

/** Admin · Usuarios (FE-19). Edits one dedicated user; the e2e admin is only read. */
const suffix = rand(4);
const ROLE_NAME = `qa_rol_${suffix}`;
const ORG_NAME = `Qa Usuarios Org ${suffix}`;
const INACTIVE_ORG_NAME = `Qa Usuarios Inactiva ${suffix}`;

let target: TestUser;
let token: string;
let roleId: number;
let userRoleId: number;
let orgId: number;
let inactiveOrgId: number;

const rowOf = (page: Page, text: string) => page.locator('tr', { hasText: text });

/** Captures the next PUT /users/:id (the edit panel and the row actions use it). */
const nextPut = (page: Page) =>
  page.waitForRequest((r) => r.method() === 'PUT' && /\/api\/users\/\d+$/.test(r.url()));

async function openUsers(page: Page): Promise<void> {
  await loginAs(page, adminCredentials());
  await page.goto('/admin/usuarios');
  await expect(page.getByRole('heading', { name: 'Usuarios', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: `Editar a ${target.name}` })).toBeVisible();
}

test.describe('Admin · Usuarios (FE-19)', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async ({ request }) => {
    target = await registerUser(request, 'qa-people-admin', `Qa Admin ${rand(5)}`, 'low', false);
    token = await adminToken(request);
    // Fresh user each run: the spec assigns an organization, which cannot be undone through the API.
    await apiCall(request, token, 'PUT', `/users/${target.id}`, { active: true });
    const roles = await apiCall(request, token, 'GET', '/roles');
    userRoleId = (roles.body.data as { id: number; name: string }[]).find(
      (r) => r.name === 'user',
    )!.id;
    const role = await apiCall(request, token, 'POST', '/roles', {
      name: ROLE_NAME,
      description: 'Rol de prueba QA',
    });
    expect(role.status).toBe(201);
    roleId = role.body.data.id;
    const org = await apiCall(request, token, 'POST', '/organizations', {
      name: ORG_NAME,
      taxId: randomNit(),
    });
    expect(org.status).toBe(201);
    orgId = org.body.data.id;
    const inactive = await apiCall(request, token, 'POST', '/organizations', {
      name: INACTIVE_ORG_NAME,
      taxId: randomNit(),
      active: false,
    });
    expect(inactive.status).toBe(201);
    inactiveOrgId = inactive.body.data.id;
  });

  test.afterAll(async ({ request }) => {
    await apiCall(request, token, 'PUT', `/users/${target.id}`, { roleId: userRoleId });
    await apiCall(request, token, 'DELETE', `/users/${target.id}`);
    await apiCall(request, token, 'DELETE', `/organizations/${orgId}`);
    await apiCall(request, token, 'DELETE', `/roles/${roleId}`);
    void inactiveOrgId;
  });

  test('un usuario sin rol admin es enviado a /sin-permiso en todas las pantallas admin', async ({
    page,
  }) => {
    await loginAs(page, userCredentials());
    for (const path of ['/admin/usuarios', '/admin/roles', '/admin/organizaciones']) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/sin-permiso/);
    }
  });

  test('muestra cabecera, buscador, filtro y columnas del diseño (CA1)', async ({ page }) => {
    await openUsers(page);
    await expect(page.getByText('Administración', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('searchbox', { name: /Buscar usuarios/ })).toBeVisible();
    await expect(page.getByRole('switch', { name: 'Solo activos' })).not.toBeChecked();
    await expect(page.getByRole('columnheader')).toHaveText([
      'Nombre',
      'Rol',
      'Organización',
      'Estado',
      'Acciones',
    ]);
    const row = rowOf(page, target.email);
    await expect(row).toContainText(target.name);
    await expect(row).toContainText('user');
    await expect(row).toContainText('Sin asignar');
    await expect(row).toContainText('Activo');
    await expect(page.getByRole('button', { name: `Desactivar a ${target.name}` })).toBeVisible();
    // The edit form is a modal opened by «Editar»: nothing is open until then.
    await expect(page.getByRole('dialog', { name: 'Editar usuario' })).toHaveCount(0);
    // The e2e admin appears with the admin badge.
    await expect(rowOf(page, adminCredentials().email)).toContainText('admin');
  });

  test('el buscador filtra en el cliente por nombre y por correo (CA1)', async ({ page }) => {
    await openUsers(page);
    let usersCalls = 0;
    page.on('request', (r) => {
      if (/\/api\/users/.test(r.url())) usersCalls += 1;
    });
    const search = page.getByRole('searchbox', { name: /Buscar usuarios/ });
    await search.fill(target.name.toUpperCase());
    await expect(page.locator('tbody tr')).toHaveCount(1);
    await expect(rowOf(page, target.email)).toBeVisible();
    await search.fill(target.email.split('@')[0]);
    await expect(page.locator('tbody tr')).toHaveCount(1);
    await search.fill('zzzz-no-existe-zzzz');
    await expect(page.getByText('No hay usuarios')).toBeVisible();
    await expect(page.getByText('Ningún usuario coincide con la búsqueda.')).toBeVisible();
    expect(usersCalls).toBe(0);
    await search.fill('');
    await expect(rowOf(page, target.email)).toBeVisible();
  });

  test('el modal de edición muestra nombre y correo en el encabezado y solo ofrece organizaciones activas (CA2)', async ({
    page,
  }) => {
    await openUsers(page);
    await page.getByRole('button', { name: `Editar a ${target.name}` }).click();
    const dialog = page.getByRole('dialog', { name: 'Editar usuario' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(`${target.name} · ${target.email}`);
    await expect(dialog.getByLabel('Nombre y correo')).toHaveCount(0);
    const role = page.getByLabel('Rol', { exact: true });
    await expect(role).toBeEnabled();
    for (const name of ['admin', 'user', ROLE_NAME]) {
      await expect(role.locator('option', { hasText: name }).first()).toBeAttached();
    }
    const org = page.getByLabel('Organización', { exact: true });
    await expect(org.locator('option', { hasText: 'Sin organización' })).toHaveCount(1);
    await expect(org.locator('option', { hasText: ORG_NAME })).toHaveCount(1);
    await expect(org.locator('option', { hasText: INACTIVE_ORG_NAME })).toHaveCount(0);
    await expect(page.getByRole('switch', { name: 'Cuenta activa' })).toBeChecked();
    await expect(page.getByRole('button', { name: 'Guardar cambios' })).toBeVisible();
  });

  test('guardar sin cambios avisa y no llama a la API (CA2)', async ({ page }) => {
    await openUsers(page);
    await page.getByRole('button', { name: `Editar a ${target.name}` }).click();
    let puts = 0;
    page.on('request', (r) => {
      if (r.method() === 'PUT') puts += 1;
    });
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.locator('.toast')).toContainText('No hay cambios para guardar.');
    expect(puts).toBe(0);
  });

  test('el modal pide confirmar al descartar cambios y no se cierra con el fondo (FE-36)', async ({
    page,
  }, testInfo) => {
    await openUsers(page);
    const dialog = page.getByRole('dialog', { name: 'Editar usuario' });
    await page.getByRole('button', { name: `Editar a ${target.name}` }).click();
    // A pristine form closes without asking.
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toBeHidden();

    await page.getByRole('button', { name: `Editar a ${target.name}` }).click();
    const active = dialog.getByRole('switch', { name: 'Cuenta activa' });
    const before = await active.isChecked();
    await active.setChecked(!before);
    if (testInfo.project.name === 'desktop') {
      await page.mouse.click(5, 5); // on the dimmed backdrop
      await expect(dialog).toBeVisible();
    }
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    const discard = page.getByRole('dialog', { name: '¿Descartar los cambios?' });
    await expect(discard).toBeVisible();
    await discard.getByRole('button', { name: 'Seguir editando' }).click();
    await expect(discard).toBeHidden();
    await expect(active).toBeChecked({ checked: !before });
    await page.keyboard.press('Escape');
    await discardChanges(page);
    await expect(dialog).toBeHidden();
  });

  test('cambiar rol y organización envía solo roleId y organizationId (CA2)', async ({ page }) => {
    await openUsers(page);
    await page.getByRole('button', { name: `Editar a ${target.name}` }).click();
    await page.getByLabel('Rol', { exact: true }).selectOption({ label: ROLE_NAME });
    await page.getByLabel('Organización', { exact: true }).selectOption({ label: ORG_NAME });
    const [req] = await Promise.all([
      nextPut(page),
      page.getByRole('button', { name: 'Guardar cambios' }).click(),
    ]);
    expect(req.postDataJSON()).toEqual({ roleId, organizationId: orgId });
    await expect(page.locator('.toast')).toContainText('Usuario actualizado correctamente');
    const row = rowOf(page, target.email);
    await expect(row).toContainText(ROLE_NAME);
    await expect(row).toContainText(ORG_NAME);
  });

  test('con organización asignada ya no se ofrece «Sin organización» (CA2)', async ({ page }) => {
    await openUsers(page);
    await page.getByRole('button', { name: `Editar a ${target.name}` }).click();
    const org = page.getByLabel('Organización', { exact: true });
    await expect(org).toHaveValue(/.+/);
    await expect(org.locator('option', { hasText: 'Sin organización' })).toHaveCount(0);
    await expect(page.getByText('no dejar al usuario sin organización')).toBeVisible();
  });

  test('el switch «Cuenta activa» envía solo active (CA2)', async ({ page }) => {
    await openUsers(page);
    await page.getByRole('button', { name: `Editar a ${target.name}` }).click();
    await page.getByRole('switch', { name: 'Cuenta activa' }).uncheck();
    const [req] = await Promise.all([
      nextPut(page),
      page.getByRole('button', { name: 'Guardar cambios' }).click(),
    ]);
    expect(req.postDataJSON()).toEqual({ active: false });
    await expect(page.locator('.toast')).toContainText('Usuario actualizado correctamente');
    await expect(rowOf(page, target.email)).toContainText('Inactivo');
  });

  test('«Solo activos» oculta los inactivos (CA1)', async ({ page }) => {
    await openUsers(page);
    await expect(rowOf(page, target.email)).toContainText('Inactivo');
    await page.getByRole('switch', { name: 'Solo activos' }).check();
    await expect(rowOf(page, target.email)).toHaveCount(0);
    await expect(rowOf(page, adminCredentials().email)).toBeVisible();
    await page.getByRole('switch', { name: 'Solo activos' }).uncheck();
    await expect(rowOf(page, target.email)).toBeVisible();
  });

  test('Activar y Desactivar desde la fila: confirmación, cuerpo y toasts (CA2)', async ({
    page,
  }) => {
    await openUsers(page);
    // Activate (no confirmation).
    const [on] = await Promise.all([
      nextPut(page),
      page.getByRole('button', { name: `Activar a ${target.name}` }).click(),
    ]);
    expect(on.postDataJSON()).toEqual({ active: true });
    await expect(page.locator('.toast')).toContainText('Usuario activado');
    await expect(rowOf(page, target.email)).toContainText('Activo');

    // Deactivate: cancelling does nothing.
    let puts = 0;
    page.on('request', (r) => {
      if (r.method() === 'PUT') puts += 1;
    });
    await page.getByRole('button', { name: `Desactivar a ${target.name}` }).click();
    const dialog = page.getByRole('dialog', { name: `¿Desactivar a ${target.name}?` });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toBeHidden();
    expect(puts).toBe(0);

    await page.getByRole('button', { name: `Desactivar a ${target.name}` }).click();
    const [off] = await Promise.all([nextPut(page), confirmDialog(page, 'Desactivar')]);
    expect(off.postDataJSON()).toEqual({ active: false });
    await expect(page.locator('.toast').filter({ hasText: 'Usuario desactivado' })).toBeVisible();
    await expect(rowOf(page, target.email)).toContainText('Inactivo');
    // Leave the user active again for the rest of the suite.
    await page.getByRole('button', { name: `Activar a ${target.name}` }).click();
    await expect(page.locator('.toast').filter({ hasText: 'Usuario activado' })).toBeVisible();
  });

  test('el 409 «no puede desactivarse a sí mismo» se muestra tal cual en la fila (CA3, simulado)', async ({
    page,
  }) => {
    await openUsers(page);
    const message = 'Un administrador no puede desactivarse a sí mismo';
    await page.route('**/api/users/*', (route) =>
      route.request().method() === 'PUT'
        ? route.fulfill({
            status: 409,
            contentType: 'application/json',
            body: JSON.stringify({ success: false, message, errors: [] }),
          })
        : route.fallback(),
    );
    // Always the user this spec created, never the e2e admin: even if the mock did not apply, the
    // worst case is a change to a throw-away user.
    const adminRow = rowOf(page, target.email);
    await adminRow.getByRole('button', { name: /^Desactivar a / }).click();
    const [req] = await Promise.all([nextPut(page), confirmDialog(page, 'Desactivar')]);
    expect(req.postDataJSON()).toEqual({ active: false });
    await expect(page.getByRole('alert').filter({ hasText: message })).toBeVisible();
    await expect(adminRow).toContainText('Activo');
  });

  test('el 409 «al menos un administrador activo» se muestra tal cual en el panel (CA3, simulado)', async ({
    page,
  }) => {
    await openUsers(page);
    const message = 'Debe quedar al menos un administrador activo';
    await page.route('**/api/users/*', (route) =>
      route.request().method() === 'PUT'
        ? route.fulfill({
            status: 409,
            contentType: 'application/json',
            body: JSON.stringify({ success: false, message, errors: [] }),
          })
        : route.fallback(),
    );
    // The spec's own user (role `user`) is promoted: never the e2e admin or any existing user.
    await rowOf(page, target.email)
      .getByRole('button', { name: /^Editar a / })
      .click();
    await page.getByLabel('Rol', { exact: true }).selectOption({ label: 'admin' });
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(
      page.locator('form').getByRole('alert').filter({ hasText: message }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Guardar cambios' })).toBeEnabled();
  });

  test('un 500 al cargar muestra el error y Reintentar recupera (CA1)', async ({ page }) => {
    await loginAs(page, adminCredentials());
    let fail = true;
    await page.route('**/api/users', (route) =>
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
    await page.goto('/admin/usuarios');
    await expect(page.locator('.alert-danger')).toContainText('Error interno del servidor');
    fail = false;
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByRole('button', { name: `Editar a ${target.name}` })).toBeVisible();
  });
});

test.describe('Admin · Usuarios en móvil (FE-19)', () => {
  test('en móvil la tabla pasa a tarjetas y se edita desde una hoja inferior @mobile', async ({
    page,
  }) => {
    await loginAs(page, adminCredentials());
    await page.goto('/admin/usuarios');
    await expect(page.getByRole('heading', { name: 'Usuarios', level: 1 })).toBeVisible();
    if (page.viewportSize()!.width < 576) {
      await expect(page.locator('table')).toBeHidden();
      await expect(page.getByRole('list', { name: 'Usuarios registrados' })).toBeVisible();
    }
    if (page.viewportSize()!.width < 576) {
      await expect(page.getByRole('radio', { name: 'Inactivos' })).toBeVisible();
      await page
        .getByRole('button', { name: /^Más acciones de / })
        .first()
        .click();
      await page.getByRole('button', { name: 'Editar', exact: true }).click();
      await expect(page.getByRole('dialog', { name: 'Editar usuario' })).toBeVisible();
    } else {
      await page
        .getByRole('button', { name: /^Editar a / })
        .first()
        .click();
    }
    await expect(page.getByRole('dialog', { name: 'Editar usuario' })).toContainText(' · ');
    await expect(page.getByRole('button', { name: 'Guardar cambios' })).toBeVisible();
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(page.viewportSize()!.width);
    await page.getByRole('button', { name: 'Cancelar' }).click();
  });
});
