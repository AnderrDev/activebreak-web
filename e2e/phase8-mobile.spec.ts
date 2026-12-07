import { expect, test, type Page } from '@playwright/test';
import { adminCredentials, login, userCredentials } from './support';

/** Phase 8 (móvil v2.0) regression: overflow, avatar menu, sticky bars and jargon, at phone widths. */
const WIDTHS = [360, 390, 430];
const JARGON = /\b(API|endpoint|navegador)\b/i;

// Compare with the width we set: on an emulated phone `innerWidth` can grow with the content.
const overflow = (page: Page, width: number) =>
  page.evaluate((w) => document.documentElement.scrollWidth - w, width);

async function visibleText(page: Page): Promise<string> {
  return page.evaluate(() => document.body.innerText);
}

const cards = (page: Page) => page.getByRole('button', { name: /^Ver pausa/ });

async function firstBreakUrl(page: Page): Promise<string> {
  await page.goto('/pausas');
  await cards(page).first().click();
  await expect(page).toHaveURL(/\/pausas\/\d+$/);
  return new URL(page.url()).pathname;
}

test.describe('Fase 8 · móvil (regresión)', () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'Solo teléfono.');
  });

  test('@mobile sin desbordamiento horizontal ni jerga en las pantallas de usuario', async ({
    page,
  }) => {
    await login(page, userCredentials());
    const detail = await firstBreakUrl(page);
    const routes = [
      '/inicio',
      '/pausas',
      detail,
      '/recordatorios',
      '/metas',
      '/historial',
      '/perfil',
    ];
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      for (const route of routes) {
        await page.goto(route);
        await expect(page.getByRole('heading', { level: 1 }).first()).toBeAttached();
        await page.waitForLoadState('networkidle');
        expect(await overflow(page, width), `${route} @${width}`).toBeLessThanOrEqual(0);
        if (width === 390) {
          expect(await visibleText(page), `jerga en ${route}`).not.toMatch(JARGON);
        }
      }
    }
  });

  test('@mobile sin desbordamiento ni jerga en el hub de admin y en la lista de usuarios', async ({
    page,
  }) => {
    await login(page, adminCredentials());
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      for (const route of ['/admin', '/admin/usuarios']) {
        await page.goto(route);
        await page.waitForLoadState('networkidle');
        await expect(page).toHaveURL(new RegExp(`${route}$`));
        expect(await overflow(page, width), `${route} @${width}`).toBeLessThanOrEqual(0);
        if (width === 390) {
          expect(await visibleText(page), `jerga en ${route}`).not.toMatch(JARGON);
        }
      }
    }
  });

  test('@mobile el menú del avatar queda entero dentro de la pantalla (M-01)', async ({ page }) => {
    await login(page, userCredentials());
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/inicio');
      await page.locator('.ab-user-toggle').click();
      const menu = page.locator('.dropdown-menu.show');
      await expect(menu).toBeVisible();
      const box = (await menu.boundingBox())!;
      expect(box.x, `@${width}`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `@${width}`).toBeLessThanOrEqual(width);
      await expect(menu.getByRole('link', { name: 'Mi perfil' })).toBeInViewport({ ratio: 1 });
      await expect(menu.getByRole('button', { name: 'Cerrar sesión' })).toBeInViewport({
        ratio: 1,
      });
    }
  });

  test('@mobile el catálogo muestra la primera pausa sin desplazarse (M-10)', async ({ page }) => {
    await login(page, userCredentials());
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 740 });
      await page.goto('/pausas');
      const first = cards(page).first();
      await expect(first).toBeVisible();
      await expect(first).toBeInViewport({ ratio: 1 });
    }
  });

  test('@mobile el detalle muestra «Empezar pausa» fijo desde la carga (M-12)', async ({
    page,
  }) => {
    await login(page, userCredentials());
    const detail = await firstBreakUrl(page);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 740 });
      await page.goto(detail);
      const cta = page.getByRole('region', { name: 'Acciones' }).getByRole('link', {
        name: /Empezar pausa/,
      });
      await expect(cta).toBeInViewport({ ratio: 1 });
      const box = (await cta.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
  });

  test('@mobile «Guardar cambios» del perfil solo aparece tras editar (M-19)', async ({ page }) => {
    await login(page, userCredentials());
    await page.goto('/perfil');
    const bar = page.getByRole('region', { name: 'Guardar cambios del perfil' });
    await expect(page.getByLabel('Nombre completo')).not.toHaveValue('');
    await expect(bar).toHaveCount(0);
    await page.getByLabel('Nombre completo').fill('Nombre Temporal QA');
    await expect(bar.getByRole('button', { name: 'Guardar cambios' })).toBeInViewport({
      ratio: 1,
    });
  });
});
