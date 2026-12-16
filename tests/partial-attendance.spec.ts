import { expect, test } from '@playwright/test';
import { attendanceSlotsFor, readAttendanceSlots } from '../lib/attendance';
import { attendanceData } from './fixtures/attendance-data';

test('use group timetable slots including breaks and blanks, with teacher fallback and academic-year isolation', () => {
  const data = attendanceData();
  const times = ['09:15', '10:05', '10:55', '11:45', '12:10', '12:35', '13:25', '14:15'];
  data.group_schedules = times.slice(0, -1).map((start, index) => ({ id: String(index), group_id: 'group', weekday: 1, start_time: `${start}:00`, end_time: `${times[index + 1]}:00`, academic_year: '2026/27' }));
  data.group_schedules.push({ ...data.group_schedules[0], id: 'duplicate', weekday: 2 });
  data.teacher_schedules = [{ id: 'teacher', start_time: '15:00', end_time: '16:00', academic_year: '2026/27', weekday: 1 }];
  const slots = attendanceSlotsFor(data, 'alba', '2026-12-16');
  expect(slots).toHaveLength(7);
  expect(slots[3]).toEqual({ start: '11:45', end: '12:10' });
  expect(slots[4]).toEqual({ start: '12:10', end: '12:35' });
  expect(attendanceSlotsFor(data, 'excluded', '2026-12-16')).toEqual([{ start: '15:00', end: '16:00' }]);
  expect(attendanceSlotsFor(data, 'alba', '2027-12-16')).toEqual([]);
  expect(attendanceSlotsFor(data, 'alba', '2026-12-19')).toEqual([]);
});

test('slot snapshots validate times and reject duplicate or overlapping intervals', () => {
  expect(readAttendanceSlots('[{"start":"12:10","end":"12:35"},{"start":"09:15","end":"10:05"}]')).toEqual([{ start: '09:15', end: '10:05' }, { start: '12:10', end: '12:35' }]);
  for (const value of ['not json', '{}', '[{"start":"25:00","end":"26:00"}]', '[{"start":"10:00","end":"09:00"}]', '[{"start":"09:00","end":"10:00"},{"start":"09:30","end":"10:30"}]']) expect(readAttendanceSlots(value)).toBeNull();
});
