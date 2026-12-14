-- Spusť tento skript v SQL editoru Supabase.

create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null default 'Bez názvu',
  content jsonb not null default '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb,
  public_token uuid unique,
  public_role text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint documents_public_role_check check (public_role is null or public_role in ('view', 'edit')),
  constraint documents_public_share_check check (
    (public_token is null and public_role is null)
    or (public_token is not null and public_role is not null)
  ),
  constraint documents_content_size_check check (octet_length(content::text) <= 1000000)
);

create table if not exists public.document_access (
  document_id uuid not null references public.documents(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('view', 'edit')),
  created_at timestamptz not null default now(),
  primary key (document_id, user_id)
);

create index if not exists documents_owner_id_idx on public.documents (owner_id);
create index if not exists document_access_user_id_idx on public.document_access (user_id);

create or replace function public.is_document_owner(doc_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.documents
    where id = doc_id
      and owner_id = auth.uid()
  );
$$;

create or replace function public.can_edit_document(doc_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.is_document_owner(doc_id)
    or exists (
      select 1
      from public.document_access
      where document_id = doc_id
        and user_id = auth.uid()
        and role = 'edit'
    );
$$;

create or replace function public.can_read_document(doc_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.is_document_owner(doc_id)
    or exists (
      select 1
      from public.document_access
      where document_id = doc_id
        and user_id = auth.uid()
    );
$$;

alter table public.documents enable row level security;
alter table public.document_access enable row level security;

-- Anon nemá žádnou policy. Dokumenty nesmí vypsat.

drop policy if exists documents_select_authenticated on public.documents;
create policy documents_select_authenticated
  on public.documents
  for select
  to authenticated
  using (
    owner_id = (select auth.uid())
    or exists (
      select 1
      from public.document_access a
      where a.document_id = documents.id
        and a.user_id = (select auth.uid())
    )
  );

drop policy if exists documents_insert_authenticated on public.documents;
create policy documents_insert_authenticated
  on public.documents
  for insert
  to authenticated
  with check (owner_id = auth.uid());

drop policy if exists documents_update_authenticated on public.documents;
create policy documents_update_authenticated
  on public.documents
  for update
  to authenticated
  using (public.can_edit_document(id))
  with check (public.can_edit_document(id));

drop policy if exists documents_delete_authenticated on public.documents;
create policy documents_delete_authenticated
  on public.documents
  for delete
  to authenticated
  using (public.is_document_owner(id));

drop policy if exists document_access_select_authenticated on public.document_access;
create policy document_access_select_authenticated
  on public.document_access
  for select
  to authenticated
  using (public.is_document_owner(document_id) or user_id = auth.uid());

drop policy if exists document_access_insert_authenticated on public.document_access;
create policy document_access_insert_authenticated
  on public.document_access
  for insert
  to authenticated
  with check (public.is_document_owner(document_id));

drop policy if exists document_access_update_authenticated on public.document_access;
create policy document_access_update_authenticated
  on public.document_access
  for update
  to authenticated
  using (public.is_document_owner(document_id))
  with check (public.is_document_owner(document_id));

drop policy if exists document_access_delete_authenticated on public.document_access;
create policy document_access_delete_authenticated
  on public.document_access
  for delete
  to authenticated
  using (public.is_document_owner(document_id));

create or replace function public.documents_before_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_at := now();

  -- save_document_by_token sets this for the current transaction. Anon has no
  -- auth.uid(), and a logged-in reader with only the link is not an editor row.
  if current_setting('docs.via_token', true) = '1' then
    if new.owner_id is distinct from old.owner_id
       or new.public_token is distinct from old.public_token
       or new.public_role is distinct from old.public_role then
      raise exception 'Sdílení může měnit jen vlastník.';
    end if;
    return new;
  end if;

  if auth.uid() is distinct from old.owner_id then
    if new.owner_id is distinct from old.owner_id
       or new.public_token is distinct from old.public_token
       or new.public_role is distinct from old.public_role then
      raise exception 'Sdílení může měnit jen vlastník.';
    end if;
  end if;

  if auth.uid() is distinct from old.owner_id
     and not exists (
       select 1
       from public.document_access
       where document_id = old.id
         and user_id = auth.uid()
         and role = 'edit'
     ) then
    raise exception 'Dokument může upravit jen vlastník nebo editor.';
  end if;

  return new;
end;
$$;

drop trigger if exists documents_before_update on public.documents;
create trigger documents_before_update
  before update on public.documents
  for each row
  execute function public.documents_before_update();

create or replace function public.open_document_by_token(token uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  select jsonb_build_object(
    'id', d.id,
    'title', d.title,
    'content', d.content,
    'public_role', d.public_role,
    'updated_at', d.updated_at
  )
  into result
  from public.documents d
  where d.public_token = token;

  return result;
end;
$$;

create or replace function public.save_document_by_token(
  token uuid,
  next_content jsonb,
  next_title text,
  expected_updated_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  doc public.documents%rowtype;
  new_updated timestamptz;
begin
  select *
  into doc
  from public.documents
  where public_token = token
  for update;

  if not found or doc.public_role is distinct from 'edit' then
    raise exception 'Dokument lze přes odkaz jen číst.';
  end if;

  if next_content is null or octet_length(next_content::text) > 1000000 then
    raise exception 'Dokument je příliš velký.';
  end if;

  perform set_config('docs.via_token', '1', true);

  update public.documents
  set
    title = coalesce(next_title, title),
    content = next_content,
    updated_at = now()
  where public_token = token
    and updated_at = expected_updated_at
  returning updated_at into new_updated;

  if not found then
    return null;
  end if;

  return jsonb_build_object('updated_at', new_updated);
end;
$$;

revoke all on table public.documents from public, anon, authenticated;
revoke all on table public.document_access from public, anon, authenticated;
grant select, insert, update, delete on table public.documents to authenticated;
grant select, insert, update, delete on table public.document_access to authenticated;

revoke all on function public.open_document_by_token(uuid) from public;
revoke all on function public.save_document_by_token(uuid, jsonb, text, timestamptz) from public;
grant execute on function public.open_document_by_token(uuid) to anon, authenticated;
grant execute on function public.save_document_by_token(uuid, jsonb, text, timestamptz) to anon, authenticated;

revoke all on function public.is_document_owner(uuid) from public, anon;
revoke all on function public.can_edit_document(uuid) from public, anon;
revoke all on function public.can_read_document(uuid) from public, anon;
grant execute on function public.is_document_owner(uuid) to authenticated;
grant execute on function public.can_edit_document(uuid) to authenticated;
grant execute on function public.can_read_document(uuid) to authenticated;

revoke all on function public.documents_before_update() from public, anon;
grant execute on function public.documents_before_update() to authenticated;
