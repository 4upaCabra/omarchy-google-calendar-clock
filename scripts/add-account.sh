#!/usr/bin/env bash
#
# Connect, list, or disconnect additional Google accounts (gws profiles) for parm.clock.
#
# Usage:
#   scripts/add-account.sh <profile-id> [--label <name>] [--tasks-only | --events-only]
#   scripts/add-account.sh --remove <profile-id>
#   scripts/add-account.sh --list
#   scripts/add-account.sh -h | --help
#
# Each extra profile gets an isolated directory under ~/.config/gws/profiles/<id>
# with file-based keyring storage (GOOGLE_WORKSPACE_CLI_KEYRING_BACKEND=file),
# so it never overwrites the default account or collides in the OS keyring.
#
# Note: if your GCP OAuth client is in Testing mode, add the extra account to
# Test users in Google Cloud Console before signing in.

set -euo pipefail

REPO="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
SYNC_DIR="$REPO/sync"
GWS_BASE_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/gws"
CLIENT_SECRET="$GWS_BASE_DIR/client_secret.json"
PROFILES_DIR="$GWS_BASE_DIR/profiles"
CONFIG_FILE="${XDG_CONFIG_HOME:-$HOME/.config}/parm.clock/config.json"

info() { printf '\033[36m::\033[0m %s\n' "$1"; }
ok() { printf '\033[32m ✓\033[0m %s\n' "$1"; }
warn() { printf '\033[33m !\033[0m %s\n' "$1" >&2; }
die() { printf '\033[31m ✗\033[0m %s\n' "$1" >&2; exit 1; }

usage() {
  sed -n '2,16p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
}

validate_profile_id() {
  local pid="$1"
  if [[ ! "$pid" =~ ^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$ ]]; then
    die "Invalid profile id '$pid' (use letters, digits, '.', '_', '-', max 64 chars)."
  fi
  if [[ "$pid" == "default" ]]; then
    die "Profile id 'default' is reserved for the primary account."
  fi
}

MODE="add"
PROFILE_ID=""
LABEL=""
SYNC_EVENTS=true
SYNC_TASKS=true

while [[ $# -gt 0 ]]; do
  case "$1" in
    --list)
      MODE="list"
      shift
      ;;
    --remove)
      MODE="remove"
      PROFILE_ID="${2:?--remove requires a profile id}"
      shift 2
      ;;
    --label)
      LABEL="${2:?--label requires a value}"
      shift 2
      ;;
    --tasks-only)
      SYNC_EVENTS=false
      SYNC_TASKS=true
      shift
      ;;
    --events-only)
      SYNC_EVENTS=true
      SYNC_TASKS=false
      shift
      ;;
    -h | --help)
      usage
      exit 0
      ;;
    -*)
      die "Unknown option: $1"
      ;;
    *)
      if [[ -n "$PROFILE_ID" ]]; then
        die "Unexpected extra argument: $1"
      fi
      PROFILE_ID="$1"
      shift
      ;;
  esac
done

list_profiles() {
  python3 - "$REPO" "$CONFIG_FILE" <<'PY'
import sys
from pathlib import Path

sys.path.insert(0, sys.argv[1])
from sync.config import load_config

cfg = load_config(Path(sys.argv[2]))
profiles = cfg.get("profiles") or []
if not profiles:
    print("No extra profiles configured.")
    raise SystemExit(0)
for p in profiles:
    if not isinstance(p, dict):
        continue
    pid = p.get("id", "?")
    label = p.get("label") or pid
    events = "events" if p.get("syncEvents", True) else "-"
    tasks = "tasks" if p.get("syncTasks", True) else "-"
    cfg_dir = p.get("configDir", "")
    print(f"{pid}\tlabel={label}\t[{events},{tasks}]\t{cfg_dir}")
PY
}

remove_profile() {
  validate_profile_id "$PROFILE_ID"
  python3 - "$REPO" "$CONFIG_FILE" "$PROFILE_ID" <<'PY'
import sys
from pathlib import Path

sys.path.insert(0, sys.argv[1])
from sync.config import load_config, save_config

cfg_path = Path(sys.argv[2])
target_id = sys.argv[3]
cfg = load_config(cfg_path)
profiles = cfg.get("profiles") or []
kept = [p for p in profiles if not (isinstance(p, dict) and p.get("id") == target_id)]
if len(kept) == len(profiles):
    print(f"Profile '{target_id}' not found in {cfg_path}.", file=sys.stderr)
    raise SystemExit(1)
cfg["profiles"] = kept
save_config(cfg, cfg_path)
PY
  ok "Removed profile '$PROFILE_ID' from $CONFIG_FILE."
  local profile_dir="$PROFILES_DIR/$PROFILE_ID"
  if [[ -d "$profile_dir" ]]; then
    info "Credentials directory kept at: $profile_dir"
    info "Remove it manually if no longer needed."
  fi
}

