-- Leaderboard schema: players, solves, leaderboard view.
--
-- Project settings this migration assumes:
--   * "Grant API access to new tables automatically" is OFF, so nothing is granted to
--     anon / authenticated / service_role by default. Every privilege below is explicit.
--   * "Enable RLS on new tables automatically" is ON, but RLS is still enabled explicitly
--     here so the migration is correct on any project (and on a local `supabase start`).
--
-- Security model:
--   * Display names are public. Emails are never exposed: nothing readable by anon or
--     authenticated references auth.users (players.id is only a foreign key to it).
--   * Solves are written ONLY by the `submit-proof` Edge Function, using the service role,
--     after it has verified the zero-knowledge proof. Browsers get read-only access.
--   * The proof column is not readable by browsers (column-level grants).

-------------------------------------------------------------------------------
-- players
-------------------------------------------------------------------------------

create table if not exists public.players (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text not null unique,
  created_at   timestamptz not null default now(),

  -- 3-24 characters, no leading/trailing whitespace (so "bob" and "bob " cannot both
  -- exist), and only letters, digits, space, underscore and hyphen.
  constraint players_display_name_check check (
    display_name = btrim(display_name)
    and char_length(display_name) between 3 and 24
    and display_name ~ '^[A-Za-z0-9 _-]+$'
  )
);

alter table public.players enable row level security;

-- Start from a clean slate so re-running the migration (or a project where default grants
-- were on) cannot leave broader privileges behind. Table-level REVOKE also removes
-- column-level privileges of the same kind.
revoke all on table public.players from anon, authenticated;

-- Everyone may read players: the table only holds id, display_name and created_at.
grant select on table public.players to anon, authenticated;

-- A signed-in user may create their own player row and rename themselves. Column-level
-- grants: created_at always comes from the default, and id can never be changed.
grant insert (id, display_name) on table public.players to authenticated;
grant update (display_name)     on table public.players to authenticated;

-- The service role bypasses RLS but still needs table privileges (e.g. for the
-- submit-proof function to look up a player).
grant select, insert, update, delete on table public.players to service_role;

drop policy if exists "players are readable by everyone" on public.players;
create policy "players are readable by everyone"
  on public.players
  for select
  to anon, authenticated
  using (true);

-- (select auth.uid()) instead of auth.uid(): evaluated once per statement rather than once
-- per row (Supabase RLS performance recommendation).
drop policy if exists "users can create their own player" on public.players;
create policy "users can create their own player"
  on public.players
  for insert
  to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "users can update their own player" on public.players;
create policy "users can update their own player"
  on public.players
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- No delete policy/grant for clients: a player row disappears only when the auth user is
-- deleted (on delete cascade), which also cascades to their solves.

-------------------------------------------------------------------------------
-- solves
-------------------------------------------------------------------------------

create table if not exists public.solves (
  id         bigint generated always as identity primary key,
  player_id  uuid not null references public.players (id) on delete cascade,
  puzzle_id  text not null,
  proof      jsonb not null,
  created_at timestamptz not null default now(),

  constraint solves_puzzle_id_length check (char_length(puzzle_id) between 1 and 16),

  -- One solve per player per puzzle.
  constraint solves_player_puzzle_key unique (player_id, puzzle_id)
);

-- No separate index on player_id: it is the leading column of the
-- solves_player_puzzle_key unique index, which already serves lookups, joins and the
-- foreign-key cascade on player_id.

alter table public.solves enable row level security;

revoke all on table public.solves from anon, authenticated;

-- Read access for browsers is column-level and excludes `proof`:
--   * The proof is only meaningful to the server-side verifier, and the leaderboard does
--     not need it.
--   * Keeping it unreadable avoids leaking anything a proof might reveal about a player's
--     solution and keeps payloads small.
-- Consequence: clients must name columns (select=player_id,puzzle_id,created_at);
-- `select *` on solves is denied for anon/authenticated.
grant select (player_id, puzzle_id, created_at) on table public.solves to anon, authenticated;

-- Deliberately NO insert/update/delete grants or policies for anon/authenticated.
-- A solve is a claim "this player solved this puzzle", and it is only trustworthy if the
-- zero-knowledge proof was verified first. That happens in the submit-proof Edge Function,
-- which writes with the service role. If browsers could write here, anyone could add
-- solves (or delete/alter others') without a valid proof. With no grant, such writes fail
-- with "permission denied" before RLS is even consulted.

-- The service role (Edge Function) bypasses RLS but still needs table privileges.
grant select, insert, update, delete on table public.solves to service_role;
-- Identity sequence (name derived from table + column). Granted so inserts work regardless
-- of how sequence privileges are checked for identity columns.
grant usage, select on sequence public.solves_id_seq to service_role;

drop policy if exists "solves are readable by everyone" on public.solves;
create policy "solves are readable by everyone"
  on public.solves
  for select
  to anon, authenticated
  using (true);

-------------------------------------------------------------------------------
-- leaderboard view
-------------------------------------------------------------------------------

-- security_invoker = true: the view runs with the privileges of the caller, so the RLS
-- policies and column grants above apply to it. A default (security definer-style) view
-- would run as its owner (postgres), bypassing RLS and column grants, and could silently
-- expose anything it references if it were later edited. The view only touches columns
-- that anon/authenticated may already read: players.id, players.display_name,
-- solves.player_id, solves.created_at.
create or replace view public.leaderboard
  with (security_invoker = true)
as
select
  p.display_name,
  count(*)::integer  as solved,
  max(s.created_at)  as last_solved_at
from public.solves s
join public.players p on p.id = s.player_id
group by p.id, p.display_name
-- Most solves first; on a tie, whoever reached that count earlier ranks higher.
-- display_name is a final deterministic tie-break.
order by solved desc, last_solved_at asc, p.display_name asc;

revoke all on table public.leaderboard from anon, authenticated;
grant select on table public.leaderboard to anon, authenticated;
grant select on table public.leaderboard to service_role;
