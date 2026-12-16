'use client';

import { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { attendanceSlotsFor, readAttendanceSlots, slotKey, slotLabel, type AttendanceSlot } from '@/lib/attendance';
import { dateLabel } from '@/lib/dates';
import { rowTitle } from '@/lib/entities';
import { useApp } from './provider';

export function PartialAttendanceDialog({ studentId, date, initial, onSave, onClose }: { studentId: string; date: string; initial: string; onSave: (slots: AttendanceSlot[]) => void; onClose: () => void }) {
  const { data } = useApp();
  const student = data.students.find(row => row.id === studentId);
  const original = readAttendanceSlots(initial) || [];
  const configured = attendanceSlotsFor(data, studentId, date);
  const slots = [...new Map([...configured, ...original].map(slot => [slotKey(slot), slot])).values()].sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
  const [selected, setSelected] = useState(original.map(slotKey));
  const [failure, setFailure] = useState('');
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}><DialogContent className="scola-dialog">
    <div className="scola-dialog-heading"><DialogTitle>Falta parcial</DialogTitle><DialogDescription>{student ? rowTitle('students', student) : 'Alumno/a'} · {dateLabel(date)}. Marca os tramos nos que faltou.</DialogDescription></div>
    <div className="partial-attendance-slots">{slots.map((slot, index) => <label className="check-label" aria-label={`Tramo ${index + 1}: ${slotLabel(slot)}`} key={slotKey(slot)}><input type="checkbox" aria-label={`Tramo ${index + 1}: ${slotLabel(slot)}`} checked={selected.includes(slotKey(slot))} onChange={event => setSelected(keys => event.target.checked ? [...keys, slotKey(slot)] : keys.filter(key => key !== slotKey(slot)))} /><span><strong>Tramo {index + 1}</strong><span>{slotLabel(slot)}</span></span></label>)}</div>
    {!slots.length && <p className="info-banner">Non hai tramos configurados para este día. Revisa a páxina de Horarios.</p>}
    <p className="gradebook-help">Confirma os tramos e despois garda o rexistro de asistencia.</p>
    {failure && <p role="alert" className="error-box">{failure}</p>}
    <div className="form-actions"><Button variant="outline" onClick={onClose}>Cancelar</Button><Button disabled={!slots.length} onClick={() => {
      const chosen = slots.filter(slot => selected.includes(slotKey(slot)));
      if (!chosen.length) { setFailure('Selecciona polo menos un tramo.'); return; }
      if (!readAttendanceSlots(JSON.stringify(chosen))) { setFailure('Os tramos seleccionados non poden solaparse.'); return; }
      onSave(chosen);
    }}>Gardar tramos</Button></div>
  </DialogContent></Dialog>;
}
