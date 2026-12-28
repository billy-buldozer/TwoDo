#!/usr/bin/env bash
# Daily automated PostgreSQL backup script for TwoDo on Oracle Cloud VM
# Add to crontab: 0 3 * * * /home/ubuntu/TwoDo/scripts/backup-db.sh

set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-$HOME/twodo-backups}"
COMPOSE_DIR="${COMPOSE_DIR:-$HOME/TwoDo}"
KEEP_DAYS="${KEEP_DAYS:-14}"

mkdir -p "$BACKUP_DIR"
STAMP="$(date +%Y-%m-%d_%H-%M-%S)"
OUT_FILE="$BACKUP_DIR/twodo_${STAMP}.sql.gz"

cd "$COMPOSE_DIR"
docker compose exec -T db pg_dump -U "${POSTGRES_USER:-twodo}" "${POSTGRES_DB:-twodo}" | gzip > "$OUT_FILE"

# Prune backups older than KEEP_DAYS
find "$BACKUP_DIR" -type f -name "twodo_*.sql.gz" -mtime +"$KEEP_DAYS" -delete

echo "Backup saved: $OUT_FILE"
