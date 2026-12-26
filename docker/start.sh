#!/bin/sh
set -e

# The settings of the mode first (docs/spec/uzemeltetes.md, "Telepítés"; an
# unknown APP_ENV is refused), then the migrations; either failing stops the start.
npx tsx scripts/check-config.ts
npx prisma migrate deploy

case "$APP_ENV" in
  # No demo data, ever.
  production | local-test) ;;
  # Loads the demo data on the first start only.
  *) npx tsx prisma/seed.ts --if-empty ;;
esac
exec npm start
