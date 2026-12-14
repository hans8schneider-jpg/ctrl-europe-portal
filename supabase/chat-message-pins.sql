-- Připnutí zprávy v DM/skupině/buňce (RPC kvůli RLS; max 1 pin na konverzaci/buňku).

alter table public.direct_messages
  add column if not exists pinned boolean not null default false,
  add column if not exists pinned_by uuid;

alter table public.group_messages
  add column if not exists pinned boolean not null default false,
  add column if not exists pinned_by uuid;

create or replace function public.pin_people_message(
  p_scope text,
  p_message_id uuid,
  p_pin boolean default true
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_conv uuid;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  if p_scope = 'direct' then
    select conversation_id into v_conv from direct_messages where id = p_message_id;
    if v_conv is null then raise exception 'message not found'; end if;
    if not exists (
      select 1 from direct_conversations c
      where c.id = v_conv and (c.user_a = v_uid or c.user_b = v_uid)
    ) then
      raise exception 'forbidden';
    end if;
    update direct_messages
      set pinned = false, pinned_by = null
      where conversation_id = v_conv and pinned = true;
    if p_pin then
      update direct_messages
        set pinned = true, pinned_by = v_uid
        where id = p_message_id;
    end if;
    return;
  end if;

  if p_scope = 'group' then
    select conversation_id into v_conv from group_messages where id = p_message_id;
    if v_conv is null then raise exception 'message not found'; end if;
    if not exists (
      select 1 from group_conversations c
      where c.id = v_conv and v_uid = any (c.member_ids)
    ) then
      raise exception 'forbidden';
    end if;
    update group_messages
      set pinned = false, pinned_by = null
      where conversation_id = v_conv and pinned = true;
    if p_pin then
      update group_messages
        set pinned = true, pinned_by = v_uid
        where id = p_message_id;
    end if;
    return;
  end if;

  raise exception 'invalid scope';
end;
$$;

revoke all on function public.pin_people_message(text, uuid, boolean) from public;
grant execute on function public.pin_people_message(text, uuid, boolean) to authenticated;

create or replace function public.pin_bucket_message(
  p_message_id integer,
  p_pin boolean default true
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_bucket text;
  v_layer text;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  select bucket into v_bucket from messages where id = p_message_id;
  if v_bucket is null then raise exception 'message not found'; end if;

  select coalesce(nullif(trim(layer), ''), '') into v_layer from profiles where id = v_uid;
  if v_layer = 'pozorovatel' then
    raise exception 'forbidden';
  end if;

  update messages
    set pinned = false, pinned_by = null
    where bucket = v_bucket and pinned = true;

  if p_pin then
    update messages
      set pinned = true, pinned_by = v_uid
      where id = p_message_id;
  end if;
end;
$$;

revoke all on function public.pin_bucket_message(integer, boolean) from public;
grant execute on function public.pin_bucket_message(integer, boolean) to authenticated;
