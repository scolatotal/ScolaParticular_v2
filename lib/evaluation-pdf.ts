import type { Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';
import { parseRichText } from '@/components/scola/rich-text';
import { dateLabel, today } from './dates';
import { rowTitle, textValue, type Dataset } from './entities';
import { finalGrade, gradebookSubject, readGradeColumns } from './gradebook';

export const exportPeriods = ['1º Trimestre', '2º Trimestre', '3º Trimestre'] as const;
export const exportContents = ['Notas', 'Cualificacións', 'Notas e Cualificacións'] as const;
export type EvaluationPdfOptions = {
  studentIds: string[];
  period: (typeof exportPeriods)[number];
  content: (typeof exportContents)[number];
};
const numberLabel = (value: number) => value.toLocaleString('gl', { maximumFractionDigits: 2 });

export function evaluationPdfDefinition(data: Dataset, options: EvaluationPdfOptions, logoDataUrl?: string): TDocumentDefinitions {
  const academicYear = textValue(data.profiles[0], 'academic_year') || '2026/27';
  const ids = new Set(options.studentIds);
  const students = data.students.filter(student => ids.has(student.id))
    .sort((a, b) => rowTitle('students', a).localeCompare(rowTitle('students', b), 'gl'));
  if (!students.length) throw new Error('Selecciona polo menos un alumno/a.');
  const content: Content[] = [];
  students.forEach((student, index) => {
    const group = data.groups.find(item => item.id === student.group_id);
    const meta: Content = { text: [textValue(group, 'name'), `Curso ${academicYear}`, options.period].filter(Boolean).join(' · '), style: 'meta' };
    const inPeriod = (row: Dataset['evaluation_entries'][number]) => row.student_id === student.id && row.academic_year === academicYear && row.period === options.period;
    if (options.content !== 'Cualificacións') {
      content.push({ text: rowTitle('students', student), style: 'student', ...(index ? { pageBreak: 'before' as const } : {}) });
      content.push({ ...meta });
      content.push({ text: 'Notas', style: 'section', headlineLevel: 1 });
      const entries = data.evaluation_entries.filter(inPeriod).sort((a, b) => textValue(a, 'assessment_date').localeCompare(textValue(b, 'assessment_date')) || textValue(a, 'created_at').localeCompare(textValue(b, 'created_at')));
      if (!entries.length) content.push({ text: 'Sen notas rexistradas neste trimestre.', style: 'empty' });
      for (const entry of entries) {
        content.push({ text: textValue(entry, 'topic'), bold: true, fontSize: 11, margin: [0, 6, 0, 2], headlineLevel: 1 });
        content.push({ text: dateLabel(textValue(entry, 'assessment_date')), style: 'meta' });
        const runs = parseRichText(entry.notes).runs;
        content.push({ text: runs.length ? runs.map(run => ({ text: run.text, bold: Boolean(run.bold), italics: Boolean(run.italic), ...(run.underline ? { decoration: 'underline' as const } : {}) })) : 'Sen observacións.', margin: [0, 2, 0, 6], lineHeight: 1.15 });
      }
    }
    if (options.content !== 'Notas') {
      const gradebooks = data.evaluation_gradebooks.filter(inPeriod).sort((a, b) => gradebookSubject(a).localeCompare(gradebookSubject(b), 'gl'));
      const grades: Content[] = [
        { text: [{ text: rowTitle('students', student), style: 'student' }, { text: '   Cualificacións', fontSize: 10, bold: false }], color: '#0070c0', margin: [0, options.content === 'Cualificacións' ? 0 : 6, 0, 3] },
        { ...meta },
      ];
      if (!gradebooks.length) grades.push({ text: 'Sen cualificacións gardadas neste trimestre.', style: 'empty' });
      for (const gradebook of gradebooks) {
      const subject: Content = { text: `Materia: ${gradebookSubject(gradebook)}`, bold: true, fontSize: 10, color: '#0070c0', margin: [0, 6, 0, 3] };
      const columns = readGradeColumns(textValue(gradebook, 'columns_json'));
      if (!columns) grades.push({ stack: [subject, { text: 'Non se puido ler a táboa de cualificacións. Revisa os datos na aplicación.', style: 'empty' }], unbreakable: true });
      else {
        const grade = finalGrade(columns);
        // Keep readable column widths, even for the maximum of 30 criteria.
        for (let start = 0; start < columns.length; start += 8) {
          const band = columns.slice(start, start + 8);
          const block: Content[] = [];
          if (start === 0) block.push(subject);
          if (columns.length > 8) block.push({ text: `Columnas ${start + 1}-${start + band.length} de ${columns.length} · A cualificación final usa todas as columnas da materia.`, style: 'meta' });
          const body: TableCell[][] = [
            [
              { text: 'Alumno/a', bold: true, fillColor: '#CAEDFB', color: '#005b9c' },
              ...band.map(column => ({ text: [{ text: column.name, bold: true }, { text: `\n${numberLabel(column.weight)}%`, fontSize: 8 }], fillColor: '#CAEDFB', color: '#005b9c' })),
              { text: 'Cualificación final', bold: true, fillColor: '#CAEDFB', color: '#005b9c' },
            ],
            [
              { text: rowTitle('students', student), bold: true, alignment: 'left' },
              ...band.map(column => ({ text: column.score === null ? '-' : numberLabel(column.score) })),
              { text: grade === null ? 'Pendente' : numberLabel(grade), bold: true, fillColor: '#CAEDFB', color: '#005b9c' },
            ],
          ];
          block.push({ table: { headerRows: 1, keepWithHeaderRows: 1, dontBreakRows: true, widths: [90, ...band.map(() => '*' as const), 75], body }, layout: {
            hLineColor: () => '#8bb7d7', vLineColor: () => '#8bb7d7', hLineWidth: () => 0.6, vLineWidth: () => 0.6,
            paddingLeft: () => 5, paddingRight: () => 5, paddingTop: () => 4, paddingBottom: () => 4,
          }, fontSize: 9, alignment: 'center', margin: [0, 0, 0, 4] });
          grades.push({ stack: block, unbreakable: true });
        }
        if (grade === null) grades.push({ text: 'A cualificación final está pendente de completar as notas con peso.', style: 'empty' });
      }
      }
      // Keep the usual four subject tables together, including after long notes.
      // Larger or unusually verbose tables can flow across pages normally.
      const keepTogether = gradebooks.length <= 4 && gradebooks.every(row => {
        const columns = readGradeColumns(textValue(row, 'columns_json'));
        return columns && columns.length <= 8 && columns.every(column => column.name.length <= 50);
      });
      content.push({ stack: grades, unbreakable: keepTogether, ...(index && options.content === 'Cualificacións' ? { pageBreak: 'before' as const } : {}) });
    }
  });
  return {
    info: { title: `Avaliación · ${options.period} · ${academicYear}`, author: 'Scola' },
    pageSize: 'A4', pageOrientation: options.content === 'Notas' ? 'portrait' : 'landscape', pageMargins: [36, 56, 36, 32],
    defaultStyle: { font: 'Roboto', fontSize: 10, color: '#243746' },
    header: { columns: [
      ...(logoDataUrl ? [{ image: logoDataUrl, width: 90, height: 28 }] : []),
      { text: 'Informe de avaliación', color: '#0070c0', bold: true, fontSize: 12, margin: [12, 6, 0, 0] },
    ], margin: [36, 16, 36, 0] },
    footer: (page, pages) => ({ columns: [
      { text: `Xerado o ${dateLabel(today())}`, alignment: 'left' },
      { text: `${page} / ${pages}`, alignment: 'right' },
    ], margin: [36, 10, 36, 0], fontSize: 8, color: '#566574' }),
    styles: { student: { fontSize: 16, bold: true, color: '#0070c0', margin: [0, 0, 0, 3] }, meta: { fontSize: 9, color: '#566574', margin: [0, 0, 0, 4] }, section: { fontSize: 12, color: '#0070c0', bold: true, margin: [0, 8, 0, 4] }, empty: { fontSize: 9, color: '#566574', margin: [0, 2, 0, 4] } },
    content,
    pageBreakBefore: (node, following) => node.headlineLevel === 1 && following.length === 0,
  };
}

export async function downloadEvaluationPdf(data: Dataset, options: EvaluationPdfOptions) {
  const [pdfModule, fontModule, logoDataUrl] = await Promise.all([import('pdfmake/build/pdfmake'), import('pdfmake/build/vfs_fonts'), loadPdfLogo()]);
  const pdfMake = pdfModule.default;
  // pdfmake 0.2.20 exports the VFS map directly; the legacy type package wraps it.
  const fonts = fontModule.default as unknown as Record<string, string>;
  const pdf = pdfMake.createPdf(evaluationPdfDefinition(data, options, logoDataUrl), undefined, undefined, fonts);
  const blob = await new Promise<Blob>((resolve, reject) => {
    try { pdf.getBlob(resolve); } catch (error) { reject(error); }
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `scola-avaliacion-${options.period.slice(0, 1)}T-${today()}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function loadPdfLogo(): Promise<string> {
  const response = await fetch(process.env.NEXT_PUBLIC_SCOLA_LOGO_PATH || '/logo-scola.png');
  if (!response.ok) throw new Error('Non se puido cargar o logo.');
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Formato do logo non válido.'));
    };
    reader.onerror = () => reject(new Error('Non se puido ler o logo.'));
    reader.readAsDataURL(blob);
  });
}
