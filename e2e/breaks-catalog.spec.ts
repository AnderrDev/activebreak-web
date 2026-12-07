import { expect, test, type Page } from '@playwright/test';
import { login } from './support';
import { catalogOf, getBreaksUser, type BreaksUser, type CatalogBreak } from './qa-breaks-helpers';

// FE-09 · Catálogo de pausas (/pausas)

let user: BreaksUser;
let catalog: CatalogBreak[];

test.beforeAll(async () => {
  user = await getBreaksUser();
  catalog = await catalogOf(user);
});

const summary = (page: Page) => page.locator('p[aria-live="polite"]');
const cards = (page: Page) => page.getByRole('button', { name: /^Ver pausa/ });
const isCatalogRequest = (url: string) => /\/api\/active-breaks\/active(\?|$)/.test(url);

async function openCatalog(page: Page): Promise<void> {
  // The catalog is shared with other suites that create breaks: read it right before the check.
  catalog = await catalogOf(user);
  await login(page, user);
  await page.goto('/pausas');
  await expect(cards(page).first()).toBeVisible();
}

test.describe('FE-09 · Catálogo de pausas', () => {
  test('shows the heading, the filters with their options and one card per active break', async ({
    page,
  }) => {
    await openCatalog(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Pausas activas' })).toBeVisible();
    await expect(page.getByLabel('Buscar')).toHaveAttribute('placeholder', 'Nombre de la pausa…');

    const category = page.getByLabel('Categoría');
    await expect(category.locator('option').first()).toHaveText('Todas');
    for (const name of ['Cuello', 'Ojos', 'Piernas', 'Respiración']) {
      await expect(category.getByRole('option', { name })).toHaveCount(1);
    }
    const duration = page.getByLabel('Duración máxima');
    await expect(duration.locator('option')).toHaveText([
      'Cualquiera',
      'Hasta 2 min',
      'Hasta 5 min',
      'Hasta 10 min',
      'Hasta 15 min',
    ]);
    await expect(page.getByText('Intensidad:')).toBeVisible();
    const pills = page.getByRole('group', { name: 'Intensidad' });
    await expect(pills.getByRole('button')).toHaveText(['Todas', 'Baja', 'Media', 'Alta']);
    await expect(pills.getByRole('button', { name: 'Todas' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await expect(cards(page)).toHaveCount(catalog.length);
    await expect(summary(page)).toContainText(`${catalog.length} pausas ·`);
    // Names come from the catalog, with category badge, duration and intensity.
    const first = catalog[0];
    const card = page.locator('article.card', { hasText: first.name }).first();
    await expect(card).toContainText(`${first.durationMinutes} min`);
    await expect(card).toContainText('Intensidad baja');
  });

  test('CA1 · category, intensity and max duration are sent to the API as query params', async ({
    page,
  }) => {
    await openCatalog(page);

    let request = page.waitForRequest((r) => /categoryId=1(&|$)/.test(r.url()));
    await page.getByLabel('Categoría').selectOption({ label: 'Cuello' });
    expect((await request).url()).toMatch(/\/api\/active-breaks\/active\?categoryId=1$/);
    const neck = catalog.filter((b) => b.categoryId === 1);
    await expect(cards(page)).toHaveCount(neck.length);
    await expect(summary(page)).toHaveText(/^\s*\d+ pausas?\s+· Cuello\s*$/);

    request = page.waitForRequest((r) => /intensity=low/.test(r.url()));
    await page
      .getByRole('group', { name: 'Intensidad' })
      .getByRole('button', { name: 'Baja' })
      .click();
    const url = new URL((await request).url());
    expect(url.searchParams.get('categoryId')).toBe('1');
    expect(url.searchParams.get('intensity')).toBe('low');
    expect(url.searchParams.has('maxDuration')).toBe(false);

    request = page.waitForRequest((r) => /maxDuration=2/.test(r.url()));
    await page.getByLabel('Duración máxima').selectOption({ label: 'Hasta 2 min' });
    const full = new URL((await request).url());
    expect(Object.fromEntries(full.searchParams)).toEqual({
      categoryId: '1',
      intensity: 'low',
      maxDuration: '2',
    });
    const expected = catalog.filter(
      (b) => b.categoryId === 1 && b.intensity === 'low' && b.durationMinutes <= 2,
    );
    await expect(cards(page)).toHaveCount(expected.length);
    expect(expected.length).toBeGreaterThan(0);

    // Going back to «Todas» / «Cualquiera» removes the params (no empty `intensity=`).
    request = page.waitForRequest((r) => isCatalogRequest(r.url()) && !/intensity/.test(r.url()));
    await page
      .getByRole('group', { name: 'Intensidad' })
      .getByRole('button', { name: 'Todas' })
      .click();
    const withoutIntensity = new URL((await request).url());
    expect(withoutIntensity.searchParams.has('intensity')).toBe(false);
    expect(withoutIntensity.search).not.toMatch(/=(&|$)/);
  });

  test('CA1 · the medium intensity pill filters by intensity and is marked as pressed', async ({
    page,
  }) => {
    await openCatalog(page);
    const request = page.waitForRequest((r) => /intensity=medium/.test(r.url()));
    await page
      .getByRole('group', { name: 'Intensidad' })
      .getByRole('button', { name: 'Media' })
      .click();
    await request;
    const medium = catalog.filter((b) => b.intensity === 'medium');
    await expect(cards(page)).toHaveCount(medium.length);
    for (const b of medium) await expect(page.getByText(b.name).first()).toBeVisible();
    await expect(
      page.getByRole('group', { name: 'Intensidad' }).getByRole('button', { name: 'Media' }),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  test('CA1 · the name search filters in the client without calling the API', async ({ page }) => {
    await openCatalog(page);
    const requests: string[] = [];
    page.on('request', (r) => {
      if (/\/api\/(active-breaks|break-categories)/.test(r.url())) requests.push(r.url());
    });
    await page.getByLabel('Buscar').fill('RESPIRACION');
    // Case and accents are ignored; the seeded «Respiración 4-7-8» (or similar) must stay.
    const expected = catalog.filter((b) =>
      b.name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().includes('respiracion'),
    );
    await expect(cards(page)).toHaveCount(expected.length);
    expect(expected.length).toBeGreaterThan(0);
    await expect(summary(page)).toContainText(`${expected.length} pausa`);
    await page.waitForTimeout(500);
    expect(requests).toEqual([]);
  });

  test('CA1 · the search combines with the API filters', async ({ page }) => {
    await openCatalog(page);
    const request = page.waitForRequest((r) => /categoryId=3/.test(r.url()));
    await page.getByLabel('Categoría').selectOption({ label: 'Piernas' });
    await request;
    await page.getByLabel('Buscar').fill('sentadillas');
    await expect(cards(page)).toHaveCount(
      catalog.filter((b) => b.categoryId === 3 && /sentadillas/i.test(b.name)).length,
    );
    await expect(page.getByRole('button', { name: 'Ver pausa Sentadillas' })).toBeVisible();
  });

  test('CA2 · a break without video shows the grey «Sin video» block', async ({ page }) => {
    await openCatalog(page);
    // The seed has no videos at all.
    expect(catalog.every((b) => !b.hasVideo)).toBe(true);
    await expect(page.getByText('Sin video')).toHaveCount(catalog.length);
    await expect(page.locator('article.card .bg-dark')).toHaveCount(0);
    await expect(page.locator('article.card .badge', { hasText: /^\s*Video\s*$/ })).toHaveCount(0);
  });

  test('CA2 · a break with video shows the dark block with ▶ and the «Video» badge', async ({
    page,
  }) => {
    await page.route(
      (url) => isCatalogRequest(url.toString()),
      async (route) => {
        const response = await route.fetch();
        const body = await response.json();
        body.data[0].hasVideo = true;
        await route.fulfill({ response, json: body });
      },
    );
    await openCatalog(page);
    const withVideo = page.locator('article.card', { has: page.locator('.bg-dark') });
    await expect(withVideo).toHaveCount(1);
    await expect(withVideo.locator('.bi-play-fill').first()).toBeAttached();
    await expect(withVideo).toContainText('Video');
    await expect(withVideo).toContainText(catalog[0].name);
    await expect(page.getByText('Sin video')).toHaveCount(catalog.length - 1);
  });

  test('CA3 · while loading it shows 6 placeholder cards', async ({ page }) => {
    await login(page, user);
    await page.route(
      (url) => isCatalogRequest(url.toString()),
      async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        await route.continue();
      },
    );
    await page.goto('/pausas');
    await expect(page.locator('.placeholder-glow')).toHaveCount(6);
    await expect(page.getByRole('status')).toContainText(/Cargando/);
    await expect(cards(page).first()).toBeVisible();
    await expect(page.locator('.placeholder-glow')).toHaveCount(0);
  });

  test('CA3 · with no results it shows the empty state and «Quitar filtros» restores the list', async ({
    page,
  }) => {
    await openCatalog(page);
    await page.getByLabel('Buscar').fill('zzzzzz nada');
    await expect(page.getByText('No encontramos pausas con esos filtros')).toBeVisible();
    await expect(page.getByText('Prueba con otra categoría, intensidad o duración.')).toBeVisible();
    await expect(cards(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Quitar filtros' }).click();
    await expect(cards(page)).toHaveCount(catalog.length);
    await expect(page.getByLabel('Buscar')).toHaveValue('');
  });

  test('CA3 · an API filter without results also clears every filter with «Quitar filtros»', async ({
    page,
  }) => {
    await openCatalog(page);
    const request = page.waitForRequest((r) => /maxDuration=2/.test(r.url()));
    await page
      .getByRole('group', { name: 'Intensidad' })
      .getByRole('button', { name: 'Alta' })
      .click();
    await page.getByLabel('Duración máxima').selectOption({ label: 'Hasta 2 min' });
    await request;
    const expected = catalog.filter((b) => b.intensity === 'high' && b.durationMinutes <= 2);
    test.skip(expected.length > 0, 'The shared catalog has a high intensity break of 2 min');
    await expect(page.getByText('No encontramos pausas con esos filtros')).toBeVisible();
    await page.getByRole('button', { name: 'Quitar filtros' }).click();
    await expect(cards(page)).toHaveCount((await catalogOf(user)).length);
    await expect(page.getByLabel('Duración máxima')).toHaveValue('');
    await expect(page.getByLabel('Categoría')).toHaveValue('');
    await expect(
      page.getByRole('group', { name: 'Intensidad' }).getByRole('button', { name: 'Todas' }),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  test('shows an error alert with «Reintentar» when the API fails, and recovers', async ({
    page,
  }) => {
    await login(page, user);
    const matches = (url: URL) => isCatalogRequest(url.toString());
    await page.route(matches, (route) =>
      route.fulfill({
        status: 500,
        json: { success: false, message: 'Error interno del servidor', errors: [] },
      }),
    );
    await page.goto('/pausas');
    await expect(page.locator('.alert-danger')).toContainText('Error interno del servidor');
    await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();
    await page.unroute(matches);
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(cards(page).first()).toBeVisible();
    await expect(page.locator('.alert-danger')).toHaveCount(0);
  });

  test('CA4 · clicking a card opens /pausas/:id', async ({ page }) => {
    await openCatalog(page);
    const target = catalog.find((b) => b.name === 'Sentadillas') ?? catalog[0];
    await page.getByRole('button', { name: `Ver pausa ${target.name}` }).click();
    await expect(page).toHaveURL(new RegExp(`/pausas/${target.id}$`));
    await expect(page.getByRole('heading', { level: 1, name: target.name })).toBeVisible();
  });

  test('requires a session: /pausas redirects to the login when there is none', async ({
    page,
  }) => {
    await page.goto('/pausas');
    await expect(page).toHaveURL(/\/login/);
  });

  test('@mobile the catalog fits the phone: no horizontal scroll, stacked filters and cards', async ({
    page,
  }, testInfo) => {
    await openCatalog(page);
    await expect(page.getByLabel('Buscar')).toBeVisible();
    const isPhone = testInfo.project.name === 'mobile';
    if (isPhone) {
      // S4: only search + «Filtros» are inline; the rest lives in the bottom sheet (M-10).
      await expect(page.getByLabel('Categoría')).toBeHidden();
      await expect(page.getByRole('button', { name: /^Filtros/ })).toBeVisible();
      await expect(page.getByRole('region', { name: 'Filtros' })).toBeVisible();
    } else {
      await expect(page.getByLabel('Categoría')).toBeVisible();
      await expect(page.getByLabel('Duración máxima')).toBeVisible();
      await expect(
        page.getByRole('group', { name: 'Intensidad' }).getByRole('button', { name: 'Alta' }),
      ).toBeVisible();
    }
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    const first = await cards(page).first().boundingBox();
    expect(first!.width).toBeGreaterThan(200);
    if (isPhone) {
      // The list starts in the first view.
      expect(first!.y).toBeLessThan(page.viewportSize()!.height / 2);
    }
    await page.screenshot({
      path: test.info().outputPath(`catalog-${testInfo.project.name}.png`),
      fullPage: false,
    });
    // Filters still work on the phone.
    const request = page.waitForRequest((r) => /categoryId=2/.test(r.url()));
    if (isPhone) {
      await page.getByRole('button', { name: /^Filtros/ }).click();
      const sheet = page.getByRole('dialog', { name: 'Filtros' });
      await sheet
        .getByRole('radiogroup', { name: 'Categoría' })
        .getByRole('radio', { name: 'Ojos' })
        .click();
      await request;
      await expect(page.getByTestId('filters-count')).toContainText('1');
      await sheet.getByRole('button', { name: /^Ver \d+ pausas?$/ }).click();
      await expect(sheet).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Quitar filtro Ojos' })).toBeVisible();
      await expect(cards(page)).toHaveCount(catalog.filter((b) => b.categoryId === 2).length);
      await page.getByRole('button', { name: 'Quitar filtro Ojos' }).click();
      await expect(cards(page)).toHaveCount(catalog.length);
      return;
    }
    await page.getByLabel('Categoría').selectOption({ label: 'Ojos' });
    await request;
    await expect(cards(page)).toHaveCount(catalog.filter((b) => b.categoryId === 2).length);
  });
});
