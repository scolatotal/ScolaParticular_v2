import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';
import { isValid, parseISO } from 'date-fns';
import { dateLabel, today } from './dates';
import { rowTitle, textValue, type Dataset } from './entities';
import { downloadPdfReport } from './pdf-report';
import { attendanceSlotsLabel } from './attendance';

export type AttendancePdfOptions = { studentIds: string[]; startsOn: string; endsOn: string };

export function defaultAttendanceRange(academicYear: string, day = today()) {
  const match = /^(\d{4})\/(?:\d{2}|\d{4})$/.exec(academicYear);
  const year = match ? Number(match[1]) : Number(day.slice(0, 4)) - (Number(day.slice(5, 7)) < 9 ? 1 : 0);
  return { startsOn: `${year}-09-01`, endsOn: `${year + 1}-08-31` };
}

export function validateAttendanceRange(startsOn: string, endsOn: string) {
  const validDay = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day) && isValid(parseISO(day));
  if (!validDay(startsOn) || !validDay(endsOn)) throw new Error('Indica unha data de inicio e unha data de fin válidas.');
  if (startsOn > endsOn) throw new Error('A data de fin debe ser igual ou posterior á data de inicio.');
}

export function attendancePdfDefinition(data: Dataset, options: AttendancePdfOptions, logoDataUrl?: string): TDocumentDefinitions {
  validateAttendanceRange(options.startsOn, options.endsOn);
  const selected = new Set(options.studentIds);
  const students = data.students.filter(student => selected.has(student.id)).sort((a, b) => rowTitle('students', a).localeCompare(rowTitle('students', b), 'gl'));
  if (!students.length) throw new Error('Selecciona polo menos un alumno/a.');
  const content: Content[] = [];
  for (const [index, student] of students.entries()) {
    const group = data.groups.find(item => item.id === student.group_id);
    const absences = data.attendance.filter(row => row.student_id === student.id && (row.status === 'Falta' || row.status === 'Xustificada' || row.status === 'Parcial') && textValue(row, 'date') >= options.startsOn && textValue(row, 'date') <= options.endsOn)
      .sort((a, b) => textValue(a, 'date').localeCompare(textValue(b, 'date')));
    const justified = absences.filter(row => row.status === 'Xustificada').length;
    const unjustified = absences.filter(row => row.status === 'Falta').length;
    const partial = absences.filter(row => row.status === 'Parcial').length;
    content.push({ text: [{ text: rowTitle('students', student), fontSize: 16, bold: true }, { text: '   Faltas de asistencia', fontSize: 10 }], color: '#0070c0', margin: [0, 0, 0, 4], ...(index ? { pageBreak: 'before' as const } : {}) });
    content.push({ text: [textValue(group, 'name'), `${dateLabel(options.startsOn)} - ${dateLabel(options.endsOn)}`].filter(Boolean).join(' · '), fontSize: 9, color: '#566574', margin: [0, 0, 0, 12] });
    content.push({ table: { widths: Array.from({length: partial ? 4 : 3}, () => '*'), body: [
      ['Faltas xustificadas', 'Faltas sen xustificar', ...(partial ? ['Faltas parciais'] : []), 'Total de faltas'].map(text => ({ text, bold: true, color: '#005b9c', fillColor: '#CAEDFB' })),
      [justified, unjustified, ...(partial ? [partial] : []), absences.length].map(value => ({ text: String(value), bold: true, fontSize: 14 })),
    ] }, layout: { hLineColor: () => '#8bb7d7', vLineColor: () => '#8bb7d7', hLineWidth: () => 0.6, vLineWidth: () => 0.6, paddingTop: () => 7, paddingBottom: () => 7 }, alignment: 'center', margin: [0, 0, 0, 14] });
    if (!absences.length) {
      content.push({ text: 'Sen faltas de asistencia rexistradas no período seleccionado.', color: '#566574', margin: [0, 4, 0, 0] });
      continue;
    }
    content.push({ table: { headerRows: 1, keepWithHeaderRows: 1, dontBreakRows: true, widths: ['*', '*'], body: [
      ['Data da falta', 'Estado'].map(text => ({ text, bold: true, fillColor: '#CAEDFB', color: '#005b9c' })),
      ...absences.map(row => [dateLabel(textValue(row, 'date'), "EEEE, d 'de' MMMM 'de' yyyy"), row.status === 'Parcial' ? `Parcial: ${attendanceSlotsLabel(row) || 'Sen tramos indicados'}` : row.status === 'Xustificada' ? 'Xustificada' : 'Sen xustificar']),
    ] }, layout: { hLineColor: () => '#8bb7d7', vLineColor: () => '#8bb7d7', hLineWidth: () => 0.6, vLineWidth: () => 0.6, paddingLeft: () => 7, paddingRight: () => 7, paddingTop: () => 5, paddingBottom: () => 5 } });
  }
  return {
    info: { title: 'Faltas de asistencia', author: 'Scola' }, pageSize: 'A4', pageMargins: [36, 56, 36, 32],
    defaultStyle: { font: 'Roboto', fontSize: 10, color: '#243746' },
    header: () => ({ columns: [...(logoDataUrl ? [{ image: logoDataUrl, width: 90, height: 28 }] : []), { text: 'Informe de faltas de asistencia', color: '#0070c0', bold: true, fontSize: 11, margin: [12, 6, 0, 0] }], margin: [36, 16, 36, 0] }),
    footer: (page, pages) => ({ columns: [{ text: `Xerado o ${dateLabel(today())}` }, { text: `${page} / ${pages}`, alignment: 'right' }], margin: [36, 10, 36, 0], fontSize: 8, color: '#566574' }),
    content,
  };
}

export async function downloadAttendancePdf(data: Dataset, options: AttendancePdfOptions) {
  return downloadPdfReport(logo => attendancePdfDefinition(data, options, logo), `scola-faltas-${options.startsOn}-${options.endsOn}.pdf`);
}
