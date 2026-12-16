#!/usr/bin/env bash
# Deploy one environment on the server (T11a). Run by the deploy workflow over
# SSH as the deploy user, after it has copied this folder to the server and
# logged in to GHCR.
#
# Usage:   deploy.sh staging|production <image-tag>
# Env:     APP_IMAGE   image without tag, e.g. ghcr.io/<owner>/movie-picker
#          DEPLOY_DIR  folder with docker-compose.yml, the env files and the
#                      tag files (default /srv/movie-picker)
#
# <env>.tag holds the last tag that passed the health check. Compose needs both
# tags on every command, so the other environment's tag is read from its file.
#
# Exit codes: 0 deployed
#             1 app health check failed (production rolled back)
#             2 wrong usage or setup
#             3 Caddy could not start or reload (apps not touched)

set -euo pipefail

usage() {
  echo "usage: APP_IMAGE=<image> deploy.sh staging|production <image-tag>" >&2
  exit 2
}

# Docker's own rule for tags.
valid_tag() {
  [[ "$1" =~ ^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$ ]]
}

env_name=${1:-}
tag=${2:-}

case "$env_name" in
  production) other=staging port=80 ;;
  staging) other=production port=8080 ;;
  *) usage ;;
esac
valid_tag "$tag" || usage
[[ -n "${APP_IMAGE:-}" ]] || usage

dir=${DEPLOY_DIR:-/srv/movie-picker}
service="app-$env_name"
tag_file="$dir/$env_name.tag"

# One deploy at a time: staging and production share Caddy and the tag files.
exec 9>"$dir/.deploy.lock"
flock 9

# read_tag <file>: the tag in the file, or nothing if there is none.
read_tag() {
  local value=""
  if [[ -f "$1" ]]; then value=$(<"$1"); fi
  if [[ -n "$value" ]] && ! valid_tag "$value"; then
    echo "Invalid tag in $1" >&2
    exit 2
  fi
  printf '%s' "$value"
}

# write_tag <file> <tag>: atomic, so a reader never sees half a file.
write_tag() {
  printf '%s\n' "$2" >"$1.tmp"
  mv "$1.tmp" "$1"
}

previous=$(read_tag "$tag_file")
# Before the other environment's first deploy there is no tag yet. Any valid
# tag satisfies Compose; that service is never started from here.
other_tag=$(read_tag "$dir/$other.tag")
other_tag=${other_tag:-$tag}

# compose <this env's tag> <args...>
compose() {
  local this_tag=$1
  shift
  local production_tag=$this_tag staging_tag=$other_tag
  if [[ "$env_name" == staging ]]; then
    production_tag=$other_tag staging_tag=$this_tag
  fi
  APP_IMAGE="$APP_IMAGE" PRODUCTION_TAG="$production_tag" STAGING_TAG="$staging_tag" \
    ENV_DIR="$dir" docker compose -f "$dir/docker-compose.yml" "$@"
}

# Start Caddy if needed and reload it, in case the Caddyfile changed. Its admin
# API takes a moment after a start, so the reload is retried.
start_caddy() {
  compose "$tag" up -d --no-deps caddy || return 1
  local out
  for _ in $(seq 10); do
    if out=$(compose "$tag" exec -T caddy caddy reload --config /etc/caddy/Caddyfile 2>&1); then
      return 0
    fi
    sleep 1
  done
  echo "$out" >&2
  return 1
}

# The version the image reports in /api/health (the GIT_SHA it was built from).
image_version() {
  docker image inspect --format '{{range .Config.Env}}{{println .}}{{end}}' "$APP_IMAGE:$1" |
    sed -n 's/^APP_VERSION=//p'
}

# Healthy = Caddy answers on this environment's port with status ok and the
# version of the image just started, so an old container can't pass.
# Gives up after 60 seconds.
wait_healthy() {
  local version=$1 body deadline=$((SECONDS + 60))
  while ((SECONDS < deadline)); do
    sleep 2
    body=$(curl -fsS --max-time 3 "http://127.0.0.1:$port/api/health" 2>/dev/null) || continue
    if [[ "$body" == *'"status":"ok"'* && "$body" == *"\"version\":\"$version\""* ]]; then
      return 0
    fi
  done
  return 1
}

# deploy_tag <tag>: start the tag and wait for it to be healthy.
# Called inside `if`, where set -e is off, so every step returns explicitly.
deploy_tag() {
  echo "Starting $service with $APP_IMAGE:$1"
  # --pull missing: pulls new tags; tags are commit SHAs, so never re-pulled.
  compose "$1" up -d --pull missing --no-deps "$service" || return 1
  local version
  version=$(image_version "$1") || return 1
  wait_healthy "$version"
}

# Keep the images the tag files point to, and this environment's previous tag
# for a rollback; remove the other tags of this image so the disk doesn't fill.
prune_images() {
  local keep=" $tag $other_tag $previous " t
  for t in $(docker image ls --format '{{.Tag}}' "$APP_IMAGE"); do
    if [[ "$t" != "<none>" && "$keep" != *" $t "* ]]; then
      docker image rm "$APP_IMAGE:$t" >/dev/null || true
    fi
  done
  docker image prune -f >/dev/null || true
}

if ! start_caddy; then
  echo "Caddy could not start or reload. The apps were not changed." >&2
  exit 3
fi

if deploy_tag "$tag"; then
  write_tag "$tag_file" "$tag"
  echo "$env_name is healthy on $tag"
  prune_images
  exit 0
fi

echo "Health check failed for $env_name on $tag. Last log lines:" >&2
compose "$tag" logs --tail 30 --no-log-prefix "$service" >&2 || true

if [[ "$env_name" == production && -n "$previous" && "$previous" != "$tag" ]]; then
  echo "Rolling production back to $previous" >&2
  if deploy_tag "$previous"; then
    echo "Production is back on $previous" >&2
  else
    echo "Rollback to $previous is not healthy either. Check the server." >&2
  fi
fi
exit 1
