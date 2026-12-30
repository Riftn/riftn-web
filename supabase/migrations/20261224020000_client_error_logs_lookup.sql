-- The assistant's error lookup reads one person's newest rows, or everybody's newest rows.
create index if not exists client_error_logs_person_idx on public.client_error_logs (user_address, created_at desc);
create index if not exists client_error_logs_recent_idx on public.client_error_logs (created_at desc);
