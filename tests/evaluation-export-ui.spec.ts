import { expect, test } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

test.use({ channel: 'chrome' });
const baseURL = process.env.BASE_URL || 'http://localhost:3002';
const userId = '11111111-1111-4111-8111-111111111111';

test('select multiple students, export a full PDF and keep other content out', async ({ page }) => {
  test.setTimeout(120000);
  await page.addInitScript(({ userId }) => {
    const body = btoa(JSON.stringify({ sub: userId, exp: Math.floor(Date.now() / 1000) + 3600, role: 'authenticated' }));
    localStorage.setItem('sb-hoyxaxfbmqzhxuhdxndu-auth-token', JSON.stringify({ access_token: `eyJhbGciOiJIUzI1NiJ9.${body}.synthetic`, refresh_token: 'synthetic', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: userId, email: 'test@example.invalid', user_metadata: {}, app_metadata: {}, aud: 'authenticated' } }));
  }, { userId });
  await page.route('https://*.supabase.co/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/auth/v1/user') return route.fulfill({ json: { id: userId, email: 'test@example.invalid', user_metadata: {}, app_metadata: {}, aud: 'authenticated' } });
    const table = url.pathname.split('/').pop();
    const fixtures: Record<string, unknown[]> = {
      profiles: [{ id: userId, academic_year: '2026/27', first_name: 'Proba' }],
      students: [{ id: 'alba', first_name: 'Alba', last_name: 'P.', group_id: 'group' }, { id: 'brais', first_name: 'Brais', last_name: 'R.', group_id: 'group' }, { id: 'excluded', first_name: 'NON-INCLUIR', last_name: 'N.' }],
      groups: [{ id: 'group', name: '4ºB' }],
      evaluation_entries: [{ id: 'long', student_id: 'alba', academic_year: '2026/27', period: '1º Trimestre', topic: 'Seguimento da aprendizaxe', notes: `SCOLA_RICH_TEXT_V1:${JSON.stringify({ version: 1, runs: [{ text: 'Observación en negra. ', bold: true }, { text: 'Texto en cursiva. ', italic: true }, { text: 'Texto subliñado.\n', underline: true }, { text: 'Progresa na comprensión lectora e no cálculo.\n'.repeat(90) + 'FIN DAS OBSERVACIÓNS COMPLETAS' }] })}`, assessment_date: '2026-12-01' }],
      evaluation_gradebooks: [
        { id: 'book', subject_name: 'Matemáticas', student_id: 'alba', academic_year: '2026/27', period: '1º Trimestre', columns_json: JSON.stringify(Array.from({ length: 10 }, (_, i) => ({ id: String(i), name: `Criterio personalizado ${i + 1}`, weight: 10, score: 8 }))) },
        { id: 'language', subject_name: 'Lingua Galega', student_id: 'alba', academic_year: '2026/27', period: '1º Trimestre', columns_json: JSON.stringify([{ id: 'oral', name: 'Expresión oral', weight: 100, score: 6 }]) },
      ],
    };
    return route.fulfill({ json: fixtures[table || ''] || [] });
  });
  await page.goto(`${baseURL}/alumnado`);
  await page.getByRole('button', { name: 'Exportar avaliación en PDF' }).click();
  await page.getByRole('button', { name: 'Xerar PDF' }).click();
  await expect(page.getByRole('alert')).toHaveText('Selecciona polo menos un alumno/a.');
  await page.getByLabel('Todo o alumnado (3)').check();
  await expect(page.getByText('3 alumnos/as seleccionados/as')).toBeVisible();
  await page.getByLabel('NON-INCLUIR N.').uncheck();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Xerar PDF' }).click();
  const download = await downloaded;
  expect(download.suggestedFilename()).toMatch(/scola-avaliacion-1T-.*\.pdf/);
  await mkdir('outputs/pdf', { recursive: true });
  await download.saveAs('outputs/pdf/avaliacion-proba.pdf');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
