"""`agent-sessions fork-record NEW_ID SOURCE_ID`.

Records that a Claude Code session is a user fork of another. The plugin calls this after it starts a
fork (`/fork` in a Claude Code tab); the CLI `fork` records its own. The scanner uses it because a fork
copies its source's `entrypoint: sdk-cli`, which otherwise looks like a headless session.
"""
import argparse
import sys
from typing import List

from ..sessions import state


def main(args: List[str]) -> int:
    p = argparse.ArgumentParser(prog='agent-sessions fork-record',
                                description='Record that a session is a fork of another')
    p.add_argument('session', help='the new (forked) session id')
    p.add_argument('source', help='the session id it was forked from')
    ns = p.parse_args(args)
    try:
        state.remember_fork(ns.session, ns.source)
    except OSError as e:
        sys.stderr.write('[ERROR] could not record the fork: %s\n' % e)
        return 2
    return 0
