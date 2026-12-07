import { expect, test } from '@playwright/test';
import { adminCredentials, login } from './support';

/** Admin hub (FE-35): a phone-only list of the five sections; wider screens skip it. */
test.describe('Admin · portada', () => {
  test('@mobile lista las cinco secciones y cada una abre su pantalla', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'La portada es solo de móvil.');
    await login(page, adminCredentials());
    await page.goto('/admin');
    const sections = page.getByRole('navigation', { name: 'Secciones de administración' });
    await expect(sections.getByRole('link')).toHaveCount(5);
    for (const name of [
      'Usuarios',
      'Roles',
      'Organizaciones',
      'Categorías de pausa',
      'Pausas y videos',
    ]) {
      await expect(sections.getByRole('link', { name: new RegExp(`^${name}`) })).toBeVisible();
    }
    await sections.getByRole('link', { name: /^Roles/ }).click();
    await expect(page).toHaveURL(/\/admin\/roles$/);
    await page.getByRole('link', { name: 'Volver' }).click();
    await expect(page).toHaveURL(/\/admin$/);
  });

  test('desde 576 px /admin lleva a «Usuarios»', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Solo escritorio.');
    await login(page, adminCredentials());
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/admin\/usuarios$/);
  });
});
