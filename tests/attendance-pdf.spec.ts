import { expect, test } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import type { Content, Table } from 'pdfmake/interfaces';
import { attendancePdfDefinition, defaultAttendanceRange } from '../lib/attendance-pdf';
import { attendanceData } from './fixtures/attendance-data';

const options = { studentIds: ['alba'], startsOn: '2026-09-01', endsOn: '2027-08-31' };
function tablesIn(content: Content | Content[]): Table[] {
  return (Array.isArray(content) ? content : [content]).flatMap(node => typeof node === 'object' && node !== null && 'table' in node && node.table ? [node.table] : []);
}

test('absence totals include both date boundaries and exclude presence, lateness and other pupils', () => {
  const doc = attendancePdfDefinition(attendanceData(), options);
  const serialized = JSON.stringify(doc);
  const tables = tablesIn(doc.content);
  expect(tables[0].body[1]).toEqual([expect.objectContaining({ text: '1' }), expect.objectContaining({ text: '2' }), expect.objectContaining({ text: '3' })]);
  expect(tables[1].body).toHaveLength(4);
  expect(JSON.stringify(tables[1].body[1])).toContain('1 de setembro de 2026');
  expect(JSON.stringify(tables[1].body[2])).toContain('15 de outubro de 2026');
  expect(JSON.stringify(tables[1].body[3])).toContain('31 de agosto de 2027');
  for (const excluded of ['PRIVATE', 'NON-INCLUIR', 'Brais', '16 de outubro', '17 de outubro', '18 de outubro', '31 de agosto de 2026', '1 de setembro de 2027']) expect(serialized).not.toContain(excluded);
});

test('selection, empty reports and invalid date ranges are handled explicitly', () => {
  const data = attendanceData();
  const doc = attendancePdfDefinition(data, { ...options, studentIds: ['alba', 'brais'] });
  expect(JSON.stringify(doc)).toContain('"pageBreak":"before"');
  expect(JSON.stringify(doc)).toContain('Sen faltas de asistencia rexistradas no período seleccionado.');
  expect(tablesIn(doc.content)[2].body[1]).toEqual(Array.from({ length: 3 }, () => expect.objectContaining({ text: '0' })));
  expect(() => attendancePdfDefinition(data, { ...options, studentIds: [] })).toThrow('Selecciona');
  expect(() => attendancePdfDefinition(data, { ...options, endsOn: '2026-08-31' })).toThrow('posterior');
  expect(() => attendancePdfDefinition(data, { ...options, startsOn: '2026-02-30' })).toThrow('válidas');
  expect(defaultAttendanceRange('2026/27')).toEqual({ startsOn: '2026-09-01', endsOn: '2027-08-31' });
  expect(defaultAttendanceRange('', '2027-02-01')).toEqual({ startsOn: '2026-09-01', endsOn: '2027-08-31' });
});

test('partial absences retain their own count and interval detail without becoming full-day absences', async () => {
  const data = attendanceData();
  data.attendance.push({ id: 'partial', student_id: 'alba', date: '2026-12-16', status: 'Parcial', partial_slots_json: '[{"start":"09:15","end":"10:05"},{"start":"12:10","end":"12:35"}]' });
  const doc = attendancePdfDefinition(data, options);
  const tables = tablesIn(doc.content);
  expect(tables[0].body[1]).toEqual(['1', '2', '1', '4'].map(text => expect.objectContaining({ text })));
  expect(JSON.stringify(tables[1])).toContain('Parcial: 09:15 - 10:05, 12:10 - 12:35');
  const [{ default: pdfMake }, { default: fonts }] = await Promise.all([import('pdfmake/build/pdfmake.js'), import('pdfmake/build/vfs_fonts.js')]);
  const logo = `data:image/png;base64,${(await readFile('public/logo-scola.png')).toString('base64')}`;
  const pdf = pdfMake.createPdf(attendancePdfDefinition(data, options, logo), undefined, undefined, fonts as unknown as Record<string, string>);
  const buffer = await new Promise<Uint8Array>(resolve => pdf.getBuffer(resolve));
  await mkdir('outputs/pdf', { recursive: true });
  await writeFile('outputs/pdf/attendance-partial.pdf', buffer);
});

test('render a long absence list and a pupil without absences for visual review', async () => {
  const data = attendanceData();
  data.attendance = Array.from({ length: 75 }, (_, index) => ({ id: String(index), student_id: 'alba', date: new Date(Date.UTC(2026, 8, index + 1)).toISOString().slice(0, 10), status: index % 2 ? 'Falta' : 'Xustificada' }));
  const [{ default: pdfMake }, { default: fonts }] = await Promise.all([import('pdfmake/build/pdfmake.js'), import('pdfmake/build/vfs_fonts.js')]);
  const logo = `data:image/png;base64,${(await readFile('public/logo-scola.png')).toString('base64')}`;
  const pdf = pdfMake.createPdf(attendancePdfDefinition(data, { ...options, studentIds: ['alba', 'brais'] }, logo), undefined, undefined, fonts as unknown as Record<string, string>);
  const buffer = await new Promise<Uint8Array>(resolve => pdf.getBuffer(resolve));
  await mkdir('outputs/pdf', { recursive: true });
  await writeFile('outputs/pdf/attendance-long.pdf', buffer);
});
