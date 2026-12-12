// Takes the PWA store screenshots (public/screenshots/*.png) from the real app.
// Needs the API and the production build served (`PORT=4420 node scripts/serve-dist.mjs`):
//   BASE_URL=http://localhost:4420 node scripts/generate-screenshots.mjs
// It registers one throwaway test user through the public sign-up endpoint (nothing else is written).
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const baseURL = process.env.BASE_URL ?? 'http://localhost:4420';
const outDir = 'public/screenshots';
const random = Math.random().toString(36).slice(2, 10);
const credentials = {
  email: `qa-pwa.shots.${random}@example.com`,
  password: `Pausas${Math.floor(Math.random() * 9000 + 1000)}x`,
};

const targets = [
  { name: 'wide', viewport: { width: 1280, height: 720 }, mobile: false },
  { name: 'narrow', viewport: { width: 540, height: 960 }, mobile: true },
];
const screens = [
  { name: 'home', path: '/inicio', ready: 'heading' },
  { name: 'breaks', path: '/pausas', ready: 'heading' },
];

mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
try {
  const signUp = await fetch(`${baseURL}/api/users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...credentials, name: 'Laura Gómez', healthLevel: 'medium' }),
  });
  if (signUp.status !== 201) throw new Error(`Sign-up failed: ${signUp.status}`);

  for (const target of targets) {
    const context = await browser.newContext({
      baseURL,
      viewport: target.viewport,
      locale: 'es-CO',
      timezoneId: 'America/Bogota',
      serviceWorkers: 'block',
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    await page.goto('/login');
    await page.getByLabel('Correo electrónico').fill(credentials.email);
    await page.getByLabel('Contraseña', { exact: true }).fill(credentials.password);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await page.waitForURL(/\/inicio/);
    for (const screen of screens) {
      await page.goto(screen.path);
      await page.getByRole(screen.ready).first().waitFor();
      await page.waitForLoadState('networkidle');
      await page.screenshot({ path: `${outDir}/${screen.name}-${target.name}.png` });
    }
    await context.close();
  }
} finally {
  await browser.close();
}
