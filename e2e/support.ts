import { expect, type Page } from '@playwright/test';

export interface Credentials {
  readonly email: string;
  readonly password: string;
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing ${name} in e2e/.env.e2e`);
  }
  return value;
}

export const userCredentials = (): Credentials => ({
  email: required('E2E_USER_EMAIL'),
  password: required('E2E_USER_PASSWORD'),
});

export const adminCredentials = (): Credentials => ({
  email: required('E2E_ADMIN_EMAIL'),
  password: required('E2E_ADMIN_PASSWORD'),
});

/** Logs in through the UI (successful logins do not count towards the API rate limit). */
export async function login(page: Page, credentials: Credentials): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Correo electrónico').fill(credentials.email);
  await page.getByLabel('Contraseña', { exact: true }).fill(credentials.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio/);
}
