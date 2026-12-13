'use client';

import { useState } from 'react';
import { BookOpenCheck, ClipboardCheck, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { today } from '@/lib/dates';
import type { DataRow } from '@/lib/entities';
import { textValue } from '@/lib/entities';
import { Collection } from './shared';
import { useApp } from './provider';
import { StudentGradebook } from './student-gradebook';

const periods = [
  { value: 'Avaliación Inicial', label: 'Avaliación Inicial' },
  { value: '1º Trimestre', label: '1º Trimestre' },
  { value: '2º Trimestre', label: '2º Trimestre' },
  { value: '3º Trimestre', label: '3º Trimestre' },
] as const;

type EvaluationPeriod = (typeof periods)[number]['value'];

function initialEvaluationPeriod(): EvaluationPeriod {
  if (typeof window === 'undefined') return 'Avaliación Inicial';
  const requested = new URLSearchParams(window.location.search).get('avaliacion');
  return periods.some((item) => item.value === requested)
    ? (requested as EvaluationPeriod)
    : 'Avaliación Inicial';
}

function rememberEvaluationPeriod(period: EvaluationPeriod) {
  const url = new URL(window.location.href);
  url.searchParams.set('avaliacion', period);
  window.history.replaceState(window.history.state, '', url);
}

export function StudentEvaluation({ student }: { student: DataRow }) {
  const { data, edit } = useApp();
  const [period, setPeriod] = useState<EvaluationPeriod>(initialEvaluationPeriod);
  const academicYear = textValue(data.profiles[0], 'academic_year') || '2026/27';
  const matchesPeriod = (row: DataRow) =>
    row.student_id === student.id &&
    row.academic_year === academicYear &&
    row.period === period;
  const defaults = {
    student_id: student.id,
    academic_year: academicYear,
    period,
    assessment_date: today(),
  };
  const entries = data.evaluation_entries.filter(matchesPeriod);
  const isTrimester = period !== 'Avaliación Inicial';

  return (
    <section className="evaluation-notebook" aria-labelledby="evaluation-title">
      <div className="evaluation-intro">
        <div>
          <span className="evaluation-icon" aria-hidden="true">
            <BookOpenCheck size={22} />
          </span>
          <div>
            <h2 id="evaluation-title">Caderno de avaliación</h2>
            <p>
              Curso {academicYear} ·{' '}
              {isTrimester
                ? 'rexistra observacións e cualificacións por trimestre.'
                : 'rexistra as notas e observacións da avaliación inicial.'}
            </p>
          </div>
        </div>
        <span className="evaluation-count">
          {entries.length} notas
        </span>
      </div>

      <div className="tabs evaluation-period-tabs" role="tablist" aria-label="Período de avaliación">
        {periods.map((item) => (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={period === item.value}
            className={period === item.value ? 'active' : ''}
            onClick={() => {
              setPeriod(item.value);
              rememberEvaluationPeriod(item.value);
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div
        className="evaluation-columns evaluation-columns-single"
        role="tabpanel"
      >
        <div className={`evaluation-section ${isTrimester ? 'evaluation-notes-compact' : ''}`}>
          <div className={isTrimester ? 'evaluation-notes-toolbar' : ''}>
          <div className="evaluation-section-heading">
            <ClipboardCheck size={19} aria-hidden="true" />
            <div>
              <h3>{isTrimester ? 'Notas' : 'Notas e cualificacións'}</h3>
              {!isTrimester && <p>Rexistra o asunto, a data e as notas ou observacións.</p>}
            </div>
          </div>
          {isTrimester && <Button variant="outline" onClick={() => edit('evaluation_entries', undefined, defaults)}><Plus size={16} />Engadir nota</Button>}
          </div>
          <Collection
            compact
            table="evaluation_entries"
            rows={entries}
            defaults={defaults}
            hideFilters
            hideCreate={isTrimester}
          />
        </div>

        {isTrimester && <StudentGradebook key={`${student.id}-${academicYear}-${period}`} student={student} academicYear={academicYear} period={period} />}
      </div>
    </section>
  );
}
