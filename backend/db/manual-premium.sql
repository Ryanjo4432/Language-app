-- ============================================================================
--  MANUALLY MAKE A USER PREMIUM (for testing)
--  Table: users      Column: is_premium  (boolean, default false)
--
--  Run these in psql / pgAdmin / DBeaver / Supabase SQL editor / Railway "Data" tab.
--  (With the embedded dev database use `npm run premium -- <id> on` instead.)
-- ============================================================================

-- 1) Find your user. In the app: Settings -> Account -> "Account ID" (tap to copy)
select id, email, is_premium, premium_source, created_at
from users
order by created_at desc
limit 20;

-- 2) Turn premium ON for your account
update users
set is_premium = true,
    premium_source = 'manual',          -- 'manual' rows are never revoked by purchase webhooks
    premium_updated_at = now()
where id = '00000000-0000-0000-0000-000000000000';   -- <-- paste your Account ID

-- 3) Turn premium OFF again
update users
set is_premium = false,
    premium_source = null,
    premium_updated_at = now()
where id = '00000000-0000-0000-0000-000000000000';

-- Make the NEWEST user premium (handy when you only have one test device)
update users set is_premium = true, premium_source = 'manual', premium_updated_at = now()
where id = (select id from users order by created_at desc limit 1);

-- After changing it, pull-to-refresh on the Home screen (or reopen the app) so the app re-reads GET /v1/me.
