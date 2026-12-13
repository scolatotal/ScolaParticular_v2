import { expect, test } from '@playwright/test';

test.use({ channel: 'chrome' });
const baseURL = process.env.BASE_URL || 'http://localhost:3002';
const userId = '11111111-1111-4111-8111-111111111111';

test('create for a whole group and edit scores for only one pupil', async ({ page }) => {
  test.setTimeout(120000);
  const ids = { alba: '22222222-2222-4222-8222-222222222222', brais: '33333333-3333-4333-8333-333333333333', other: '44444444-4444-4444-8444-444444444444', none: '55555555-5555-4555-8555-555555555555' };
  const students = [
    { id: ids.alba, first_name: 'Alba', last_name: 'P.', group_id: 'group' },
    { id: ids.brais, first_name: 'Brais', last_name: 'R.', group_id: 'group' },
    { id: ids.other, first_name: 'Outro', last_name: 'G.', group_id: 'other-group' },
    { id: ids.none, first_name: 'Sen grupo', last_name: 'S.' },
  ];
  const books: Record<string, unknown>[] = [{ id: 'existing', student_id: ids.brais, academic_year: '2026/27', period: '1º Trimestre', subject_name: 'Materia existente', columns_json: JSON.stringify([{ id: 'old', name: 'Exame', weight: 100, score: 9 }]) }];
  let groupCalls = 0;
  await page.addInitScript(({ userId }) => {
    const body = btoa(JSON.stringify({ sub: userId, exp: Math.floor(Date.now() / 1000) + 3600, role: 'authenticated' }));
    localStorage.setItem('sb-hoyxaxfbmqzhxuhdxndu-auth-token', JSON.stringify({ access_token: `eyJhbGciOiJIUzI1NiJ9.${body}.synthetic`, refresh_token: 'synthetic', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: userId, email: 'test@example.invalid', user_metadata: {}, app_metadata: {}, aud: 'authenticated' } }));
  }, { userId });
  await page.route('https://*.supabase.co/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/auth/v1/user') return route.fulfill({ json: { id: userId, email: 'test@example.invalid', user_metadata: {}, app_metadata: {}, aud: 'authenticated' } });
    if (url.pathname.endsWith('/rpc/create_group_gradebook_subject')) {
      groupCalls++;
      const payload = route.request().postDataJSON();
      expect(payload.p_source_student_id).toBe(ids.alba);
      const columns = JSON.parse(payload.p_columns_json);
      expect(columns.map((c: { weight: number }) => c.weight)).toEqual([70, 30]);
      const group = students.find(s => s.id === payload.p_source_student_id)!.group_id;
      students.filter(s => s.group_id === group).forEach(s => books.push({ id: crypto.randomUUID(), student_id: s.id, academic_year: payload.p_academic_year, period: payload.p_period, subject_name: payload.p_subject_name, columns_json: JSON.stringify(columns.map((c: object) => ({ ...c, score: null }))) }));
      return route.fulfill({ json: 2 });
    }
    const table = url.pathname.split('/').pop();
    if (table === 'evaluation_gradebooks' && route.request().method() === 'PATCH') {
      const row = books.find(book => book.id === url.searchParams.get('id')?.replace('eq.', ''))!;
      Object.assign(row, route.request().postDataJSON());
      return route.fulfill({ json: [row] });
    }
    const fixtures: Record<string, unknown[]> = {
      profiles: [{ id: userId, academic_year: '2026/27', first_name: 'Proba' }], students,
      groups: [{ id: 'group', name: '4ºB' }, { id: 'other-group', name: '4ºA' }], evaluation_gradebooks: books,
    };
    return route.fulfill({ json: fixtures[table || ''] || [] });
  });
  const studentUrl = (id: keyof typeof ids) => `${baseURL}/alumnado/${ids[id]}?pestana=Avaliación&avaliacion=1º%20Trimestre`;
  await page.goto(studentUrl('alba'));
  await page.getByRole('button', { name: 'Crear materia', exact: true }).click();
  await page.getByLabel('Nome da materia').fill('Materia existente');
  await page.getByLabel('Aplicar a todo o alumnado do grupo 4ºB (2)', { exact: true }).check();
  await page.getByRole('button', { name: 'Gardar', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('nalgún alumno/a do grupo');
  expect(groupCalls).toBe(0);
  await page.getByLabel('Nome da materia').fill('Matemáticas');
  for (const id of ['ud2', 'ud3', 'ud4', 'behaviour']) await page.locator(`.gradebook-column:has(#grade-name-${id})`).getByRole('button', { name: /Eliminar/ }).click();
  await page.locator('#grade-weight-ud1').fill('70');
  await page.locator('#grade-weight-presentation').fill('30');
  await page.getByRole('button', { name: 'Gardar', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(groupCalls).toBe(1);
  expect(books.filter(b => b.subject_name === 'Matemáticas').map(b => String(b.student_id)).sort((a, b) => a.localeCompare(b))).toEqual([ids.alba, ids.brais]);
  await page.getByRole('button', { name: 'Editar táboa de Matemáticas' }).click();
  await expect(page.getByRole('checkbox', { name: /Aplicar a todo o alumnado/ })).not.toBeChecked();
  await page.locator('#grade-score-ud1').fill('8');
  await page.locator('#grade-score-presentation').fill('10');
  await page.getByRole('button', { name: 'Gardar', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.gradebook-final')).toHaveText(/^8[,.]6$/);
  await page.goto(studentUrl('brais'));
  await expect(page.getByRole('heading', { name: 'Matemáticas', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Materia: Matemáticas', exact: true }).locator('.gradebook-final')).toHaveText('Pendente');
  await expect(page.getByRole('region', { name: 'Materia: Materia existente', exact: true }).locator('.gradebook-final')).toHaveText('9');
  await page.getByRole('button', { name: 'Editar táboa de Matemáticas' }).click();
  await expect(page.locator('#grade-weight-ud1')).toHaveValue('70');
  await expect(page.locator('#grade-score-ud1')).toBeEmpty();
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await page.goto(studentUrl('other'));
  await expect(page.getByRole('heading', { name: 'Matemáticas', exact: true })).toHaveCount(0);
  await page.goto(studentUrl('none'));
  await page.getByRole('button', { name: 'Crear materia', exact: true }).click();
  await expect(page.getByLabel('Aplicar a todo o alumnado do grupo', { exact: true })).toBeDisabled();
});
