import { expect, test } from '@playwright/test';
import { login, userCredentials } from './support';

const SERVER_TOAST = 'Algo salió mal. Inténtalo de nuevo en unos segundos.';

test.describe('Páginas y estados de error (FE-08, FE-07 CA3)', () => {
  test('/sin-permiso muestra «No tienes permiso» y «Ir al inicio» vuelve a /inicio (CA1)', async ({
    page,
  }) => {
    await login(page, userCredentials());
    await page.goto('/sin-permiso');
    await expect(page).toHaveTitle('Sin permiso · ActiveBreak');
    await expect(
      page.getByRole('heading', { name: 'No tienes permiso para ver esta página' }),
    ).toBeVisible();
    await page.getByRole('link', { name: 'Ir al inicio' }).click();
    await expect(page).toHaveURL(/\/inicio$/);
  });

  test('adminGuard lleva a «No tienes permiso» a un usuario normal (CA1)', async ({ page }) => {
    await login(page, userCredentials());
    await page.goto('/admin/roles');
    await expect(page).toHaveURL(/\/sin-permiso$/);
    await expect(page.getByText('No tienes permiso para ver esta página')).toBeVisible();
  });

  test('una ruta inexistente con sesión muestra «No encontramos lo que buscas» (CA2)', async ({
    page,
  }) => {
    await login(page, userCredentials());
    await page.goto('/esto/no/existe');
    await expect(page).toHaveTitle('No encontrado · ActiveBreak');
    await expect(page.getByRole('heading', { name: 'No encontramos lo que buscas' })).toBeVisible();
    await page.getByRole('link', { name: 'Volver' }).click();
    await expect(page).toHaveURL(/\/inicio$/);
  });

  test('un usuario con sesión en /no-existe ve el 404 dentro del shell con la navbar (CA2)', async ({
    page,
  }) => {
    await login(page, userCredentials());
    await page.goto('/no-existe');
    await expect(page.getByRole('heading', { name: 'No encontramos lo que buscas' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Volver' })).toBeVisible();
  });

  test('una ruta inexistente sin sesión también muestra el 404 (CA2)', async ({ page }) => {
    await page.goto('/no-existe');
    await expect(page.getByText('No encontramos lo que buscas')).toBeVisible();
  });

  test('un 500 en el login muestra el mensaje de la API una sola vez (sin toast) y deja reintentar (CA3)', async ({
    page,
  }) => {
    await page.route('**/api/login', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        json: { success: false, message: 'Error interno del servidor', errors: [] },
      }),
    );
    await page.goto('/login');
    await page.getByLabel('Correo electrónico').fill('alguien@example.com');
    await page.getByLabel('Contraseña', { exact: true }).fill('Clave12345');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.locator('.alert.alert-danger')).toContainText('Error interno del servidor');
    // The form shows the failure itself: the generic toast would be a second notice.
    await expect(page.locator('.toast')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Entrar' })).toBeEnabled();
  });

  test('un 500 con sesión muestra el toast y la sesión sigue activa (CA3)', async ({ page }) => {
    await login(page, userCredentials());
    await page.route('**/api/users/*', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        json: { success: false, message: 'Error interno del servidor', errors: [] },
      }),
    );
    await page.reload();
    await expect(page.locator('.toast')).toContainText(SERVER_TOAST);
    await expect(page).toHaveURL(/\/inicio$/);
  });

  test('un 503 no muestra el toast genérico (lo gestiona la pantalla de video)', async ({
    page,
  }) => {
    await login(page, userCredentials());
    await page.route('**/api/users/*', (route) =>
      route.fulfill({
        status: 503,
        contentType: 'application/json',
        json: { success: false, message: 'Almacenamiento no disponible', errors: [] },
      }),
    );
    await page.reload();
    await expect(page).toHaveURL(/\/inicio$/);
    await expect(page.locator('.toast')).toHaveCount(0);
  });

  test('un fallo de red (status 0) muestra el banner «Sin conexión» (FE-07 CA3)', async ({
    page,
  }) => {
    await login(page, userCredentials());
    await page.route('**/api/**', (route) => route.abort('connectionrefused'));
    await page.reload();
    await expect(page.getByRole('status').filter({ hasText: 'Sin conexión' })).toHaveText(
      /Sin conexión\. Algunos datos pueden estar desactualizados\./,
    );
  });

  test('un 401 en una ruta protegida abre «Tu sesión terminó» (FE-04 CA2)', async ({ page }) => {
    await login(page, userCredentials());
    await page.route('**/api/users/*', (route) =>
      route.fulfill({
        status: 401,
        contentType: 'application/json',
        json: { success: false, message: 'Token inválido o expirado', errors: [] },
      }),
    );
    await page.goto('/historial');
    await expect(page.getByRole('dialog', { name: 'Tu sesión terminó' })).toBeVisible();
    await expect(page).toHaveURL(/\/login\?returnUrl=%2Fhistorial$/);
  });

  test('@mobile las páginas de error se ven en un teléfono sin desbordar (CA1, CA2)', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'Solo para el proyecto móvil.');
    await login(page, userCredentials());
    await page.goto('/sin-permiso');
    await expect(page.getByText('No tienes permiso para ver esta página')).toBeVisible();
    await page.goto('/nada');
    await expect(page.getByText('No encontramos lo que buscas')).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
  });
});
