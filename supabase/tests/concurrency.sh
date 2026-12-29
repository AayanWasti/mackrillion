#!/usr/bin/env bash
# Sends many requests at the same moment and checks that nothing is scored twice.
# Local databases only: it adds a game and players for the year 2000, then removes them.
#   bash supabase/tests/concurrency.sh
set -euo pipefail
DB="${DATABASE_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
case "$DB" in *@127.0.0.1[:/]*|*@localhost[:/]*) ;; *) echo "Refusing to run: DATABASE_URL is not local."; exit 1 ;; esac
OUT=$(mktemp -d)
sql() { psql "$DB" -qAtX -v ON_ERROR_STOP=1 "$@"; }
player() { printf '00000000-0000-4000-9000-%012d' "$1"; }
api() { sql <<SQL
set request.jwt.claims = '{"sub":"$(player "$1")"}';
set role authenticated;
select public.$2;
SQL
}
cleanup() {
  sql -c "delete from auth.users where id::text like '00000000-0000-4000-9000-%'" \
      -c "create or replace function private.clock() returns timestamptz language sql stable set search_path = '' as 'select now()'" \
      -c "with g as (delete from public.daily_games where game_date = '2000-01-03' returning id) select 1 from g" \
      -c "delete from public.questions where category = 'concurrency test'"
  rm -rf "$OUT"
}
trap cleanup EXIT
many() { # many <count> <name> <player or 'each'> <call>
  for i in $(seq 1 "$1"); do
    local who=$3; [ "$who" = each ] && who=$i
    api "$who" "${4//%i/$i}" > "$OUT/$2.$i" 2>&1 &
  done
  wait
}
check() { # check <name> <pattern> <expected count>
  local got; got=$(cat "$OUT/$1".* | grep -c "$2" || true)
  if [ "$got" = "$3" ]; then echo "ok - $1: $3 x $2"; else echo "FAILED - $1: expected $3 x $2, got $got"; exit 1; fi
}

# A fixed clock keeps the test day apart from real games.
sql -c "create or replace function private.clock() returns timestamptz language sql stable set search_path = '' as \$\$ select '2000-01-03 12:00 America/Toronto'::timestamptz \$\$" \
    -c "insert into auth.users (id) select ('00000000-0000-4000-9000-' || lpad(n::text, 12, '0'))::uuid from generate_series(1, 20) n" \
    -c "select private.add_daily_game('2000-01-03', (select jsonb_agg(jsonb_build_object('prompt', 'Q' || n, 'category', 'concurrency test',
        'answers', '[{\"answer\":\"Right\",\"tier\":\"common\"},{\"answer\":\"Also\",\"tier\":\"rare\"}]'::jsonb)) from generate_series(1, 7) n), true)" > /dev/null

many 20 username each "create_profile('Same_Name', null)"
check username '"error": null' 1
check username USERNAME_TAKEN 19

winner=$(sql -c "select right(id::text, 12)::int from public.profiles where username = 'Same_Name'")
many 20 start "$winner" "start_daily_dive()"
check start '"error": null' 20
[ "$(sql -c "select count(*) from public.dive_attempts where player_id = '$(player "$winner")'")" = 1 ] && echo "ok - one dive created"

dive=$(sql -c "select id from public.dive_attempts where player_id = '$(player "$winner")'")
many 20 answer "$winner" "submit_answer('$dive', 0, 'right')"
check answer '"correct": true' 1
check answer INVALID_QUESTION_INDEX 19
[ "$(sql -c "select total_depth from public.dive_attempts where id = '$dive'")" = 100 ] && echo "ok - scored once"

many 20 next "$winner" "start_next_question('$dive', 1)"
check next '"error": null' 20
[ "$(cat "$OUT"/next.* | grep -o '"deadline": "[^"]*"' | sort -u | wc -l)" = 1 ] && echo "ok - the clock started once"

many 40 guess "$winner" "submit_answer('$dive', 1, 'wrong %i')"
check guess '"correct": false' 30
check guess RATE_LIMITED 10
echo "All concurrency checks passed."
