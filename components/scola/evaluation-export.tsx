'use client';

import { useState } from 'react';
import { FileDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { rowTitle } from '@/lib/entities';
import { Modal } from './editor';
import { useApp } from './provider';
import type { EvaluationPdfOptions } from '@/lib/evaluation-pdf';

export function EvaluationExportButton() {
  const [opened, setOpened] = useState(false);
  const { data } = useApp();
  return <><Button variant="outline" disabled={!data.students.length} onClick={() => setOpened(true)}><FileDown size={17} />Exportar avaliación en PDF</Button>
    {opened && <EvaluationExportDialog onClose={() => setOpened(false)} />}</>;
}

function EvaluationExportDialog({ onClose }: { onClose: () => void }) {
  const { data } = useApp();
  const [selected, setSelected] = useState<string[]>([]);
  const [period, setPeriod] = useState<EvaluationPdfOptions['period']>('1º Trimestre');
  const [content, setContent] = useState<EvaluationPdfOptions['content']>('Notas e Cualificacións');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const students = [...data.students].sort((a, b) => rowTitle('students', a).localeCompare(rowTitle('students', b), 'gl'));
  const allSelected = students.every(student => selected.includes(student.id));
  return <Modal title="Exportar avaliación en PDF" description="Escolle o alumnado, o trimestre e o contido do informe." onClose={() => { if (!busy) onClose(); }}>
    <form onSubmit={async event => {
      event.preventDefault();
      if (!selected.length) { setFailure('Selecciona polo menos un alumno/a.'); return; }
      setBusy(true); setFailure('');
      try {
        const { downloadEvaluationPdf } = await import('@/lib/evaluation-pdf');
        await downloadEvaluationPdf(data, { studentIds: selected, period, content });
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
        <label className="evaluation-export-period" htmlFor="export-evaluation-period">Trimestre<select id="export-evaluation-period" value={period} onChange={event => setPeriod(event.target.value as EvaluationPdfOptions['period'])}>
          {['1º Trimestre', '2º Trimestre', '3º Trimestre'].map(item => <option key={item}>{item}</option>)}
        </select></label>
      </fieldset>
      <fieldset disabled={busy} className="evaluation-export-fields"><legend>Contido do PDF</legend>
        {(['Notas', 'Cualificacións', 'Notas e Cualificacións'] as const).map(item => <label key={item} className="check-label"><input type="radio" name="evaluation-export-content" value={item} checked={content === item} onChange={() => setContent(item)} />{item}</label>)}
      </fieldset>
      {failure && <p role="alert" className="error-box">{failure}</p>}
      <div className="form-actions"><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button><Button type="submit" disabled={busy}>{busy ? 'Xerando PDF…' : 'Xerar PDF'}</Button></div>
    </form>
  </Modal>;
}
