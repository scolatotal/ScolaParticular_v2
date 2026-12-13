-- Rebuild a table's schema, retaining this pupil's scores by stable column ID.
-- Independently created columns can match by name only when unambiguous.
create or replace function public.reconcile_gradebook_columns(p_existing_json text, p_template_json text, p_use_template_scores boolean default false)
returns text language plpgsql immutable security invoker set search_path = '' as $$
declare
  old_columns jsonb;
  template jsonb;
  part jsonb;
  score_value jsonb;
  result jsonb := '[]'::jsonb;
  total numeric := 0;
begin
  if p_existing_json is null or p_template_json is null or length(p_existing_json)>20000 or length(p_template_json)>20000 then
    raise exception 'Invalid columns' using errcode='22023';
  end if;
  old_columns := p_existing_json::jsonb;
  template := p_template_json::jsonb;
  if jsonb_typeof(old_columns) is distinct from 'array' or jsonb_typeof(template) is distinct from 'array' then
    raise exception 'Columns must be arrays' using errcode='22023';
  end if;
  if jsonb_array_length(template) not between 1 and 30 or jsonb_array_length(old_columns)>30 then
    raise exception 'Invalid column count' using errcode='22023';
  end if;
  for part in select value from jsonb_array_elements(template) loop
    if jsonb_typeof(part) is distinct from 'object'
      or jsonb_typeof(part->'id') is distinct from 'string' or length(btrim(part->>'id'))<1
      or jsonb_typeof(part->'name') is distinct from 'string' or length(btrim(part->>'name')) not between 1 and 100
      or jsonb_typeof(part->'weight') is distinct from 'number' then
      raise exception 'Invalid column' using errcode='22023';
    end if;
    if (part->>'weight')::numeric not between 0 and 100 then raise exception 'Invalid weight' using errcode='22023'; end if;
    total := total+(part->>'weight')::numeric;
    if p_use_template_scores then
      score_value := part->'score';
    else
      select c->'score' into score_value from jsonb_array_elements(old_columns) c where c->>'id'=part->>'id' limit 1;
      if not found and
        (select count(*) from jsonb_array_elements(old_columns) c where lower(btrim(c->>'name'))=lower(btrim(part->>'name')))=1 and
        (select count(*) from jsonb_array_elements(template) c where lower(btrim(c->>'name'))=lower(btrim(part->>'name')))=1 then
        select c->'score' into score_value from jsonb_array_elements(old_columns) c where lower(btrim(c->>'name'))=lower(btrim(part->>'name'));
      end if;
    end if;
    score_value := coalesce(score_value,'null'::jsonb);
    if jsonb_typeof(score_value) not in ('number','null') then raise exception 'Invalid score' using errcode='22023'; end if;
    if jsonb_typeof(score_value)='number' and (score_value::text)::numeric not between 0 and 10 then raise exception 'Invalid score' using errcode='22023'; end if;
    result := result||jsonb_build_array(jsonb_build_object('id',part->>'id','name',btrim(part->>'name'),'weight',(part->>'weight')::numeric,'score',score_value));
  end loop;
  if abs(total-100)>0.0001 or (select count(distinct c->>'id') from jsonb_array_elements(template) c)<>jsonb_array_length(template) then
    raise exception 'Weights must total 100 and column IDs must be unique' using errcode='22023';
  end if;
  return result::text;
end $$;

-- Align independently created tables with the source's ORIGINAL column names
-- before applying renames. Never use another pupil's scores.
create or replace function public.reconcile_gradebook_columns(p_existing_json text, p_template_json text, p_use_template_scores boolean, p_source_original_json text)
returns text language plpgsql immutable security invoker set search_path = '' as $$
declare
  old_columns jsonb := p_existing_json::jsonb;
  source_columns jsonb := p_source_original_json::jsonb;
  part jsonb;
  source_part jsonb;
  aligned jsonb := '[]'::jsonb;
begin
  if p_use_template_scores then return public.reconcile_gradebook_columns(p_existing_json,p_template_json,true); end if;
  if length(p_source_original_json)>20000 or jsonb_typeof(source_columns) is distinct from 'array' or jsonb_typeof(old_columns) is distinct from 'array' then raise exception 'Invalid original schema' using errcode='22023'; end if;
  for part in select value from jsonb_array_elements(old_columns) loop
    if not exists(select 1 from jsonb_array_elements(source_columns) c where c->>'id'=part->>'id')
      and (select count(*) from jsonb_array_elements(source_columns) c where lower(btrim(c->>'name'))=lower(btrim(part->>'name')))=1
      and (select count(*) from jsonb_array_elements(old_columns) c where lower(btrim(c->>'name'))=lower(btrim(part->>'name')))=1 then
      select c into source_part from jsonb_array_elements(source_columns) c where lower(btrim(c->>'name'))=lower(btrim(part->>'name'));
      if not exists(select 1 from jsonb_array_elements(old_columns) c where c->>'id'=source_part->>'id') then
        part:=jsonb_set(part,'{id}',source_part->'id');
      end if;
    end if;
    aligned:=aligned||jsonb_build_array(part);
  end loop;
  return public.reconcile_gradebook_columns(aligned::text,p_template_json,false);
