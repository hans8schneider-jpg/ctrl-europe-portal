-- Úprava vlastních přímých/skupinových zpráv do 10 minut od odeslání
-- (stejné okno jako u bucket chatu).

alter table public.direct_messages
  add column if not exists updated_at timestamptz;

alter table public.group_messages
  add column if not exists updated_at timestamptz;

drop policy if exists "direct_messages_update_own_recent" on public.direct_messages;
create policy "direct_messages_update_own_recent"
on public.direct_messages
for update
to authenticated
using (
  author_id = (select auth.uid())
  and created_at > (now() - interval '10 minutes')
  and exists (
    select 1
    from public.direct_conversations c
    where c.id = direct_messages.conversation_id
      and (c.user_a = (select auth.uid()) or c.user_b = (select auth.uid()))
  )
)
with check (author_id = (select auth.uid()));

drop policy if exists "group_messages_update_own_recent" on public.group_messages;
create policy "group_messages_update_own_recent"
on public.group_messages
for update
to authenticated
using (
  author_id = (select auth.uid())
  and created_at > (now() - interval '10 minutes')
  and exists (
    select 1
    from public.group_conversations c
    where c.id = group_messages.conversation_id
      and (select auth.uid()) = any (c.member_ids)
  )
)
with check (author_id = (select auth.uid()));
