import { expect, test } from '@playwright/test';
import { emptyDataset } from '../lib/entities';
import { evaluationPdfDefinition } from '../lib/evaluation-pdf';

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
