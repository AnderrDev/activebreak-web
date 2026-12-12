import { expect, test, type Page } from '@playwright/test';
import { login } from './support';
import {
  catalogOf,
  cleanHistory,
  forceHasVideo,
  getBreaksUser,
  historyOf,
  serveVideoFile,
  stubVideo,
  type BreaksUser,
  type CatalogBreak,
} from './qa-breaks-helpers';

// FE-29 · Pausa guiada sin interrupciones (/pausas/:id/en-curso). Sustituye a FE-11.

let user: BreaksUser;
/** «Giro de cuello»: 3 minutes, low intensity. */
let target: CatalogBreak;

test.beforeAll(async () => {
  user = await getBreaksUser();
  const catalog = await catalogOf(user);
  target = catalog.find((b) => b.name === 'Giro de cuello') ?? catalog[0];
  await cleanHistory(user);
});

test.afterEach(async () => {
  await cleanHistory(user);
});

test.afterAll(async () => {
  await cleanHistory(user);
});

/** The ring counts down: this is the time LEFT (`mm:ss`). */
const timer = (page: Page) => page.getByTestId('remaining');
const done = (page: Page) => page.getByRole('heading', { name: '¡Pausa completada!' });
const leaveDialog = (page: Page) => page.getByRole('dialog', { name: '¿Salir de la pausa?' });
const isPost = (r: { url(): string; method(): string }) =>
  /\/api\/activity-history$/.test(r.url()) && r.method() === 'POST';

/** Seconds ELAPSED: the planned time minus the `mm:ss` left that the ring shows. */
async function seconds(page: Page): Promise<number> {
  const [m, s] = ((await timer(page).textContent()) ?? '').trim().split(':').map(Number);
  return target.durationMinutes * 60 - (m * 60 + s);
}

/** Fake clock that keeps running, so a test can jump forward in time with `page.clock.runFor`. */
async function openSession(page: Page): Promise<void> {
  await page.clock.install();
  await login(page, user);
  await page.goto(`/pausas/${target.id}/en-curso`);
  await expect(timer(page)).toBeVisible();
}

/** The user flow: detail → «Empezar pausa» (an in-app navigation, so `canDeactivate` applies). */
async function startFromDetail(page: Page): Promise<void> {
  await login(page, user);
  await page.goto(`/pausas/${target.id}`);
  await page.getByRole('link', { name: 'Empezar pausa' }).click();
  await expect(page).toHaveURL(new RegExp(`/pausas/${target.id}/en-curso$`));
  await expect(timer(page)).toBeVisible();
}

async function finishBreak(page: Page): Promise<void> {
  await page.clock.runFor((target.durationMinutes * 60 + 2) * 1000);
}

