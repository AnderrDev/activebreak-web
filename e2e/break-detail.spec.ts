import { expect, test, type Page } from '@playwright/test';
import { login } from './support';
import {
  catalogOf,
  forceHasVideo,
  getBreaksUser,
  stubVideo,
  type BreaksUser,
  type CatalogBreak,
} from './qa-breaks-helpers';

// FE-10 · Detalle de pausa (/pausas/:id): the video plays on the running-break page, not here

let user: BreaksUser;
/** «Giro de cuello» (seed id 1): a 3 min break in the «Cuello» category. */
let target: CatalogBreak;

test.beforeAll(async () => {
  user = await getBreaksUser();
  const catalog = await catalogOf(user);
  target = catalog.find((b) => b.name === 'Giro de cuello') ?? catalog[0];
});

async function openDetail(page: Page, id = target.id): Promise<void> {
  await login(page, user);
  await page.goto(`/pausas/${id}`);
}

const videoRequests = (page: Page): string[] => {
  const urls: string[] = [];
  page.on('request', (r) => {
    if (/\/api\/active-breaks\/\d+\/video/.test(r.url())) urls.push(r.url());
  });
  return urls;
};

test.describe('FE-10 · Detalle de pausa', () => {
  test('CA1 · shows breadcrumb, name, badges, description and the «¿Listo?» card', async ({
    page,
  }) => {
    await openDetail(page);
    const crumbs = page.getByRole('navigation', { name: 'Ruta de navegación' });
    await expect(crumbs.getByRole('link', { name: 'Pausas' })).toHaveAttribute('href', '/pausas');
    await expect(crumbs).toContainText(`/ ${target.name}`);
    await expect(page.getByRole('heading', { level: 1, name: target.name })).toBeVisible();
    const article = page.locator('article.card');
    await expect(article).toContainText('Cuello');
    await expect(article).toContainText(`${target.durationMinutes} min`);
    await expect(article).toContainText('Intensidad baja');
    // The description is the exercise guide (taken from the API).
    const body = await page.request.get('http://localhost:3000/api/active-breaks/' + target.id, {
      headers: { Authorization: `Bearer ${user.token}` },
    });
    const description = (await body.json()).data.description as string;
    expect(description.length).toBeGreaterThan(0);
    await expect(article).toContainText(description);

    const ready = page.getByRole('region', { name: '¿Listo?' });
    await expect(ready.getByRole('heading', { name: '¿Listo?' })).toBeVisible();
    await expect(ready).toContainText(
      `Esta pausa no tiene video: sigue las instrucciones en texto mientras corre el cronómetro de ${target.durationMinutes} min.`,
    );
    await expect(ready).not.toContainText('Mira el video');
    await expect(ready.getByRole('link', { name: 'Empezar pausa' })).toHaveAttribute(
      'href',
      `/pausas/${target.id}/en-curso`,
    );
    await expect(ready.getByRole('link', { name: 'Volver al catálogo' })).toHaveAttribute(
      'href',
      '/pausas',
    );
  });

  test('CA2 · a break without video does not request it, has no player and no alert', async ({
    page,
  }) => {
    const requests = videoRequests(page);
    await openDetail(page);
    await expect(page.getByRole('region', { name: '¿Listo?' })).toContainText(
      `Esta pausa no tiene video: sigue las instrucciones en texto mientras corre el cronómetro de ${target.durationMinutes} min.`,
    );
    await expect(page.locator('video')).toHaveCount(0);
    await expect(page.locator('.alert')).toHaveCount(0);
    await page.waitForTimeout(500);
    expect(requests).toEqual([]);
    await expect(page.getByRole('link', { name: 'Empezar pausa' })).toBeVisible();
  });

  test('CA2 · a break with video shows no player, never requests the video and says it plays with the timer', async ({
    page,
  }) => {
    await forceHasVideo(page, target.id);
    const stub = await stubVideo(page, target.id, () => ({}));
    const requests = videoRequests(page);
    await openDetail(page);
    const ready = page.getByRole('region', { name: '¿Listo?' });
    await expect(ready).toContainText(
      `Al iniciar, el video guía se reproduce junto al cronómetro de ${target.durationMinutes} min.`,
    );
    await expect(ready).not.toContainText('Mira el video');
    await expect(page.locator('video')).toHaveCount(0);
    await expect(page.locator('.alert')).toHaveCount(0);
    await page.waitForTimeout(500);
    expect(stub.calls).toBe(0);
    expect(requests).toEqual([]);
    await page.screenshot({
      path: test.info().outputPath(`detail-desktop.png`),
      fullPage: false,
    });
  });

  test('CA4 · «Empezar pausa» goes to /pausas/:id/en-curso and «Volver al catálogo» to /pausas', async ({
    page,
  }) => {
    await openDetail(page);
    await page.getByRole('link', { name: 'Empezar pausa' }).click();
    await expect(page).toHaveURL(new RegExp(`/pausas/${target.id}/en-curso$`));
    // FE-29: leaving a running break asks first; leave without registering.
    await page.goBack();
    await page.getByRole('button', { name: 'Salir sin registrar' }).click();
    await expect(page).toHaveURL(new RegExp(`/pausas/${target.id}$`));
    await page.getByRole('link', { name: 'Volver al catálogo' }).click();
    await expect(page).toHaveURL(/\/pausas$/);
  });

  test('CA4 · an unknown id shows the «No encontramos lo que buscas» page', async ({ page }) => {
    await openDetail(page, 999999);
    await expect(page.getByText('No encontramos lo que buscas')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Empezar pausa' })).toHaveCount(0);
  });

  test('CA4 · a non numeric id shows the not found page without calling the API', async ({
    page,
  }) => {
    const api: string[] = [];
    page.on('request', (r) => {
      if (/\/api\/active-breaks\/abc/.test(r.url())) api.push(r.url());
    });
    await openDetail(page, 'abc' as unknown as number);
    await expect(page.getByText('No encontramos lo que buscas')).toBeVisible();
    expect(api).toEqual([]);
  });

  test('@mobile a break without video highlights «Cómo hacerla» on the phone', async ({
    page,
  }, testInfo) => {
    await openDetail(page);
    const howto = page.getByTestId('howto');
    if (testInfo.project.name === 'mobile') {
      await expect(howto).toBeVisible();
      await expect(howto).toContainText('Cómo hacerla');
    } else {
      await expect(howto).toBeHidden();
    }
  });

  test('@mobile the detail fits the phone and shows the call to action without a player', async ({
    page,
  }, testInfo) => {
    await forceHasVideo(page, target.id);
    await stubVideo(page, target.id, () => ({}));
    await openDetail(page);
    await expect(page.getByRole('heading', { level: 1, name: target.name })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Empezar pausa' })).toBeVisible();
    if (testInfo.project.name === 'mobile') {
      // S5: the call to action is the sticky bar and the redundant «Volver al catálogo» is gone.
      await expect(page.getByRole('region', { name: 'Acciones' }).getByRole('link')).toHaveText(
        `Empezar pausa · ${target.durationMinutes} min`,
      );
      await expect(page.getByRole('link', { name: 'Volver al catálogo' })).toHaveCount(0);
    }
    await expect(page.locator('video')).toHaveCount(0);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await page.screenshot({
      path: test.info().outputPath(`detail-${testInfo.project.name}.png`),
      fullPage: false,
    });
  });
});
