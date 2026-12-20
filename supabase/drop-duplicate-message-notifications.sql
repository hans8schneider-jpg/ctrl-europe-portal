-- Chat buňky a soukromé zprávy už posílají oznámení z aplikace
-- (Chat.js a PeoplePage.js). Původní DB triggery zůstaly zapnuté,
-- takže každá zpráva vytvořila dvě oznámení a dva push.

drop trigger if exists on_message_insert_chat_notify on public.messages;
drop trigger if exists on_direct_message_insert_notify on public.direct_messages;

drop function if exists public.notify_on_chat_message();
drop function if exists public.notify_on_direct_message();
