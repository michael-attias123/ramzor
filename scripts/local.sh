#!/usr/bin/env bash
# Runs ramzor on this laptop: local Supabase (Docker) + the web dev server.
#   ./scripts/local.sh          start, apply migrations from scratch, serve
#   KEEP_DATA=1 ./scripts/local.sh   start without resetting the database
# Needs Docker, the Supabase CLI, Node 22 and pnpm.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

for tool in docker supabase pnpm; do
  command -v "$tool" >/dev/null || { echo "חסר: $tool (ראו README.md)" >&2; exit 1; }
done

supabase start
if [[ -z "${KEEP_DATA:-}" ]]; then
  supabase db reset
fi

# web/.env.local for the app; .env.local is gitignored.
eval "$(supabase status -o env | grep -E '^(API_URL|ANON_KEY|SERVICE_ROLE_KEY)=')"
cat >web/.env.local <<ENV
VITE_SUPABASE_URL=${API_URL}
VITE_SUPABASE_PUBLISHABLE_KEY=${ANON_KEY}
ENV
# For scripts/add-teacher.mjs only; never loaded by the web app.
cat >.env.local <<ENV
SUPABASE_URL=${API_URL}
SUPABASE_SERVICE_ROLE_KEY=${SERVICE_ROLE_KEY}
ENV
echo "נכתבו web/.env.local ו-.env.local"
echo "להוספת מורה: node scripts/add-teacher.mjs <שם-משתמש> <כיתה>"

cd web
pnpm install --frozen-lockfile
pnpm dev
