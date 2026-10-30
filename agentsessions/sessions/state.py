"""Small persisted maps under the runtime directory.

- `remote-control.json`: `{session id: bridgeSessionId}` for Claude Code sessions started over
  Remote Control. The ledger entry (`~/.claude/sessions/<pid>.json`) disappears when the process
  ends, so the bridge id is kept here to build `https://claude.ai/code/<bridgeSessionId>` later.
- `forks.json`: `{new session id: source session id}` for Claude Code sessions the user forked. A
  fork copies its source's records, including `entrypoint: sdk-cli`, so the scan needs this to know
  that a person started it.

Both are bounded (the newest `MAX_ENTRIES` are kept) and written atomically. A missing or corrupt
file reads as empty.
"""
import json
import os
import tempfile
from typing import Dict, Optional

from .. import config

MAX_ENTRIES = 500
REMOTE_FILE = 'remote-control.json'
FORKS_FILE = 'forks.json'


def _path(name: str, runtime_dir: Optional[str] = None) -> str:
    return os.path.join(runtime_dir or config.RUNTIME_DIR, name)


def _read(path: str) -> Dict[str, str]:
    if not os.path.exists(path):
        return {}
    try:
        with open(path, encoding='utf-8') as f:
            data = json.load(f)
    except (OSError, ValueError):
        return {}
    if not isinstance(data, dict):
        return {}
    return {k: v for k, v in data.items() if isinstance(k, str) and isinstance(v, str) and v}


def _write(path: str, data: Dict[str, str]) -> None:
    folder = os.path.dirname(path) or '.'
    os.makedirs(folder, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=folder, prefix='.' + os.path.basename(path), suffix='.tmp')
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False, indent=1)
        os.replace(tmp, path)
    except Exception:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise


def _remember(path: str, key: str, value: str) -> None:
    # Read-modify-replace without a lock: two writers at the same moment can lose one entry.
    # `remote-control.json` heals on the next poll that sees the session; `forks.json` has a single
    # writer per user action (`fork`, `fork-record`), so a collision there is not expected.
    data = _read(path)
    if data.get(key) == value:
        return
    # Re-insert so the newest entry is last, then drop the oldest.
    data.pop(key, None)
    data[key] = value
    for old in list(data)[:-MAX_ENTRIES]:
        del data[old]
    _write(path, data)


def remote_links(runtime_dir: Optional[str] = None) -> Dict[str, str]:
    """`{session id: bridgeSessionId}` for the Remote Control sessions seen so far."""
    return _read(_path(REMOTE_FILE, runtime_dir))


def remember_remote(session_id: str, bridge_id: str, runtime_dir: Optional[str] = None) -> None:
    """Keeps `session_id`'s bridge id, for its `https://claude.ai/code/<bridge_id>` link."""
    if session_id and bridge_id:
        _remember(_path(REMOTE_FILE, runtime_dir), session_id, bridge_id)


def forks(runtime_dir: Optional[str] = None) -> Dict[str, str]:
    """`{new session id: source session id}` for the forks the user made."""
    return _read(_path(FORKS_FILE, runtime_dir))


def fork_ids(runtime_dir: Optional[str] = None) -> set:
    """The ids of the sessions the user forked."""
    return set(forks(runtime_dir))


def remember_fork(new_id: str, source_id: str, runtime_dir: Optional[str] = None) -> None:
    """Records that `new_id` is a fork of `source_id`."""
    if new_id and source_id:
        _remember(_path(FORKS_FILE, runtime_dir), new_id, source_id)
