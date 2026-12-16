import { parseISO } from 'date-fns';
import { textValue, type DataRow, type Dataset } from './entities';

export const attendanceStatuses = ['Presente', 'Falta', 'Parcial', 'Xustificada'] as const;
export type AttendanceStatus = typeof attendanceStatuses[number] | 'Retraso' | 'Sen rexistrar';
export type AttendanceSlot = { start: string; end: string };
export type AttendanceDraft = { status: string; partial_slots_json: string };
const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
export const slotKey = (slot: AttendanceSlot) => `${slot.start}-${slot.end}`;
export const slotLabel = (slot: AttendanceSlot) => `${slot.start} - ${slot.end}`;
export function academicYearForAttendance(day: string) {
  const start = Number(day.slice(0, 4)) - (Number(day.slice(5, 7)) < 9 ? 1 : 0);
  return `${start}/${String(start + 1).slice(-2)}`;
}
export function readAttendanceSlots(value: unknown): AttendanceSlot[] | null {
  try {
    const slots = JSON.parse(typeof value === 'string' && value ? value : '[]');
    if (!Array.isArray(slots) || slots.length > 48 || slots.some(slot => !slot || typeof slot !== 'object' || Object.keys(slot).length !== 2 || !timePattern.test(slot.start) || !timePattern.test(slot.end) || slot.start >= slot.end)) return null;
    const sorted = [...slots].sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
    if (sorted.some((slot, index) => index > 0 && sorted[index - 1].end > slot.start)) return null;
    return sorted;
  } catch { return null; }
}
export function attendanceSlotsLabel(row?: DataRow | AttendanceDraft) {
  return (readAttendanceSlots(row?.partial_slots_json) || []).map(slotLabel).join(', ');
}
export function attendanceSlotsFor(data: Dataset, studentId: string, day: string): AttendanceSlot[] {
  if (![1, 2, 3, 4, 5].includes(parseISO(day).getDay())) return [];
  const year = academicYearForAttendance(day);
  const student = data.students.find(row => row.id === studentId);
  const groupRows = data.group_schedules.filter(row => row.academic_year === year && student?.group_id && row.group_id === student.group_id);
  const template = groupRows.length ? groupRows : data.teacher_schedules.filter(row => row.academic_year === year);
  // Match the timetable grid, including its empty break and reading slots.
  return [...new Map(template.map(row => {
    const slot = { start: textValue(row, 'start_time').slice(0, 5), end: textValue(row, 'end_time').slice(0, 5) };
    return [slotKey(slot), slot] as const;
  })).values()].filter(slot => timePattern.test(slot.start) && timePattern.test(slot.end) && slot.start < slot.end)
    .sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
}
