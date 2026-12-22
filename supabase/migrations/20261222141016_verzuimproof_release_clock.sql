create extension if not exists pg_cron;
select cron.schedule('vp-apply-due-releases','* * * * *',
  $job$select cms.run_due() where exists (select from cms.releases where state='pending' and scheduled_at<=now())$job$);
