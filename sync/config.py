"""Plugin configuration for parm.clock.

Loads and validates the user's settings. Config lives in two places:

- ``shell.json`` (Omarchy) under the ``parm.clock`` entry — the QML-facing keys
  (badge, layout, calendar visibility) that the shell already persists.
- A small JSON file at ``~/.config/parm.clock/config.json`` for the sync-only
  keys (window, interval, timezone, gws path override) that QML never needs.

The sync engine only reads what it needs and always falls back to sane defaults
so a missing config file is not a failure.
"""

from __future__ import annotations

import json
import os
import re
import tempfile
from pathlib import Path
from typing import Optional
from zoneinfo import ZoneInfoNotFoundError

from .schema import SYNC_STATES  # noqa: F401  (re-export convenience)

def _detect_system_timezone() -> str:
    """Best-effort detection of the host's IANA timezone.

    Mirrors the logic in scripts/setup.sh so a user who installs via
    the marketplace but never runs setup.sh still gets a correct local
    timezone instead of a hardcoded fallback.
    """
    try:
        tz_path = Path("/etc/timezone")
        if tz_path.is_file():
            text = tz_path.read_text(encoding="utf-8").strip()
            if text:
                return text
    except (OSError, ValueError):
        pass
    try:
        localtime = Path("/etc/localtime")
        if localtime.is_symlink():
            target = str(localtime.resolve())
            if "/zoneinfo/" in target:
                return target.split("/zoneinfo/", 1)[1]
        elif localtime.exists():
            # Fallback: ask the system via datetime
            from datetime import datetime as _dt

            tzname = _dt.now().astimezone().tzinfo
            if tzname is not None:
                key = getattr(tzname, "key", None)
                if key:
                    return str(key)
    except (OSError, ValueError, AttributeError):
        pass
    return "UTC"


DEFAULT_CONFIG = {
    "timezone": _detect_system_timezone(),
    "pastDays": 7,
    "futureDays": 60,
    "gwsPath": "/usr/bin/gws",
    "gwsSha256": "",
    "syncIntervalMin": 15,
    "tasklistIds": [],  # empty = all tasklists
    "profiles": [],  # extra gws profiles: [{id, label, configDir, keyringBackend, syncEvents, syncTasks}]
}

MAX_PROFILES = 10
PROFILE_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$")
VALID_KEYRING_BACKENDS = ("file", "keyring")


def scope_id(profile_id: Optional[str], raw_id: str) -> str:
    """Prefix an id with ``p:<profile_id>:`` for non-default profiles."""
    if not profile_id:
        return raw_id
    return f"p:{profile_id}:{raw_id}"


def split_scoped_id(scoped_id: str) -> tuple[Optional[str], str]:
    """Split ``p:<profile_id>:<raw_id>`` into ``(profile_id, raw_id)``.

    Unprefixed ids (or malformed prefixes) belong to the default profile and
    are returned unchanged as ``(None, scoped_id)``.
    """
    if isinstance(scoped_id, str) and scoped_id.startswith("p:"):
        parts = scoped_id.split(":", 2)
        if (
            len(parts) == 3
            and PROFILE_ID_RE.fullmatch(parts[1])
            and parts[1] != "default"
            and parts[2]
        ):
            return parts[1], parts[2]
    return None, scoped_id


def find_profile(cfg: dict, profile_id: Optional[str]) -> Optional[dict]:
    """Return the configured profile dict matching ``profile_id``, else None."""
    if not profile_id:
        return None
    for prof in cfg.get("profiles") or []:
        if isinstance(prof, dict) and prof.get("id") == profile_id:
            return prof
    return None

CONFIG_DIR = Path(os.environ.get("XDG_CONFIG_HOME", "~/.config")).expanduser() / "parm.clock"
CONFIG_PATH = CONFIG_DIR / "config.json"

# config.json is user-writable; a file past this size is foreign or corrupt and
# is treated as malformed (defaults) rather than materialized.
MAX_CONFIG_BYTES = 64 * 1024


def load_config(path: Optional[Path] = None) -> dict:
    """Load the sync config, merged over defaults. Never raises.

    A missing, malformed, or oversized file returns the defaults (with
    auto-detected timezone).
    """
    cfg = dict(DEFAULT_CONFIG)
    cfg["tasklistIds"] = list(DEFAULT_CONFIG["tasklistIds"])
    cfg["profiles"] = list(DEFAULT_CONFIG["profiles"])
    target = Path(path) if path else CONFIG_PATH
    try:
        # Bounded single-open read; see MAX_CONFIG_BYTES above.
        with target.open("rb") as f:
            raw_bytes = f.read(MAX_CONFIG_BYTES + 1)
        if len(raw_bytes) > MAX_CONFIG_BYTES:
            raise ValueError("config.json exceeds size ceiling")
        raw = json.loads(raw_bytes.decode("utf-8"))
        if isinstance(raw, dict):
            cfg.update({k: v for k, v in raw.items() if k in DEFAULT_CONFIG})
    except (OSError, ValueError):
        pass
    return cfg


