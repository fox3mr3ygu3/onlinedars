#!/usr/bin/env bash
# Deploy one image tag of the OnlineDars stack on this server.
# Runs from /opt/onlinedars (copied there by .github/actions/ssh-deploy), or by hand:
#   cd /opt/onlinedars && ./scripts/deploy.sh <image-tag>
#
# Steps: free disk if low -> pull -> optional pre-deploy DB backup -> prisma migrate deploy -> up -d ->
# wait for health. If the new version is not healthy in time, the previous tag is started again
# (without migrating: migrations are backward-compatible, so old code runs on the new schema).
#
# Env:
#   IMAGE_PREFIX            ghcr.io/<owner>/onlinedars (default below)
#   BACKUP_BEFORE_DEPLOY    true|false (default false; production passes true)
#   SKIP_MIGRATE            true|false (default false; rollback.sh passes true)
#   ALLOW_LOCAL_IMAGES      true|false: carry on if pull fails but images exist locally
#   HEALTH_TIMEOUT          seconds to wait for healthy containers (default 90)
#   MIN_FREE_GB             clean up old images before pulling only below this (default 8)
#
# Also: deploy.sh --cleanup <tag>... removes this app's images of all other tags (run in the
# background after a healthy deploy; deleting images is slow on the server's disk).
set -Eeuo pipefail

CLEANUP_ONLY=false
if [[ "${1:-}" == "--cleanup" ]]; then
  CLEANUP_ONLY=true
  shift
fi
TAG="${1:-}"
if [[ -z "$TAG" ]]; then
  echo "usage: $0 <image-tag>" >&2
  exit 2
fi

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$DIR"

export IMAGE_TAG="$TAG"
export IMAGE_PREFIX="${IMAGE_PREFIX:-ghcr.io/fox3mr3ygu3/onlinedars}"
BACKUP_BEFORE_DEPLOY="${BACKUP_BEFORE_DEPLOY:-false}"
SKIP_MIGRATE="${SKIP_MIGRATE:-false}"
ALLOW_LOCAL_IMAGES="${ALLOW_LOCAL_IMAGES:-false}"
HEALTH_TIMEOUT="${HEALTH_TIMEOUT:-90}"
MIN_FREE_GB="${MIN_FREE_GB:-8}"
STATE_FILE="$DIR/.deployed_tag"
HISTORY_FILE="$DIR/.deploy_history"

log() { printf '[deploy %s] %s\n' "$(date -u +%H:%M:%S)" "$*"; }

compose() {
  docker compose -f "$DIR/docker-compose.prod.yml" --env-file "$DIR/.env" "$@"
}

disk_free() {
  df -h --output=avail,target / /var/lib/docker 2>/dev/null | tail -n +2 | sort -u | tr -s ' ' |
    sed 's/^ //' | paste -sd ';' - || true
}

# Remove this stack's web/api/worker images of every tag except the ones given (the running tag,
# kept for rollback, and the one being deployed). Older releases filled the server's disk: each
# keeps ~1-2 GB of images, and a pull with no space left fails. An older tag can still be
# deployed again: rollback.sh pulls it from the registry.
remove_old_images() {
  local keep=" $* " ref tag
  docker image ls --format '{{.Repository}}:{{.Tag}}' |
    { grep -E "^${IMAGE_PREFIX}-(web|api|worker):" || true; } |
    while read -r ref; do
      tag="${ref##*:}"
      [[ "$keep" == *" $tag "* ]] && continue
      docker image rm "$ref" >/dev/null 2>&1 && log "removed old image $ref" || true
    done || true # best effort: a failed cleanup must not stop the deploy
  # Layers no tag uses any more (the bulk of the space).
  docker image prune -f >/dev/null || true
}

free_gb() { df -P -BG / 2>/dev/null | awk 'NR==2 { sub("G", "", $4); print $4 + 0 }'; }

if [[ "$CLEANUP_ONLY" == "true" ]]; then
  log "cleanup: keeping $*; free disk: $(disk_free)"
  remove_old_images "$@"
  log "cleanup done; free disk: $(disk_free)"
  exit 0
