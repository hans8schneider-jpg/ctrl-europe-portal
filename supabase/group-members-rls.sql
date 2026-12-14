-- Člen skupiny může přidávat a odebírat lidi.
-- Sám v ní musí zůstat, takže se omylem nevyřadí a skupinu nezamkne.

create policy "group members update membership"
on public.group_conversations
for update
to authenticated
using ((select auth.uid()) = any (member_ids))
with check ((select auth.uid()) = any (member_ids));
