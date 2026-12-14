-- Odpovědi na zprávy: parent id + snapshot citace (přežije smazání/úpravu originálu).

alter table public.messages
  add column if not exists reply_to_id integer references public.messages(id) on delete set null,
  add column if not exists reply_to_author_name text,
  add column if not exists reply_to_snippet text;

alter table public.direct_messages
  add column if not exists reply_to_id uuid references public.direct_messages(id) on delete set null,
  add column if not exists reply_to_author_name text,
  add column if not exists reply_to_snippet text;

alter table public.group_messages
  add column if not exists reply_to_id uuid references public.group_messages(id) on delete set null,
  add column if not exists reply_to_author_name text,
  add column if not exists reply_to_snippet text;
