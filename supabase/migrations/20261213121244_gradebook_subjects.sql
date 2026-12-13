-- Preserve every existing table as Xeral and allow one table per named subject.
alter table public.evaluation_gradebooks
  add column subject_name text not null default 'Xeral'
    check (length(btrim(subject_name)) between 1 and 100);

alter table public.evaluation_gradebooks
  drop constraint evaluation_gradebooks_user_id_student_id_academic_year_peri_key;

create unique index evaluation_gradebooks_subject_unique
  on public.evaluation_gradebooks(user_id, student_id, academic_year, period, lower(btrim(subject_name)));
