#!/usr/bin/env bash
# A folyamatos teszt parancsai a projekt gazdájának laptopján (README, „Szerver a
# saját laptopon”); Windowson az ops\laptop.cmd hívja. A frissítés, a mentés és a
# visszaállítás ugyanaz, mint az éles szerveren (ops/update.sh, ops/backup.sh,
# ops/restore.sh, ops/restore-test.sh), csak a docker-compose.local.yml-lel.
set -euo pipefail
export GH_SETUP=laptop
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"

usage() {
  cat <<'EOF'
Használat: ops\laptop.cmd <parancs>
  secrets                a .env titkaihoz két új, véletlen érték
  update [--force]       telepítés és frissítés: mentés, letöltés, építés, indítás, állapotellenőrzés
  start | stop           indítás (a .env módosítása után is) | leállítás; az adatok megmaradnak
  status                 mi fut, és milyen állapotban
  logs [app|ikarus|db|backup]
  admin                  az első admin létrehozása
  run <szkript> [...]    egy betöltő parancs a konténerben, pl. run invented-staff load --file /adat/szemelyzet.xlsx
                         (a /adat a DATA_DIR „betoltes” mappája)
  backup                 mentés most
  restore [mentés]       a mentések listája | visszaállítás
  restore-test [mentés]  próba-visszaállítás egy ideiglenes adatbázisba
EOF
}

command="${1:-}"
[ $# -gt 0 ] && shift

if [ "$command" = secrets ]; then
  echo "AUTH_SECRET=$(openssl rand -hex 32)"
  echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)"
  exit 0
fi
case "$command" in
  update | start | stop | status | logs | admin | run | backup | restore | restore-test) ;;
  *) usage; exit 1 ;;
esac
if [ ! -f .env ] || [ -z "$(env_value DATA_DIR)" ]; then
  echo "Előbb másold az .env.laptop.example fájlt .env néven, és töltsd ki (a DATA_DIR hiányzik)." >&2
  exit 1
fi

# Without this a stopped Docker would look like a system with nothing to back up.
if ! docker info >/dev/null 2>&1; then
  echo "A Docker nem fut. Indítsd el a Docker Desktopot, várd meg, amíg elindul, és próbáld újra." >&2
  exit 1
fi

case "$command" in
  update) exec bash ops/update.sh "$@" ;;
  start) "${COMPOSE[@]}" up -d ;;
  stop) "${COMPOSE[@]}" stop ;;
  status) "${COMPOSE[@]}" ps ;;
  logs) "${COMPOSE[@]}" logs --tail 100 "$@" ;;
  admin) "${COMPOSE[@]}" exec app npx tsx scripts/create-admin.ts ;;
  run)
    script="$(basename "${1:-}" .ts)"
    if [ -z "$script" ] || [ ! -f "scripts/$script.ts" ]; then
      echo "Melyik szkript? Pl. run invented-staff load --file /adat/szemelyzet.xlsx" >&2
      exit 1
    fi
    shift
    "${COMPOSE[@]}" exec -T app npx tsx "scripts/$script.ts" "$@" < /dev/null
    ;;
  backup) exec bash ops/backup.sh "$@" ;;
  restore) exec bash ops/restore.sh "$@" ;;
  restore-test) exec bash ops/restore-test.sh "$@" ;;
esac
