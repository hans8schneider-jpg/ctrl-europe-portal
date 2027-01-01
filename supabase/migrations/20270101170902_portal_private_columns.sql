-- Apply after the frontend uses my_portal_profile and explicit projections.
begin;
revoke select on public.profiles from authenticated;
grant select (id,name,role,layer,bucket,secondary_bucket,can_see_all_buckets,
              status,created_at,last_seen) on public.profiles to authenticated;

-- Exclude access tokens, IPs, signature images, contacts and private file paths.
revoke select on public.document_signatures from authenticated;
grant select (id,template_id,template_version,profile_id,status,agreed_at,signed_at,
              pdf_sha256,external_name) on public.document_signatures to authenticated;

-- The updated chat omits the server-controlled pinned column on insert.
revoke insert on public.messages from authenticated;
grant insert (text,attachments,author_id,author_name,author_initials,bucket,
              reply_to_id,reply_to_author_name,reply_to_snippet) on public.messages to authenticated;
notify pgrst, 'reload schema';
commit;
