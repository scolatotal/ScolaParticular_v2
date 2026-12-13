import { expect, test } from '@playwright/test';

test.use({ channel: 'chrome' });
const baseURL = process.env.BASE_URL || 'http://localhost:3002';
const userId = '11111111-1111-4111-8111-111111111111';
const studentId = '22222222-2222-4222-8222-222222222222';

test('create subjects, retain the previous table, validate weights and preserve separate scores', async ({ page }) => {
  test.setTimeout(120000);
  const books: Record<string, unknown>[] = [{ id: 'previous', student_id: studentId, academic_year: '2026/27', period: '1º Trimestre', subject_name: 'Xeral', columns_json: JSON.stringify([{ id: 'legacy', name: 'Exame anterior', weight: 100, score: 6 }]) }];
  await page.addInitScript(({ userId }) => {
    const body = btoa(JSON.stringify({ sub: userId, exp: Math.floor(Date.now() / 1000) + 3600, role: 'authenticated' }));
    localStorage.setItem('sb-hoyxaxfbmqzhxuhdxndu-auth-token', JSON.stringify({ access_token: `eyJhbGciOiJIUzI1NiJ9.${body}.synthetic`, refresh_token: 'synthetic', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: userId, email: 'test@example.invalid', user_metadata: {}, app_metadata: {}, aud: 'authenticated' } }));
  }, { userId });
  await page.route('https://*.supabase.co/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/auth/v1/user') return route.fulfill({ json: { id: userId, email: 'test@example.invalid', user_metadata: {}, app_metadata: {}, aud: 'authenticated' } });
    const table = url.pathname.split('/').pop();
    if (table === 'evaluation_gradebooks' && route.request().method() === 'POST') {
      const row = { ...route.request().postDataJSON(), id: crypto.randomUUID() }; books.push(row);
      return route.fulfill({ json: [row] });
    }
    if (table === 'evaluation_gradebooks' && route.request().method() === 'PATCH') {
      const row = books.find(book => book.id === url.searchParams.get('id')?.replace('eq.', ''))!;
      Object.assign(row, route.request().postDataJSON());
      return route.fulfill({ json: [row] });
    }
    const fixtures: Record<string, unknown[]> = {
      profiles: [{ id: userId, academic_year: '2026/27', first_name: 'Proba' }],
      students: [{ id: studentId, first_name: 'Alba', last_name: 'P.', group_id: 'group' }],
      groups: [{ id: 'group', name: '4ºB' }], evaluation_gradebooks: books,
    };
    return route.fulfill({ json: fixtures[table || ''] || [] });
  });
  await page.goto(`${baseURL}/alumnado/${studentId}?pestana=Avaliación&avaliacion=1º%20Trimestre`);
  await expect(page.getByRole('region', { name: 'Materia: Xeral', exact: true }).locator('.gradebook-final')).toHaveText('6');
  await page.getByRole('button', { name: 'Crear materia', exact: true }).click();
  await page.getByLabel('Nome da materia').fill('Matemáticas');
  await page.locator('#grade-name-ud1').fill('Exame UD1');
  await page.locator('#grade-weight-ud1').fill('10');
  await page.getByRole('button', { name: 'Gardar', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('100%');
  await page.locator('#grade-weight-ud1').fill('17.5');
  await page.getByRole('button', { name: 'Gardar', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Materia: Matemáticas', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Editar táboa de Matemáticas', exact: true }).click();
  for (const id of ['ud1', 'ud2', 'ud3', 'ud4', 'presentation', 'behaviour']) await page.locator(`#grade-score-${id}`).fill('8');
  await page.getByRole('button', { name: 'Gardar', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Materia: Matemáticas', exact: true }).locator('.gradebook-final')).toHaveText('8');
  await expect(page.getByRole('region', { name: 'Materia: Xeral', exact: true }).locator('.gradebook-final')).toHaveText('6');
  await page.getByRole('button', { name: 'Crear materia', exact: true }).click();
  await page.getByLabel('Nome da materia').fill(' matemáticas ');
  await page.getByRole('button', { name: 'Gardar', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Xa existe');
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await page.reload();
  await expect(page.getByRole('region', { name: 'Materia: Matemáticas', exact: true }).locator('.gradebook-final')).toHaveText('8');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.gradebook').screenshot({ path: 'outputs/subject-gradebooks-mobile.png' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole('tab', { name: '2º Trimestre' }).click();
  await expect(page.getByRole('region', { name: 'Materia: Matemáticas', exact: true })).toHaveCount(0);
});
