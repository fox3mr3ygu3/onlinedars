#!/usr/bin/env bash
# Nightly backup of uploaded files (images, lesson files, lesson videos, certificate PDFs) kept in
# the `uploads` Docker volume (STORAGE_DRIVER=local). Pairs with pg_dump.sh: restore both from the
# same night. deploy (ssh-deploy) copies this script to /opt/onlinedars/scripts/.
#
# - Packs the volume into a compressed tar (read-only mount, the app keeps running).
# - Leaves out `renditions/` (360p-1080p copies of lesson videos): they are large, and the worker
#   makes them again when someone opens the video after a restore.
# - Keeps the last $BACKUP_KEEP_DAYS days locally.
# - Optionally copies it off-server with rclone ($BACKUP_REMOTE, e.g. "b2:onlinedars-backups").
#
# Cron (03:30 every night, after the database dump):
#   30 3 * * * cd /opt/onlinedars && bash ./scripts/files_backup.sh >> /var/log/onlinedars-backup.log 2>&1
#
# Restore (stop api + worker first):
#   docker run --rm -v onlinedars_uploads:/data -v /var/backups/onlinedars:/in:ro alpine \
#     sh -c 'cd /data && tar xzf /in/<file>.tar.gz'
set -euo pipefail

VOLUME="${UPLOADS_VOLUME:-onlinedars_uploads}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/onlinedars}"
BACKUP_KEEP_DAYS="${BACKUP_KEEP_DAYS:-7}"
BACKUP_REMOTE="${BACKUP_REMOTE:-}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
NAME="onlinedars-files-${STAMP}.tar.gz"

mkdir -p "$BACKUP_DIR"
umask 077

log() { echo "[$(date -u +%FT%TZ)] $*"; }

docker volume inspect "$VOLUME" >/dev/null 2>&1 || {
  log "Volume $VOLUME not found (is STORAGE_DRIVER=s3? then back up the bucket instead)"
  exit 1
}

log "Starting files backup -> ${BACKUP_DIR}/${NAME}"
docker run --rm -v "${VOLUME}:/data:ro" -v "${BACKUP_DIR}:/out" alpine:3 \
  sh -c "tar czf /out/${NAME}.partial --exclude=./renditions -C /data . && mv /out/${NAME}.partial /out/${NAME}"

# Sanity check: the archive must be readable.
tar tzf "${BACKUP_DIR}/${NAME}" >/dev/null
log "Backup OK ($(du -h "${BACKUP_DIR}/${NAME}" | cut -f1))"

if [[ -n "$BACKUP_REMOTE" ]]; then
  log "Copying off-server to ${BACKUP_REMOTE}"
  rclone copy "${BACKUP_DIR}/${NAME}" "$BACKUP_REMOTE" --immutable
fi

log "Removing local file backups older than ${BACKUP_KEEP_DAYS} days"
find "$BACKUP_DIR" -name 'onlinedars-files-*.tar.gz' -type f -mtime +"$BACKUP_KEEP_DAYS" -delete

log "Done"
