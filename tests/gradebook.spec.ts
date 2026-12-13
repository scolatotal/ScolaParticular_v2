import { expect, test } from '@playwright/test';
import { defaultGradeColumns, finalGrade, gradeColumnsSchema, readGradeColumns } from '../lib/gradebook';

test('default exams share 70 percent and the other criteria keep 10 and 20', () => {
  const columns = defaultGradeColumns();
  expect(columns.slice(0, 4).reduce((sum, c) => sum + c.weight, 0)).toBe(70);
  expect(columns.slice(4).map(c => c.weight)).toEqual([10, 20]);
  const scores = [8, 6, 9, 7, 10, 5];
  expect(finalGrade(columns.map((c, i) => ({ ...c, score: scores[i] })))).toBe(7.25);
});

test('missing scores stay pending, but zero is a valid score', () => {
  expect(finalGrade(defaultGradeColumns())).toBeNull();
  expect(finalGrade(defaultGradeColumns().map(c => ({ ...c, score: 0 })))).toBe(0);
  expect(finalGrade([{ id: 'one', name: 'Exame', weight: 100, score: 8 }, { id: 'two', name: 'Sen peso', weight: 0, score: null }])).toBe(8);
});

test('custom columns survive serialization and use their edited weights', () => {
  const columns = [{ id: 'a', name: 'Exames', weight: 80, score: 7 }, { id: 'b', name: 'Traballo', weight: 20, score: 10 }];
  expect(readGradeColumns(JSON.stringify(columns))).toEqual(columns);
  expect(finalGrade(columns)).toBe(7.6);
  expect(finalGrade([{ ...columns[0], weight: 100 }])).toBe(7);
});

test('invalid weights, grades and corrupt storage cannot produce a final grade', () => {
  for (const patch of [{ weight: 99 }, { weight: -1 }, { score: 11 }, { score: NaN }, { name: '' }]) {
    expect(gradeColumnsSchema.safeParse([{ id: 'a', name: 'Exame', weight: 100, score: 8, ...patch }]).success).toBe(false);
  }
  expect(readGradeColumns('invalid')).toBeNull();
  expect(finalGrade([])).toBeNull();
});
