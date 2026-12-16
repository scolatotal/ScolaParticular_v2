'use client';

import { useState } from 'react';
import { FileDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { rowTitle, textValue } from '@/lib/entities';
import { defaultAttendanceRange, validateAttendanceRange } from '@/lib/attendance-pdf';
import { Modal } from './editor';
import { useApp } from './provider';

export function AttendanceExportButton() {
  const [opened, setOpened] = useState(false);
  const { data } = useApp();
  return <><Button variant="outline" disabled={!data.students.length} onClick={() => setOpened(true)}><FileDown size={17} />Xerar faltas de asistencia</Button>
    {opened && <AttendanceExportDialog onClose={() => setOpened(false)} />}</>;
}

function AttendanceExportDialog({ onClose }: { onClose: () => void }) {
  const { data } = useApp();
  const [selected, setSelected] = useState<string[]>([]);
  const [range, setRange] = useState(() => defaultAttendanceRange(textValue(data.profiles[0], 'academic_year')));
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const students = [...data.students].sort((a, b) => rowTitle('students', a).localeCompare(rowTitle('students', b), 'gl'));
  const allSelected = students.every(student => selected.includes(student.id));
  return <Modal title="Xerar faltas de asistencia" description="Escolle o alumnado e o período do informe." onClose={() => { if (!busy) onClose(); }}>
    <form onSubmit={async event => {
      event.preventDefault();
      if (!selected.length) { setFailure('Selecciona polo menos un alumno/a.'); return; }
      try { validateAttendanceRange(range.startsOn, range.endsOn); }
      catch (error) { setFailure((error as Error).message); return; }
      setBusy(true); setFailure('');
      try {
        const { downloadAttendancePdf } = await import('@/lib/attendance-pdf');
        await downloadAttendancePdf(data, { studentIds: selected, ...range });
        onClose();
      } catch { setFailure('Non se puido xerar o PDF. Volve tentalo.'); setBusy(false); }
    }}>
      <fieldset disabled={busy} className="evaluation-export-fields">
        <legend>Alumnado</legend>
        <label className="check-label export-select-all"><input type="checkbox" checked={allSelected} onChange={event => setSelected(event.target.checked ? students.map(student => student.id) : [])} />Todo o alumnado ({students.length})</label>
        <div className="evaluation-export-students">{students.map(student => <label className="check-label" key={student.id}>
          <input type="checkbox" checked={selected.includes(student.id)} onChange={event => setSelected(ids => event.target.checked ? [...ids, student.id] : ids.filter(id => id !== student.id))} />{rowTitle('students', student)}
        </label>)}</div>
        <p className="gradebook-help" aria-live="polite">{selected.length} alumnos/as seleccionados/as</p>
      </fieldset>
      <fieldset disabled={busy} className="evaluation-export-fields">
        <legend>Período</legend>
        <label htmlFor="attendance-export-start">Dende<Input id="attendance-export-start" type="date" required value={range.startsOn} onChange={event => setRange({ ...range, startsOn: event.target.value })} /></label>
        <label htmlFor="attendance-export-end">Ata<Input id="attendance-export-end" type="date" required value={range.endsOn} onChange={event => setRange({ ...range, endsOn: event.target.value })} /></label>
        <p className="gradebook-help">Inclúense as faltas xustificadas, sen xustificar e parciais rexistradas neste período, cos seus tramos.</p>
      </fieldset>
      {failure && <p role="alert" className="error-box">{failure}</p>}
      <div className="form-actions"><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button><Button type="submit" disabled={busy}>{busy ? 'Xerando PDF…' : 'Xerar PDF'}</Button></div>
    </form>
  </Modal>;
}
