'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { attendanceStatuses, attendanceSlotsLabel, readAttendanceSlots } from '@/lib/attendance';
import { rowTitle, textValue, type DataRow, type Value } from '@/lib/entities';
import { today } from '@/lib/dates';
import { errorMessage } from '@/lib/validation';
import { useApp } from './provider';
import { PartialAttendanceDialog } from './partial-attendance';

export function AttendanceForm({ row, defaults = {}, onDone }: { row?: DataRow; defaults?: Record<string, Value>; onDone?: () => void }) {
  const { data, save } = useApp();
  const [studentId, setStudentId] = useState(String(row?.student_id ?? defaults.student_id ?? ''));
  const [date, setDate] = useState(String(row?.date ?? defaults.date ?? today()));
  const [status, setStatus] = useState(String(row?.status ?? defaults.status ?? 'Presente'));
  const [slots, setSlots] = useState(textValue(row, 'partial_slots_json') || '[]');
  const [notes, setNotes] = useState(textValue(row, 'notes'));
  const [selecting, setSelecting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  return <><form className="entity-form" onSubmit={async event => {
    event.preventDefault();
    if (status === 'Parcial' && !readAttendanceSlots(slots)?.length) { setFailure('Selecciona polo menos un tramo para a falta parcial.'); return; }
    setBusy(true); setFailure('');
    try { await save('attendance', { student_id: studentId, date, status, partial_slots_json: status === 'Parcial' ? slots : '[]', notes: notes.trim() || null }, row?.id); onDone?.(); }
    catch (error) { setFailure(errorMessage(error)); }
    finally { setBusy(false); }
  }}>
    <fieldset disabled={busy} className="gradebook-fields"><div className="form-grid">
      <label htmlFor="attendance-student">Alumno/a<select id="attendance-student" required value={studentId} onChange={event => { setStudentId(event.target.value); setSlots('[]'); }}><option value="">Seleccionar…</option>{data.students.map(student => <option key={student.id} value={student.id}>{rowTitle('students', student)}</option>)}</select></label>
      <label htmlFor="attendance-date">Data<Input id="attendance-date" required type="date" value={date} onChange={event => { setDate(event.target.value); setSlots('[]'); }} /></label>
      <label htmlFor="attendance-status">Estado<select id="attendance-status" value={status} onChange={event => { setStatus(event.target.value); if (event.target.value !== 'Parcial') setSlots('[]'); else if (studentId && date) setSelecting(true); }}>{attendanceStatuses.map(value => <option key={value}>{value}</option>)}{row?.status === 'Retraso' && <option value="Retraso">Retraso (rexistro anterior)</option>}</select></label>
      {status === 'Parcial' && <div className="field-wide"><p>{attendanceSlotsLabel({ status, partial_slots_json: slots }) || 'Sen tramos seleccionados.'}</p><Button type="button" variant="outline" disabled={!studentId || !date} onClick={() => setSelecting(true)}>Escoller tramos</Button></div>}
      <label className="field-wide" htmlFor="attendance-notes">Observacións<textarea id="attendance-notes" rows={3} maxLength={20000} value={notes} onChange={event => setNotes(event.target.value)} /></label>
    </div></fieldset>
    {failure && <p role="alert" className="error-box">{failure}</p>}
    <div className="form-actions">{onDone && <Button type="button" variant="outline" disabled={busy} onClick={onDone}>Cancelar</Button>}<Button type="submit" disabled={busy}>{busy ? 'Gardando…' : 'Gardar'}</Button></div>
  </form>{selecting && <PartialAttendanceDialog studentId={studentId} date={date} initial={slots} onClose={() => setSelecting(false)} onSave={selected => { setSlots(JSON.stringify(selected)); setSelecting(false); }} />}</>;
}
