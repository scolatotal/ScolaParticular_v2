import { expect, test } from '@playwright/test';
import type { GradeColumn } from '../lib/gradebook';

test.use({ channel: 'chrome' });
const baseURL = process.env.BASE_URL || 'http://localhost:3002';
const userId = '11111111-1111-4111-8111-111111111111';
const ids = ['22222222-2222-4222-8222-222222222222', '33333333-3333-4333-8333-333333333333', '44444444-4444-4444-8444-444444444444', '55555555-5555-4555-8555-555555555555'];

test('update group weights without copying grades and confirm deletion for the group only', async ({ page }) => {
  test.setTimeout(120000);
  const students = ids.map((id, i) => ({ id, first_name: ['Alba', 'Brais', 'Carla', 'Outro'][i], last_name: 'P.', group_id: i === 3 ? 'other-group' : 'group' }));
  const columns = (exam: number, presentation: number) => JSON.stringify([{ id: 'exam', name: 'Exame', weight: 70, score: exam }, { id: 'presentation', name: 'Presentación', weight: 30, score: presentation }]);
  let books: Record<string, unknown>[] = [
    { id: 'source', student_id: ids[0], academic_year: '2026/27', period: '1º Trimestre', subject_name: 'Matemáticas', columns_json: columns(8, 9) },
    { id: 'mate', student_id: ids[1], academic_year: '2026/27', period: '1º Trimestre', subject_name: 'Matemáticas', columns_json: columns(5, 6) },
    { id: 'other', student_id: ids[3], academic_year: '2026/27', period: '1º Trimestre', subject_name: 'Matemáticas', columns_json: columns(9, 9) },
    { id: 'next', student_id: ids[0], academic_year: '2026/27', period: '2º Trimestre', subject_name: 'Matemáticas', columns_json: columns(7, 7) },
  ];
  let deleteCalls = 0;
  await page.addInitScript(({ userId }) => {
    const body = btoa(JSON.stringify({ sub: userId, exp: Math.floor(Date.now() / 1000) + 3600, role: 'authenticated' }));
    localStorage.setItem('sb-hoyxaxfbmqzhxuhdxndu-auth-token', JSON.stringify({ access_token: `eyJhbGciOiJIUzI1NiJ9.${body}.synthetic`, refresh_token: 'synthetic', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: userId, email: 'test@example.invalid', user_metadata: {}, app_metadata: {}, aud: 'authenticated' } }));
  }, { userId });
  await page.route('https://*.supabase.co/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/auth/v1/user') return route.fulfill({ json: { id: userId, email: 'test@example.invalid', user_metadata: {}, app_metadata: {}, aud: 'authenticated' } });
    if (url.pathname.endsWith('/rpc/update_group_gradebook_subject')) {
      const payload = route.request().postDataJSON();
      const source = books.find(b => b.id === payload.p_gradebook_id)!;
      const template = JSON.parse(payload.p_columns_json) as GradeColumn[];
      const group = students.find(s => s.id === source.student_id)!.group_id;
      for (const student of students.filter(s => s.group_id === group)) {
        const existing = books.find(b => b.student_id === student.id && b.subject_name === source.subject_name && b.period === source.period);
        const old = existing ? JSON.parse(String(existing.columns_json)) as GradeColumn[] : [];
        const merged = template.map(c => ({ ...c, score: existing?.id === source.id ? c.score : old.find(o => o.id === c.id)?.score ?? null }));
        const row = existing ?? { id: crypto.randomUUID(), student_id: student.id, academic_year: source.academic_year, period: source.period };
        row.subject_name = payload.p_subject_name; row.columns_json = JSON.stringify(merged);
        if (!existing) books.push(row);
      }
      return route.fulfill({ json: 3 });
    }
    if (url.pathname.endsWith('/rpc/delete_group_gradebook_subject')) {
      deleteCalls++;
      const source = books.find(b => b.id === route.request().postDataJSON().p_gradebook_id)!;
      const group = students.find(s => s.id === source.student_id)!.group_id;
      const before = books.length;
      books = books.filter(b => !(b.subject_name === source.subject_name && b.period === source.period && students.find(s => s.id === b.student_id)?.group_id === group));
      return route.fulfill({ json: before - books.length });
    }
    const fixtures: Record<string, unknown[]> = {
      profiles: [{ id: userId, academic_year: '2026/27', first_name: 'Proba' }], students,
      groups: [{ id: 'group', name: '4ºB' }, { id: 'other-group', name: '4ºA' }], evaluation_gradebooks: books,
    };
    return route.fulfill({ json: fixtures[url.pathname.split('/').pop() || ''] || [] });
  });
  const studentUrl = (i: number) => `${baseURL}/alumnado/${ids[i]}?pestana=Avaliación&avaliacion=1º%20Trimestre`;
  await page.goto(studentUrl(0));
  await page.getByRole('button', { name: 'Editar táboa de Matemáticas' }).click();
  await page.getByRole('checkbox', { name: /Aplicar a todo o alumnado/ }).check();
  await page.locator('#grade-name-exam').fill('Exame renomeado');
  await page.locator('#grade-weight-exam').fill('80');
  await page.locator('#grade-score-exam').fill('7');
  await page.getByRole('button', { name: 'Eliminar columna Presentación', exact: true }).click();
  await page.getByRole('button', { name: 'Engadir columna', exact: true }).click();
  const added = page.locator('.gradebook-column').last();
  await added.getByLabel('Columna 2').fill('Traballo');
  await added.getByLabel('Peso (%)').fill('20');
  await page.getByRole('button', { name: 'Gardar', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.goto(studentUrl(1));
  await page.getByRole('button', { name: 'Editar táboa de Matemáticas' }).click();
  await expect(page.locator('#grade-name-exam')).toHaveValue('Exame renomeado');
  await expect(page.locator('#grade-weight-exam')).toHaveValue('80');
  await expect(page.locator('#grade-score-exam')).toHaveValue('5');
  await expect(page.locator('.gradebook-column').last().getByLabel('Nota (0–10)')).toBeEmpty();
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await page.goto(studentUrl(2));
  await expect(page.getByRole('heading', { name: 'Matemáticas', exact: true })).toBeVisible();
  await expect(page.locator('.gradebook-final')).toHaveText('Pendente');
  await page.goto(studentUrl(0));
  await page.getByRole('button', { name: 'Editar táboa de Matemáticas' }).click();
  await expect(page.locator('#grade-score-exam')).toHaveValue('7');
  await page.getByRole('button', { name: 'Eliminar táboa', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('todo o alumnado do grupo 4ºB');
  await expect(page.getByRole('dialog')).toContainText('Eliminaranse 3 táboas');
  await page.getByRole('button', { name: 'Cancelar eliminación' }).click();
  expect(deleteCalls).toBe(0);
  await page.getByRole('button', { name: 'Eliminar táboa', exact: true }).click();
  await page.getByRole('button', { name: 'Eliminar para todo o grupo', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(deleteCalls).toBe(1);
  await expect(page.getByText('Aínda non hai materias neste trimestre.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: /Editar táboa/ })).toHaveCount(0);
  await page.goto(studentUrl(1));
  await expect(page.getByRole('heading', { name: 'Matemáticas', exact: true })).toHaveCount(0);
  await page.goto(studentUrl(3));
  await expect(page.getByRole('heading', { name: 'Matemáticas', exact: true })).toBeVisible();
  await page.goto(studentUrl(0));
  await page.getByRole('tab', { name: '2º Trimestre' }).click();
  await expect(page.getByRole('heading', { name: 'Matemáticas', exact: true })).toBeVisible();
});
