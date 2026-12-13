create table public.evaluation_gradebooks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  student_id uuid not null,
  academic_year text not null check (length(trim(academic_year)) between 1 and 20),
  period text not null check (period in ('1º Trimestre', '2º Trimestre', '3º Trimestre')),
  columns_json text not null check (length(columns_json) <= 20000)
    check (jsonb_typeof(columns_json::jsonb) = 'array')
    check (jsonb_array_length(columns_json::jsonb) between 1 and 30),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, student_id, academic_year, period),
  foreign key (student_id, user_id) references public.students(id, user_id) on delete cascade
);
alter table public.evaluation_gradebooks enable row level security;
create index evaluation_gradebooks_student_owner_idx on public.evaluation_gradebooks(student_id, user_id);
create trigger touch_updated_at before update on public.evaluation_gradebooks
  for each row execute function private.touch_updated_at();
revoke all on public.evaluation_gradebooks from public, anon, authenticated;
grant select, insert, update, delete on public.evaluation_gradebooks to authenticated;
create policy own_select on public.evaluation_gradebooks for select to authenticated using ((select auth.uid()) = user_id);
create policy own_insert on public.evaluation_gradebooks for insert to authenticated with check ((select auth.uid()) = user_id);
create policy own_update on public.evaluation_gradebooks for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy own_delete on public.evaluation_gradebooks for delete to authenticated using ((select auth.uid()) = user_id);
