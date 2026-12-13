'use client';

import { useState } from 'react';
import { Calculator, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { defaultGradeColumns, finalGrade, gradeColumnsSchema, gradebookSubject, normalizedSubject, readGradeColumns, type GradeColumn } from '@/lib/gradebook';
import { rowTitle, textValue, type DataRow } from '@/lib/entities';
import { errorMessage } from '@/lib/validation';
import { supabase } from '@/lib/supabase';
import { useApp } from './provider';
import { Modal } from './editor';

const numberLabel = (n: number) => n.toLocaleString('gl', { maximumFractionDigits: 2 });

export function StudentGradebook({ student, period, academicYear }: { student: DataRow; period: string; academicYear: string }) {
  const { data } = useApp();
  const [editing, setEditing] = useState<{ row?: DataRow; creating: boolean } | null>(null);
  const rows = data.evaluation_gradebooks.filter(r => r.student_id === student.id && r.period === period && r.academic_year === academicYear)
    .sort((a, b) => gradebookSubject(a).localeCompare(gradebookSubject(b), 'gl'));
  return <section className="evaluation-section gradebook">
    <div className="panel-heading"><div className="evaluation-section-heading"><Calculator size={19} aria-hidden="true" /><div><h3>Cualificacións</h3><p>Notas de 0 a 10 · ponderación independente para cada materia.</p></div></div>
      <Button variant="outline" onClick={() => setEditing({ creating: true })}><Plus size={16} />Crear materia</Button></div>
    <div className="gradebook-subjects">{rows.length ? rows.map(row => <SubjectTable key={row.id} student={student} period={period} row={row} onEdit={() => setEditing({ row, creating: false })} />) : <p className="gradebook-help">Aínda non hai materias neste trimestre. Preme «Crear materia» para engadir unha táboa.</p>}</div>
    {editing && <GradebookEditor student={student} period={period} academicYear={academicYear} row={editing.row} creating={editing.creating} initial={editing.row ? readGradeColumns(textValue(editing.row, 'columns_json'))! : defaultGradeColumns()} onClose={() => setEditing(null)} />}
  </section>;
}

function SubjectTable({ student, period, row, onEdit }: { student: DataRow; period: string; row?: DataRow; onEdit: () => void }) {
  const columns = row ? readGradeColumns(textValue(row, 'columns_json')) : defaultGradeColumns();
  const grade = columns ? finalGrade(columns) : null;
  const subject = gradebookSubject(row);
  return <section className="gradebook-subject" aria-label={`Materia: ${subject}`}>
    <div className="gradebook-subject-heading"><h4>{subject}</h4>
      <Button variant="outline" disabled={!columns} aria-label={`Editar táboa de ${subject}`} onClick={onEdit}>Editar táboa</Button></div>
    {columns ? <>
      <div className="gradebook-scroll"><table className="gradebook-table">
        <caption className="sr-only">{subject} · Cualificacións de {rowTitle('students', student)} · {period}</caption>
        <thead><tr><th scope="col">Alumno/a</th>{columns.map(c => <th scope="col" key={c.id}>{c.name}<small>{numberLabel(c.weight)}%</small></th>)}<th scope="col">Cualificación final</th></tr></thead>
        <tbody><tr><th scope="row">{rowTitle('students', student)}</th>{columns.map(c => <td key={c.id}>{c.score === null ? '—' : numberLabel(c.score)}</td>)}<td className="gradebook-final">{grade === null ? 'Pendente' : numberLabel(grade)}</td></tr></tbody>
      </table></div>
      {grade === null && <p className="gradebook-help">Completa as notas das columnas con peso para calcular a cualificación final.</p>}
    </> : <p role="alert" className="error-box">Non se puido ler a táboa gardada. Recarga a páxina antes de continuar.</p>}
  </section>;
}

function GradebookEditor({ student, period, academicYear, row, creating, initial, onClose }: { student: DataRow; period: string; academicYear: string; row?: DataRow; creating: boolean; initial: GradeColumn[]; onClose: () => void }) {
  const { data, save, reload, notice } = useApp();
  const [applyToGroup, setApplyToGroup] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const group = data.groups.find(item => item.id === student.group_id);
  const groupStudents = data.students.filter(item => group && item.group_id === group.id);
  const [subject, setSubject] = useState(() => creating ? '' : gradebookSubject(row));
  const [columns, setColumns] = useState(() => initial.map(c => ({ ...c })));
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const matchingTables = data.evaluation_gradebooks.filter(item => item.academic_year === academicYear && item.period === period && normalizedSubject(gradebookSubject(item)) === normalizedSubject(gradebookSubject(row)) && (group ? groupStudents.some(pupil => pupil.id === item.student_id) : item.student_id === student.id));
  const total = columns.reduce((sum, c) => sum + c.weight, 0);
  const update = (id: string, patch: Partial<GradeColumn>) => setColumns(items => items.map(c => c.id === id ? { ...c, ...patch } : c));
  if (confirmDelete && row) return <Modal title="Eliminar táboa de cualificacións?" description={group ? `Eliminarase a materia «${gradebookSubject(row)}» de todo o alumnado do grupo ${group.name}, no ${period} do curso ${academicYear}.` : `Eliminarase a materia «${gradebookSubject(row)}» deste alumno/a, no ${period}.`} onClose={() => { if (!busy) setConfirmDelete(false); }}>
    <p className="error-box">Eliminaranse {matchingTables.length} táboas coas súas cualificacións. Esta acción non se pode desfacer.</p>
    {failure && <p role="alert" className="error-box">{failure}</p>}
    <div className="form-actions"><Button variant="outline" disabled={busy} onClick={() => setConfirmDelete(false)}>Cancelar eliminación</Button><Button variant="destructive" disabled={busy} onClick={async () => {
      setBusy(true); setFailure('');
      try {
        const { data: count, error } = await supabase().rpc('delete_group_gradebook_subject', { p_gradebook_id: row.id });
        if (error) throw error;
        if (typeof count !== 'number' || count < 1) throw new Error('No rows deleted');
        await reload(); notice(`${count} táboas de cualificacións eliminadas.`); onClose();
      } catch (error) { setFailure(errorMessage(error)); setBusy(false); }
    }}>{busy ? 'Eliminando…' : group ? 'Eliminar para todo o grupo' : 'Confirmar eliminación'}</Button></div>
  </Modal>;
  return <Modal title={creating ? 'Crear materia' : 'Editar cualificacións'} description={`${period} · ${rowTitle('students', student)}. Os pesos deben sumar o 100%.`} onClose={() => { if (!busy) onClose(); }}>
    <form onSubmit={async event => {
      event.preventDefault();
      if (!subject.trim() || subject.trim().length > 100) { setFailure('Indica o nome da materia (máximo 100 caracteres).'); return; }
      const duplicate = data.evaluation_gradebooks.some(item => item.id !== row?.id && item.student_id === student.id && item.academic_year === academicYear && item.period === period && normalizedSubject(gradebookSubject(item)) === normalizedSubject(subject));
      if (duplicate) { setFailure('Xa existe unha táboa desta materia neste trimestre. Edita a táboa existente ou escolle outro nome.'); return; }
      if (creating && applyToGroup && data.evaluation_gradebooks.some(item => groupStudents.some(pupil => pupil.id === item.student_id) && item.academic_year === academicYear && item.period === period && normalizedSubject(gradebookSubject(item)) === normalizedSubject(subject))) {
        setFailure('Xa existe esta materia nalgún alumno/a do grupo. Non se modificaron as táboas existentes. Escolle outro nome ou créaa só para este alumno/a.'); return;
      }
      const parsed = gradeColumnsSchema.safeParse(columns);
      if (!parsed.success) { setFailure('Revisa os nomes, as notas (0–10) e os pesos: deben sumar o 100%.'); return; }
      setBusy(true); setFailure('');
      try {
        if (creating && applyToGroup) {
          const { data: count, error } = await supabase().rpc('create_group_gradebook_subject', {
            p_source_student_id: student.id, p_academic_year: academicYear, p_period: period,
            p_subject_name: subject.trim(), p_columns_json: JSON.stringify(parsed.data),
          });
          if (error) throw error;
          if (typeof count !== 'number' || count < 1) throw new Error('No rows created');
          await reload();
          notice(`Materia creada para ${count} alumnos/as do grupo.`);
        } else if (applyToGroup && row) {
          const { data: count, error } = await supabase().rpc('update_group_gradebook_subject', {
            p_gradebook_id: row.id, p_subject_name: subject.trim(), p_columns_json: JSON.stringify(parsed.data),
          });
          if (error) throw error;
          if (typeof count !== 'number' || count < 1) throw new Error('No rows updated');
          await reload(); notice(`Materia actualizada para ${count} alumnos/as do grupo.`);
        } else {
          await save('evaluation_gradebooks', { student_id: student.id, academic_year: academicYear, period, subject_name: subject.trim(), columns_json: JSON.stringify(parsed.data) }, row?.id);
        }
        onClose();
      } catch (error) {
        const duplicateGroup = applyToGroup && (error as { code?: string }).code === '23505';
        setFailure(duplicateGroup ? 'Xa existe esta materia nalgún alumno/a do grupo. Non se creou nin modificou ningunha táboa.' : errorMessage(error)); setBusy(false);
      }
    }}>
      <fieldset disabled={busy} className="gradebook-fields">
        <legend className="sr-only">Columnas, pesos e notas</legend>
        <label className="gradebook-subject-field" htmlFor="grade-subject-name">Nome da materia<Input id="grade-subject-name" required maxLength={100} value={subject} onChange={event => setSubject(event.target.value)} placeholder="Por exemplo, Matemáticas" /></label>
        <div className="gradebook-group-option">
          <label className="check-label"><input type="checkbox" checked={applyToGroup} disabled={!group} onChange={event => setApplyToGroup(event.target.checked)} />Aplicar a todo o alumnado do grupo{group ? ` ${group.name} (${groupStudents.length})` : ''}</label>
          <p className="gradebook-help">{!group ? 'Asigna primeiro o alumno/a a un grupo para poder aplicar a materia ao grupo.' : creating ? 'Copiaranse as columnas e os pesos neste trimestre. Cada alumno/a terá as súas propias notas, inicialmente baleiras. As táboas existentes non se sobrescriben.' : 'Actualizaranse o nome, as columnas e os pesos desta materia para todo o grupo, neste trimestre. Conservaranse as notas individuais das columnas que se manteñan. As novas comezarán baleiras; as que elimines perderán as súas notas.'}</p>
        </div>
        <p className="gradebook-help">Columnas de avaliación e ponderación</p>
        {columns.map((c, i) => <div className="gradebook-column" key={c.id}>
          <label htmlFor={`grade-name-${c.id}`}>Columna {i + 1}<Input id={`grade-name-${c.id}`} required maxLength={100} value={c.name} onChange={e => update(c.id, { name: e.target.value })} /></label>
          <label htmlFor={`grade-weight-${c.id}`}>Peso (%)<Input id={`grade-weight-${c.id}`} type="number" required min={0} max={100} step="any" value={Number.isNaN(c.weight) ? '' : c.weight} onChange={e => update(c.id, { weight: e.target.value === '' ? NaN : Number(e.target.value) })} /></label>
          {!creating && <label htmlFor={`grade-score-${c.id}`}>Nota (0–10)<Input id={`grade-score-${c.id}`} type="number" min={0} max={10} step="0.01" value={c.score ?? ''} onChange={e => update(c.id, { score: e.target.value === '' ? null : Number(e.target.value) })} /></label>}
          <Button type="button" variant="outline" aria-label={`Eliminar columna ${c.name}`} onClick={() => setColumns(items => items.filter(item => item.id !== c.id))}>Eliminar</Button>
        </div>)}
        <Button type="button" variant="outline" disabled={columns.length >= 30} onClick={() => setColumns(items => [...items, { id: crypto.randomUUID(), name: 'Nova columna', weight: 0, score: null }])}>Engadir columna</Button>
      </fieldset>
      <p className="gradebook-help" aria-live="polite">Peso total: {Number.isFinite(total) ? numberLabel(total) : '—'}% · Cualificación final: {finalGrade(columns) === null ? 'Pendente' : numberLabel(finalGrade(columns)!)}</p>
      {failure && <p role="alert" className="error-box">{failure}</p>}
      {!creating && <p className="gradebook-help">Ao eliminar columnas tamén se retirarán as notas desas columnas.</p>}
      <div className="form-actions">{row && <Button type="button" variant="destructive" disabled={busy} onClick={() => { setFailure(''); setConfirmDelete(true); }}>Eliminar táboa</Button>}<Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button><Button type="submit" disabled={busy}>{busy ? 'Gardando…' : 'Gardar'}</Button></div>
    </form>
  </Modal>;
}
