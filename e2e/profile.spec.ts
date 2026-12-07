import { expect, test, type Page } from '@playwright/test';
import { userCredentials } from './support';
import {
  adminToken,
  apiCall,
  confirmDialog,
  loginAs,
  rand,
  randomNit,
  persistUser,
  registerUser,
  type TestUser,
} from './qa-people-helpers';

/** Mi perfil (FE-18). The suite is serial: it edits one dedicated user and deactivates it last. */
let user: TestUser;
let token: string;
let orgId: number | undefined;

const SAVED = 'Usuario actualizado correctamente';

async function openProfile(page: Page): Promise<void> {
  await loginAs(page, user);
  await page.goto('/perfil');
  await expect(page.getByRole('heading', { name: 'Mi perfil', level: 1 })).toBeVisible();
  await expect(page.getByLabel('Nombre completo')).toHaveValue(user.name);
}

/** Captures the PUT /users/:id body of the next save. */
function nextPut(page: Page) {
  return page.waitForRequest(
    (req) => req.method() === 'PUT' && /\/api\/users\/\d+$/.test(req.url()),
  );
}

test.describe('Mi perfil (FE-18)', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async ({ request }) => {
    user = await registerUser(request, 'qa-people-profile', 'Qa Perfil', 'medium', false);
    token = await adminToken(request);
  });

  test.afterAll(async ({ request }) => {
    // The user is normally deactivated by the last test; make sure, then retire the organization.
    if (user) await apiCall(request, token, 'DELETE', `/users/${user.id}`);
    if (orgId !== undefined) await apiCall(request, token, 'DELETE', `/organizations/${orgId}`);
  });

  test('muestra secciones, etiquetas y datos del usuario (CA1, CA3)', async ({ page }) => {
    await openProfile(page);
    await expect(page).toHaveTitle(/Mi perfil/);
    for (const name of ['Datos personales', 'Cambiar contraseña', 'Desactivar mi cuenta']) {
      await expect(page.getByRole('heading', { name })).toBeVisible();
    }
    await expect(page.getByLabel('Correo electrónico')).toHaveValue(user.email);
    await expect(page.getByRole('radio', { name: /^Medio/ })).toBeChecked();
    await expect(page.getByText('Tu empresa la asigna un administrador.')).toBeVisible();
    await expect(page.getByText('No hace falta la contraseña actual')).toHaveCount(0);
    await expect(page.getByLabel('Nueva contraseña')).toHaveValue('');
    await expect(page.getByLabel('Confirmar contraseña')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cancelar' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Guardar cambios' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Desactivar cuenta' })).toBeVisible();
    await expect(page.getByText('Organización:')).toContainText('Sin organización');
    await expect(page.getByText('Rol: Usuario')).toBeVisible();
    await expect(page.getByText('Nivel: medio')).toBeVisible();
    await expect(page.locator('.profile-avatar')).toHaveText('QP');
  });

  test('guardar sin cambios avisa y no llama a la API (CA1)', async ({ page }) => {
    await openProfile(page);
    let puts = 0;
    page.on('request', (r) => {
      if (r.method() === 'PUT') puts += 1;
    });
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.locator('.toast')).toContainText('No hay cambios para guardar.');
    expect(puts).toBe(0);
  });

  test('solo se envía el campo que cambia: el nombre (CA1)', async ({ page }) => {
    await openProfile(page);
    await page.getByLabel('Nombre completo').fill('Qa Perfil Editado');
    const [req] = await Promise.all([
      nextPut(page),
      page.getByRole('button', { name: 'Guardar cambios' }).click(),
    ]);
    expect(req.postDataJSON()).toEqual({ name: 'Qa Perfil Editado' });
    await expect(page.locator('.toast')).toContainText(SAVED);
    await expect(page.getByRole('status').filter({ hasText: SAVED })).toBeVisible();
    // Only an email change shows the «token keeps the old email» notice.
    await expect(page.getByText('Cambiaste tu correo')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Qa Perfil Editado', level: 2 })).toBeVisible();
    user.name = 'Qa Perfil Editado';
    persistUser('qa-people-profile', user);
    // The shell shows the new name too.
    await expect(page.locator('header, nav').getByText('Qa Perfil Editado').first()).toBeVisible();
  });

  test('cambia el nivel de actividad física: solo healthLevel viaja (CA1)', async ({ page }) => {
    await openProfile(page);
    await expect(
      page.getByRole('group', { name: /Nivel de actividad/ }).getByRole('radio'),
    ).toHaveCount(3);
    await page.getByRole('radio', { name: /^Alto/ }).check();
    const [req] = await Promise.all([
      nextPut(page),
      page.getByRole('button', { name: 'Guardar cambios' }).click(),
    ]);
    expect(req.postDataJSON()).toEqual({ healthLevel: 'high' });
    await expect(page.getByText('Nivel: alto')).toBeVisible();
  });

  test('Cancelar descarta lo escrito (CA1)', async ({ page }) => {
    await openProfile(page);
    await page.getByLabel('Nombre completo').fill('Otro Nombre Distinto');
    await page.getByLabel('Nueva contraseña').fill('Nueva1234');
    await page.getByRole('button', { name: 'Cancelar' }).click();
    await expect(page.getByLabel('Nombre completo')).toHaveValue(user.name);
    await expect(page.getByLabel('Nueva contraseña')).toHaveValue('');
  });

  test('validaciones del cliente: nombre, correo y contraseña no llaman a la API (CA1)', async ({
    page,
  }) => {
    await openProfile(page);
    let puts = 0;
    page.on('request', (r) => {
      if (r.method() === 'PUT') puts += 1;
    });
    await page.getByLabel('Nombre completo').fill('Ab1');
    await page.getByLabel('Correo electrónico').fill('no-es-correo');
    await page.getByLabel('Nueva contraseña').fill('corta');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.locator('.is-invalid')).toHaveCount(4);
    await expect(page.getByLabel('Confirmar contraseña')).toHaveClass(/is-invalid/);
    expect(puts).toBe(0);
  });

  test('la confirmación es obligatoria y debe coincidir (CA1)', async ({ page }) => {
    await openProfile(page);
    let puts = 0;
    page.on('request', (r) => {
      if (r.method() === 'PUT') puts += 1;
    });
    await page.getByLabel('Nueva contraseña').fill('Nueva1234');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.getByLabel('Confirmar contraseña')).toHaveClass(/is-invalid/);
    await page.getByLabel('Confirmar contraseña').fill('Distinta1234');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.getByLabel('Confirmar contraseña')).toHaveClass(/is-invalid/);
    await expect(page.locator('.invalid-feedback').filter({ hasText: /coincid/i })).toBeVisible();
    expect(puts).toBe(0);
  });

  test('cambiar contraseña envía solo password y el nuevo login funciona (CA1)', async ({
    page,
  }) => {
    await openProfile(page);
    await page.getByLabel('Nueva contraseña').fill('Cambiada2026');
    await page.getByLabel('Confirmar contraseña').fill('Cambiada2026');
    const [req] = await Promise.all([
      nextPut(page),
      page.getByRole('button', { name: 'Guardar cambios' }).click(),
    ]);
    expect(req.postDataJSON()).toEqual({ password: 'Cambiada2026' });
    await expect(page.locator('.toast')).toContainText(SAVED);
    await expect(page.getByLabel('Nueva contraseña')).toHaveValue('');
    user.password = 'Cambiada2026';
    persistUser('qa-people-profile', user);
    await page.context().clearCookies();
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });
    await openProfile(page);
  });

  test('un correo ocupado (409) se marca en el campo y se muestra tal cual (CA2)', async ({
    page,
  }) => {
    await openProfile(page);
    await page.getByLabel('Correo electrónico').fill(userCredentials().email);
    const [req] = await Promise.all([
      nextPut(page),
      page.getByRole('button', { name: 'Guardar cambios' }).click(),
    ]);
    expect(req.postDataJSON()).toEqual({ email: userCredentials().email });
    await expect(page.getByLabel('Correo electrónico')).toHaveClass(/is-invalid/);
    await expect(page.getByText('El correo electrónico ya está registrado')).toBeVisible();
    await expect(page.getByText('Cambiaste tu correo')).toHaveCount(0);
  });

  test('cambiar el correo avisa de que el token conserva el anterior (CA2)', async ({ page }) => {
    await openProfile(page);
    const newEmail = `qa-people.${rand(8)}@example.com`;
    await page.getByLabel('Correo electrónico').fill(newEmail.toUpperCase());
    const [req] = await Promise.all([
      nextPut(page),
      page.getByRole('button', { name: 'Guardar cambios' }).click(),
    ]);
    expect(req.postDataJSON()).toEqual({ email: newEmail.toUpperCase() });
    await expect(page.locator('.toast')).toContainText(SAVED);
    await expect(
      page.getByText(
        'Cambiaste tu correo. Tu sesión conserva el correo anterior hasta que vuelvas a iniciar sesión.',
      ),
    ).toBeVisible();
    user.email = newEmail;
    persistUser('qa-people-profile', user);
  });

  test('un 500 al guardar muestra el error y conserva lo escrito (CA1)', async ({ page }) => {
    await openProfile(page);
    await page.route('**/api/users/*', (route) =>
      route.request().method() === 'PUT'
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
    await page.getByLabel('Nombre completo').fill('Qa Perfil Fallo');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.locator('.alert-danger, .toast').first()).toContainText(
      'Error interno del servidor',
    );
    await expect(page.getByLabel('Nombre completo')).toHaveValue('Qa Perfil Fallo');
    await expect(page.getByRole('button', { name: 'Guardar cambios' })).toBeEnabled();
  });

  test('un fallo al cargar muestra el error y Reintentar recupera (CA1)', async ({ page }) => {
    await loginAs(page, user);
    let fail = true;
    await page.route('**/api/users/*', (route) =>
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
    // Client-side navigation: the session already holds the user, only the profile load fails.
    await page.locator('.dropdown-toggle').click();
    await page.getByRole('link', { name: 'Mi perfil' }).click();
    await expect(page).toHaveURL(/\/perfil/);
    await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();
    await expect(page.locator('.alert-danger')).toContainText('Error interno del servidor');
    fail = false;
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByLabel('Nombre completo')).toHaveValue(user.name);
  });

  test('la organización aparece como «Asignada» sin mostrar su nombre (CA3)', async ({
    page,
    request,
  }) => {
    const name = `Qa Perfil Org ${rand(4)}`;
    const org = await apiCall(request, token, 'POST', '/organizations', {
      name,
      taxId: randomNit(),
    });
    expect(org.status).toBe(201);
    orgId = org.body.data.id as number;
    const put = await apiCall(request, token, 'PUT', `/users/${user.id}`, {
      organizationId: orgId,
    });
    expect(put.status).toBe(200);
    await openProfile(page);
    await expect(page.getByText('Organización:')).toContainText('Asignada');
    await expect(page.getByText(name)).toHaveCount(0);
  });

  test('Desactivar cuenta: cancelar no hace nada; confirmar llama a DELETE y cierra sesión (CA4)', async ({
    page,
    request,
  }) => {
    await openProfile(page);
    let deletes = 0;
    page.on('request', (r) => {
      if (r.method() === 'DELETE') deletes += 1;
    });
    await page.getByRole('button', { name: 'Desactivar cuenta' }).click();
    const dialog = page.getByRole('dialog', { name: '¿Desactivar tu cuenta?' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toBeHidden();
    expect(deletes).toBe(0);
    await expect(page).toHaveURL(/\/perfil/);

    await page.getByRole('button', { name: 'Desactivar cuenta' }).click();
    const [del] = await Promise.all([
      page.waitForRequest(
        (r) => r.method() === 'DELETE' && r.url().endsWith(`/api/users/${user.id}`),
      ),
      confirmDialog(page, 'Desactivar cuenta'),
    ]);
    expect(del.method()).toBe('DELETE');
    await expect(page).toHaveURL(/\/login/);
    // The session is gone: a protected page sends back to the login.
    await page.goto('/perfil');
    await expect(page).toHaveURL(/\/login/);
    const check = await apiCall(request, token, 'GET', `/users/${user.id}`);
    expect(check.body.data.active).toBe(false);
  });
});

