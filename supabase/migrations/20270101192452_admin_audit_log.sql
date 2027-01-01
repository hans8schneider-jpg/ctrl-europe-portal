-- Append-only evidence of administrator operations.
-- Clients can read the log; only database triggers and the service role can write it.

begin;

create table public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  actor_id uuid references public.profiles(id) on delete set null,
  actor_name text,
  actor_layer text,
  action text not null,
  entity_type text not null,
  entity_id text,
  entity_label text,
  summary text not null,
  changes jsonb not null default '{}'::jsonb,
  constraint admin_audit_log_action_chk check (
    action in ('create', 'update', 'delete', 'send', 'invite', 'remind')
  ),
  constraint admin_audit_log_entity_chk check (
    entity_type in (
      'member', 'membership', 'bucket', 'document', 'newsletter',
      'news', 'event', 'password'
    )
  )
);

create index admin_audit_log_created_at_idx
  on public.admin_audit_log (created_at desc);
create index admin_audit_log_actor_id_idx
  on public.admin_audit_log (actor_id, created_at desc);
create index admin_audit_log_entity_idx
  on public.admin_audit_log (entity_type, created_at desc);

alter table public.admin_audit_log enable row level security;
revoke all on public.admin_audit_log from public, anon, authenticated;
grant select on public.admin_audit_log to authenticated;
grant select, insert on public.admin_audit_log to service_role;

create policy portal_member on public.admin_audit_log
  as restrictive for all to authenticated
  using ((select portal_private.is_member()))
  with check ((select portal_private.is_member()));

create policy admin_audit_log_select on public.admin_audit_log
  for select to authenticated
  using ((select public.is_portal_admin()));

create function portal_private.forbid_admin_audit_mutation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  raise exception 'admin_audit_log is append-only';
end;
$$;

create trigger admin_audit_log_immutable
  before update or delete on public.admin_audit_log
  for each row execute function portal_private.forbid_admin_audit_mutation();

