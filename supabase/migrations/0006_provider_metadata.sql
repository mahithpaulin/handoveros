-- Provider connection metadata discovered during authorized API calls.
-- Applies after 0005.

alter table public.projects
  add column if not exists vercel_team_id text
    check (char_length(vercel_team_id) <= 120);
