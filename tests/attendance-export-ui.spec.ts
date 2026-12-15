import { expect, test } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { attendanceData, attendanceTestUser as userId } from './fixtures/attendance-data';

test.use({ channel: 'chrome' });
const baseURL = process.env.BASE_URL || 'http://localhost:3002';

test('export absences for one, several or all pupils with a chosen period', async ({ page }) => {
  test.setTimeout(120000);
  await page.addInitScript(({ userId }) => {
    const body = btoa(JSON.stringify({ sub: userId, exp: Math.floor(Date.now() / 1000) + 3600, role: 'authenticated' }));
    localStorage.setItem('sb-hoyxaxfbmqzhxuhdxndu-auth-token', JSON.stringify({ access_token: `eyJhbGciOiJIUzI1NiJ9.${body}.synthetic`, refresh_token: 'synthetic', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: userId, email: 'test@example.invalid', user_metadata: {}, app_metadata: {}, aud: 'authenticated' } }));
  }, { userId });
  const data = attendanceData();
  await page.route('https://*.supabase.co/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/auth/v1/user') return route.fulfill({ json: { id: userId, email: 'test@example.invalid', user_metadata: {}, app_metadata: {}, aud: 'authenticated' } });
    const table = url.pathname.split('/').pop() as keyof typeof data;
    return route.fulfill({ json: data[table] || [] });
  });
  await page.goto(`${baseURL}/alumnado`);
  await expect(page.getByRole('button', { name: 'Exportar avaliación en PDF' })).toBeVisible({ timeout: 30000 });
  await page.getByRole('button', { name: 'Xerar faltas de asistencia' }).click();
  await page.getByRole('button', { name: 'Xerar PDF' }).click();
  await expect(page.getByRole('alert')).toHaveText('Selecciona polo menos un alumno/a.');
  await expect(page.getByLabel('Dende', { exact: true })).toHaveValue('2026-09-01');
  await expect(page.getByLabel('Ata', { exact: true })).toHaveValue('2027-08-31');
  await page.getByLabel('Alba P.', { exact: true }).check();
  await page.getByLabel('Brais R.', { exact: true }).check();
  await expect(page.getByText('2 alumnos/as seleccionados/as')).toBeVisible();
  await page.getByLabel('Dende', { exact: true }).fill('2027-09-01');
  await page.getByRole('button', { name: 'Xerar PDF' }).click();
  await expect(page.getByRole('alert')).toContainText('posterior');
  await page.getByLabel('Dende', { exact: true }).fill('2026-09-01');
  await page.getByLabel('Ata', { exact: true }).fill('2026-12-31');
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await mkdir('outputs/pdf', { recursive: true });
  for (const selection of ['several', 'all', 'single']) {
    if (selection !== 'several') {
      await page.getByRole('button', { name: 'Xerar faltas de asistencia' }).click();
      await page.getByLabel(selection === 'all' ? 'Todo o alumnado (3)' : 'Alba P.', { exact: true }).check();
    }
    const downloaded = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Xerar PDF' }).click();
    const download = await downloaded;
    expect(download.suggestedFilename()).toMatch(/^scola-faltas-.*\.pdf$/);
    await download.saveAs(`outputs/pdf/attendance-${selection}.pdf`);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