create function portal_private.audit_clip(value jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case
    when value is null then 'null'::jsonb
    when jsonb_typeof(value) = 'string' and char_length(value #>> '{}') > 240
      then to_jsonb(left(value #>> '{}', 240) || '…')
    when octet_length(value::text) > 800
      then to_jsonb(left(value::text, 800) || '…')
    else value
  end;
$$;

create function portal_private.audit_diff(old_row jsonb, new_row jsonb, keys text[])
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  result jsonb := '{}'::jsonb;
  key text;
  before_val jsonb;
  after_val jsonb;
begin
  foreach key in array keys loop
    before_val := case when old_row is null then null else old_row -> key end;
    after_val := case when new_row is null then null else new_row -> key end;
    if before_val is distinct from after_val then
      result := result || jsonb_build_object(
        key,
        jsonb_build_object(
          'from', portal_private.audit_clip(before_val),
          'to', portal_private.audit_clip(after_val)
        )
      );
    end if;
  end loop;
  return result;
end;
$$;

create function portal_private.audit_actor(fallback uuid default null)
returns table (actor_id uuid, actor_name text, actor_layer text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  resolved uuid := coalesce(auth.uid(), fallback);
begin
  if resolved is null then
    actor_id := null;
    actor_name := null;
    actor_layer := null;
    return next;
    return;
  end if;

  select p.id, p.name, p.layer
    into actor_id, actor_name, actor_layer
  from public.profiles p
  where p.id = resolved;

  if actor_id is null then
    actor_id := resolved;
  end if;
  return next;
end;
$$;

create function portal_private.audit_actor_is_admin(p_actor uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = p_actor and p.layer in ('admin', 'developer')
  );
$$;

create function portal_private.append_admin_audit(
  p_actor uuid,
  p_action text,
  p_entity_type text,
  p_entity_id text,
  p_entity_label text,
  p_summary text,
  p_changes jsonb
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor record;
begin
  if p_summary is null or btrim(p_summary) = '' then
    return;
  end if;
  if p_action = 'update' and (p_changes is null or p_changes = '{}'::jsonb) then
    return;
  end if;

  select * into actor from portal_private.audit_actor(p_actor);

  insert into public.admin_audit_log (
    actor_id, actor_name, actor_layer, action, entity_type,
    entity_id, entity_label, summary, changes
  ) values (
    actor.actor_id,
    actor.actor_name,
    actor.actor_layer,
    p_action,
    p_entity_type,
    p_entity_id,
    p_entity_label,
    p_summary,
    coalesce(p_changes, '{}'::jsonb)
  );
end;
$$;

create function portal_private.audit_profiles()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  keys text[] := array[
    'name', 'role', 'layer', 'bucket', 'secondary_bucket',
    'can_see_all_buckets', 'username'
  ];
  diff jsonb;
  label text;
  actor uuid := auth.uid();
begin
  if tg_op = 'INSERT' then
    if actor is null then
      return new;
    end if;
    perform portal_private.append_admin_audit(
      actor, 'create', 'member', new.id::text, new.name,
      'Přidal člena ' || coalesce(new.name, 'bez jména'),
      portal_private.audit_diff(null, to_jsonb(new), keys || array['id'])
    );
    return new;
  end if;

  if tg_op = 'DELETE' then
    if actor is null then
      return old;
    end if;
    perform portal_private.append_admin_audit(
      actor, 'delete', 'member', old.id::text, old.name,
      'Smazal člena ' || coalesce(old.name, 'bez jména'),
      portal_private.audit_diff(to_jsonb(old), null, keys || array['id'])
    );
    return old;
  end if;

  diff := portal_private.audit_diff(to_jsonb(old), to_jsonb(new), keys);
  if diff = '{}'::jsonb then
    return new;
  end if;
  if actor is null then
    return new;
  end if;

  label := coalesce(new.name, old.name, 'bez jména');
  perform portal_private.append_admin_audit(
    actor, 'update', 'member', new.id::text, label,
    'Upravil člena ' || label,
    diff
  );
  return new;
end;
$$;

create function portal_private.audit_memberships()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  keys text[] := array['profile_id', 'bucket', 'layer', 'is_primary'];
  member_name text;
  actor uuid := auth.uid();
  target uuid;
  bucket_name text;
begin
  if actor is null then
    return coalesce(new, old);
  end if;

  target := coalesce(new.profile_id, old.profile_id);
  bucket_name := coalesce(new.bucket, old.bucket);
  select p.name into member_name from public.profiles p where p.id = target;
  member_name := coalesce(member_name, 'člen');

  if tg_op = 'INSERT' then
    perform portal_private.append_admin_audit(
      actor, 'create', 'membership', new.id::text, member_name,
      'Přidal ' || member_name || ' do buňky ' || bucket_name,
      portal_private.audit_diff(null, to_jsonb(new), keys)
    );
    return new;
  end if;

  if tg_op = 'DELETE' then
    perform portal_private.append_admin_audit(
      actor, 'delete', 'membership', old.id::text, member_name,
      'Odebral ' || member_name || ' z buňky ' || bucket_name,
      portal_private.audit_diff(to_jsonb(old), null, keys)
    );
    return old;
  end if;

  perform portal_private.append_admin_audit(
    actor, 'update', 'membership', new.id::text, member_name,
    'Upravil členství ' || member_name || ' v buňce ' || bucket_name,
    portal_private.audit_diff(to_jsonb(old), to_jsonb(new), keys)
  );
  return new;
end;
$$;

create function portal_private.audit_buckets()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  keys text[] := array['name', 'kind', 'sort_order', 'is_active'];
  actor uuid := auth.uid();
  diff jsonb;
begin
  if actor is null then
    return coalesce(new, old);
  end if;

  if tg_op = 'INSERT' then
    perform portal_private.append_admin_audit(
      actor, 'create', 'bucket', new.id::text, new.name,
      'Přidal buňku ' || new.name,
      portal_private.audit_diff(null, to_jsonb(new), keys)
    );
    return new;
  end if;

  if tg_op = 'DELETE' then
    perform portal_private.append_admin_audit(
      actor, 'delete', 'bucket', old.id::text, old.name,
      'Smazal buňku ' || old.name,
      portal_private.audit_diff(to_jsonb(old), null, keys)
    );
    return old;
  end if;

  diff := portal_private.audit_diff(to_jsonb(old), to_jsonb(new), keys);
  if old.is_active is distinct from new.is_active and new.is_active is false then
    perform portal_private.append_admin_audit(
      actor, 'delete', 'bucket', new.id::text, new.name,
      'Smazal buňku ' || new.name,
      diff
    );
  elsif old.is_active is distinct from new.is_active and new.is_active is true then
    perform portal_private.append_admin_audit(
      actor, 'create', 'bucket', new.id::text, new.name,
      'Obnovil buňku ' || new.name,
      diff
    );
  else
    perform portal_private.append_admin_audit(
      actor, 'update', 'bucket', new.id::text, new.name,
      'Upravil buňku ' || new.name,
      diff
    );
  end if;
  return new;
end;
$$;

create function portal_private.audit_document_templates()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  keys text[] := array[
    'title', 'description', 'category', 'storage_path', 'page_count', 'fields',
    'active', 'sort_order', 'doc_kind', 'version', 'form_schema', 'audience_type',
    'audience_buckets', 'audience_member_ids', 'auto_assign_new_members',
    'deadline_at', 'allows_revoke'
  ];
  actor uuid := auth.uid();
  diff jsonb;
  label text;
begin
  if actor is null then
    return coalesce(new, old);
  end if;

  label := coalesce(new.title, old.title, 'dokument');

  if tg_op = 'INSERT' then
    perform portal_private.append_admin_audit(
      actor, 'create', 'document', new.id::text, label,
      'Nahrál šablonu dokumentu ' || label,
      portal_private.audit_diff(null, to_jsonb(new), keys)
    );
    return new;
  end if;

  if tg_op = 'DELETE' then
    perform portal_private.append_admin_audit(
      actor, 'delete', 'document', old.id::text, label,
      'Smazal šablonu dokumentu ' || label,
      portal_private.audit_diff(to_jsonb(old), null, keys)
    );
    return old;
  end if;

  diff := portal_private.audit_diff(to_jsonb(old), to_jsonb(new), keys);
  perform portal_private.append_admin_audit(
    actor, 'update', 'document', new.id::text, label,
    'Upravil šablonu dokumentu ' || label,
    diff
  );
  return new;
end;
$$;

create function portal_private.audit_news()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  keys text[] := array['title', 'body', 'tag', 'type'];
  actor uuid := auth.uid();
  label text;
begin
  if actor is null or not portal_private.audit_actor_is_admin(actor) then
    return coalesce(new, old);
  end if;

  label := coalesce(new.title, old.title, 'oznámení');
  if tg_op = 'INSERT' then
    perform portal_private.append_admin_audit(
      actor, 'create', 'news', new.id::text, label,
      'Přidal oznámení ' || label,
      portal_private.audit_diff(null, to_jsonb(new), keys)
    );
    return new;
  end if;
  if tg_op = 'DELETE' then
    perform portal_private.append_admin_audit(
      actor, 'delete', 'news', old.id::text, label,
      'Smazal oznámení ' || label,
      portal_private.audit_diff(to_jsonb(old), null, keys)
    );
    return old;
  end if;
  perform portal_private.append_admin_audit(
    actor, 'update', 'news', new.id::text, label,
    'Upravil oznámení ' || label,
    portal_private.audit_diff(to_jsonb(old), to_jsonb(new), keys)
  );
  return new;
end;
$$;

create function portal_private.audit_events()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  keys text[] := array['title', 'description', 'date', 'time', 'type'];
  actor uuid := auth.uid();
  label text;
begin
  if actor is null or not portal_private.audit_actor_is_admin(actor) then
    return coalesce(new, old);
  end if;

  label := coalesce(new.title, old.title, 'akce');
  if tg_op = 'INSERT' then
    perform portal_private.append_admin_audit(
      actor, 'create', 'event', new.id::text, label,
      'Přidal akci ' || label,
      portal_private.audit_diff(null, to_jsonb(new), keys)
    );
    return new;
  end if;
  if tg_op = 'DELETE' then
    perform portal_private.append_admin_audit(
      actor, 'delete', 'event', old.id::text, label,
      'Smazal akci ' || label,
      portal_private.audit_diff(to_jsonb(old), null, keys)
    );
    return old;
  end if;
  perform portal_private.append_admin_audit(
    actor, 'update', 'event', new.id::text, label,
    'Upravil akci ' || label,
    portal_private.audit_diff(to_jsonb(old), to_jsonb(new), keys)
  );
  return new;
end;
$$;

create function portal_private.audit_password_resets()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_name text;
begin
  select p.name into target_name
  from public.profiles p
  where p.id = new.target_user_id;

  perform portal_private.append_admin_audit(
    new.sent_by, 'send', 'password', new.target_user_id::text,
    coalesce(target_name, 'člen'),
    'Poslal odkaz na nové heslo uživateli ' || coalesce(target_name, 'člen'),
    jsonb_build_object(
      'target_user_id', jsonb_build_object('from', null, 'to', new.target_user_id)
    )
  );
  return new;
end;
$$;

create function portal_private.audit_newsletter_templates()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  keys text[] := array['name', 'subject'];
  actor uuid;
  label text;
  payload jsonb;
begin
  actor := coalesce(
    auth.uid(),
    case when tg_op = 'DELETE' then old.updated_by else coalesce(new.updated_by, new.created_by) end,
    case when tg_op = 'DELETE' then old.created_by else new.created_by end
  );
  if actor is null then
    return coalesce(new, old);
  end if;

  label := coalesce(new.name, old.name, 'šablona');
  if tg_op = 'INSERT' then
    payload := portal_private.audit_diff(null, to_jsonb(new), keys);
    perform portal_private.append_admin_audit(
      actor, 'create', 'newsletter', new.id::text, label,
      'Vytvořil šablonu newsletteru ' || label,
      payload
    );
    return new;
  end if;
  if tg_op = 'DELETE' then
    perform portal_private.append_admin_audit(
      actor, 'delete', 'newsletter', old.id::text, label,
      'Smazal šablonu newsletteru ' || label,
      portal_private.audit_diff(to_jsonb(old), null, keys)
    );
    return old;
  end if;

  payload := portal_private.audit_diff(to_jsonb(old), to_jsonb(new), keys);
  if old.html is distinct from new.html then
    payload := payload || jsonb_build_object(
      'html', jsonb_build_object('from', 'předchozí obsah', 'to', 'upravený obsah')
    );
  end if;
  perform portal_private.append_admin_audit(
    actor, 'update', 'newsletter', new.id::text, label,
    'Upravil šablonu newsletteru ' || label,
    payload
  );
  return new;
end;
$$;

create function portal_private.audit_newsletter_sends()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  mode_label text := case when new.mode = 'test' then 'testovací newsletter' else 'newsletter' end;
begin
  perform portal_private.append_admin_audit(
    new.sent_by, 'send', 'newsletter', new.id::text, new.subject,
    'Odeslal ' || mode_label || ' „' || coalesce(new.subject, '') || '“',
    jsonb_build_object(
      'mode', jsonb_build_object('from', null, 'to', new.mode),
      'group_key', jsonb_build_object('from', null, 'to', new.group_key),
      'subject', jsonb_build_object('from', null, 'to', new.subject),
      'template_name', jsonb_build_object('from', null, 'to', new.template_name),
      'recipient_count', jsonb_build_object('from', null, 'to', new.recipient_count),
      'sent_count', jsonb_build_object('from', null, 'to', new.sent_count),
      'failed_count', jsonb_build_object('from', null, 'to', new.failed_count)
    )
  );
  return new;
end;
$$;

create trigger admin_audit_profiles
  after insert or update or delete on public.profiles
  for each row execute function portal_private.audit_profiles();

create trigger admin_audit_memberships
  after insert or update or delete on public.profile_memberships
  for each row execute function portal_private.audit_memberships();

create trigger admin_audit_buckets
  after insert or update or delete on public.buckets
  for each row execute function portal_private.audit_buckets();

create trigger admin_audit_document_templates
  after insert or update or delete on public.document_templates
  for each row execute function portal_private.audit_document_templates();

create trigger admin_audit_news
  after insert or update or delete on public.news
  for each row execute function portal_private.audit_news();

create trigger admin_audit_events
  after insert or update or delete on public.events
  for each row execute function portal_private.audit_events();

create trigger admin_audit_password_resets
  after insert on public.password_reset_sends
  for each row execute function portal_private.audit_password_resets();

create trigger admin_audit_newsletter_templates
  after insert or update or delete on public.newsletter_templates
  for each row execute function portal_private.audit_newsletter_templates();

create trigger admin_audit_newsletter_sends
  after insert on public.newsletter_sends
  for each row execute function portal_private.audit_newsletter_sends();

revoke all on function portal_private.forbid_admin_audit_mutation() from public, anon, authenticated;
revoke all on function portal_private.audit_clip(jsonb) from public, anon, authenticated;
revoke all on function portal_private.audit_diff(jsonb, jsonb, text[]) from public, anon, authenticated;
revoke all on function portal_private.audit_actor(uuid) from public, anon, authenticated;
revoke all on function portal_private.audit_actor_is_admin(uuid) from public, anon, authenticated;
revoke all on function portal_private.append_admin_audit(uuid, text, text, text, text, text, jsonb) from public, anon, authenticated;
revoke all on function portal_private.audit_profiles() from public, anon, authenticated;
revoke all on function portal_private.audit_memberships() from public, anon, authenticated;
revoke all on function portal_private.audit_buckets() from public, anon, authenticated;
revoke all on function portal_private.audit_document_templates() from public, anon, authenticated;
revoke all on function portal_private.audit_news() from public, anon, authenticated;
revoke all on function portal_private.audit_events() from public, anon, authenticated;
revoke all on function portal_private.audit_password_resets() from public, anon, authenticated;
revoke all on function portal_private.audit_newsletter_templates() from public, anon, authenticated;
revoke all on function portal_private.audit_newsletter_sends() from public, anon, authenticated;

-- Trigger bodies run as the table writer; keep helper functions private.
grant execute on function portal_private.audit_profiles() to authenticated, service_role;
grant execute on function portal_private.audit_memberships() to authenticated, service_role;
grant execute on function portal_private.audit_buckets() to authenticated, service_role;
grant execute on function portal_private.audit_document_templates() to authenticated, service_role;
grant execute on function portal_private.audit_news() to authenticated, service_role;
grant execute on function portal_private.audit_events() to authenticated, service_role;
grant execute on function portal_private.audit_password_resets() to authenticated, service_role;
grant execute on function portal_private.audit_newsletter_templates() to authenticated, service_role;
grant execute on function portal_private.audit_newsletter_sends() to authenticated, service_role;
grant execute on function portal_private.forbid_admin_audit_mutation() to authenticated, service_role;

notify pgrst, 'reload schema';
commit;
