import { expect, test } from '@playwright/test';
import { emptyDataset } from '../lib/entities';
import { evaluationPdfDefinition } from '../lib/evaluation-pdf';
import type { Content, Table } from 'pdfmake/interfaces';
import { mkdir, writeFile } from 'node:fs/promises';
import { defaultGradeColumns } from '../lib/gradebook';

function tablesIn(content: Content | Content[]): Table[] {
  return (Array.isArray(content) ? content : [content]).flatMap(node => {
    if (typeof node !== 'object' || node === null) return [];
    if ('table' in node && node.table) return [node.table];
    return 'stack' in node && node.stack ? tablesIn(node.stack) : [];
  });
}

test('report scopes students, year, trimester and section without extra personal data', () => {
  const data = emptyDataset();
  data.profiles = [{ id: 'profile', academic_year: '2026/27' }];
  data.students = [{ id: 'a', first_name: 'Alba', last_name: 'P.', emergency_phone: 'PRIVATE-PHONE' }, { id: 'b', first_name: 'Brais', last_name: 'R.' }];
  data.evaluation_entries = [
    { id: 'note', student_id: 'a', academic_year: '2026/27', period: '1º Trimestre', topic: 'Observación seleccionada', notes: 'SCOLA_RICH_TEXT_V1:{"version":1,"runs":[{"text":"Texto completo","bold":true,"italic":true,"underline":true}]}', assessment_date: '2026-12-01' },
    { id: 'other', student_id: 'b', academic_year: '2026/27', period: '1º Trimestre', topic: 'PRIVATE-OTHER-STUDENT' },
    { id: 'term', student_id: 'a', academic_year: '2026/27', period: '2º Trimestre', topic: 'PRIVATE-OTHER-TERM' },
    { id: 'year', student_id: 'a', academic_year: '2025/26', period: '1º Trimestre', topic: 'PRIVATE-OTHER-YEAR' },
  ];
  data.evaluation_gradebooks = [{ id: 'book', student_id: 'a', academic_year: '2026/27', period: '1º Trimestre', columns_json: JSON.stringify([{ id: 'exam', name: 'Exame personalizado', weight: 100, score: 8 }]) }];
  const report = evaluationPdfDefinition(data, { studentIds: ['a'], period: '1º Trimestre', content: 'Notas e Cualificacións' });
  const serialized = JSON.stringify(report);
  expect(serialized).toContain('Observación seleccionada');
  expect(serialized).toContain('Texto completo');
  expect(serialized).toContain('"decoration":"underline"');
  expect(serialized).toContain('"italics":true');
  expect(serialized).toContain('"bold":true');
  expect(serialized).toContain('Exame personalizado');
  expect(serialized).not.toContain('PRIVATE');
  expect(JSON.stringify(evaluationPdfDefinition(data, { studentIds: ['a'], period: '1º Trimestre', content: 'Notas' }))).not.toContain('Exame personalizado');
  expect(JSON.stringify(evaluationPdfDefinition(data, { studentIds: ['a'], period: '1º Trimestre', content: 'Cualificacións' }))).not.toContain('Observación seleccionada');
});

test('multiple students start separate pages and missing grades are explicit', () => {
  const data = emptyDataset();
  data.students = [{ id: 'a', first_name: 'Alba', last_name: 'P.' }, { id: 'b', first_name: 'Brais', last_name: 'R.' }];
  const report = evaluationPdfDefinition(data, { studentIds: ['b', 'a'], period: '2º Trimestre', content: 'Cualificacións' });
  expect(JSON.stringify(report)).toContain('"pageBreak":"before"');
  expect(JSON.stringify(report)).toContain('Sen cualificacións gardadas neste trimestre.');
  expect(() => evaluationPdfDefinition(data, { studentIds: [], period: '1º Trimestre', content: 'Notas' })).toThrow();
});

test('all subject tables are exported with independent names and final grades', () => {
  const data = emptyDataset();
  data.students = [{ id: 'a', first_name: 'Alba', last_name: 'P.' }];
  const base = { student_id: 'a', academic_year: '2026/27', period: '1º Trimestre' };
  data.evaluation_gradebooks = [
    { ...base, id: 'math', subject_name: 'Matemáticas', columns_json: JSON.stringify([{ id: 'a', name: 'Exame UD1', weight: 100, score: 8 }]) },
    { ...base, id: 'language', subject_name: 'Lingua Galega', columns_json: JSON.stringify([{ id: 'b', name: 'Expresión oral', weight: 100, score: 6 }]) },
    { ...base, id: 'legacy', columns_json: JSON.stringify([{ id: 'c', name: 'Observación xeral', weight: 100, score: 7 }]) },
    { ...base, id: 'other', period: '2º Trimestre', subject_name: 'EXCLUDED', columns_json: '[]' },
  ];
  const serialized = JSON.stringify(evaluationPdfDefinition(data, { studentIds: ['a'], period: '1º Trimestre', content: 'Cualificacións' }));
  for (const text of ['Materia: Matemáticas', 'Materia: Lingua Galega', 'Materia: Xeral', 'Exame UD1', 'Expresión oral']) expect(serialized).toContain(text);
  expect(serialized.match(/Cualificación final/g)).toHaveLength(3);
  expect(serialized).not.toContain('EXCLUDED');
});

