-- One atomic insert for the teacher's current group. Scores are never copied.
create function public.create_group_gradebook_subject(
  p_source_student_id uuid,
  p_academic_year text,
  p_period text,
  p_subject_name text,
  p_columns_json text
) returns integer
language plpgsql security invoker set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  target_group uuid;
  raw_columns jsonb;
  blank_columns jsonb := '[]'::jsonb;
  part jsonb;
  total_weight numeric := 0;
  created_count integer;
begin
  if owner_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  select s.group_id into target_group from public.students s
    where s.id = p_source_student_id and s.user_id = owner_id;
  if not found or target_group is null then
    raise exception 'A student in an owned group is required' using errcode = '42501';
  end if;
  if p_subject_name is null or length(btrim(p_subject_name)) not between 1 and 100
    or p_academic_year is null or length(btrim(p_academic_year)) not between 1 and 20
    or p_period is null or p_period not in ('1º Trimestre', '2º Trimestre', '3º Trimestre')
    or p_columns_json is null or length(p_columns_json) > 20000 then
    raise exception 'Invalid subject or period' using errcode = '22023';
  end if;
  raw_columns := p_columns_json::jsonb;
  if jsonb_typeof(raw_columns) is distinct from 'array' then
    raise exception 'Columns must be an array' using errcode = '22023';
  end if;
  if jsonb_array_length(raw_columns) not between 1 and 30 then
    raise exception 'Invalid number of columns' using errcode = '22023';
  end if;
  for part in select value from jsonb_array_elements(raw_columns) loop
    if jsonb_typeof(part) is distinct from 'object'
      or jsonb_typeof(part->'id') is distinct from 'string'
      or length(btrim(part->>'id')) < 1
      or jsonb_typeof(part->'name') is distinct from 'string'
      or length(btrim(part->>'name')) not between 1 and 100
      or jsonb_typeof(part->'weight') is distinct from 'number' then
      raise exception 'Invalid column' using errcode = '22023';
    end if;
    if (part->>'weight')::numeric not between 0 and 100 then
      raise exception 'Invalid weight' using errcode = '22023';
    end if;
    total_weight := total_weight + (part->>'weight')::numeric;
    blank_columns := blank_columns || jsonb_build_array(jsonb_build_object(
      'id',part->>'id', 'name',btrim(part->>'name'), 'weight',(part->>'weight')::numeric, 'score',null
    ));
  end loop;
  if abs(total_weight - 100) > 0.0001
    or (select count(distinct value->>'id') from jsonb_array_elements(blank_columns)) <> jsonb_array_length(blank_columns) then
    raise exception 'Weights must total 100 and column IDs must be unique' using errcode = '22023';
  end if;
  insert into public.evaluation_gradebooks(user_id,student_id,academic_year,period,subject_name,columns_json)
    select owner_id,s.id,btrim(p_academic_year),p_period,btrim(p_subject_name),blank_columns::text
    from public.students s where s.user_id = owner_id and s.group_id = target_group;
  get diagnostics created_count = row_count;
  return created_count;
end;
$$;

revoke all on function public.create_group_gradebook_subject(uuid,text,text,text,text) from public, anon, authenticated;
grant execute on function public.create_group_gradebook_subject(uuid,text,text,text,text) to authenticated;
