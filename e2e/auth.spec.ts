import { expect, test, type Page } from '@playwright/test';
import { adminCredentials, login, userCredentials } from './support';

const RATE_LIMIT_BODY = {
  success: false,
  message: 'Demasiados intentos de inicio de sesión. Inténtalo de nuevo en 15 minutos',
  errors: [],
};

async function fillLogin(page: Page, email: string, password: string): Promise<void> {
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(password);
}

test.describe('Login (FE-05)', () => {
  test('muestra el formulario, la nota de sesión y el enlace a registro (CA1, CA6)', async ({
    page,
  }) => {
    await page.goto('/login');
    await expect(page).toHaveTitle('Iniciar sesión · ActiveBreak');
    await expect(page.getByRole('heading', { name: 'Inicia sesión' })).toBeVisible();
    await expect(page.getByLabel('Correo electrónico')).toBeVisible();
    await expect(page.getByLabel('Contraseña', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Entrar' })).toBeEnabled();
    await expect(
      page.getByText('Tu sesión dura 1 hora. Después tendrás que volver a entrar.'),
    ).toBeVisible();
    await page.getByRole('link', { name: 'Regístrate' }).click();
    await expect(page).toHaveURL(/\/registro$/);
  });

  test('valida campos vacíos antes de llamar a la API (CA1)', async ({ page }) => {
    let calls = 0;
    await page.route('**/api/login', (route) => {
      calls += 1;
      return route.abort();
    });
    await page.goto('/login');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByText('Este campo es obligatorio.')).toHaveCount(2);
    expect(calls).toBe(0);
  });

  test('un login correcto lleva a /inicio (CA2)', async ({ page }) => {
    await login(page, userCredentials());
    await expect(page).toHaveTitle('Inicio · ActiveBreak');
  });

  test('respeta returnUrl: /metas sin sesión → /login?returnUrl → /metas (CA2)', async ({
    page,
  }) => {
    await page.goto('/metas');
    await expect(page).toHaveURL(/\/login\?returnUrl=%2Fmetas$/);
    const { email, password } = userCredentials();
    await fillLogin(page, email, password);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/metas$/);
    await expect(page).toHaveTitle('Metas · ActiveBreak');
  });

  test('ignora un returnUrl externo y va a /inicio (CA2)', async ({ page }) => {
    await page.goto('/login?returnUrl=https%3A%2F%2Fevil.example.com');
    const { email, password } = userCredentials();
    await fillLogin(page, email, password);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/inicio$/);
  });

  // The ONLY real failed login of the suite (the API limits failures per IP, shared by the team).
  test('contraseña incorrecta muestra alert-danger con el mensaje de la API (CA3)', async ({
    page,
  }) => {
    await page.goto('/login');
    await fillLogin(page, userCredentials().email, 'ClaveIncorrecta99');
    await page.getByRole('button', { name: 'Entrar' }).click();
    const alert = page.locator('.alert.alert-danger');
    await expect(alert).toContainText('Credenciales inválidas');
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('button', { name: 'Entrar' })).toBeEnabled();
  });

  test('un 429 muestra alert-warning y deshabilita el botón (CA4)', async ({ page }) => {
    await page.route('**/api/login', (route) =>
      route.fulfill({ status: 429, contentType: 'application/json', json: RATE_LIMIT_BODY }),
    );
    await page.goto('/login');
    await fillLogin(page, 'alguien@example.com', 'Clave12345');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.locator('.alert.alert-warning')).toContainText(RATE_LIMIT_BODY.message);
    await expect(page.getByRole('button', { name: 'Entrar' })).toBeDisabled();
  });

  test('@mobile la tarjeta «Instala ActiveBreak» aparece al llegar beforeinstallprompt (CA5)', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'La tarjeta solo se ve en móvil (< 576 px).');
    await page.goto('/login');
    await expect(page.getByText('Instala ActiveBreak')).toHaveCount(0);
    await page.evaluate(() => {
      const event = new Event('beforeinstallprompt', { cancelable: true });
      Object.assign(event, {
        prompt: () => Promise.resolve(),
        userChoice: Promise.resolve({ outcome: 'dismissed', platform: 'web' }),
      });
      window.dispatchEvent(event);
    });
    await expect(page.getByText('Instala ActiveBreak')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Instalar' })).toBeVisible();
  });
});