test('grades are horizontal columns with the pupil and final grade in the same row', () => {
  const data = emptyDataset();
  data.students = [{ id: 'a', first_name: 'Alba', last_name: 'P.' }];
  data.evaluation_gradebooks = [{ id: 'math', student_id: 'a', academic_year: '2026/27', period: '1º Trimestre', subject_name: 'Matemáticas', columns_json: JSON.stringify([{ id: 'ud1', name: 'Exame UD1', weight: 70, score: 8 }, { id: 'ud2', name: 'Exame UD2', weight: 30, score: 6 }]) }];
  const doc = evaluationPdfDefinition(data, { studentIds: ['a'], period: '1º Trimestre', content: 'Cualificacións' });
  const tables = tablesIn(doc.content);
  expect(doc.pageOrientation).toBe('landscape');
  expect(tables).toHaveLength(1);
  expect(tables[0].body).toHaveLength(2);
  expect(JSON.stringify(tables[0].body[0])).toContain('Exame UD1');
  expect(JSON.stringify(tables[0].body[0])).toContain('Exame UD2');
  expect(tables[0].body[1]).toHaveLength(4);
  expect(JSON.stringify(tables[0].body[1])).toContain('Alba P.');
  expect(evaluationPdfDefinition(data, { studentIds: ['a'], period: '1º Trimestre', content: 'Notas' }).pageOrientation).toBe('portrait');
});

test('wide tables preserve all 30 criteria in readable horizontal blocks', () => {
  const data = emptyDataset();
  data.students = [{ id: 'a', first_name: 'Alba', last_name: 'P.' }];
  const columns = Array.from({ length: 30 }, (_, index) => ({ id: String(index), name: `Criterio ${index + 1}`, weight: 100 / 30, score: 8 }));
  data.evaluation_gradebooks = [{ id: 'math', student_id: 'a', academic_year: '2026/27', period: '1º Trimestre', columns_json: JSON.stringify(columns) }];
  const doc = evaluationPdfDefinition(data, { studentIds: ['a'], period: '1º Trimestre', content: 'Cualificacións' });
  const tables = tablesIn(doc.content);
  expect(tables).toHaveLength(4);
  expect(tables.flatMap(table => table.body[0].slice(1, -1))).toHaveLength(30);
  for (const table of tables) { expect(table.body).toHaveLength(2); expect(table.body[0].length).toBeLessThanOrEqual(10); }
});

test('four subject reports keep the pupil and compact grade heading together', async () => {
  const data = emptyDataset();
  data.students = [{ id: 'a', first_name: 'Alba', last_name: 'P.', group_id: 'group' }];
  data.groups = [{ id: 'group', name: '4ºB' }];
  data.evaluation_gradebooks = ['Lingua Galega', 'Lingua Castelá', 'Matemáticas', 'Coñecemento do Medio'].map((subject, index) => ({
    id: String(index), student_id: 'a', academic_year: '2026/27', period: '1º Trimestre', subject_name: subject,
    columns_json: JSON.stringify(defaultGradeColumns().map(column => ({ ...column, score: 8 }))),
  }));
  data.evaluation_entries = [{ id: 'long', student_id: 'a', academic_year: '2026/27', period: '1º Trimestre', topic: 'Seguimento', notes: 'Observación completa do alumno.\n'.repeat(90) + 'FIN DAS OBSERVACIÓNS COMPLETAS', assessment_date: '2026-12-01' }];
  const [{ default: pdfMake }, { default: fonts }, { readFile }] = await Promise.all([import('pdfmake/build/pdfmake.js'), import('pdfmake/build/vfs_fonts.js'), import('node:fs/promises')]);
  const logo = `data:image/png;base64,${(await readFile('public/logo-scola.png')).toString('base64')}`;
  await mkdir('outputs/pdf', { recursive: true });
  for (const content of ['Cualificacións', 'Notas e Cualificacións'] as const) {
    const doc = evaluationPdfDefinition(data, { studentIds: ['a'], period: '1º Trimestre', content }, logo);
    expect(tablesIn(doc.content)).toHaveLength(4);
    const nodes = Array.isArray(doc.content) ? doc.content : [doc.content];
    const grades = nodes.find(node => typeof node === 'object' && node !== null && 'stack' in node && JSON.stringify(node).includes('Cualificacións'));
    expect(grades).toMatchObject({ unbreakable: true, stack: [{ text: [{ text: 'Alba P.' }, { text: '   Cualificacións', fontSize: 10 }] }, expect.anything(), ...Array.from({ length: 4 }, () => expect.anything())] });
    const pdf = pdfMake.createPdf(doc, undefined, undefined, fonts as unknown as Record<string, string>);
    const buffer = await new Promise<Uint8Array>(resolve => pdf.getBuffer(resolve));
    await writeFile(`outputs/pdf/four-subjects-${content === 'Cualificacións' ? 'grades' : 'combined'}.pdf`, buffer);
  }
});