test.describe('FE-29 · Pausa guiada sin interrupciones', () => {
  test('CA1 · shows the break and a timer with no «Pausar», «Reanudar» or «Terminar y registrar»', async ({
    page,
  }) => {
    await openSession(page);
    await expect(page.getByRole('heading', { level: 1, name: target.name })).toBeVisible();
    await expect(page.getByText('Pausa en curso · 3 min · intensidad baja')).toBeVisible();
    await expect(page.getByText('de 03:00')).toBeVisible();
    await expect(page.getByRole('timer', { name: 'Tiempo restante' })).toHaveText(
      /^\s*\d{2}:\d{2}\s*$/,
    );
    await expect(page.getByRole('progressbar', { name: 'Avance de la pausa' })).toBeVisible();
    for (const name of ['Pausar', 'Reanudar', 'Terminar y registrar', 'Iniciar']) {
      await expect(page.getByRole('button', { name })).toHaveCount(0);
    }
    await expect(page.getByText('Se registra sola al terminar')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Salir' })).toBeVisible();
    await expect.poll(() => seconds(page)).toBeGreaterThanOrEqual(0);
  });

  test('CA3 · the top bar and the bottom navigation are hidden during the break', async ({
    page,
  }) => {
    await openSession(page);
    await expect(page.locator('ab-navbar')).toHaveCount(0);
    await expect(page.locator('ab-bottom-nav')).toHaveCount(0);
    await expect(page.getByRole('navigation')).toHaveCount(0);
    await expect(page.getByRole('link', { name: /Cerrar sesión|Metas|Historial/ })).toHaveCount(0);
  });

  test('CA1 · the time comes from timestamps: a jump of the clock (background tab) is not lost', async ({
    page,
  }) => {
    await openSession(page);
    await page.clock.fastForward(125_000);
    await expect.poll(() => seconds(page)).toBeGreaterThanOrEqual(125);
    expect(await seconds(page)).toBeLessThan(135);
    const bar = page.getByRole('progressbar', { name: 'Avance de la pausa' });
    await expect
      .poll(async () => Number(await bar.getAttribute('aria-valuenow')))
      .toBeGreaterThan(65);
  });

  test('CA2 · at 0 it registers by itself (completed, planned duration, no performedAt) and shows the success screen', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(e.message));
    const posts: unknown[] = [];
    page.on('request', (r) => {
      if (isPost(r)) posts.push(r.postDataJSON());
    });

    await openSession(page);
    const request = page.waitForRequest(isPost);
    await finishBreak(page);
    const body = (await request).postDataJSON();
    expect(body).toEqual({
      userId: user.id,
      breakId: target.id,
      completed: true,
      actualDurationMinutes: target.durationMinutes,
    });
    expect(body).not.toHaveProperty('performedAt');

    await expect(done(page)).toBeVisible();
    const card = page.getByTestId('session-done');
    await expect(card).toContainText(target.name);
    await expect(card).toContainText('3 min');
    await expect(card.getByRole('link', { name: 'Volver al inicio' })).toHaveAttribute(
      'href',
      '/inicio',
    );
    await expect(card.getByRole('link', { name: 'Ver historial' })).toHaveAttribute(
      'href',
      '/historial',
    );
    await expect(timer(page)).toHaveCount(0);
    await page.waitForTimeout(500);
    expect(posts).toHaveLength(1);
    expect(errors).toEqual([]);

    const history = await historyOf(user);
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      userId: user.id,
      breakId: target.id,
      completed: true,
      actualDurationMinutes: target.durationMinutes,
    });
  });

  test('CA7 · complete the break, open «Ver historial» and see the record', async ({ page }) => {
    await openSession(page);
    await finishBreak(page);
    await expect(done(page)).toBeVisible();
    await page.getByRole('link', { name: 'Ver historial' }).click();
    await expect(page).toHaveURL(/\/historial$/);
    await expect(page.locator('ab-navbar')).toBeVisible();
    const row = page.getByRole('row').filter({ hasText: 'Completada' });
    await expect(row).toHaveCount(1);
    await expect(row).toContainText(`${target.durationMinutes} min`);
  });

  test('CA2 · «Volver al inicio» goes to /inicio with the navigation back', async ({ page }) => {
    await openSession(page);
    await finishBreak(page);
    await page.getByRole('link', { name: 'Volver al inicio' }).click();
    await expect(page).toHaveURL(/\/inicio$/);
    await expect(page.locator('ab-navbar')).toBeVisible();
  });

  test('CA2 · a registration error shows the API message with «Reintentar» and the retry saves a single record', async ({
    page,
  }) => {
    let attempts = 0;
    await page.route(/\/api\/activity-history$/, async (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      attempts++;
      if (attempts === 1) {
        return route.fulfill({
          status: 400,
          json: {
            success: false,
            message: 'Datos inválidos',
            errors: ['La duración real excede el tiempo permitido para esta pausa'],
          },
        });
      }
      return route.continue();
    });
    await openSession(page);
    await finishBreak(page);
    await expect(page.getByRole('alert')).toContainText(
      'La duración real excede el tiempo permitido para esta pausa',
    );
    // The finished break is not lost: the ring stays at 00:00 (nothing left of the planned time).
    await expect(timer(page)).toHaveText('00:00');
    await expect(done(page)).toHaveCount(0);
    expect(await historyOf(user)).toHaveLength(0);
    await page.screenshot({ path: test.info().outputPath(`session-error-desktop.png`) });

    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(done(page)).toBeVisible();
    expect(attempts).toBe(2);
    expect(await historyOf(user)).toHaveLength(1);
  });

  test('CA2 · a server error (500) is shown as is, nothing is saved and the page does not register twice on its own', async ({
    page,
  }) => {
    let attempts = 0;
    await page.route(/\/api\/activity-history$/, (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      attempts++;
      return route.fulfill({
        status: 500,
        json: { success: false, message: 'Error interno del servidor', errors: [] },
      });
    });
    await openSession(page);
    await finishBreak(page);
    await expect(page.getByRole('alert')).toContainText('Error interno del servidor');
    await page.clock.runFor(10_000);
    expect(attempts).toBe(1);
    expect(await historyOf(user)).toHaveLength(0);
  });

  test('S6 · «Salir» (×) opens the same leave confirmation and «Seguir con la pausa» keeps the break', async ({
    page,
  }) => {
    await startFromDetail(page);
    await page.getByRole('button', { name: 'Salir' }).click();
    const dialog = leaveDialog(page);
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Seguir con la pausa' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(/\/en-curso$/);
    await page.getByRole('button', { name: 'Salir' }).click();
    await leaveDialog(page).getByRole('button', { name: 'Salir sin registrar' }).click();
    await expect(page).toHaveURL(new RegExp(`/pausas/${target.id}$`));
  });

  test('S6 · the countdown text is not a live region and only milestones are announced', async ({
    page,
  }) => {
    await openSession(page);
    await expect(timer(page)).toHaveAttribute('aria-live', 'off');
    await expect(page.getByTestId('milestone')).toHaveAttribute('aria-live', 'polite');
  });

  test('S7 · the success screen shows the weekly goal when there is one', async ({ page }) => {
    await page.route(/\/api\/goals\/user\/\d+$/, (route) =>
      route.fulfill({
        json: {
          success: true,
          message: 'ok',
          data: [
            {
              id: 1,
              userId: user.id,
              targetBreaks: 5,
              startDate: '2000-01-01',
              endDate: '2999-12-31',
              status: 'in_progress',
              active: true,
              completedBreaks: 3,
              progressPercentage: 60,
            },
          ],
        },
      }),
    );
    await openSession(page);
    await finishBreak(page);
    await expect(done(page)).toBeVisible();
    await expect(page.getByTestId('session-goal')).toContainText('Llevas 3 de 5 esta semana');
  });

  test.describe('leaving while it runs', () => {
    test('CA4 · back button: the dialog asks, «Seguir con la pausa» keeps the break and nothing is registered', async ({
      page,
    }) => {
      let posted = false;
      page.on('request', (r) => {
        if (isPost(r)) posted = true;
      });
      await startFromDetail(page);
      await page.goBack();
      const dialog = leaveDialog(page);
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText('Si sales ahora, la pausa no se registra.');
      await expect(dialog.getByRole('button', { name: 'Seguir con la pausa' })).toBeFocused();
      await page.screenshot({ path: test.info().outputPath(`session-leave-desktop.png`) });
      await dialog.getByRole('button', { name: 'Seguir con la pausa' }).click();
      await expect(dialog).toHaveCount(0);
      await expect(page).toHaveURL(new RegExp(`/pausas/${target.id}/en-curso$`));
      const kept = await seconds(page);
      await expect.poll(() => seconds(page)).toBeGreaterThan(kept);
      expect(posted).toBe(false);
    });

    test('CA4 · Esc also keeps the break', async ({ page }) => {
      await startFromDetail(page);
      await page.goBack();
      await expect(leaveDialog(page)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(leaveDialog(page)).toHaveCount(0);
      await expect(page).toHaveURL(/\/en-curso$/);
      await expect(timer(page)).toBeVisible();
    });

    test('CA4 · «Salir sin registrar» leaves the break and no record is created', async ({
      page,
    }) => {
      let posted = false;
      page.on('request', (r) => {
        if (isPost(r)) posted = true;
      });
      await startFromDetail(page);
      await page.goBack();
      await leaveDialog(page).getByRole('button', { name: 'Salir sin registrar' }).click();
      await expect(page).toHaveURL(new RegExp(`/pausas/${target.id}$`));
      await expect(page.locator('ab-navbar')).toBeVisible();
      await page.waitForTimeout(500);
      expect(posted).toBe(false);
      expect(await historyOf(user)).toHaveLength(0);
    });

    test('CA4 · beforeunload warns while it runs and no longer once the break is completed', async ({
      page,
    }) => {
      await openSession(page);
      const warns = () =>
        page.evaluate(() => {
          const event = new Event('beforeunload', { cancelable: true });
          window.dispatchEvent(event);
          return event.defaultPrevented;
        });
      expect(await warns()).toBe(true);
      await finishBreak(page);
      await expect(done(page)).toBeVisible();
      expect(await warns()).toBe(false);
    });

    test('CA4 · after completing, going back does not ask anything', async ({ page }) => {
      await page.clock.install();
      await startFromDetail(page);
      await finishBreak(page);
      await expect(done(page)).toBeVisible();
      await page.goBack();
      await expect(leaveDialog(page)).toHaveCount(0);
      await expect(page).toHaveURL(new RegExp(`/pausas/${target.id}$`));
    });

    test('CA4 · with a pending registration (error) leaving also asks', async ({ page }) => {
      await page.route(/\/api\/activity-history$/, (route) =>
        route.request().method() === 'POST'
          ? route.fulfill({
              status: 500,
              json: { success: false, message: 'Error interno del servidor', errors: [] },
            })
          : route.continue(),
      );
      await page.clock.install();
      await startFromDetail(page);
      await finishBreak(page);
      await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();
      await page.goBack();
      await expect(leaveDialog(page)).toBeVisible();
    });
  });

  test.describe('fullscreen', () => {
    const isFullscreen = (page: Page) => page.evaluate(() => document.fullscreenElement !== null);

    test('CA3 · «Empezar pausa» enters fullscreen, «Volver a pantalla completa» returns and the end leaves it', async ({
      page,
    }) => {
      await page.clock.install();
      await startFromDetail(page);
      const supported = await page.evaluate(() => document.fullscreenEnabled);
      test.skip(!supported, 'This browser has no Fullscreen API.');
      await expect.poll(() => isFullscreen(page)).toBe(true);
      await expect(page.getByRole('button', { name: 'Volver a pantalla completa' })).toHaveCount(0);

      // The user leaves with Esc (same effect as exitFullscreen).
      await page.evaluate(() => document.exitFullscreen());
      await expect.poll(() => isFullscreen(page)).toBe(false);
      const back = page.getByRole('button', { name: 'Volver a pantalla completa' });
      await expect(back).toBeVisible();
      await expect(timer(page)).toBeVisible();
      await back.click();
      await expect.poll(() => isFullscreen(page)).toBe(true);
      await expect(back).toHaveCount(0);

      await finishBreak(page);
      await expect(done(page)).toBeVisible();
      await expect.poll(() => isFullscreen(page)).toBe(false);
    });

    test('CA3 · without the Fullscreen API (iPhone) the session fills the window and offers no button', async ({
      page,
    }) => {
      await page.addInitScript(() => {
        Object.defineProperty(Document.prototype, 'fullscreenEnabled', { get: () => false });
      });
      await openSession(page);
      await expect(page.getByRole('button', { name: 'Volver a pantalla completa' })).toHaveCount(0);
      await expect(page.locator('ab-navbar')).toHaveCount(0);
      await expect(timer(page)).toBeVisible();
    });
  });

  test('an unknown id shows the «No encontramos lo que buscas» page', async ({ page }) => {
    await login(page, user);
    await page.goto('/pausas/999999/en-curso');
    await expect(page.getByText('No encontramos lo que buscas')).toBeVisible();
    await expect(timer(page)).toHaveCount(0);
  });

  test('a non numeric id shows the not found page', async ({ page }) => {
    await login(page, user);
    await page.goto('/pausas/abc/en-curso');
    await expect(page.getByText('No encontramos lo que buscas')).toBeVisible();
  });

  test('a failure loading the break shows the API error and a way back to the catalog', async ({
    page,
  }) => {
    await login(page, user);
    await page.route(new RegExp(`/api/active-breaks/${target.id}$`), (route) =>
      route.fulfill({
        status: 500,
        json: { success: false, message: 'Error interno del servidor', errors: [] },
      }),
    );
    await page.goto(`/pausas/${target.id}/en-curso`);
    await expect(page.locator('.alert-danger')).toContainText('Error interno del servidor');
    await expect(page.getByRole('link', { name: 'Volver al catálogo' })).toBeVisible();
  });

  test.describe('video guide', () => {
    const NO_VIDEO_TEXT = 'Esta pausa todavía no tiene video. Sigue las instrucciones en texto.';
    const NO_STORAGE_TEXT =
      'El almacenamiento de videos no está disponible en este momento. Sigue las instrucciones en texto.';
    const MOBILE_NOTE = 'El video consume datos móviles. Si puedes, conéctate a una red wifi.';

    const videoEl = (page: Page) => page.locator('.ratio.ratio-16x9 video');
    const isPaused = (page: Page) => videoEl(page).evaluate((el: HTMLVideoElement) => el.paused);

    /** Real clock: the video needs real media events. Waits for the timer to be running. */
    async function openRunning(page: Page): Promise<void> {
      await login(page, user);
      await page.goto(`/pausas/${target.id}/en-curso`);
      await expect(timer(page)).toBeVisible({ timeout: 15_000 });
    }

    async function descriptionOf(page: Page): Promise<string> {
      const response = await page.request.get(
        'http://localhost:3000/api/active-breaks/' + target.id,
        { headers: { Authorization: `Bearer ${user.token}` } },
      );
      return (await response.json()).data.description as string;
    }

    /** The timer keeps counting (real clock) even if the video failed. */
    async function expectTimerWorks(page: Page): Promise<void> {
      await expect.poll(() => seconds(page)).toBeGreaterThan(0);
    }

    test('requests the video once and plays it next to the timer with the right attributes', async ({
      page,
    }) => {
      await forceHasVideo(page, target.id);
      await serveVideoFile(page);
      const stub = await stubVideo(page, target.id, () => ({}));
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await openRunning(page);

      await expect(videoEl(page)).toHaveCount(1);
      // FE-29 · CA5: no native controls (no pause, no seeking), looping the whole break.
      await expect(videoEl(page)).not.toHaveAttribute('controls', /.*/);
      await expect(videoEl(page)).toHaveJSProperty('controls', false);
      await expect(videoEl(page)).toHaveAttribute('playsinline', '');
      await expect(videoEl(page)).toHaveAttribute('preload', 'metadata');
      await expect(videoEl(page)).not.toHaveAttribute('autoplay', /.*/);
      await expect(videoEl(page)).toHaveJSProperty('loop', true);
      await expect(videoEl(page)).toHaveAttribute('aria-label', `Video de la pausa ${target.name}`);
      await expect(videoEl(page).locator('source')).toHaveAttribute(
        'src',
        /qa-breaks\/call-1\.webm/,
      );
      await expect(videoEl(page).locator('source')).toHaveAttribute('type', 'video/webm');
      const box = await page.locator('.ratio.ratio-16x9').boundingBox();
      expect(box!.width / box!.height).toBeCloseTo(16 / 9, 1);
      expect(stub.calls).toBe(1);
      await expect(page.locator('.alert')).toHaveCount(0);
      // The video starts together with the timer (muted if the browser required it).
      await expect.poll(() => isPaused(page)).toBe(false);
      await expectTimerWorks(page);
      expect(errors).toEqual([]);
      await page.screenshot({
        path: test.info().outputPath(`session-video-${test.info().project.name}.png`),
      });
    });

    test('the video sits above the countdown ring on every screen size', async ({ page }) => {
      await forceHasVideo(page, target.id);
      await serveVideoFile(page);
      await stubVideo(page, target.id, () => ({}));
      await openRunning(page);
      await expect(videoEl(page)).toHaveCount(1);
      const video = (await page.locator('.ratio.ratio-16x9').boundingBox())!;
      const clock = (await page.getByRole('region', { name: 'Cronómetro' }).boundingBox())!;
      expect(video.y).toBeLessThan(clock.y);
      expect(clock.y).toBeGreaterThanOrEqual(video.y + video.height);
    });

    test('CA5 · the video loops without controls: a click or the context menu cannot pause it', async ({
      page,
    }) => {
      await forceHasVideo(page, target.id);
      await serveVideoFile(page);
      await stubVideo(page, target.id, () => ({}));
      await openRunning(page);
      await expect.poll(() => isPaused(page)).toBe(false);
      await expect(page.getByRole('button', { name: /Pausar|Reanudar/ })).toHaveCount(0);

      await videoEl(page).click();
      await videoEl(page).dblclick();
      expect(await isPaused(page)).toBe(false);
      const prevented = await videoEl(page).evaluate((el) => {
        const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
        el.dispatchEvent(event);
        return event.defaultPrevented;
      });
      expect(prevented).toBe(true);
      expect(await isPaused(page)).toBe(false);
    });

    test('CA5 · when the time is up the video goes away with the success screen', async ({
      page,
    }) => {
      await page.clock.install();
      await forceHasVideo(page, target.id);
      await serveVideoFile(page);
      await stubVideo(page, target.id, () => ({}));
      await openRunning(page);
      await expect.poll(() => isPaused(page)).toBe(false);
      await page.clock.runFor((target.durationMinutes * 60 + 2) * 1000);
      await expect(page.getByRole('heading', { name: '¡Pausa completada!' })).toBeVisible();
      await expect(page.locator('video')).toHaveCount(0);
    });

    /** Rejects `play()` like a browser that blocks autoplay with sound (and optionally once only). */
    async function blockPlay(page: Page, name: string, onlyOnce: boolean): Promise<void> {
      await page.addInitScript(
        ({ name, onlyOnce }) => {
          const original = HTMLMediaElement.prototype.play;
          let rejected = false;
          HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
            if (!this.muted && !(onlyOnce && rejected)) {
              rejected = true;
              return Promise.reject(new DOMException('blocked', name));
            }
            return original.call(this);
          };
        },
        { name, onlyOnce },
      );
    }

    test('autoplay with sound blocked: retries muted, shows «Activar sonido» and unmutes on click', async ({
      page,
    }) => {
      await blockPlay(page, 'NotAllowedError', false);
      await forceHasVideo(page, target.id);
      await serveVideoFile(page);
      await stubVideo(page, target.id, () => ({}));
      await openRunning(page);
      await expect.poll(() => isPaused(page)).toBe(false);
      await expect(videoEl(page)).toHaveJSProperty('muted', true);
      const hint = page.getByRole('button', { name: 'Activar sonido' });
      await expect(hint).toBeVisible();
      await hint.click();
      await expect(hint).toHaveCount(0);
      await expect(videoEl(page)).toHaveJSProperty('muted', false);
      await expectTimerWorks(page);
    });

    test('an AbortError on play() does not mute the video nor show «Activar sonido»', async ({
      page,
    }) => {
      await blockPlay(page, 'AbortError', true);
      await forceHasVideo(page, target.id);
      await serveVideoFile(page);
      await stubVideo(page, target.id, () => ({}));
      await openRunning(page);
      await page.waitForTimeout(800);
      await expect(videoEl(page)).toHaveJSProperty('muted', false);
      await expect(page.getByRole('button', { name: 'Activar sonido' })).toHaveCount(0);
      await expectTimerWorks(page);
    });

    test('a break without video shows the text instructions and does not request it', async ({
      page,
    }) => {
      const requests: string[] = [];
      page.on('request', (r) => {
        if (/\/api\/active-breaks\/\d+\/video/.test(r.url())) requests.push(r.url());
      });
      await openRunning(page);
      const instructions = page.getByRole('region', { name: 'Instrucciones' });
      await expect(instructions).toContainText(await descriptionOf(page));
      await expect(page.locator('video')).toHaveCount(0);
      await expect(page.locator('.alert')).toHaveCount(0);
      await page.waitForTimeout(500);
      expect(requests).toEqual([]);
      await expectTimerWorks(page);
    });

    test('404 on the video shows a yellow alert, the instructions and a working timer', async ({
      page,
    }) => {
      await forceHasVideo(page, target.id);
      await stubVideo(page, target.id, () => ({
        status: 404,
        message: 'La pausa no tiene video',
      }));
      await openRunning(page);
      await expect(page.locator('.alert-warning')).toContainText(NO_VIDEO_TEXT);
      await expect(page.locator('video')).toHaveCount(0);
      await expect(page.getByRole('region', { name: 'Instrucciones' })).toBeVisible();
      await expectTimerWorks(page);
    });

    test('503 on the video shows a red alert and the timer keeps working', async ({ page }) => {
      await forceHasVideo(page, target.id);
      await stubVideo(page, target.id, () => ({
        status: 503,
        message: 'El almacenamiento de videos no está configurado en el servidor',
      }));
      await openRunning(page);
      const alert = page.locator('.alert-danger');
      await expect(alert).toContainText(NO_STORAGE_TEXT);
      await expect(alert).toHaveAttribute('role', 'alert');
      await expect(page.locator('video')).toHaveCount(0);
      await expectTimerWorks(page);
      await page.screenshot({
        path: test.info().outputPath(`session-503-${test.info().project.name}.png`),
      });
    });

    test('any other failure (500) shows a red alert and the timer keeps working', async ({
      page,
    }) => {
      await forceHasVideo(page, target.id);
      await stubVideo(page, target.id, () => ({ status: 500, message: 'Error interno' }));
      await openRunning(page);
      await expect(page.locator('.alert-danger')).toContainText(
        'No se pudo cargar el video. Sigue las instrucciones en texto.',
      );
      await expectTimerWorks(page);
    });

    test('a signed URL whose expiresAt already passed is renewed when the user comes back', async ({
      page,
    }) => {
      await forceHasVideo(page, target.id);
      await serveVideoFile(page);
      const stub = await stubVideo(page, target.id, (call) => ({
        expiresAt:
          call === 1
            ? new Date(Date.now() - 60_000).toISOString()
            : new Date(Date.now() + 3_600_000).toISOString(),
      }));
      await openRunning(page);
      await expect(videoEl(page)).toHaveCount(1);
      expect(stub.calls).toBe(1);
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await expect.poll(() => stub.calls).toBe(2);
      await expect(page.locator('video source')).toHaveAttribute('src', /call-2\.webm/);
      await expect.poll(() => isPaused(page)).toBe(false);
    });

    test('a URL that is still valid is not renewed when the user comes back', async ({ page }) => {
      await forceHasVideo(page, target.id);
      await serveVideoFile(page);
      const stub = await stubVideo(page, target.id, () => ({}));
      await openRunning(page);
      await expect(videoEl(page)).toHaveCount(1);
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await page.waitForTimeout(500);
      expect(stub.calls).toBe(1);
    });

    test('when the player fails to load the file (expired URL) a new URL is requested and plays', async ({
      page,
    }) => {
      await forceHasVideo(page, target.id);
      await serveVideoFile(page);
      // Later routes win: the first signed URL is rejected like an expired signature.
      await page.route('**/qa-breaks/call-1.webm', (route) => route.fulfill({ status: 403 }));
      const stub = await stubVideo(page, target.id, () => ({}));
      await openRunning(page);
      await expect.poll(() => stub.calls).toBe(2);
      await expect(page.locator('video source')).toHaveAttribute('src', /call-2\.webm/);
      await expect
        .poll(() => videoEl(page).evaluate((el: HTMLVideoElement) => el.readyState))
        .toBeGreaterThanOrEqual(1);
      await expect(page.locator('.alert')).toHaveCount(0);
      await expect.poll(() => isPaused(page)).toBe(false);
    });

    test('when the renewed URL also fails it does not loop and the timer keeps working', async ({
      page,
    }) => {
      await forceHasVideo(page, target.id);
      await page.route('**/qa-breaks/*.webm', (route) => route.fulfill({ status: 403 }));
      const stub = await stubVideo(page, target.id, () => ({}));
      await openRunning(page);
      await expect(page.locator('.alert-danger')).toContainText('No se pudo cargar el video');
      await page.waitForTimeout(1500);
      expect(stub.calls).toBe(2);
      await expectTimerWorks(page);
    });

    test('@mobile the phone shows the mobile data note under the video', async ({
      page,
    }, testInfo) => {
      await forceHasVideo(page, target.id);
      await serveVideoFile(page);
      await stubVideo(page, target.id, () => ({}));
      await openRunning(page);
      await expect(videoEl(page)).toHaveCount(1);
      const note = page.getByRole('note');
      if (testInfo.project.name === 'mobile') await expect(note).toContainText(MOBILE_NOTE);
      else await expect(note).toBeHidden(); // d-sm-none
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
  });

  test('@mobile the session and the success screen fit the phone, with no navigation', async ({
    page,
  }, testInfo) => {
    await openSession(page);
    await expect(page.locator('ab-bottom-nav')).toHaveCount(0);
    const overflow = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
    expect(await overflow()).toBeLessThanOrEqual(0);
    await expect(page.getByRole('button', { name: 'Salir' })).toBeInViewport();
    await expect(page.getByRole('progressbar', { name: 'Avance de la pausa' })).toBeInViewport();
    await page.screenshot({ path: test.info().outputPath(`session-${testInfo.project.name}.png`) });
    await finishBreak(page);
    await expect(done(page)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Volver al inicio' })).toBeInViewport();
    await expect(page.getByRole('link', { name: 'Ver historial' })).toBeInViewport();
    expect(await overflow()).toBeLessThanOrEqual(0);
    await page.screenshot({
      path: test.info().outputPath(`session-done-${testInfo.project.name}.png`),
    });
  });
});
