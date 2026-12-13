'use client';

import { useState } from 'react';
import { Calculator } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { defaultGradeColumns, finalGrade, gradeColumnsSchema, readGradeColumns, type GradeColumn } from '@/lib/gradebook';
import { rowTitle, textValue, type DataRow } from '@/lib/entities';
import { errorMessage } from '@/lib/validation';
import { useApp } from './provider';
import { Modal } from './editor';

const numberLabel = (n: number) => n.toLocaleString('gl', { maximumFractionDigits: 2 });

export function StudentGradebook({ student, period, academicYear }: { student: DataRow; period: string; academicYear: string }) {
  const { data } = useApp();
  const [editing, setEditing] = useState(false);
  const row = data.evaluation_gradebooks.find(r => r.student_id === student.id && r.period === period && r.academic_year === academicYear);
  const columns = row ? readGradeColumns(textValue(row, 'columns_json')) : defaultGradeColumns();
  const grade = columns ? finalGrade(columns) : null;
  return <section className="evaluation-section gradebook">
    <div className="panel-heading"><div className="evaluation-section-heading"><Calculator size={19} aria-hidden="true" /><div><h3>Cualificacións</h3><p>Notas de 0 a 10 · media ponderada segundo o peso de cada columna.</p></div></div>
      <Button variant="outline" disabled={!columns} onClick={() => setEditing(true)}>Editar táboa</Button></div>
    {columns ? <>
      <div className="gradebook-scroll"><table className="gradebook-table">
        <caption className="sr-only">Cualificacións de {rowTitle('students', student)} · {period}</caption>
        <thead><tr><th scope="col">Alumno/a</th>{columns.map(c => <th scope="col" key={c.id}>{c.name}<small>{numberLabel(c.weight)}%</small></th>)}<th scope="col">Cualificación final</th></tr></thead>
        <tbody><tr><th scope="row">{rowTitle('students', student)}</th>{columns.map(c => <td key={c.id}>{c.score === null ? '—' : numberLabel(c.score)}</td>)}<td className="gradebook-final">{grade === null ? 'Pendente' : numberLabel(grade)}</td></tr></tbody>
      </table></div>
      {grade === null && <p className="gradebook-help">Completa as notas das columnas con peso para calcular a cualificación final.</p>}
    </> : <p role="alert" className="error-box">Non se puido ler a táboa gardada. Recarga a páxina antes de continuar.</p>}
    {editing && columns && <GradebookEditor student={student} period={period} academicYear={academicYear} row={row} initial={columns} onClose={() => setEditing(false)} />}
  </section>;
}

function GradebookEditor({ student, period, academicYear, row, initial, onClose }: { student: DataRow; period: string; academicYear: string; row?: DataRow; initial: GradeColumn[]; onClose: () => void }) {
  const { save } = useApp();
  const [columns, setColumns] = useState(() => initial.map(c => ({ ...c })));
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const total = columns.reduce((sum, c) => sum + c.weight, 0);
  const update = (id: string, patch: Partial<GradeColumn>) => setColumns(items => items.map(c => c.id === id ? { ...c, ...patch } : c));
  return <Modal title="Editar cualificacións" description={`${period} · ${rowTitle('students', student)}. Os pesos deben sumar o 100%.`} onClose={() => { if (!busy) onClose(); }}>
    <form onSubmit={async event => {
      event.preventDefault();
      const parsed = gradeColumnsSchema.safeParse(columns);
      if (!parsed.success) { setFailure('Revisa os nomes, as notas (0–10) e os pesos: deben sumar o 100%.'); return; }
      setBusy(true); setFailure('');
      try {
        await save('evaluation_gradebooks', { student_id: student.id, academic_year: academicYear, period, columns_json: JSON.stringify(parsed.data) }, row?.id);
        onClose();
      } catch (error) { setFailure(errorMessage(error)); setBusy(false); }
    }}>
      <fieldset disabled={busy} className="gradebook-fields">
        <legend className="sr-only">Columnas, pesos e notas</legend>
        {columns.map((c, i) => <div className="gradebook-column" key={c.id}>
          <label htmlFor={`grade-name-${c.id}`}>Columna {i + 1}<Input id={`grade-name-${c.id}`} required maxLength={100} value={c.name} onChange={e => update(c.id, { name: e.target.value })} /></label>
          <label htmlFor={`grade-weight-${c.id}`}>Peso (%)<Input id={`grade-weight-${c.id}`} type="number" required min={0} max={100} step="any" value={Number.isNaN(c.weight) ? '' : c.weight} onChange={e => update(c.id, { weight: e.target.value === '' ? NaN : Number(e.target.value) })} /></label>
          <label htmlFor={`grade-score-${c.id}`}>Nota (0–10)<Input id={`grade-score-${c.id}`} type="number" min={0} max={10} step="0.01" value={c.score ?? ''} onChange={e => update(c.id, { score: e.target.value === '' ? null : Number(e.target.value) })} /></label>
          <Button type="button" variant="outline" aria-label={`Eliminar columna ${c.name}`} onClick={() => setColumns(items => items.filter(item => item.id !== c.id))}>Eliminar</Button>
        </div>)}
        <Button type="button" variant="outline" disabled={columns.length >= 30} onClick={() => setColumns(items => [...items, { id: crypto.randomUUID(), name: 'Nova columna', weight: 0, score: null }])}>Engadir columna</Button>
      </fieldset>
      <p className="gradebook-help" aria-live="polite">Peso total: {Number.isFinite(total) ? numberLabel(total) : '—'}% · Cualificación final: {finalGrade(columns) === null ? 'Pendente' : numberLabel(finalGrade(columns)!)}</p>
      {failure && <p role="alert" className="error-box">{failure}</p>}
      <div className="form-actions"><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button><Button type="submit" disabled={busy}>{busy ? 'Gardando…' : 'Gardar'}</Button></div>
    </form>
  </Modal>;
}