test.describe('Mi perfil en móvil (FE-18, FE-34)', () => {
  test('el perfil se apila, no desborda y valida sin llamar a la API @mobile', async ({ page }) => {
    // Read-only checks with the shared e2e user: nothing is saved.
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAs(page, userCredentials());
    await page.goto('/perfil');
    // The app bar says «Mi perfil»; the page h1 is only for screen readers on phones.
    await expect(page.getByRole('heading', { name: 'Mi perfil', level: 1 })).toHaveCount(1);
    await expect(page.getByLabel('Nombre completo')).not.toHaveValue('');
    const card = await page.getByRole('region', { name: 'Resumen de tu cuenta' }).boundingBox();
    const form = await page.getByRole('heading', { name: 'Datos personales' }).boundingBox();
    expect(card && form && form.y > card.y + card.height - 1).toBeTruthy();
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(page.viewportSize()!.width);

    // «Guardar cambios» lives in a sticky bar that exists only while the form is dirty (M-19).
    const save = page.getByRole('region', { name: 'Guardar cambios del perfil' });
    await expect(save).toHaveCount(0);
    await page.getByLabel('Nombre completo').fill('Nombre Temporal QA');
    await expect(save.getByRole('button', { name: 'Guardar cambios' })).toBeVisible();

    let puts = 0;
    page.on('request', (r) => {
      if (r.method() === 'PUT') puts += 1;
    });
    // The password section is collapsed until its row is opened.
    const row = page.getByRole('button', { name: 'Cambiar contraseña' });
    await expect(row).toHaveAttribute('aria-expanded', 'false');
    await row.click();
    await page.getByLabel('Nueva contraseña').fill('Nueva1234');
    await save.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.getByLabel('Confirmar contraseña')).toHaveClass(/is-invalid/);
    expect(puts).toBe(0);
    await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible();
  });
});
