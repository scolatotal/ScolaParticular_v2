-- All data writes are rolled back; the existing owner RLS remains active.
begin;
do $$ begin perform set_config('request.jwt.claim.sub',(select user_id::text from public.students limit 1),true); end $$;
set local role authenticated;
do $$
declare pupil uuid; saved uuid; affected integer; owner_value text:=auth.uid()::text;
  slots text:='[{"start":"09:15","end":"10:05"},{"start":"11:45","end":"12:10"},{"start":"13:25","end":"14:15"}]';
begin
  select id into pupil from public.students limit 1;
  insert into public.attendance(user_id,student_id,date,status,partial_slots_json)
    values(auth.uid(),pupil,'2099-12-16','Parcial',slots) returning id into saved;
  if (select partial_slots_json from public.attendance where id=saved)<>slots then raise exception 'Slots not persisted'; end if;
  begin update public.attendance set partial_slots_json='[]' where id=saved; raise exception 'Empty partial accepted'; exception when check_violation then null; end;
  begin update public.attendance set partial_slots_json='[{"start":"09:15","end":"09:00"}]' where id=saved; raise exception 'Inverted interval accepted'; exception when check_violation then null; end;
  begin update public.attendance set partial_slots_json='[{"start":"09:15","end":"10:05"},{"start":"09:30","end":"10:55"}]' where id=saved; raise exception 'Overlap accepted'; exception when check_violation then null; end;
  begin update public.attendance set partial_slots_json='not json' where id=saved; raise exception 'Malformed JSON accepted'; exception when check_violation then null; end;
  begin update public.attendance set status='Presente' where id=saved; raise exception 'Stale slots accepted'; exception when check_violation then null; end;
  update public.attendance set status='Presente',partial_slots_json='[]' where id=saved;
  if not public.valid_attendance_partial('Retraso','[]') then raise exception 'Legacy record rejected'; end if;
  perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  if exists(select 1 from public.attendance where id=saved) then raise exception 'Other owner can read'; end if;
  update public.attendance set status='Falta' where id=saved;
  get diagnostics affected=row_count;
  if affected<>0 then raise exception 'Other owner can update'; end if;
  perform set_config('request.jwt.claim.sub',owner_value,true);
end $$;
select 'partial_attendance_checks_passed' as result;
rollback;
