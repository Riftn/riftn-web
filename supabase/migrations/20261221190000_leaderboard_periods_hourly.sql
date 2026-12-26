-- Day / week / month / year boards for tips, followers, likes and
-- subscribers were rebuilt once a day (04:00 UTC), so "Today" could be a day
-- old. Rebuild them every hour.
--
-- Holdings is left out on purpose: its period boards read balances from the
-- chain, which costs RPC calls per wallet, so it stays on the daily jobs in
-- 20260916120100_leaderboard_cron.sql. The other boards only read the API and
-- the saved daily snapshots, so an hourly run costs one function call and
-- six API reads.
--
-- Same bearer and safety notes as 20260916120100_leaderboard_cron.sql.

DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'refresh-leaderboard-periods-hourly') THEN
    PERFORM cron.unschedule('refresh-leaderboard-periods-hourly');
  END IF;
  PERFORM cron.schedule(
    'refresh-leaderboard-periods-hourly',
    '10 * * * *',
    $job$
      SELECT net.http_post(
        url := 'https://aigxuutjaqsywioxjefr.supabase.co/functions/v1/refresh-leaderboard-cache',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFpZ3h1dXRqYXFzeXdpb3hqZWZyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njc2MzY0MzIsImV4cCI6MjA4MzIxMjQzMn0.hjMx0kShuJlaZ26UoG7RFGu3OC_aLR0C1Sf1qdk3x0I'
        ),
        body := '{"mode":"full","sorts":["sentTips","receivedTips","followers","likes","subscribers"]}'::jsonb,
        timeout_milliseconds := 300000
      );
    $job$
  );
END $do$;
