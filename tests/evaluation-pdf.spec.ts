import { expect, test } from '@playwright/test';
import { emptyDataset } from '../lib/entities';
import { evaluationPdfDefinition } from '../lib/evaluation-pdf';
import type { Content, Table } from 'pdfmake/interfaces';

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
