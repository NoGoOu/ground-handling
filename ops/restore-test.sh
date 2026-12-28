#!/usr/bin/env bash
# Próba-visszaállítás (docs/spec/uzemeltetes.md, "Mentés és visszaállítás"): egy
# mentést egy ideiglenes, üres adatbázisba tölt, és kiírja, mi van benne, így
# kiderül, hogy a mentés használható-e. Az éles rendszerhez nem nyúl; a végén
# minden törlődik.
#   ops/restore-test.sh                                  # a legújabb mentés
#   ops/restore-test.sh backup-20261002-033000.tar.gz
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"

NAME="${1:-}"
if [ -z "$NAME" ]; then
  NAME="$(latest_backup)"
  [ -n "$NAME" ] || { echo "Nincs mentés itt: $BACKUPS" >&2; exit 1; }
fi
NAME="$(basename "$NAME")"
[ -f "$BACKUPS/$NAME" ] || { echo "Nincs ilyen mentés: $BACKUPS/$NAME" >&2; exit 1; }

CONTAINER="gh-restore-test-$$"
# -v: its volume too, or a copy of the database would stay behind after every run.
cleanup() { docker rm -fv "$CONTAINER" >/dev/null 2>&1 || true; }
trap cleanup EXIT

echo "== Próba-visszaállítás: $NAME, egy ideiglenes, üres adatbázisba"
docker run -d --name "$CONTAINER" \
  -e POSTGRES_USER=ground_handling -e POSTGRES_PASSWORD=restore-test -e POSTGRES_DB=ground_handling \
  -v "$BACKUPS:/backups:ro" postgres:17-alpine >/dev/null

# The image starts a temporary server first; wait for the real one.
for _ in $(seq 1 60); do
  if docker logs "$CONTAINER" 2>&1 | grep -q "PostgreSQL init process complete" &&
     docker exec "$CONTAINER" pg_isready -U ground_handling -d ground_handling >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

docker exec -e NAME="$NAME" "$CONTAINER" sh -eu -c '
  WORK="$(mktemp -d)"
  tar -C "$WORK" -xzf "/backups/$NAME"
  echo "A mentés adatai:"; sed "s/^/  /" "$WORK/manifest.txt"
  pg_restore -U ground_handling -d ground_handling --no-owner --exit-on-error "$WORK/database.dump"
  q() { psql -U ground_handling -d ground_handling -tAc "$1"; }
  echo "Az adatbázisban:"
  echo "  táblák: $(q "SELECT count(*) FROM information_schema.tables WHERE table_schema = '"'"'public'"'"'")"
  echo "  utolsó migráció: $(q "SELECT migration_name FROM _prisma_migrations ORDER BY migration_name DESC LIMIT 1")"
  echo "  felhasználók: $(q "SELECT count(*) FROM \"User\"") (aktív admin: $(q "SELECT count(*) FROM \"User\" u JOIN \"UserRole\" ur ON ur.\"userId\" = u.id JOIN \"Role\" r ON r.id = ur.\"roleId\" WHERE u.active AND r.\"builtIn\""))"
  echo "  járatok: $(q "SELECT count(*) FROM \"Flight\""), taskok: $(q "SELECT count(*) FROM \"Task\""), műszakok: $(q "SELECT count(*) FROM \"Shift\"")"
  echo "  képzési rekordok: $(q "SELECT count(*) FROM \"TrainingRecord\""), eszközök: $(q "SELECT count(*) FROM \"Equipment\""), hibajegyek: $(q "SELECT count(*) FROM \"Fault\"")"
  if [ -f "$WORK/files.txt" ]; then
    # Every file the backup lists must be in the shared store.
    TOTAL=0; MISSING=0
    while IFS= read -r NAME; do
      TOTAL=$((TOTAL + 1))
      [ -f "/backups/files/$NAME" ] || { echo "  HIÁNYZIK a tárból: $NAME"; MISSING=$((MISSING + 1)); }
    done < "$WORK/files.txt"
    echo "Feltöltött fájlok a mentésben: $TOTAL, ebből hiányzik a tárból: $MISSING"
    [ "$MISSING" -eq 0 ] || exit 1
  else
    echo "Feltöltött fájlok a mentésben (régi formátum): $(tar -tf "$WORK/uploads.tar" | grep -vc "/$" || true)"
  fi
'
echo "== A próba sikerült: a mentés visszaállítható. Az ideiglenes adatbázis törlődik."
