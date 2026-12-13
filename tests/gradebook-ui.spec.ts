import { expect, test } from '@playwright/test';
import { defaultGradeColumns } from '../lib/gradebook';

const baseURL = process.env.BASE_URL || 'http://localhost:3000';
const userId = '11111111-1111-4111-8111-111111111111';
const studentId = '22222222-2222-4222-8222-222222222222';
test.use({ channel: 'chrome' });

test('trimester grades save in place and remain separate; initial notes are preserved', async ({ page }) => {
  // Isolated browser with synthetic records; every Supabase call is intercepted.
  const books: Record<string, unknown>[] = [{ id: 'existing', student_id: studentId, academic_year: '2026/27', period: '1º Trimestre', subject_name: 'Xeral', columns_json: JSON.stringify(defaultGradeColumns()) }];
  await page.addInitScript(({ userId }) => {
    const body = btoa(JSON.stringify({ sub: userId, exp: Math.floor(Date.now() / 1000) + 3600, role: 'authenticated' }));
    localStorage.setItem('sb-hoyxaxfbmqzhxuhdxndu-auth-token', JSON.stringify({
      access_token: `eyJhbGciOiJIUzI1NiJ9.${body}.synthetic`, refresh_token: 'synthetic', expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: userId, email: 'test@example.invalid', user_metadata: { first_name: 'Proba' }, app_metadata: {}, aud: 'authenticated' },
    }));
  }, { userId });
  await page.route('https://*.supabase.co/**', async route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/auth/v1/user') return route.fulfill({ json: { id: userId, email: 'test@example.invalid', user_metadata: {}, app_metadata: {}, aud: 'authenticated' } });
    const table = url.pathname.split('/').pop();
    if (table === 'evaluation_gradebooks' && route.request().method() === 'POST') {
      const row = { ...route.request().postDataJSON(), id: crypto.randomUUID() }; books.push(row);
      return route.fulfill({ json: [row] });
    }
    if (table === 'evaluation_gradebooks' && route.request().method() === 'PATCH') {
      const id = url.searchParams.get('id')?.replace('eq.', '');
      const row = books.find(book => book.id === id)!;
      Object.assign(row, route.request().postDataJSON());
      return route.fulfill({ json: [row] });
    }
    const fixtures: Record<string, unknown[]> = {
      profiles: [{ id: userId, academic_year: '2026/27', first_name: 'Proba' }],
      students: [{ id: studentId, first_name: 'Alumno', last_name: 'P.', group_id: 'group' }],
      groups: [{ id: 'group', name: '4ºB' }],
      evaluation_entries: [{ id: 'note', student_id: studentId, academic_year: '2026/27', period: 'Avaliación Inicial', topic: 'Observación existente', notes: 'Texto conservado', assessment_date: '2026-09-10' }],
      evaluation_gradebooks: books,
    };
    return route.fulfill({ json: fixtures[table || ''] || [] });
  });
  await page.goto(`${baseURL}/alumnado/${studentId}?pestana=Avaliación&avaliacion=1º%20Trimestre`);
  await expect(page.locator('.gradebook .evaluation-section-heading > svg')).toBeVisible();
  await expect(page.locator('.evaluation-notes-compact')).toBeVisible();
  expect((await page.locator('.evaluation-notes-compact').boundingBox())!.height).toBeLessThan(160);
  await page.locator('.evaluation-notebook').screenshot({ path: 'outputs/evaluation-layout.png' });
  await page.getByRole('button', { name: 'Editar táboa' }).click();
  for (const id of ['ud1', 'ud2', 'ud3', 'ud4', 'presentation', 'behaviour']) await page.locator(`#grade-score-${id}`).fill('8');
  await page.getByRole('button', { name: 'Gardar', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('tab', { name: '1º Trimestre' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.gradebook-final')).toHaveText('8');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Editar táboa' }).click();
  await page.getByRole('button', { name: 'Eliminar columna Exames: UD4', exact: true }).click();
  await page.locator('#grade-weight-ud1').fill('35');
  await page.getByRole('button', { name: 'Engadir columna' }).click();
  const addedColumn = page.locator('.gradebook-column').last();
  await addedColumn.getByLabel('Columna 6').fill('Traballo');
  await addedColumn.getByLabel('Nota (0–10)').fill('5');
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Gardar', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('columnheader', { name: 'Exames: UD4' })).toHaveCount(0);
  await expect(page.getByRole('columnheader', { name: 'Traballo' })).toBeVisible();
  await expect(page.locator('.gradebook-final')).toHaveText('8');
  await page.reload();
  await expect(page.getByRole('columnheader', { name: 'Traballo' })).toBeVisible();
  await page.getByRole('tab', { name: '2º Trimestre' }).click();
  await expect(page.locator('.gradebook-final')).toHaveCount(0);
  await page.getByRole('tab', { name: '1º Trimestre' }).click();
  await expect(page.locator('.gradebook-final')).toHaveText('8');
  await expect(page.getByText('Rúbricas de avaliación')).toHaveCount(0);
  await page.getByRole('tab', { name: 'Avaliación Inicial' }).click();
  await expect(page.getByText('Observación existente')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Editar táboa' })).toHaveCount(0);
});

test('PWA manifest, service worker and offline fallback are available', async ({ page, context }) => {
  await page.goto(baseURL);
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest');
  const manifest = await (await page.request.get(`${baseURL}/manifest.webmanifest`)).json();
  expect(manifest.display).toBe('standalone');
  expect(manifest.icons.map((icon: { sizes: string }) => icon.sizes)).toEqual(['192x192', '512x512']);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  const client = await context.newCDPSession(page);
  const installability = await client.send('Page.getInstallabilityErrors');
  // Playwright's isolated context is incognito; installation itself is disabled there.
  expect(installability.installabilityErrors.filter(error => error.errorId !== 'in-incognito')).toEqual([]);
  await context.setOffline(true);
  await page.goto(`${baseURL}/dashboard`);
  await expect(page.getByRole('heading', { name: 'Estás sen conexión' })).toBeVisible();
});
