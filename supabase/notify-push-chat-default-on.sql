-- Chat message push notifications default to on for new profiles,
-- and every current profile gets them enabled.
alter table public.profiles
  alter column notify_push_chat set default true;

update public.profiles
set notify_push_chat = true
where notify_push_chat is distinct from true;
