# Which setup the scripts here work on, sourced by each of them: the production
# server, or the owner's laptop when ops/laptop.sh calls them. Sets:
#   COMPOSE   the compose command of the setup
#   WRITERS   the services that write the database; they stand still during a restore
#   BACKUPS   the folder of the backups on this machine
#   RUN, EXT  how the operator starts these scripts, for the messages: ${RUN}restore${EXT}
# The scripts run from the root of the repository.
cd "$(dirname "${BASH_SOURCE[0]}")/.."

# One setting from .env, without quotes and the line ends of Windows.
env_value() { { grep -E "^$1=" .env || true; } | tail -1 | cut -d= -f2- | tr -d '"\r'; }

if [ "${GH_SETUP:-}" = laptop ]; then
  COMPOSE=(docker compose -f docker-compose.local.yml)
  WRITERS=(app ikarus)
  BACKUPS="$(env_value DATA_DIR | tr '\\' '/')/mentes"
  RUN='ops\laptop.cmd ' EXT=
  # Git Bash must not turn the paths inside the containers into Windows ones.
  export MSYS_NO_PATHCONV=1
else
  COMPOSE=(docker compose -f docker-compose.prod.yml)
  WRITERS=(app)
  BACKUPS="$PWD/backups"
  RUN=ops/ EXT=.sh
fi

# The name of the newest backup, or nothing.
latest_backup() { local file; file="$(ls -1t "$BACKUPS"/backup-*.tar.gz 2>/dev/null | head -1)" || true; [ -z "$file" ] || basename "$file"; }
