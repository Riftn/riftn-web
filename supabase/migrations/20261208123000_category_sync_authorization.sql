DO $migration$
BEGIN
  REVOKE EXECUTE ON FUNCTION public.increment_category_count(text) FROM PUBLIC, anon, authenticated;
  GRANT EXECUTE ON FUNCTION public.increment_category_count(text) TO service_role;

  IF NOT EXISTS (SELECT FROM vault.secrets WHERE name = 'category_sync_scheduler_key') THEN
    PERFORM vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'category_sync_scheduler_key', 'Category sync scheduler');
  END IF;

  CREATE OR REPLACE FUNCTION public.category_sync_authorized(p_token text)
  RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
  AS $fn$
    SELECT EXISTS (SELECT FROM vault.decrypted_secrets
      WHERE name = 'category_sync_scheduler_key' AND decrypted_secret = p_token)
  $fn$;
  REVOKE ALL ON FUNCTION public.category_sync_authorized(text) FROM PUBLIC, anon, authenticated;
  GRANT EXECUTE ON FUNCTION public.category_sync_authorized(text) TO service_role;

  -- Preserve the existing schedule, target and enabled state.
  PERFORM cron.alter_job(jobid, command := $job$
    SELECT net.http_post(
      url := 'https://aigxuutjaqsywioxjefr.supabase.co/functions/v1/sync-category-log',
      headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization',
        'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'category_sync_scheduler_key')),
      body := '{}'::jsonb, timeout_milliseconds := 55000
    ) AS request_id;
  $job$) FROM cron.job WHERE jobname = 'sync-category-log-daily';
END
$migration$;
