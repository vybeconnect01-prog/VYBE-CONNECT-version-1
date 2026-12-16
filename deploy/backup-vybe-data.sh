#!/usr/bin/env bash
set -euo pipefail

# Consistent backup script for VYBE CONNECT persistent SQLite + media storage (.vybe-data)
APP_DIR="${APP_DIR:-/var/www/vybe-connect}"
DATA_DIR="${DATA_DIR:-${APP_DIR}/.vybe-data}"
BACKUP_ROOT="${BACKUP_ROOT:-/var/backups/vybe-connect}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
STAMP="$(date -u +%Y%m%d_%H%M%SZ)"
STAGE_DIR="$(mktemp -d)"

cleanup() {
  rm -rf "$STAGE_DIR"
}
trap cleanup EXIT

mkdir -p "$BACKUP_ROOT"

if [ ! -d "$DATA_DIR" ]; then
  echo "Data directory not found: $DATA_DIR" >&2
  exit 1
fi

# Create a consistent online SQLite snapshot using Node 22 built-in node:sqlite VACUUM INTO
DB_FILE="${VYBE_DB_PATH:-${DATA_DIR}/vybe.sqlite}"
if [ -f "$DB_FILE" ]; then
  node -e '
    const { DatabaseSync } = require("node:sqlite");
    const src = process.argv[1];
    const dst = process.argv[2];
    const db = new DatabaseSync(src);
    const sqlDst = dst.replace(/\x27/g, "\x27\x27");
    db.exec(`VACUUM INTO \x27${sqlDst}\x27`);
    db.close();
  ' "$DB_FILE" "${STAGE_DIR}/vybe.sqlite"
fi

# Copy uploaded videos, thumbnails, encrypted private media, sounds, and server state
for sub in uploads private-uploads sounds server-state.json; do
  if [ -e "${DATA_DIR}/${sub}" ]; then
    cp -a "${DATA_DIR}/${sub}" "${STAGE_DIR}/"
  fi
done

ARCHIVE_PATH="${BACKUP_ROOT}/vybe-data-${STAMP}.tar.gz"
tar -C "$STAGE_DIR" -czf "$ARCHIVE_PATH" .
chmod 600 "$ARCHIVE_PATH"

find "$BACKUP_ROOT" -type f -name 'vybe-data-*.tar.gz' -mtime +"$RETENTION_DAYS" -delete
echo "Backup created: $ARCHIVE_PATH"
