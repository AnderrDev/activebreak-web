import { expect, test, type Page } from '@playwright/test';
import { userCredentials } from './support';

async function fillRegister(
  page: Page,
  values: {
    name: string;
    email: string;
    password: string;
    confirm: string;
    level?: string;
  },
): Promise<void> {
  await page.getByLabel('Nombre completo').fill(values.name);
  await page.getByLabel('Correo electrónico').fill(values.email);
  await page.getByLabel('Contraseña', { exact: true }).fill(values.password);
  await page.getByLabel('Confirmar contraseña').fill(values.confirm);
  if (values.level) {
    await page.locator(`input[type="radio"][value="${values.level}"]`).check();
  }
}

test.describe('Registro (FE-06)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/registro');
  });

  test('muestra los campos del diseño y el nivel como tarjetas (CA1)', async ({ page }) => {
    await expect(page).toHaveTitle('Crear cuenta · ActiveBreak');
    await expect(page.getByRole('heading', { name: 'Crea tu cuenta' })).toBeVisible();
    for (const label of ['Nombre completo', 'Correo electrónico', 'Confirmar contraseña']) {
      await expect(page.getByLabel(label)).toBeVisible();
    }
    await expect(page.getByLabel('Contraseña', { exact: true })).toBeVisible();
    const level = page.getByRole('group', { name: /Nivel de actividad/ });
    await expect(level.getByRole('radio')).toHaveCount(3);
    for (const name of ['Bajo', 'Medio', 'Alto']) {
      await expect(level.getByRole('radio', { name: new RegExp(`^${name}`) })).toBeVisible();
    }
    await expect(page.getByText('no se envía a la API')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Crear cuenta' })).toBeEnabled();
    await page.getByRole('link', { name: 'Inicia sesión' }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('enviar vacío marca todos los campos y no llama a la API (CA1)', async ({ page }) => {
    let calls = 0;
    await page.route('**/api/users', (route) => {
      calls += 1;
      return route.abort();
    });
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    // Four inputs plus the level cards, whose error is a message under the fieldset.
    await expect(page.locator('.is-invalid')).toHaveCount(4);
    await expect(
      page.getByRole('group', { name: /Nivel de actividad/ }).locator('.invalid-feedback'),
    ).toBeVisible();
    expect(calls).toBe(0);
  });

  test('un nombre con dígitos es inválido (CA1)', async ({ page }) => {
    const name = page.getByLabel('Nombre completo');
    await name.fill('Ana 123 Pérez');
    await name.blur();
    await expect(name).toHaveClass(/is-invalid/);
    await expect(page.locator('.invalid-feedback')).toContainText(
      'El nombre solo admite letras y espacios simples.',
    );
    await name.fill('Ana María Pérez');
    await expect(name).not.toHaveClass(/is-invalid/);
  });

  test('una contraseña débil es inválida (CA1)', async ({ page }) => {
    const password = page.getByLabel('Contraseña', { exact: true });
    await password.fill('abcdefgh');
    await password.blur();
    await expect(password).toHaveClass(/is-invalid/);
    await expect(page.getByText('La contraseña debe incluir una letra y un número')).toBeVisible();
    await password.fill('corta1');
    await expect(page.getByText('La contraseña debe tener entre 8 y 64 caracteres.')).toBeVisible();
    await password.fill('Segura12345');
    await expect(password).not.toHaveClass(/is-invalid/);
  });

  test('confirmar contraseña distinta muestra «Las contraseñas no coinciden.» (CA1)', async ({
    page,
  }) => {
    await page.getByLabel('Contraseña', { exact: true }).fill('Segura12345');
    const confirm = page.getByLabel('Confirmar contraseña');
    await confirm.fill('Segura12346');
    await confirm.blur();
    await expect(confirm).toHaveClass(/is-invalid/);
    await expect(page.getByText('Las contraseñas no coinciden.')).toBeVisible();
  });

  test('sin nivel de actividad no se envía (CA1)', async ({ page }) => {
    let calls = 0;
    await page.route('**/api/users', (route) => {
      calls += 1;
      return route.abort();
    });
    await fillRegister(page, {
      name: 'Laura Gómez Ruiz',
      email: 'laura.qa@example.com',
      password: 'Segura12345',
      confirm: 'Segura12345',
    });
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await expect(
      page.getByRole('group', { name: /Nivel de actividad/ }).locator('.invalid-feedback'),
    ).toBeVisible();
    expect(calls).toBe(0);
  });

  test('un correo ya registrado (409 real) marca el correo como inválido (CA3)', async ({
    page,
  }) => {
    await fillRegister(page, {
      name: 'Usuario Existente QA',
      email: userCredentials().email,
      password: 'Segura12345',
      confirm: 'Segura12345',
      level: 'low',
    });
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    const email = page.getByLabel('Correo electrónico');
    await expect(email).toHaveClass(/is-invalid/);
    await expect(page.getByText('El correo electrónico ya está registrado')).toBeVisible();
    await expect(page).toHaveURL(/\/registro$/);
  });

  test('un 429 muestra alert-warning y deshabilita el botón (CA4)', async ({ page }) => {
    const message = 'Demasiados registros desde esta IP. Inténtalo de nuevo más tarde';
    await page.route('**/api/users', (route) =>
      route.fulfill({
        status: 429,
        contentType: 'application/json',
        json: { success: false, message, errors: [] },
      }),
    );
    await fillRegister(page, {
      name: 'Laura Gómez Ruiz',
      email: 'laura.qa@example.com',
      password: 'Segura12345',
      confirm: 'Segura12345',
      level: 'medium',
    });
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await expect(page.locator('.alert.alert-warning')).toContainText(message);
    await expect(page.getByRole('button', { name: 'Crear cuenta' })).toBeDisabled();
  });

  // Creates ONE real user in the local database (the team allows at most 2 real registrations).
  test('registro correcto envía solo 4 campos, inicia sesión y va a /inicio (CA2)', async ({
    page,
  }) => {
    const email = `qa1.${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}@example.com`;
    const sent: unknown[] = [];
    page.on('request', (request) => {
      if (request.method() === 'POST' && request.url().endsWith('/api/users')) {
        sent.push(request.postDataJSON());
      }
    });
    await fillRegister(page, {
      name: 'Camila Prueba Uno',
      email,
      password: 'Segura12345',
      confirm: 'Segura12345',
      level: 'medium',
    });
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await expect(page).toHaveURL(/\/inicio$/);
    expect(sent).toEqual([
      { name: 'Camila Prueba Uno', email, password: 'Segura12345', healthLevel: 'medium' },
    ]);
    expect(await page.evaluate(() => sessionStorage.getItem('activebreak.token'))).toBeTruthy();
    await expect(
      page
        .getByRole('navigation', { name: 'Principal' })
        .getByRole('button', { name: 'Camila Prueba Uno' }),
    ).toBeVisible();
  });
});
