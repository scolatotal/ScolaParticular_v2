import { z } from 'zod';
import { textValue, type DataRow } from './entities';

export const gradebookSubject = (row?: DataRow) => textValue(row, 'subject_name').trim() || 'Xeral';
export const normalizedSubject = (name: string) => name.trim().toLocaleLowerCase('gl');

export const gradeColumnsSchema = z.array(z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1, 'Indica o nome de cada columna.').max(100),
  weight: z.number().min(0).max(100),
  score: z.number().min(0).max(10).nullable(),
})).min(1).max(30).refine(columns => new Set(columns.map(c => c.id)).size === columns.length)
  .refine(columns => Math.abs(columns.reduce((sum, c) => sum + c.weight, 0) - 100) < 0.0001,
    'Os pesos deben sumar o 100%.');

export type GradeColumn = z.infer<typeof gradeColumnsSchema>[number];
export function defaultGradeColumns(): GradeColumn[] {
  return [
    ...[1, 2, 3, 4].map(n => ({ id: `ud${n}`, name: `Exames: UD${n}`, weight: 17.5, score: null })),
    { id: 'presentation', name: 'Presentación', weight: 10, score: null },
    { id: 'behaviour', name: 'Comportamento', weight: 20, score: null },
  ];
}
export function finalGrade(columns: GradeColumn[]): number | null {
  if (!gradeColumnsSchema.safeParse(columns).success || columns.some(c => c.weight > 0 && c.score === null)) return null;
  return Math.round(columns.reduce((sum, c) => sum + (c.score ?? 0) * c.weight / 100, 0) * 100) / 100;
}
export function readGradeColumns(value: string): GradeColumn[] | null {
  try { const result = gradeColumnsSchema.safeParse(JSON.parse(value)); return result.success ? result.data : null; }
  catch { return null; }
}
