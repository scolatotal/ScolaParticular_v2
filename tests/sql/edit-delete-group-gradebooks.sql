-- All update/delete checks run on temporary test tables inside a rolled-back transaction.
begin;
do $$ begin perform set_config('request.jwt.claim.sub',(select user_id::text from public.students where group_id is not null limit 1),true); end $$;
set local role authenticated;
do $$
declare
  source_id uuid;
  source_book uuid;
  group_id_value uuid;
  missing_id uuid;
  expected_count integer;
  actual_count integer;
  checksum_before text;
  merged jsonb;
  template text := '[{"id":"exam","name":"Exame renomeado","weight":80,"score":7},{"id":"new","name":"Traballo","weight":20,"score":null}]';
begin
  select id,group_id into source_id,group_id_value from public.students where group_id is not null limit 1;
  select count(*) into expected_count from public.students where group_id=group_id_value;
  perform public.create_group_gradebook_subject(source_id,'RPC-EDIT','1º Trimestre','RPC subject','[{"id":"exam","name":"Exame","weight":70,"score":null},{"id":"old","name":"Presentación","weight":30,"score":null}]');
  update public.evaluation_gradebooks set columns_json=jsonb_set(columns_json::jsonb,'{0,score}','6'::jsonb)::text where academic_year='RPC-EDIT';
  select id into source_book from public.evaluation_gradebooks where academic_year='RPC-EDIT' and student_id=source_id;
  select id into missing_id from public.students where group_id=group_id_value and id<>source_id limit 1;
  delete from public.evaluation_gradebooks where academic_year='RPC-EDIT' and student_id=missing_id;
  actual_count := public.update_group_gradebook_subject(source_book,'RPC renamed',template);
  if actual_count<>expected_count then raise exception 'Missing group member'; end if;
  if exists(select 1 from public.evaluation_gradebooks where academic_year='RPC-EDIT' and student_id not in(source_id,missing_id) and columns_json::jsonb->0->>'score'<>'6') then raise exception 'Individual scores overwritten'; end if;
  if (select columns_json::jsonb->0->>'score' from public.evaluation_gradebooks where id=source_book)<>'7' then raise exception 'Source score edit lost'; end if;
  if exists(select 1 from public.evaluation_gradebooks where academic_year='RPC-EDIT' and columns_json::jsonb->1->'score'<>'null'::jsonb) then raise exception 'New column score copied'; end if;
  if exists(select 1 from public.evaluation_gradebooks where academic_year='RPC-EDIT' and (columns_json::jsonb->0->>'weight'<>'80' or columns_json::jsonb->0->>'name'<>'Exame renomeado')) then raise exception 'Schema not synchronized'; end if;
  merged:=public.reconcile_gradebook_columns('[{"id":"different","name":"Oral","weight":100,"score":9}]','[{"id":"template","name":"Oral","weight":100,"score":null}]',false)::jsonb;
  if merged->0->>'score'<>'9' then raise exception 'Name fallback lost grade'; end if;
  merged:=public.reconcile_gradebook_columns('[{"id":"different","name":"Exame","weight":100,"score":9}]',template,false,'[{"id":"exam","name":"Exame","weight":70,"score":8},{"id":"old","name":"Presentación","weight":30,"score":6}]')::jsonb;
  if merged->0->>'score'<>'9' then raise exception 'Renaming independently created columns lost grade'; end if;
  merged:=public.reconcile_gradebook_columns('[{"id":"old","name":"Oral","weight":100,"score":9}]','[{"id":"new","name":"Oral","weight":100,"score":null}]',false,'[{"id":"old","name":"Oral","weight":100,"score":8}]')::jsonb;
  if merged->0->'score'<>'null'::jsonb then raise exception 'New column reused removed grade'; end if;
  select md5(string_agg(columns_json,'|' order by id)) into checksum_before from public.evaluation_gradebooks where academic_year='RPC-EDIT';
  begin
    perform public.update_group_gradebook_subject(source_book,'Bad weights','[{"id":"exam","name":"Exame","weight":99,"score":7}]');
    raise exception 'Invalid weights accepted';
  exception when invalid_parameter_value then null; end;
  if (select md5(string_agg(columns_json,'|' order by id)) from public.evaluation_gradebooks where academic_year='RPC-EDIT')<>checksum_before then raise exception 'Partial invalid update'; end if;
  insert into public.evaluation_gradebooks(user_id,student_id,academic_year,period,subject_name,columns_json) values(auth.uid(),source_id,'RPC-EDIT','1º Trimestre','Occupied',template);
  begin
    perform public.update_group_gradebook_subject(source_book,'Occupied',template);
    raise exception 'Rename collision accepted';
  exception when unique_violation then null; end;
  if (select count(*) from public.evaluation_gradebooks where academic_year='RPC-EDIT' and subject_name='RPC renamed')<>expected_count then raise exception 'Partial rename'; end if;
  insert into public.evaluation_gradebooks(user_id,student_id,academic_year,period,subject_name,columns_json) values(auth.uid(),source_id,'RPC-EDIT','2º Trimestre','RPC renamed',template);
  actual_count:=public.delete_group_gradebook_subject(source_book);
  if actual_count<>expected_count then raise exception 'Group delete incomplete'; end if;
  if exists(select 1 from public.evaluation_gradebooks where academic_year='RPC-EDIT' and period='1º Trimestre' and subject_name='RPC renamed') then raise exception 'Deleted table remains'; end if;
  if not exists(select 1 from public.evaluation_gradebooks where academic_year='RPC-EDIT' and period='2º Trimestre' and subject_name='RPC renamed') then raise exception 'Other trimester deleted'; end if;
  select id into source_book from public.evaluation_gradebooks where academic_year='RPC-EDIT' and subject_name='Occupied';
  perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  begin perform public.delete_group_gradebook_subject(source_book); raise exception 'Cross owner delete accepted'; exception when insufficient_privilege then null; end;
  begin perform public.update_group_gradebook_subject(source_book,'Forbidden',template); raise exception 'Cross owner update accepted'; exception when insufficient_privilege then null; end;
end $$;
rollback;
