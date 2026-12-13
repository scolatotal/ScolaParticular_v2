-- Integration checks roll back every test table; no pupil information is returned.
begin;
do $$ begin
  perform set_config('request.jwt.claim.sub',(select user_id::text from public.students where group_id is not null limit 1),true);
end $$;
set local role authenticated;
do $$
declare
  source_id uuid;
  group_id_value uuid;
  expected_count integer;
  created_count integer;
  payload text := '[{"id":"exam","name":"Exame UD1","weight":70,"score":9},{"id":"presentation","name":"Presentación","weight":10,"score":9},{"id":"behaviour","name":"Comportamento","weight":20,"score":9}]';
begin
  select id,group_id into source_id,group_id_value from public.students where group_id is not null limit 1;
  select count(*) into expected_count from public.students where group_id=group_id_value;
  created_count := public.create_group_gradebook_subject(source_id,'RPC-TEST','1º Trimestre','Proba RPC',payload);
  if created_count <> expected_count then raise exception 'Missing students'; end if;
  if exists(select 1 from public.evaluation_gradebooks b cross join lateral jsonb_array_elements(b.columns_json::jsonb) c where b.academic_year='RPC-TEST' and c->'score' <> 'null'::jsonb) then raise exception 'Scores copied'; end if;
  update public.evaluation_gradebooks set columns_json=jsonb_set(columns_json::jsonb,'{0,score}','8'::jsonb)::text where academic_year='RPC-TEST' and student_id=source_id;
  if exists(select 1 from public.evaluation_gradebooks where academic_year='RPC-TEST' and student_id<>source_id and columns_json::jsonb->0->'score' <> 'null'::jsonb) then raise exception 'Scores are not independent'; end if;
  begin
    perform public.create_group_gradebook_subject(source_id,'RPC-TEST','1º Trimestre','Invalid weights','[{"id":"a","name":"Exame","weight":99}]');
    raise exception 'Invalid weights accepted';
  exception when invalid_parameter_value then null; end;
  insert into public.evaluation_gradebooks(user_id,student_id,academic_year,period,subject_name,columns_json)
    values(auth.uid(),source_id,'RPC-TEST','1º Trimestre','Existing subject',payload);
  begin
    perform public.create_group_gradebook_subject(source_id,'RPC-TEST','1º Trimestre',' existing subject ',payload);
    raise exception 'Duplicate accepted';
  exception when unique_violation then null; end;
  if (select count(*) from public.evaluation_gradebooks where academic_year='RPC-TEST' and lower(btrim(subject_name))='existing subject') <> 1 then raise exception 'Partial insertion on conflict'; end if;
  if (select columns_json from public.evaluation_gradebooks where academic_year='RPC-TEST' and subject_name='Existing subject') <> payload then raise exception 'Existing scores overwritten'; end if;
  perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  begin
    perform public.create_group_gradebook_subject(source_id,'RPC-TEST','1º Trimestre','Forbidden',payload);
    raise exception 'Cross owner access accepted';
  exception when insufficient_privilege then null; end;
end $$;
rollback;
