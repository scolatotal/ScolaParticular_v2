alter table public.attendance add column partial_slots_json text not null default '[]';
alter table public.attendance drop constraint attendance_status_check2;
alter table public.attendance add constraint attendance_status_check2 check (status in ('Presente','Falta','Parcial','Xustificada','Retraso'));

create function public.valid_attendance_partial(p_status text, p_slots text)
returns boolean language plpgsql immutable security invoker set search_path = '' as $$
declare
  slots jsonb;
  slot jsonb;
  previous_end text := '';
begin
  if p_slots is null or length(p_slots)>10000 then return false; end if;
  begin slots:=p_slots::jsonb; exception when invalid_text_representation then return false; end;
  if jsonb_typeof(slots) is distinct from 'array' then return false; end if;
  if p_status<>'Parcial' then return slots='[]'::jsonb; end if;
  if jsonb_array_length(slots) not between 1 and 48 then return false; end if;
  for slot in select value from jsonb_array_elements(slots) order by value->>'start',value->>'end' loop
    if jsonb_typeof(slot) is distinct from 'object' then return false; end if;
    if (select count(*) from jsonb_object_keys(slot))<>2
      or jsonb_typeof(slot->'start') is distinct from 'string' or jsonb_typeof(slot->'end') is distinct from 'string' then return false; end if;
    if (slot->>'start') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or (slot->>'end') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      or slot->>'start'>=slot->>'end' or previous_end>slot->>'start' then return false; end if;
    previous_end:=slot->>'end';
  end loop;
  return true;
end $$;

revoke all on function public.valid_attendance_partial(text,text) from public,anon,authenticated;
grant execute on function public.valid_attendance_partial(text,text) to authenticated;
alter table public.attendance add constraint attendance_partial_slots_check check (public.valid_attendance_partial(status,partial_slots_json));
comment on column public.attendance.partial_slots_json is 'Snapshot of absent timetable intervals for Parcial; empty for other statuses. Historical Retraso records are preserved.';
