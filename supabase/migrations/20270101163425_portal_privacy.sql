-- Incremental migration for the existing portal schema. Restrictive policies
-- intersect the existing per-operation policies, including legacy grants.
begin;
create schema if not exists portal_private;
revoke all on schema portal_private from public, anon;
grant usage on schema portal_private to authenticated, service_role;

-- A Supabase login is not, by itself, a portal membership.
create function portal_private.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid());
$$;

do $$
declare rel text;
begin
  foreach rel in array array[
    'profiles','profile_memberships','account_emails','push_subscriptions',
    'direct_conversations','direct_messages','direct_conversation_reads',
    'group_conversations','group_messages','chat_message_reactions',
    'messages','notifications','notification_reads','document_templates','document_signatures'
  ] loop
    execute format('alter table public.%I enable row level security', rel);
    execute format('revoke all on public.%I from public, anon', rel);
    execute format('revoke truncate, references, trigger on public.%I from authenticated', rel);
    execute format('create policy portal_member on public.%I as restrictive for all
      to authenticated using ((select portal_private.is_member()))
      with check ((select portal_private.is_member()))', rel);
  end loop;
end $$;

-- Keep the old client's SELECT projections working until the frontend switches
-- to my_portal_profile. The second migration then narrows column privileges.
revoke insert, update, delete on public.profiles from authenticated;
grant update (status,last_seen,onboarding_completed_at,role,layer,bucket,can_see_all_buckets,
              notify_push_tasks,notify_push_news,notify_push_events,notify_push_mentions,
              notify_push_chat,notify_inapp_tasks,notify_inapp_news,notify_inapp_events,
              notify_inapp_mentions) on public.profiles to authenticated;

create function portal_private.my_profile() returns jsonb
language sql stable security definer set search_path = '' as $$
  select to_jsonb(p) || jsonb_build_object('profile_memberships', coalesce((
    select jsonb_agg(to_jsonb(m)) from public.profile_memberships m where m.profile_id = p.id
  ), '[]'::jsonb))
  from public.profiles p where p.id = auth.uid();
$$;
create function public.my_portal_profile() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select portal_private.my_profile();
$$;
revoke all on function public.my_portal_profile() from public, anon;
grant execute on function public.my_portal_profile() to authenticated;

-- RLS determines which rows may be edited; the trigger separates editing
-- one's own preferences from assigning roles and access to other members.
create policy portal_manage_profiles on public.profiles for update to authenticated
  using ((select public.is_portal_admin()) and id <> (select auth.uid()))
  with check ((select public.is_portal_admin()) and id <> (select auth.uid()));

create function portal_private.guard_profile_update() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  actor uuid := auth.uid();
  privileged boolean := public.is_portal_admin();
begin
  if current_user not in ('authenticated','anon') then return new; end if;
  if actor is null then raise insufficient_privilege; end if;
  if old.id = actor then
    if (new.role,new.layer,new.bucket,new.can_see_all_buckets)
      is distinct from (old.role,old.layer,old.bucket,old.can_see_all_buckets)
    then raise insufficient_privilege; end if;
  else
    if (to_jsonb(new) - array['role','layer','bucket','can_see_all_buckets'])
      is distinct from (to_jsonb(old) - array['role','layer','bucket','can_see_all_buckets'])
    then raise insufficient_privilege; end if;
    if not privileged and (
      (new.layer,new.bucket,new.can_see_all_buckets)
        is distinct from (old.layer,old.bucket,old.can_see_all_buckets)
      or coalesce(old.role,'') like '%Head of Technology and Digital%'
      or coalesce(new.role,'') like '%Head of Technology and Digital%'
    ) then raise insufficient_privilege; end if;
  end if;
  return new;
end $$;
create trigger portal_profile_changes before update on public.profiles
  for each row execute function portal_private.guard_profile_update();

create policy membership_insert on public.profile_memberships as restrictive for insert
  to authenticated with check ((select public.is_portal_admin()) and profile_id <> (select auth.uid()));
create policy membership_update on public.profile_memberships as restrictive for update
  to authenticated using ((select public.is_portal_admin()) and profile_id <> (select auth.uid()))
  with check ((select public.is_portal_admin()) and profile_id <> (select auth.uid()));
create policy membership_delete on public.profile_memberships as restrictive for delete
  to authenticated using ((select public.is_portal_admin()) and profile_id <> (select auth.uid()));

alter table public.email_verifications enable row level security;
alter table public.password_reset_sends enable row level security;
revoke all on public.email_verifications, public.password_reset_sends from public, anon, authenticated;
revoke all on public.account_emails from authenticated;
grant select (user_id,email,email_verified_at) on public.account_emails to authenticated;
create policy own_contact on public.account_emails as restrictive for select
  to authenticated using (user_id = (select auth.uid()));
create policy own_devices on public.push_subscriptions as restrictive for all
  to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_notification_reads on public.notification_reads as restrictive for all
  to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Conversation identity, author, creation time, reply and pins are immutable
-- on client edits. Pinning still goes through the existing checked RPC.
revoke all on public.direct_conversations, public.group_conversations,
  public.direct_messages, public.group_messages, public.direct_conversation_reads,
  public.chat_message_reactions from authenticated;
grant select, insert (user_a,user_b) on public.direct_conversations to authenticated;
grant select, insert (created_by,name,member_ids), update (member_ids)
  on public.group_conversations to authenticated;
grant select, insert (conversation_id,author_id,text,reply_to_id,reply_to_author_name,reply_to_snippet),
  update (text,updated_at), delete on public.direct_messages, public.group_messages to authenticated;
grant select, insert, update on public.direct_conversation_reads to authenticated;
grant select, insert, update, delete on public.chat_message_reactions to authenticated;

create policy participants on public.direct_conversations as restrictive for all to authenticated
  using ((select auth.uid()) in (user_a,user_b))
  with check ((select auth.uid()) in (user_a,user_b) and user_a <> user_b);
create policy participants on public.group_conversations as restrictive for all to authenticated
  using ((select auth.uid()) = any(member_ids))
  with check (created_by = (select auth.uid()) and created_by = any(member_ids));
create policy group_owner on public.group_conversations as restrictive for update to authenticated
  using (created_by = (select auth.uid())) with check (created_by = (select auth.uid()));

-- These subqueries run as the caller; the conversation policies above apply.
create policy participants on public.direct_messages as restrictive for all to authenticated
  using (exists (select from public.direct_conversations c where c.id = conversation_id))
  with check (author_id = (select auth.uid()) and
              exists (select from public.direct_conversations c where c.id = conversation_id));
create policy participants on public.group_messages as restrictive for all to authenticated
  using (exists (select from public.group_conversations c where c.id = conversation_id))
  with check (author_id = (select auth.uid()) and
              exists (select from public.group_conversations c where c.id = conversation_id));
do $$
declare rel text;
begin
  foreach rel in array array['direct_messages','group_messages'] loop
    execute format('create policy own_recent on public.%I as restrictive for update to authenticated
      using (author_id = (select auth.uid()) and created_at > now() - interval ''10 minutes'')', rel);
    execute format('create policy own_delete on public.%I as restrictive for delete to authenticated
      using (author_id = (select auth.uid()))', rel);
  end loop;
end $$;
create policy participants on public.direct_conversation_reads as restrictive for all to authenticated
  using (exists (select from public.direct_conversations c where c.id = conversation_id))
  with check (user_id = (select auth.uid()) and
              exists (select from public.direct_conversations c where c.id = conversation_id));

create policy reaction_thread on public.chat_message_reactions as restrictive for all to authenticated
  using (
    (scope = 'direct' and exists (select from public.direct_messages m
      where m.id = message_id and m.conversation_id = chat_message_reactions.conversation_id))
    or (scope = 'group' and exists (select from public.group_messages m
      where m.id = message_id and m.conversation_id = chat_message_reactions.conversation_id))
  );
create policy own_reaction on public.chat_message_reactions as restrictive for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_reaction_insert on public.chat_message_reactions as restrictive for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy own_reaction_delete on public.chat_message_reactions as restrictive for delete to authenticated
  using (user_id = (select auth.uid()));
alter function public.direct_chat_inbox() security invoker;

-- Mirrors getBrowsableBuckets; a team observer remains read-only.
create function portal_private.chat_buckets(writing boolean) returns setof text
language sql stable security invoker set search_path = '' as $$
  select b.name from public.buckets b cross join public.profiles p
  where p.id = auth.uid() and b.is_active
    and (not writing or p.layer is distinct from 'pozorovatel')
    and (p.layer in ('admin','developer') or p.can_see_all_buckets
      or (p.layer = 'pozorovatel' and b.kind = 'team')
      or (p.layer is distinct from 'pozorovatel' and exists (
        select from public.profile_memberships m where m.profile_id = p.id and (
          m.bucket = b.name or (m.layer = 'vedouci' and b.name = 'Rada zástupců')
          or (m.layer in ('predsednictvo','zastupce_predsednictva')
            and b.name in ('Předsednictvo','Developeři'))
        )
      )));
$$;

revoke update on public.messages from authenticated;
grant update (text,updated_at) on public.messages to authenticated;
create policy team_chat on public.messages as restrictive for all to authenticated
  using (bucket in (select portal_private.chat_buckets(false)))
  with check (author_id = (select auth.uid()) and bucket in (select portal_private.chat_buckets(true)));
create policy team_delete on public.messages as restrictive for delete to authenticated
  using (author_id = (select auth.uid()) and bucket in (select portal_private.chat_buckets(true)));

create or replace function public.pin_bucket_message(p_message_id integer, p_pin boolean default true)
returns void language plpgsql security definer set search_path = '' as $$
declare target text;
begin
  select bucket into target from public.messages
    where id = p_message_id and bucket in (select portal_private.chat_buckets(true));
  if target is null then raise insufficient_privilege; end if;
  update public.messages set pinned = false, pinned_by = null where bucket = target and pinned;
  if p_pin then
    update public.messages set pinned = true, pinned_by = auth.uid() where id = p_message_id;
  end if;
end $$;
revoke all on function public.pin_bucket_message(integer,boolean) from public, anon;
grant execute on function public.pin_bucket_message(integer,boolean) to authenticated;

-- Keep INSERT ... RETURNING for the sender; targeted notifications never
-- become global, and team notifications inherit the chat's audience.
revoke update, delete on public.notifications from authenticated;
create policy group_notification on public.notifications as restrictive for all to authenticated
  using (case
    when type = 'group' then exists (select from public.group_conversations g
      where g.id::text = notifications.ref_id and notifications.user_target = any(g.member_ids))
    when type in ('direct','reaction') and ref_id ilike 'group:%' then
      exists (select from public.group_conversations g
        where g.id::text = substr(notifications.ref_id,7) and notifications.user_target = any(g.member_ids))
    else true end);
create policy notification_audience on public.notifications as restrictive for select to authenticated
  using (
    (user_target = (select auth.uid()) or created_by = (select auth.uid())
      or (user_target is null and type not in ('direct','group','reaction','document')))
    and (type not in ('chat','mention') or bucket_target in (select portal_private.chat_buckets(false)))
  );
create policy notification_sender on public.notifications as restrictive for insert to authenticated
  with check (created_by = (select auth.uid())
    and (type not in ('direct','group','reaction','document') or user_target is not null)
    and (type not in ('chat','mention') or bucket_target in (select portal_private.chat_buckets(true))));

-- Shared audience decision for template reads, Storage and service-side
-- signing. Management access alone does not confer permission to sign.
create function portal_private.assigned(t public.document_templates, member_id uuid)
returns boolean language sql stable security invoker set search_path = '' as $$
  select t.active and t.doc_kind is distinct from 'external' and exists (
    select from public.profiles p where p.id = member_id and case t.audience_type
      when 'all' then true
      when 'new_members' then true
      when 'members' then member_id = any(t.audience_member_ids)
      when 'bucket' then p.bucket = any(t.audience_buckets) or exists (
        select from public.profile_memberships m where m.profile_id = p.id
          and m.bucket = any(t.audience_buckets))
      else false end
  );
$$;
create policy template_audience on public.document_templates as restrictive for select to authenticated
  using ((select public.is_portal_admin()) or portal_private.assigned(document_templates, (select auth.uid())));
create function public.portal_assigned_template(p_template_id uuid, p_member_id uuid)
returns setof public.document_templates language sql stable security invoker set search_path = '' as $$
  select t.* from public.document_templates t where t.id = p_template_id
    and portal_private.assigned(t, p_member_id);
$$;
revoke all on function public.portal_assigned_template(uuid,uuid) from public, anon, authenticated;
grant execute on function public.portal_assigned_template(uuid,uuid) to service_role;

-- Only Edge Functions write signatures.
revoke insert, update, delete on public.document_signatures from authenticated;
create policy signature_summary on public.document_signatures as restrictive for select to authenticated
  using (profile_id = (select auth.uid()) or (select public.is_portal_admin()));

update storage.buckets set public = false where id in ('association-documents','chat-attachments');

-- Private signed copies from earlier versions are accessible to the signer.
-- Temporary PDFs only go through a checked invitation on the server.
create function portal_private.my_signed_file(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from public.document_signatures s
    where s.profile_id = auth.uid() and s.signed_pdf_path = path
      and s.status in ('signed','approved') and path like 'signed/%');
$$;
create policy portal_files_private on storage.objects as restrictive for all to anon
  using (bucket_id not in ('association-documents','chat-attachments'));
create policy portal_file_visibility on storage.objects as restrictive for select to authenticated
  using (case bucket_id
    when 'association-documents' then (select portal_private.is_member()) and (
      (name like 'templates/%' and ((select public.is_portal_admin()) or exists (
        select from public.document_templates t where t.storage_path = objects.name)))
      or portal_private.my_signed_file(name))
    when 'chat-attachments' then (select portal_private.is_member()) and (
      split_part(name,'/',2) = (select auth.uid())::text or exists (
        select from public.messages m
        where m.author_id::text = split_part(objects.name,'/',2)
          and m.attachments @> jsonb_build_array(jsonb_build_object('path',objects.name))))
    else true end);
create policy portal_file_insert on storage.objects as restrictive for insert to authenticated
  with check (case bucket_id
    when 'association-documents' then name like 'templates/%' and (select public.is_portal_admin())
    when 'chat-attachments' then (select portal_private.is_member())
      and split_part(name,'/',2) = (select auth.uid())::text
    else true end);
create policy portal_file_update on storage.objects as restrictive for update to authenticated
  using (case bucket_id
    when 'association-documents' then name like 'templates/%' and (select public.is_portal_admin())
    when 'chat-attachments' then false
    else true end);
create policy portal_file_delete on storage.objects as restrictive for delete to authenticated
  using (case bucket_id
    when 'association-documents' then name like 'templates/%' and (select public.is_portal_admin())
    when 'chat-attachments' then (select portal_private.is_member())
      and split_part(name,'/',2) = (select auth.uid())::text
    else true end);

revoke all on all functions in schema portal_private from public, anon;
grant execute on all functions in schema portal_private to authenticated, service_role;
notify pgrst, 'reload schema';
commit;
