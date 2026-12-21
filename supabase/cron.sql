-- Həftədə 1 dəfə (bazar günü saat 20:00 UTC) bütün tələbələr üçün 15%+ qayıb xəbərdarlığı
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'notify-weekly-risk-check',
  '0 20 * * 0',
  $$
  select net.http_post(
    url := 'https://zqlotwnwffzfkmqakjwz.supabase.co/functions/v1/notify',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-secret', 'CRON_SECRET_BURAYA_YAZIN'
    ),
    body := '{"cron": true}'::jsonb
  );
  $$
);
