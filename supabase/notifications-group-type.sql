-- Volitelné: povolit typ "group" přímo.
-- Aplikace zatím ukládá skupinová oznámení jako type "direct"
-- s ref_id "group:<conversation_id>", takže tohle SQL není nutné.

alter table public.notifications
  drop constraint if exists notifications_type_check;

alter table public.notifications
  add constraint notifications_type_check
  check (
    type = any (
      array[
        'task'::text,
        'news'::text,
        'event'::text,
        'mention'::text,
        'chat'::text,
        'direct'::text,
        'group'::text
      ]
    )
  );