def _is_valid_timezone(tz: str) -> bool:
    """True if ``tz`` names a zone the system's zoneinfo can construct.

    Guards ``compute_window`` — ``ZoneInfo`` raises ``ZoneInfoNotFoundError``
    (a ``KeyError``) for unknown names, which no sync handler catches.
    """
    from zoneinfo import ZoneInfo

    try:
        ZoneInfo(tz)
    except (ZoneInfoNotFoundError, ValueError, OSError):
        return False
    return True


def validate_config(cfg: dict) -> list[str]:
    """Return a list of config errors (empty = valid)."""
    errors: list[str] = []

    tz = cfg.get("timezone")
    if not isinstance(tz, str) or not tz:
        errors.append("timezone must be a non-empty string")
    elif not _is_valid_timezone(tz):
        errors.append(f"timezone is not a known IANA zone: {tz!r}")

    # Upper bounds keep the window math inside date/timedelta range; without
    # them an absurd value raises OverflowError out of run_sync.
    caps = {"pastDays": 3650, "futureDays": 3650, "syncIntervalMin": 10080}
    for key, cap in caps.items():
        v = cfg.get(key)
        if not isinstance(v, int) or isinstance(v, bool) or v < 0:
            errors.append(f"{key} must be a non-negative integer")
        elif v > cap:
            errors.append(f"{key} must be at most {cap}")

    gws = cfg.get("gwsPath")
    if not isinstance(gws, str) or not gws:
        errors.append("gwsPath must be a non-empty string")
    elif not os.path.isabs(gws):
        errors.append("gwsPath must be an absolute path")

    digest = cfg.get("gwsSha256", "")
    if not isinstance(digest, str) or not re.fullmatch(r"[0-9a-fA-F]{64}", digest):
        errors.append("gwsSha256 must be a SHA-256 hex digest; rerun setup.sh")

    if not isinstance(cfg.get("tasklistIds"), list):
        errors.append("tasklistIds must be a list")

    profiles = cfg.get("profiles", [])
    if not isinstance(profiles, list):
        errors.append("profiles must be a list")
    elif len(profiles) > MAX_PROFILES:
        errors.append(f"profiles must contain at most {MAX_PROFILES} entries")
    else:
        seen_ids: set[str] = set()
        for i, prof in enumerate(profiles):
            prefix = f"profiles[{i}]"
            if not isinstance(prof, dict):
                errors.append(f"{prefix} must be an object")
                continue
            pid = prof.get("id")
            if not isinstance(pid, str) or not PROFILE_ID_RE.fullmatch(pid):
                errors.append(f"{prefix}.id must match {PROFILE_ID_RE.pattern}")
            elif pid == "default":
                errors.append(f"{prefix}.id cannot be 'default'")
            elif pid in seen_ids:
                errors.append(f"{prefix}.id duplicates {pid!r}")
            else:
                seen_ids.add(pid)
            cfg_dir = prof.get("configDir")
            if not isinstance(cfg_dir, str) or not cfg_dir:
                errors.append(f"{prefix}.configDir must be a non-empty string")
            elif not os.path.isabs(cfg_dir):
                errors.append(f"{prefix}.configDir must be an absolute path")
            elif ".." in Path(cfg_dir).parts:
                errors.append(f"{prefix}.configDir must not contain '..'")
            label = prof.get("label")
            if label is not None and (not isinstance(label, str) or len(label) > 64):
                errors.append(f"{prefix}.label must be a string up to 64 characters")
            backend = prof.get("keyringBackend")
            if backend not in (None, "") and backend not in VALID_KEYRING_BACKENDS:
                errors.append(f"{prefix}.keyringBackend must be one of {VALID_KEYRING_BACKENDS}")
            for flag in ("syncEvents", "syncTasks"):
                if flag in prof and not isinstance(prof.get(flag), bool):
                    errors.append(f"{prefix}.{flag} must be a boolean")

    return errors


def save_config(cfg: dict, path: Optional[Path] = None) -> None:
    """Atomically write the config file.

    Like the state cache, the config is private: directory 0700, file 0600
    (re-asserted each write so older 0755/0644 files are tightened).
    """
    target = Path(path) if path else CONFIG_PATH
    target.parent.mkdir(parents=True, exist_ok=True)
    os.chmod(target.parent, 0o700)
    fd, tmp_name = tempfile.mkstemp(prefix=f".{target.name}.", suffix=".tmp", dir=target.parent)
    tmp = Path(tmp_name)
    try:
        os.fchmod(fd, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(json.dumps(cfg, indent=2, sort_keys=True) + "\n")
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, target)
    finally:
        if tmp.exists():
            tmp.unlink()
