-- Run ONLY after deploying the Edge Function and configuring Vault.
-- Vault secrets: lumi_push_project_url (HTTPS project URL) and
-- lumi_push_cron_token (same secret as function LUMI_PUSH_CRON_TOKEN).
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('lumi-push-dispatch','* * * * *',$$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name='lumi_push_project_url') || '/functions/v1/lumi-push',
    headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name='lumi_push_cron_token')),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
$$);
-- Disable: select cron.unschedule('lumi-push-dispatch');
