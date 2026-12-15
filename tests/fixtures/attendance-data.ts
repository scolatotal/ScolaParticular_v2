import { emptyDataset } from '../../lib/entities';

export const attendanceTestUser = '11111111-1111-4111-8111-111111111111';
export function attendanceData() {
  const data = emptyDataset();
  data.profiles = [{ id: attendanceTestUser, academic_year: '2026/27', first_name: 'Proba' }];
  data.groups = [{ id: 'group', name: '4ºB' }];
  data.students = [
    { id: 'alba', first_name: 'Alba', last_name: 'P.', group_id: 'group', emergency_phone: 'PRIVATE-PHONE' },
    { id: 'brais', first_name: 'Brais', last_name: 'R.', group_id: 'group' },
    { id: 'excluded', first_name: 'NON-INCLUIR', last_name: 'N.' },
  ];
  data.attendance = [
    { id: 'end', student_id: 'alba', date: '2027-08-31', status: 'Falta' },
    { id: 'justified', student_id: 'alba', date: '2026-10-15', status: 'Xustificada', notes: 'PRIVATE-REASON' },
    { id: 'start', student_id: 'alba', date: '2026-09-01', status: 'Falta' },
    { id: 'present', student_id: 'alba', date: '2026-10-16', status: 'Presente' },
    { id: 'late', student_id: 'alba', date: '2026-10-17', status: 'Retraso' },
    { id: 'missing', student_id: 'alba', date: '2026-10-18', status: 'Sen rexistrar' },
    { id: 'previous', student_id: 'alba', date: '2026-08-31', status: 'Falta' },
    { id: 'next', student_id: 'alba', date: '2027-09-01', status: 'Xustificada' },
    { id: 'excluded', student_id: 'excluded', date: '2026-11-02', status: 'Falta' },
    { id: 'present-brais', student_id: 'brais', date: '2026-10-16', status: 'Presente' },
  ];
  return data;
}
