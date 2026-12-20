-- Oznámení na nástěnce může smazat jen admin nebo developer (stejně jako canManageNews v aplikaci).
-- Bez této politiky RLS mazání tiše ignoruje a oznámení zůstane v databázi.

drop policy if exists "Admin a developer mohou mazat news" on public.news;

create policy "Admin a developer mohou mazat news"
  on public.news
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.profiles
      where profiles.id = (select auth.uid())
        and profiles.layer = any (array['admin', 'developer'])
    )
  );
