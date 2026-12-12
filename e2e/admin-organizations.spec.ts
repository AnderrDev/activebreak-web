import { expect, test, type Page } from '@playwright/test';
import { adminCredentials } from './support';
import {
  adminToken,
  apiCall,
  confirmDialog,
  discardChanges,
  loginAs,
  nitCheckDigit,
  rand,
  randomNit,
  registerUser,
  type TestUser,
} from './qa-people-helpers';

/** Admin · Organizaciones (FE-21). Creates organizations with a unique suffix and deactivates them. */
const suffix = rand(4);
const ORG = `Qa Orgs ${suffix}`;
const ORG_RENAMED = `Qa Orgs ${suffix} Dos`;
const SECTOR = 'Educacion';
const NIT = randomNit();
const NIT_OTHER = randomNit();

let token: string;
let member: TestUser;
let orgId: number;

const rowOf = (page: Page, text: string) => page.locator('tr', { hasText: text });
const panel = (page: Page) =>
  page.getByRole('dialog', { name: /Nueva organización|Editar organización/ });
const openNew = (page: Page) =>
  page.getByRole('button', { name: 'Nueva organización' }).first().click();
const nextWrite = (page: Page, method: 'POST' | 'PUT' | 'DELETE') =>
  page.waitForRequest(
    (r) => r.method() === method && /\/api\/organizations(\/\d+)?$/.test(r.url()),
  );
const usersCell = (page: Page, name: string) => rowOf(page, name).locator('td').nth(3);

async function openOrgs(page: Page): Promise<void> {
  await loginAs(page, adminCredentials());
  await page.goto('/admin/organizaciones');
  await expect(page.getByRole('heading', { name: 'Organizaciones', level: 1 })).toBeVisible();
  await expect(page.getByRole('searchbox', { name: /Buscar organizaciones/ })).toBeVisible();
}

