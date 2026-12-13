-- Columns newly added to the source schema must start blank for other pupils,
-- even if a removed column happened to have the same display name.
create or replace function public.reconcile_gradebook_columns(p_existing_json text, p_template_json text, p_use_template_scores boolean, p_source_original_json text)
returns text language plpgsql immutable security invoker set search_path = '' as $$
declare
  old_columns jsonb := p_existing_json::jsonb;
  source_columns jsonb := p_source_original_json::jsonb;
  part jsonb;
  source_part jsonb;
  aligned jsonb := '[]'::jsonb;
  merged jsonb;
begin
  if p_use_template_scores then return public.reconcile_gradebook_columns(p_existing_json,p_template_json,true); end if;
  if p_source_original_json is null or p_existing_json is null or length(p_source_original_json)>20000 or length(p_existing_json)>20000
    or jsonb_typeof(source_columns) is distinct from 'array' or jsonb_typeof(old_columns) is distinct from 'array' then
    raise exception 'Invalid original schema' using errcode='22023';
  end if;
  if jsonb_array_length(old_columns)>30 or jsonb_array_length(source_columns)>30 then raise exception 'Too many columns' using errcode='22023'; end if;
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
  merged:=public.reconcile_gradebook_columns(aligned::text,p_template_json,false)::jsonb;
  return (select jsonb_agg(case when exists(select 1 from jsonb_array_elements(source_columns) c where c->>'id'=m.value->>'id') then m.value else jsonb_set(m.value,'{score}','null'::jsonb) end order by m.position)
    from jsonb_array_elements(merged) with ordinality as m(value,position))::text;
end $$;