resolve_gws_bin() {
  local from_cfg=""
  if [[ -f "$CONFIG_FILE" ]]; then
    from_cfg="$(python3 - "$CONFIG_FILE" <<'PY'
import json, sys
try:
    d = json.load(open(sys.argv[1], encoding="utf-8"))
    v = d.get("gwsPath", "") if isinstance(d, dict) else ""
    print(v if isinstance(v, str) else "")
except (OSError, ValueError):
    print("")
PY
)"
  fi
  if [[ -n "$from_cfg" && -x "$from_cfg" ]]; then
    printf '%s' "$from_cfg"
    return 0
  fi
  local found
  found="$(command -v gws 2>/dev/null || true)"
  if [[ -n "$found" && -x "$found" ]]; then
    readlink -f -- "$found"
    return 0
  fi
  return 1
}

add_profile() {
  if [[ -z "$PROFILE_ID" ]]; then
    usage >&2
    exit 1
  fi
  validate_profile_id "$PROFILE_ID"
  if [[ -z "$LABEL" ]]; then
    LABEL="$PROFILE_ID"
  fi
  if [[ ! -f "$CONFIG_FILE" ]]; then
    die "Config file not found at $CONFIG_FILE. Run scripts/setup.sh first."
  fi
  if [[ ! -f "$CLIENT_SECRET" ]]; then
    die "OAuth client secret not found at $CLIENT_SECRET. Run scripts/setup.sh first."
  fi
  local gws_bin
  gws_bin="$(resolve_gws_bin)" || die "gws executable not found. Run scripts/setup.sh first."

  local profile_dir="$PROFILES_DIR/$PROFILE_ID"
  mkdir -p -m 700 "$PROFILES_DIR" "$profile_dir"
  chmod 700 "$PROFILES_DIR" "$profile_dir"

  if [[ ! -f "$profile_dir/client_secret.json" ]]; then
    cp -- "$CLIENT_SECRET" "$profile_dir/client_secret.json"
    chmod 600 "$profile_dir/client_secret.json"
    ok "Copied OAuth client_secret.json into $profile_dir"
  fi

  local scopes=""
  if $SYNC_EVENTS && $SYNC_TASKS; then
    scopes="https://www.googleapis.com/auth/calendar,https://www.googleapis.com/auth/tasks"
  elif $SYNC_TASKS; then
    scopes="https://www.googleapis.com/auth/tasks"
  elif $SYNC_EVENTS; then
    scopes="https://www.googleapis.com/auth/calendar"
  fi

  info "Authenticating profile '$PROFILE_ID' ($LABEL) with scopes: $scopes"
  GOOGLE_WORKSPACE_CLI_KEYRING_BACKEND=file \
  GOOGLE_WORKSPACE_CLI_CONFIG_DIR="$profile_dir" \
    "$gws_bin" auth login --scopes "$scopes"

  info "Verifying authentication status for profile '$PROFILE_ID'…"
  if ! GOOGLE_WORKSPACE_CLI_KEYRING_BACKEND=file \
       GOOGLE_WORKSPACE_CLI_CONFIG_DIR="$profile_dir" \
       "$gws_bin" auth status | python3 -c '
import json, sys
data = json.load(sys.stdin)
sys.exit(0 if data.get("auth_method") not in (None, "none") else 1)
'; then
    die "Authentication check failed for profile '$PROFILE_ID'."
  fi
  ok "Profile '$PROFILE_ID' authenticated."

  python3 - "$REPO" "$CONFIG_FILE" "$PROFILE_ID" "$LABEL" "$profile_dir" "$SYNC_EVENTS" "$SYNC_TASKS" <<'PY'
import sys
from pathlib import Path

sys.path.insert(0, sys.argv[1])
from sync.config import load_config, save_config, validate_config

cfg_path = Path(sys.argv[2])
pid, label, cfg_dir, sync_events_s, sync_tasks_s = sys.argv[3:8]
sync_events = sync_events_s == "true"
sync_tasks = sync_tasks_s == "true"

cfg = load_config(cfg_path)
profiles = [p for p in (cfg.get("profiles") or []) if isinstance(p, dict) and p.get("id") != pid]
profiles.append({
    "id": pid,
    "label": label,
    "configDir": cfg_dir,
    "keyringBackend": "file",
    "syncEvents": sync_events,
    "syncTasks": sync_tasks,
})
cfg["profiles"] = profiles
errors = validate_config(cfg)
if errors:
    print("error: " + "; ".join(errors), file=sys.stderr)
    raise SystemExit(1)
save_config(cfg, cfg_path)
PY
  ok "Saved profile '$PROFILE_ID' to $CONFIG_FILE."

  info "Running sync to verify…"
  python3 "$SYNC_DIR/sync.py" && ok "Sync OK" \
    || warn "Sync exited non-zero (see above)."
}

case "$MODE" in
  list) list_profiles ;;
  remove) remove_profile ;;
  add) add_profile ;;
esac
