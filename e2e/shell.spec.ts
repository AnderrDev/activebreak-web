import { expect, test } from '@playwright/test';
import { adminCredentials, login, userCredentials } from './support';

const MAIN_LINKS = [
  { label: 'Inicio', url: /\/inicio$/, title: 'Inicio · ActiveBreak' },
  { label: 'Pausas', url: /\/pausas$/, title: 'Pausas · ActiveBreak' },
  { label: 'Recordatorios', url: /\/recordatorios$/, title: 'Recordatorios · ActiveBreak' },
  { label: 'Metas', url: /\/metas$/, title: 'Metas · ActiveBreak' },
  { label: 'Historial', url: /\/historial$/, title: 'Historial · ActiveBreak' },
];

test.describe('Shell y navegación (FE-07)', () => {
  test('la navbar enlaza a las cinco secciones y marca la activa (CA1)', async ({ page }) => {
    await login(page, userCredentials());
    const navbar = page.getByRole('navigation', { name: 'Principal' });
    for (const { label, url, title } of MAIN_LINKS) {
      await navbar.getByRole('link', { name: label, exact: true }).click();
      await expect(page).toHaveURL(url);
      await expect(page).toHaveTitle(title);
      await expect(navbar.getByRole('link', { name: label, exact: true })).toHaveAttribute(
        'aria-current',
        'page',
      );
    }
  });

  test('el menú de usuario tiene «Mi perfil» y «Cerrar sesión» (CA1)', async ({ page }) => {
    await login(page, userCredentials());
    const navbar = page.getByRole('navigation', { name: 'Principal' });
    await navbar.getByRole('button').last().click();
    await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible();
    await page.getByRole('link', { name: 'Mi perfil' }).click();
    await expect(page).toHaveURL(/\/perfil$/);
    await expect(page).toHaveTitle('Mi perfil · ActiveBreak');
  });

  test('un usuario normal no ve «Administración» (CA1)', async ({ page }) => {
    await login(page, userCredentials());
    await expect(page.getByRole('button', { name: 'Administración' })).toHaveCount(0);
  });

  test('un administrador ve «Administración» con sus cinco entradas (CA1)', async ({ page }) => {
    await login(page, adminCredentials());
    await page.getByRole('button', { name: 'Administración' }).click();
    const entries = [
      ['Usuarios', /\/admin\/usuarios$/],
      ['Roles', /\/admin\/roles$/],
      ['Organizaciones', /\/admin\/organizaciones$/],
      ['Categorías', /\/admin\/categorias$/],
      ['Pausas y videos', /\/admin\/pausas$/],
    ] as const;
    for (const [label] of entries) {
      await expect(page.getByRole('link', { name: label, exact: true })).toBeVisible();
    }
    for (const [label, url] of entries) {
      if (!(await page.getByRole('link', { name: label, exact: true }).isVisible())) {
        await page.getByRole('button', { name: 'Administración' }).click();
      }
      await page.getByRole('link', { name: label, exact: true }).click();
      await expect(page).toHaveURL(url);
    }
  });

  test('por debajo de 992 px la navegación pasa a un offcanvas (CA1)', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 900 });
    await login(page, userCredentials());
    const navbar = page.getByRole('navigation', { name: 'Principal' });
    await expect(navbar.getByRole('link', { name: 'Metas', exact: true })).toBeHidden();
    await page.getByRole('button', { name: 'Abrir menú' }).click();
    const menu = page.getByRole('dialog', { name: 'Menú' });
    await expect(menu).toBeVisible();
    await menu.getByRole('link', { name: 'Metas', exact: true }).click();
    await expect(page).toHaveURL(/\/metas$/);
    await expect(menu).toBeHidden();
  });

  test('el offcanvas del administrador incluye su sección (CA1)', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 900 });
    await login(page, adminCredentials());
    await page.getByRole('button', { name: 'Abrir menú' }).click();
    const menu = page.getByRole('dialog', { name: 'Menú' });
    await expect(menu.getByText('Administración')).toBeVisible();
    await menu.getByRole('link', { name: 'Categorías', exact: true }).click();
    await expect(page).toHaveURL(/\/admin\/categorias$/);
  });

  test('@mobile la barra inferior tiene 5 enlaces y marca el activo (CA2)', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'La barra inferior es solo de móvil.');
    await login(page, userCredentials());
    const bottom = page.getByRole('navigation', { name: 'Navegación inferior' });
    await expect(bottom).toBeVisible();
    await expect(bottom.getByRole('link')).toHaveText([
      'Inicio',
      'Pausas',
      'Avisos',
      'Metas',
      'Historial',
    ]);
    await expect(bottom.getByRole('link', { name: 'Inicio' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await bottom.getByRole('link', { name: 'Metas' }).click();
    await expect(page).toHaveURL(/\/metas$/);
    await expect(bottom.getByRole('link', { name: 'Metas' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(bottom.getByRole('link', { name: 'Metas' })).toHaveClass(/active/);
    await expect(bottom.getByRole('link', { name: 'Inicio' })).not.toHaveAttribute(
      'aria-current',
      'page',
    );
    // The desktop links of the navbar are not rendered on a phone.
    await expect(
      page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Metas' }),
    ).toBeHidden();
  });

  test('en escritorio la barra inferior no se ve (CA2)', async ({ page }) => {
    await login(page, userCredentials());
    await expect(page.getByRole('navigation', { name: 'Navegación inferior' })).toBeHidden();
  });

  test('cada ruta de la sección tiene su title (CA4)', async ({ page }) => {
    await login(page, userCredentials());
    for (const { url, title } of MAIN_LINKS) {
      const path = String(url)
        .replace(/^\/\\?\//, '/')
        .replace(/\$\/$/, '');
      await page.goto(path);
      await expect(page).toHaveTitle(title);
    }
  });

  test('la ruta /tema ya no existe (CA4)', async ({ page }) => {
    await login(page, userCredentials());
    await page.goto('/tema');
    await expect(page.getByText('No encontramos lo que buscas')).toBeVisible();
  });

  test('el contenedor de toasts es aria-live y el banner sin conexión es un status (CA3)', async ({
    page,
    context,
  }) => {
    await login(page, userCredentials());
    await expect(page.locator('.toast-container')).toHaveAttribute('aria-live', 'polite');
    await expect(page.getByRole('status').filter({ hasText: 'Sin conexión' })).toHaveCount(0);
    await context.setOffline(true);
    const banner = page.getByRole('status').filter({ hasText: 'Sin conexión' });
    await expect(banner).toHaveText(/Sin conexión\. Algunos datos pueden estar desactualizados\./);
    await context.setOffline(false);
    await expect(page.getByRole('status').filter({ hasText: 'Sin conexión' })).toHaveCount(0);
  });
});