fi

[[ -f "$DIR/.env" ]] || { echo "missing $DIR/.env" >&2; exit 1; }

# Log folders bind-mounted into web/api/worker (docker-compose.prod.yml). The containers write as
# uid 1000 ("node"), which may not be the deploy user, so the folders are world-writable. Without
# this Docker would create them as root and the apps could not write their log files.
for service in web api worker; do
  mkdir -p "$DIR/logs/$service"
  chmod 0777 "$DIR/logs/$service" 2>/dev/null || true
done

PREV_TAG="$(cat "$STATE_FILE" 2>/dev/null || true)"
log "deploying $IMAGE_PREFIX-*:$TAG (previous: ${PREV_TAG:-none})"

# 0. Free disk space before pulling, only when it is low: deleting images takes minutes each on
# this server, and the deploy job has a time limit. Normally the cleanup runs after the deploy.
log "free disk: $(disk_free)"
if (( $(free_gb || echo 0) < MIN_FREE_GB )); then
  log "less than ${MIN_FREE_GB} GB free: removing old images first"
  remove_old_images "$PREV_TAG" "$TAG"
  log "free disk after cleanup: $(disk_free)"
fi

# 1. Pull
if ! compose --profile tools pull web api worker migrate; then
  if [[ "$ALLOW_LOCAL_IMAGES" == "true" ]]; then
    log "pull failed, using local images"
  else
    log "pull failed"
    exit 1
  fi
fi

# 2. Backup (before touching the schema)
if [[ "$BACKUP_BEFORE_DEPLOY" == "true" ]]; then
  if [[ -z "$PREV_TAG" ]]; then
    # First deploy on this server: the database is created right now, so there is nothing to back up.
    log "first deploy: no database to back up yet"
  else
    log "pre-deploy database backup"
    # --wait: pg_dump needs postgres to accept connections, not just a started container.
    compose up -d --wait postgres
    "$DIR/scripts/backup-db.sh" "predeploy-${TAG}"
  fi
fi

# 3. Migrate
if [[ "$SKIP_MIGRATE" != "true" ]]; then
  log "prisma migrate deploy"
  compose --profile tools run --rm migrate
fi

# 4. Start
log "starting containers"
compose up -d --remove-orphans

# 5. Health
container_health() {
  local id
  id="$(compose ps -q "$1")"
  [[ -n "$id" ]] || { echo "missing"; return; }
  docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$id"
}

wait_healthy() {
  local deadline=$((SECONDS + HEALTH_TIMEOUT))
  while (( SECONDS < deadline )); do
    local api web worker
    api="$(container_health api)"
    web="$(container_health web)"
    worker="$(container_health worker)"
    if [[ "$api" == "healthy" && "$web" == "healthy" && "$worker" == "running" ]]; then
      return 0
    fi
    log "waiting: api=$api web=$web worker=$worker"
    sleep 5
  done
  return 1
}

if wait_healthy; then
  echo "$TAG" > "$STATE_FILE"
  printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$TAG" >> "$HISTORY_FILE"
  log "healthy: $TAG is live"
  # Keep only this release and the one before it (for rollback). In the background, detached
  # from this SSH session, so the deploy finishes now; output goes to logs/cleanup.log.
  setsid nohup "$DIR/scripts/deploy.sh" --cleanup "$PREV_TAG" "$TAG" \
    >>"$DIR/logs/cleanup.log" 2>&1 </dev/null &
  log "old images are removed in the background (logs/cleanup.log)"
  exit 0
fi

log "NOT healthy after ${HEALTH_TIMEOUT}s"
compose logs --tail=80 api web worker || true

if [[ -n "$PREV_TAG" && "$PREV_TAG" != "$TAG" ]]; then
  log "rolling back to $PREV_TAG"
  export IMAGE_TAG="$PREV_TAG"
  compose up -d --remove-orphans
  if wait_healthy; then
    log "rolled back to $PREV_TAG"
  else
    log "rollback to $PREV_TAG is not healthy either - manual action needed"
  fi
fi
exit 1