test.describe('Sesión y guards (FE-04)', () => {
  test('authGuard: una ruta protegida sin sesión redirige a /login con returnUrl (CA3)', async ({
    page,
  }) => {
    await page.goto('/historial');
    await expect(page).toHaveURL(/\/login\?returnUrl=%2Fhistorial$/);
  });

  test('guestGuard: con sesión, /login y /registro llevan a /inicio (CA3)', async ({ page }) => {
    await login(page, userCredentials());
    await page.goto('/login');
    await expect(page).toHaveURL(/\/inicio$/);
    await page.goto('/registro');
    await expect(page).toHaveURL(/\/inicio$/);
  });

  test('adminGuard: un usuario normal en /admin/usuarios ve /sin-permiso (CA3)', async ({
    page,
  }) => {
    await login(page, userCredentials());
    await page.goto('/admin/usuarios');
    await expect(page).toHaveURL(/\/sin-permiso$/);
    await expect(page.getByText('No tienes permiso para ver esta página')).toBeVisible();
  });

  test('un administrador entra a /admin/usuarios (CA3)', async ({ page }) => {
    await login(page, adminCredentials());
    await page.goto('/admin/usuarios');
    await expect(page).toHaveURL(/\/admin\/usuarios$/);
  });

  test('recargar la página conserva la sesión y carga el usuario (CA1)', async ({ page }) => {
    const { email } = userCredentials();
    await login(page, userCredentials());
    await page.reload();
    await expect(page).toHaveURL(/\/inicio$/);
    // After GET /users/:id answers, the navbar shows the name instead of the email of the token.
    const userMenu = page.getByRole('navigation', { name: 'Principal' }).getByRole('button').last();
    await expect(userMenu).not.toHaveText(email);
    const token = await page.evaluate(() => sessionStorage.getItem('activebreak.token'));
    expect(token).toBeTruthy();
  });

  test('cerrar sesión limpia el token y las rutas protegidas vuelven a redirigir (CA1)', async ({
    page,
  }) => {
    await login(page, userCredentials());
    await page.getByRole('navigation', { name: 'Principal' }).getByRole('button').last().click();
    await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    await expect(page).toHaveURL(/\/login$/);
    expect(await page.evaluate(() => sessionStorage.getItem('activebreak.token'))).toBeNull();
    await page.goto('/metas');
    await expect(page).toHaveURL(/\/login\?returnUrl=%2Fmetas$/);
  });

  test('un 401 en una ruta protegida abre «Tu sesión terminó» y conserva la ruta (CA2)', async ({
    page,
  }) => {
    await login(page, userCredentials());
    await page.goto('/pausas');
    await page.route('**/api/users/*', (route) =>
      route.fulfill({
        status: 401,
        contentType: 'application/json',
        json: { success: false, message: 'Token inválido o expirado', errors: [] },
      }),
    );
    await page.reload();
    const dialog = page.getByRole('dialog', { name: 'Tu sesión terminó' });
    await expect(dialog).toBeVisible();
    await expect(page).toHaveURL(/\/login\?returnUrl=%2Fpausas$/);
    expect(await page.evaluate(() => sessionStorage.getItem('activebreak.token'))).toBeNull();
    await dialog.getByRole('button', { name: 'Iniciar sesión' }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/login\?returnUrl=%2Fpausas$/);
  });

  test('el botón «Cerrar» del modal de sesión terminada lo descarta (CA2)', async ({ page }) => {
    await login(page, userCredentials());
    await page.route('**/api/users/*', (route) =>
      route.fulfill({
        status: 401,
        contentType: 'application/json',
        json: { success: false, message: 'Token inválido o expirado', errors: [] },
      }),
    );
    await page.reload();
    const dialog = page.getByRole('dialog', { name: 'Tu sesión terminó' });
    await expect(dialog).toBeVisible();
    await dialog.locator('.modal-footer').getByRole('button', { name: 'Cerrar' }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/login/);
  });

  test('al llegar exp la sesión termina sola (CA2)', async ({ page }) => {
    await page.clock.install();
    await login(page, userCredentials());
    // Let the page finish its own requests so the jump does not race with them.
    await page.waitForLoadState('networkidle');
    await page.clock.fastForward('01:05:00');
    await expect(page.getByRole('dialog', { name: 'Tu sesión terminó' })).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test('un 403 no cierra la sesión (CA4)', async ({ page }) => {
    await login(page, userCredentials());
    await page.route('**/api/users/*', (route) =>
      route.fulfill({
        status: 403,
        contentType: 'application/json',
        json: { success: false, message: 'No tienes permiso para esta acción', errors: [] },
      }),
    );
    await page.reload();
    await expect(page).toHaveURL(/\/inicio$/);
    await expect(page.getByRole('dialog', { name: 'Tu sesión terminó' })).toHaveCount(0);
    expect(await page.evaluate(() => sessionStorage.getItem('activebreak.token'))).toBeTruthy();
  });
});
