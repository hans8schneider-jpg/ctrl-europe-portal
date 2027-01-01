-- Keep the audit trail append-only even for the service role.
revoke update, delete, truncate on public.admin_audit_log from service_role;
grant select, insert on public.admin_audit_log to service_role;

alter publication supabase_realtime add table public.admin_audit_log;