test.describe('Admin · Organizaciones (FE-21)', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async ({ request }) => {
    member = await registerUser(request, 'qa-people-orgs', `Qa Miembro ${rand(5)}`, 'high');
    token = await adminToken(request);
    await apiCall(request, token, 'PUT', `/users/${member.id}`, { active: true });
  });

  test.afterAll(async ({ request }) => {
    await apiCall(request, token, 'DELETE', `/users/${member.id}`);
    const orgs = await apiCall(request, token, 'GET', '/organizations');
    for (const org of orgs.body.data as { id: number; name: string; active: boolean }[]) {
      if (org.name.startsWith(`Qa Orgs ${suffix}`) && org.active) {
        await apiCall(request, token, 'DELETE', `/organizations/${org.id}`);
      }
    }
  });

  test('muestra cabecera, buscador, columnas y panel del diseño (CA1)', async ({ page }) => {
    await openOrgs(page);
    await expect(page.getByRole('button', { name: 'Nueva organización' }).first()).toBeVisible();
    await expect(page.getByRole('searchbox', { name: /Buscar organizaciones/ })).toHaveAttribute(
      'placeholder',
      'Nombre o NIT…',
    );
    await expect(page.getByRole('columnheader')).toHaveText([
      'Nombre',
      'NIT',
      'Sector',
      'Usuarios',
      'Estado',
      'Acciones',
    ]);
    // The form is a modal opened by «Nueva organización»: the table keeps the full width.
    await expect(panel(page)).toHaveCount(0);
    await openNew(page);
    const form = panel(page);
    await expect(form.getByRole('heading', { name: 'Nueva organización' })).toBeVisible();
    for (const label of ['Nombre', 'NIT', 'Sector (opcional)']) {
      await expect(form.getByLabel(label, { exact: true })).toBeVisible();
    }
    await expect(form.getByRole('switch', { name: 'Activa' })).toBeChecked();
    await expect(form.getByRole('button', { name: 'Guardar organización' })).toBeVisible();
  });

  test('el NIT se valida en el cliente con el dígito de verificación y no llama a la API (CA1)', async ({
    page,
  }) => {
    await openOrgs(page);
    await openNew(page);
    let posts = 0;
    page.on('request', (r) => {
      if (r.method() === 'POST') posts += 1;
    });
    const save = page.getByRole('button', { name: 'Guardar organización' });
    const nit = page.getByLabel('NIT', { exact: true });
    await page.getByLabel('Nombre', { exact: true }).fill(ORG);

    await save.click();
    await expect(nit).toHaveClass(/is-invalid/);

    const base = NIT.split('-')[0];
    const wrong = (nitCheckDigit(base) + 1) % 10;
    await nit.fill(`${base}-${wrong}`);
    await save.click();
    await expect(nit).toHaveClass(/is-invalid/);
    await expect(
      panel(page).getByText('El dígito de verificación del NIT no es correcto.'),
    ).toBeVisible();

    for (const bad of ['12345', '123456789', 'abcdefghi-1', '1234567890-1']) {
      await nit.fill(bad);
      await save.click();
      await expect(nit, `«${bad}» debe ser inválido`).toHaveClass(/is-invalid/);
    }
    await nit.fill(NIT);
    await expect(nit).not.toHaveClass(/is-invalid/);
    expect(posts).toBe(0);
  });

  test('nombre y sector se validan en el cliente (CA1)', async ({ page }) => {
    await openOrgs(page);
    await openNew(page);
    const save = page.getByRole('button', { name: 'Guardar organización' });
    await page.getByLabel('NIT', { exact: true }).fill(NIT);
    await page.getByLabel('Nombre', { exact: true }).fill('ab');
    await page.getByLabel('Sector (opcional)').fill('Sector 123');
    await save.click();
    await expect(page.getByLabel('Nombre', { exact: true })).toHaveClass(/is-invalid/);
    await expect(page.getByLabel('Sector (opcional)')).toHaveClass(/is-invalid/);
    await page.getByLabel('Nombre', { exact: true }).fill('Nombre con $ símbolo');
    await save.click();
    await expect(page.getByLabel('Nombre', { exact: true })).toHaveClass(/is-invalid/);
  });

  test('crea una organización: cuerpo, toast y fila con NIT, sector y 0 usuarios (CA1, CA2)', async ({
    page,
  }) => {
    await openOrgs(page);
    await openNew(page);
    await page.getByLabel('Nombre', { exact: true }).fill(ORG);
    await page.getByLabel('NIT', { exact: true }).fill(NIT);
    await page.getByLabel('Sector (opcional)').fill(SECTOR);
    const [req] = await Promise.all([
      nextWrite(page, 'POST'),
      page.getByRole('button', { name: 'Guardar organización' }).click(),
    ]);
    expect(req.postDataJSON()).toEqual({ name: ORG, taxId: NIT, sector: SECTOR, active: true });
    await expect(page.locator('.toast')).toContainText('Organización creada exitosamente');
    const row = rowOf(page, ORG);
    await expect(row).toContainText(NIT);
    await expect(row).toContainText(SECTOR);
    await expect(row).toContainText('Activo');
    await expect(usersCell(page, ORG)).toHaveText('0');
    // The modal closes after saving.
    await expect(panel(page)).toBeHidden();
    const list = await apiCall(page.request, token, 'GET', '/organizations');
    orgId = (list.body.data as { id: number; name: string }[]).find((o) => o.name === ORG)!.id;
  });

  test('sin sector el cuerpo no lo incluye y la fila muestra «—» (CA1)', async ({
    page,
    request,
  }) => {
    await openOrgs(page);
    await openNew(page);
    await page.getByLabel('Nombre', { exact: true }).fill(`${ORG} Sin Sector`);
    await page.getByLabel('NIT', { exact: true }).fill(NIT_OTHER);
    const [req] = await Promise.all([
      nextWrite(page, 'POST'),
      page.getByRole('button', { name: 'Guardar organización' }).click(),
    ]);
    expect(req.postDataJSON()).toEqual({
      name: `${ORG} Sin Sector`,
      taxId: NIT_OTHER,
      active: true,
    });
    await expect(rowOf(page, `${ORG} Sin Sector`).locator('td').nth(2)).toHaveText('—');
    void request;
  });

  test('un NIT repetido (409) se muestra tal cual en una alerta (CA3)', async ({ page }) => {
    await openOrgs(page);
    await openNew(page);
    await page.getByLabel('Nombre', { exact: true }).fill(`${ORG} Copia`);
    await page.getByLabel('NIT', { exact: true }).fill(NIT);
    await page.getByRole('button', { name: 'Guardar organización' }).click();
    await expect(panel(page).getByRole('alert')).toContainText(
      'Ya existe una organización con ese NIT',
    );
    await expect(rowOf(page, `${ORG} Copia`)).toHaveCount(0);
  });

  test('el modal pide confirmar al descartar cambios y no se cierra con el fondo (FE-36)', async ({
    page,
  }, testInfo) => {
    await openOrgs(page);
    await openNew(page);
    await panel(page).getByRole('button', { name: 'Cancelar' }).click();
    await expect(panel(page)).toBeHidden();

    await openNew(page);
    await page.getByLabel('Nombre', { exact: true }).fill('Borrador QA');
    if (testInfo.project.name === 'desktop') {
      await page.mouse.click(5, 5); // on the dimmed backdrop
      await expect(panel(page)).toBeVisible();
    }
    await panel(page).getByRole('button', { name: 'Cancelar' }).click();
    const discard = page.getByRole('dialog', { name: '¿Descartar los cambios?' });
    await expect(discard).toBeVisible();
    await discard.getByRole('button', { name: 'Seguir editando' }).click();
    await expect(discard).toBeHidden();
    await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue('Borrador QA');
    await page.keyboard.press('Escape');
    await discardChanges(page);
    await expect(panel(page)).toBeHidden();
  });

  test('el buscador filtra por nombre y por NIT en el cliente (CA1)', async ({ page }) => {
    await openOrgs(page);
    let calls = 0;
    page.on('request', (r) => {
      if (/\/api\/(organizations|users)/.test(r.url())) calls += 1;
    });
    const search = page.getByRole('searchbox', { name: /Buscar organizaciones/ });
    await search.fill(ORG.toUpperCase());
    await expect(rowOf(page, ORG).first()).toBeVisible();
    await search.fill(NIT);
    await expect(page.locator('tbody tr')).toHaveCount(1);
    await expect(rowOf(page, ORG)).toBeVisible();
    await search.fill('zzzz-no-existe-zzzz');
    await expect(page.getByText('No hay organizaciones')).toBeVisible();
    expect(calls).toBe(0);
  });

  test('editar solo el nombre envía solo name (CA1)', async ({ page }) => {
    await openOrgs(page);
    await page.getByRole('button', { name: `Editar ${ORG}`, exact: true }).click();
    await expect(panel(page).getByRole('heading', { name: 'Editar organización' })).toBeVisible();
    await expect(page.getByLabel('NIT', { exact: true })).toHaveValue(NIT);
    await page.getByLabel('Nombre', { exact: true }).fill(ORG_RENAMED);
    const [req] = await Promise.all([
      nextWrite(page, 'PUT'),
      page.getByRole('button', { name: 'Guardar organización' }).click(),
    ]);
    expect(req.postDataJSON()).toEqual({ name: ORG_RENAMED });
    await expect(page.locator('.toast')).toContainText('Organización actualizada correctamente');
    await expect(rowOf(page, ORG_RENAMED)).toBeVisible();
  });

  test('un sector ya asignado no se puede vaciar; sin cambios no llama a la API (CA1)', async ({
    page,
  }) => {
    await openOrgs(page);
    await page.getByRole('button', { name: `Editar ${ORG_RENAMED}`, exact: true }).click();
    let puts = 0;
    page.on('request', (r) => {
      if (r.method() === 'PUT') puts += 1;
    });
    await page.getByRole('button', { name: 'Guardar organización' }).click();
    await expect(page.locator('.toast')).toContainText('No hay cambios para guardar.');
    await page.getByLabel('Sector (opcional)').fill('');
    await page.getByRole('button', { name: 'Guardar organización' }).click();
    await expect(page.getByLabel('Sector (opcional)')).toHaveClass(/is-invalid/);
    await expect(page.getByText('El sector no se puede vaciar una vez asignado.')).toBeVisible();
    expect(puts).toBe(0);
  });

  test('cambiar a un NIT ya usado (409) y a uno con dígito incorrecto (CA1, CA3)', async ({
    page,
  }) => {
    await openOrgs(page);
    await page.getByRole('button', { name: `Editar ${ORG_RENAMED}`, exact: true }).click();
    await page.getByLabel('NIT', { exact: true }).fill(NIT_OTHER);
    const [req] = await Promise.all([
      nextWrite(page, 'PUT'),
      page.getByRole('button', { name: 'Guardar organización' }).click(),
    ]);
    expect(req.postDataJSON()).toEqual({ taxId: NIT_OTHER });
    await expect(panel(page).getByRole('alert')).toContainText(
      'Ya existe una organización con ese NIT',
    );
    const base = NIT_OTHER.split('-')[0];
    await page.getByLabel('NIT', { exact: true }).fill(`${base}-${(nitCheckDigit(base) + 1) % 10}`);
    await page.getByRole('button', { name: 'Guardar organización' }).click();
    await expect(page.getByLabel('NIT', { exact: true })).toHaveClass(/is-invalid/);
  });

  test('la columna Usuarios cuenta los usuarios activos de cada organización (CA2)', async ({
    page,
    request,
  }) => {
    const put = await apiCall(request, token, 'PUT', `/users/${member.id}`, {
      organizationId: orgId,
    });
    expect(put.status).toBe(200);
    await openOrgs(page);
    await expect(usersCell(page, ORG_RENAMED)).toHaveText('1');
    await expect(usersCell(page, `${ORG} Sin Sector`)).toHaveText('0');
  });

  test('desactivar una organización con usuarios activos (409 real) se muestra tal cual (CA3)', async ({
    page,
  }) => {
    await openOrgs(page);
    await page.getByRole('button', { name: `Desactivar ${ORG_RENAMED}`, exact: true }).click();
    await expect(page.getByRole('dialog', { name: `¿Desactivar ${ORG_RENAMED}?` })).toBeVisible();
    await confirmDialog(page, 'Desactivar');
    await expect(
      page.getByRole('alert').filter({ hasText: 'tiene 1 usuario(s) activo(s)' }),
    ).toContainText('No se puede desactivar la organización: tiene 1 usuario(s) activo(s)');
    await expect(rowOf(page, ORG_RENAMED)).toContainText('Activo');
  });

  test('un usuario inactivo no cuenta; Desactivar: cancelar no hace nada y confirmar llama a DELETE (CA1, CA2)', async ({
    page,
    request,
  }) => {
    await apiCall(request, token, 'DELETE', `/users/${member.id}`);
    await openOrgs(page);
    await expect(usersCell(page, ORG_RENAMED)).toHaveText('0');
    let deletes = 0;
    page.on('request', (r) => {
      if (r.method() === 'DELETE') deletes += 1;
    });
    await page.getByRole('button', { name: `Desactivar ${ORG_RENAMED}`, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: `¿Desactivar ${ORG_RENAMED}?` });
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toBeHidden();
    expect(deletes).toBe(0);
    await page.getByRole('button', { name: `Desactivar ${ORG_RENAMED}`, exact: true }).click();
    await Promise.all([nextWrite(page, 'DELETE'), confirmDialog(page, 'Desactivar')]);
    await expect(page.locator('.toast')).toContainText('Organización eliminada correctamente');
    await expect(rowOf(page, ORG_RENAMED)).toContainText('Inactivo');
  });

  test('Activar una organización inactiva envía active:true (CA1)', async ({ page }) => {
    await openOrgs(page);
    const [req] = await Promise.all([
      nextWrite(page, 'PUT'),
      page.getByRole('button', { name: `Activar ${ORG_RENAMED}`, exact: true }).click(),
    ]);
    expect(req.postDataJSON()).toEqual({ active: true });
    await expect(page.locator('.toast')).toContainText('Organización actualizada correctamente');
    await expect(rowOf(page, ORG_RENAMED)).toContainText('Activo');
  });

  test('un 500 al cargar muestra el error y Reintentar recupera (CA1)', async ({ page }) => {
    await loginAs(page, adminCredentials());
    let fail = true;
    await page.route('**/api/organizations', (route) =>
      route.request().method() === 'GET' && fail
        ? route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({
              success: false,
              message: 'Error interno del servidor',
              errors: [],
            }),
          })
        : route.fallback(),
    );
    await page.goto('/admin/organizaciones');
    await expect(page.locator('.alert-danger')).toContainText('Error interno del servidor');
    fail = false;
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(rowOf(page, ORG_RENAMED)).toBeVisible();
  });
});

test.describe('Admin · Organizaciones en móvil (FE-21)', () => {
  test('en móvil las organizaciones se listan y se crean desde el botón @mobile', async ({
    page,
  }) => {
    await loginAs(page, adminCredentials());
    await page.goto('/admin/organizaciones');
    await expect(page.getByRole('heading', { name: 'Organizaciones', level: 1 })).toBeVisible();
    if (page.viewportSize()!.width < 576) {
      await expect(page.locator('table')).toBeHidden();
      const list = page.getByRole('list', { name: 'Organizaciones registradas' });
      await expect(list).toBeVisible();
      await expect(list.getByText(/NIT \d{9}-\d/).first()).toBeVisible();
      await expect(list.getByText(/Usuarios: \d+/).first()).toBeVisible();
    }
    await page.getByRole('button', { name: 'Nueva organización' }).first().click();
    await expect(page.getByLabel('NIT', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Guardar organización' })).toBeVisible();
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(page.viewportSize()!.width);
  });
});
