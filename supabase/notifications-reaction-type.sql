-- Typ oznámení „reaction“ (emoji reakce na zprávu).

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
        'external'::text,
        'direct'::text,
        'group'::text,
        'document'::text,
        'work_report'::text,
        'work_report_reminder'::text,
        'reaction'::text
      ]
    )
  );