end $$;

create or replace function public.update_group_gradebook_subject(p_gradebook_id uuid, p_subject_name text, p_columns_json text)
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  source public.evaluation_gradebooks%rowtype;
  target_group uuid;
  blank_columns text;
  changed_count integer;
  added_count integer;
begin
  if owner_id is null then raise exception 'Authentication required' using errcode='42501'; end if;
  select * into source from public.evaluation_gradebooks where id=p_gradebook_id and user_id=owner_id for update;
  if not found then raise exception 'Owned gradebook required' using errcode='42501'; end if;
  select group_id into target_group from public.students where id=source.student_id and user_id=owner_id;
  if target_group is null then raise exception 'Group required' using errcode='42501'; end if;
  if p_subject_name is null or length(btrim(p_subject_name)) not between 1 and 100 then raise exception 'Invalid subject' using errcode='22023'; end if;
  blank_columns := public.reconcile_gradebook_columns('[]',p_columns_json,false);
  if lower(btrim(p_subject_name))<>lower(btrim(source.subject_name)) and exists(
    select 1 from public.evaluation_gradebooks b join public.students s on s.id=b.student_id and s.user_id=b.user_id
    where b.user_id=owner_id and s.group_id=target_group and b.academic_year=source.academic_year and b.period=source.period and lower(btrim(b.subject_name))=lower(btrim(p_subject_name))
  ) then raise exception 'Subject name already used' using errcode='23505'; end if;
  update public.evaluation_gradebooks b
    set subject_name=btrim(p_subject_name), columns_json=public.reconcile_gradebook_columns(b.columns_json,p_columns_json,b.id=source.id,source.columns_json)
    from public.students s
    where s.id=b.student_id and s.user_id=b.user_id and b.user_id=owner_id and s.group_id=target_group
      and b.academic_year=source.academic_year and b.period=source.period and lower(btrim(b.subject_name))=lower(btrim(source.subject_name));
  get diagnostics changed_count=row_count;
  insert into public.evaluation_gradebooks(user_id,student_id,academic_year,period,subject_name,columns_json)
    select owner_id,s.id,source.academic_year,source.period,btrim(p_subject_name),blank_columns
    from public.students s where s.user_id=owner_id and s.group_id=target_group and not exists(
      select 1 from public.evaluation_gradebooks b where b.user_id=owner_id and b.student_id=s.id and b.academic_year=source.academic_year and b.period=source.period and lower(btrim(b.subject_name))=lower(btrim(p_subject_name))
    );
  get diagnostics added_count=row_count;
  return changed_count+added_count;
end $$;

create or replace function public.delete_group_gradebook_subject(p_gradebook_id uuid)
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  source public.evaluation_gradebooks%rowtype;
  target_group uuid;
  deleted_count integer;
begin
  if owner_id is null then raise exception 'Authentication required' using errcode='42501'; end if;
  select * into source from public.evaluation_gradebooks where id=p_gradebook_id and user_id=owner_id for update;
  if not found then raise exception 'Owned gradebook required' using errcode='42501'; end if;
  select group_id into target_group from public.students where id=source.student_id and user_id=owner_id;
  delete from public.evaluation_gradebooks b using public.students s
    where s.id=b.student_id and s.user_id=b.user_id and b.user_id=owner_id
      and ((target_group is not null and s.group_id=target_group) or (target_group is null and s.id=source.student_id))
      and b.academic_year=source.academic_year and b.period=source.period and lower(btrim(b.subject_name))=lower(btrim(source.subject_name));
  get diagnostics deleted_count=row_count;
  return deleted_count;
end $$;

revoke all on function public.reconcile_gradebook_columns(text,text,boolean) from public,anon,authenticated;
revoke all on function public.reconcile_gradebook_columns(text,text,boolean,text) from public,anon,authenticated;
revoke all on function public.update_group_gradebook_subject(uuid,text,text) from public,anon,authenticated;
revoke all on function public.delete_group_gradebook_subject(uuid) from public,anon,authenticated;
grant execute on function public.reconcile_gradebook_columns(text,text,boolean) to authenticated;
grant execute on function public.reconcile_gradebook_columns(text,text,boolean,text) to authenticated;
grant execute on function public.update_group_gradebook_subject(uuid,text,text) to authenticated;
grant execute on function public.delete_group_gradebook_subject(uuid) to authenticated;
