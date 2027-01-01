-- Allow a direct conversation where both participants are the same person.
-- Used as a private notes thread: only that user can see or write to it.

alter table public.direct_conversations
  drop constraint if exists direct_conversations_distinct;

alter table public.direct_conversations
  drop constraint if exists direct_conversations_order;

alter table public.direct_conversations
  add constraint direct_conversations_order check (user_a <= user_b);

drop policy if exists participants on public.direct_conversations;

create policy participants on public.direct_conversations as restrictive for all to authenticated
  using ((select auth.uid()) in (user_a, user_b))
  with check ((select auth.uid()) in (user_a, user_b) and user_a <= user_b);
