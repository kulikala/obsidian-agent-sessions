"""`agent-sessions fork SESSION [--prompt TEXT] [--json]`.

Forks a Claude Code session: a new conversation with the same history, as Claude Code's own `/fork`
does. The source may be running or ended. The new session gets a fresh UUID and runs in the daemon the
way `new` and `resume` start one (`launch.build_fork_argv`), and its id is recorded as a fork so the
list shows it as a person-started session rather than a headless one.

Codex (`codex fork`) and OpenCode (`/fork`) have their own forks, but this command and the skill only
start Claude Code forks for now; for another agent it says so and starts nothing.
"""
import argparse
import json
import os
import sys
import time
import uuid
from typing import Any, Dict, List, Optional

from .. import config
from ..agents import launch
from ..sessions import state
from . import listing, new
from .new import Failure


def start(query: str, prompt: Optional[str], environ: Optional[Dict[str, str]] = None) -> Dict[str, Any]:
    """Forks the session `query` names and returns the result dict (`exit` is the exit code)."""
    environ = dict(os.environ if environ is None else environ)
    rows = listing.collect(environ, include_children=True, include_archived=True)
    try:
        row = listing.find(rows, query)
    except listing.NotFound:
        raise Failure('no session matches %r' % query)
    except listing.Ambiguous as e:
        raise Failure('%r matches %d sessions; give an id:\n%s' % (query, len(e.rows), '\n'.join(
            '  %s  %s  %s' % (r['id'], r['status'], r['name']) for r in e.rows)))
    if row['self']:
        raise Failure('this is the calling session itself')
    if row['agent'] != 'claude':
        raise Failure('%s sessions cannot be forked yet; only Claude Code sessions can' % row['agent'])

    sid = row['id']
    cwd = row['cwd'] if row['cwd'] and os.path.isdir(row['cwd']) else None
    if cwd is None:
        raise Failure('the session\'s folder no longer exists: %s' % (row['cwd'] or '(unknown)'))
    prompt = (prompt or '').strip() or None
    warnings: List[str] = []

    cfg, bin_path, _ollama_bin, _model = new.resolve_launch('claude', environ)
    new.ensure_daemon()
    new_id = str(uuid.uuid4())
    argv = launch.build_fork_argv('claude', bin_path, sid, new_id, prompt)
    env = launch.build_env('claude', environ, cfg.get('env', {}), bin_path, config.VAULT, new.shim_path())

    # Recorded before the start, so no scan sees the new transcript before it counts as the user's.
    try:
        state.remember_fork(new_id, sid)
    except OSError as e:
        warnings.append('could not record the fork, so the list may hide it: %s' % e)
    resp = new._daemon('start', id=new_id, agent='claude', cwd=cwd, argv=argv, env=env, cols=120, rows=40)
    if resp is None or not resp.get('ok'):
        raise Failure('cannot start the session: %s' % ((resp or {}).get('error') or 'no answer from the daemon'))

    result: Dict[str, Any] = {
        'agent': 'claude', 'id': new_id, 'source': sid, 'daemon_id': new_id, 'cwd': cwd,
        'name': row['name'], 'prompt_sent': bool(prompt), 'confirmed': False, 'opened': False,
        'warnings': warnings, 'attach': '"%s" attach %s' % (new.launcher_path(), new_id),
    }
    time.sleep(new.SETTLE_SECONDS)
    s = new._daemon_session(new_id)
    if s is not None and s.get('exited') is not None:
        raise Failure('the session ended right after it started (see %s)'
                      % os.path.join(config.RUNTIME_DIR, 'daemon.log'))
    result['confirmed'] = s is not None
    new.open_tab(result, None)  # the fork keeps the source's name; none is parked for the tab
    result['exit'] = 0 if result['confirmed'] else 1
    return result


def render(result: Dict[str, Any]) -> str:
    lines = ['claude session %s' % ('forked' if result['confirmed'] else 'forked (not confirmed yet)'),
             'ID: %s' % result['id'],
             'Forked from: %s' % result['source'],
             'Folder: %s' % result['cwd'],
             'Name: %s' % (result['name'] or '(none)')]
    if result['prompt_sent']:
        lines.append('Sent the message given with --prompt')
    lines.append('Tab: %s' % ('opened in Obsidian' if result['opened'] else 'not opened'))
    lines.append('Open: the Agent Sessions list in Obsidian, or %s' % result['attach'])
    for w in result['warnings']:
        lines.append('Note: %s' % w)
    return '\n'.join(lines) + '\n'


def main(args: List[str]) -> int:
    p = argparse.ArgumentParser(prog='agent-sessions fork', description='Fork a Claude Code session in the daemon')
    p.add_argument('session', help='id, id prefix or name')
    p.add_argument('--prompt', default=None, help='a message to send to the new fork')
    p.add_argument('--json', action='store_true', help='machine-readable output')
    ns = p.parse_args(args)
    try:
        result = start(ns.session, ns.prompt)
    except Failure as e:
        if ns.json:
            sys.stdout.write(json.dumps({'ok': False, 'exit': 2, 'error': str(e)}, ensure_ascii=False) + '\n')
        else:
            sys.stderr.write('[ERROR] %s\n' % e)
        return 2
    if ns.json:
        sys.stdout.write(json.dumps(dict(result, ok=True), ensure_ascii=False) + '\n')
    else:
        sys.stdout.write(render(result))
    return result['exit']
