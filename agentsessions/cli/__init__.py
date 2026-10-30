import importlib
import sys
from typing import List

from .. import i18n

# Each subcommand is `main(args) -> int` in an `agentsessions.cli.<module>` module. A
# subcommand with no such module is "not implemented". The module's own name only
# differs from the subcommand's for `json` (its module is `json_cmd`, so it doesn't
# shadow the standard library's `json`) and `suggest-name` (`suggest_name`).
SUBCOMMANDS = ('daemon', 'json', 'attach', 'edit', 'hook', 'status', 'setup', 'new', 'sessions', 'show', 'stats',
               'resume', 'fork', 'fork-record', 'analyze', 'suggest-name')
_MODULE_NAMES = {'json': 'json_cmd', 'fork-record': 'fork_record', 'suggest-name': 'suggest_name'}


def _utf8_stdio() -> None:
    """Windows' console and pipes default to the ANSI code page (cp932 on Japanese Windows);
    everything this program prints — JSON for the plugin, hook output, the status line — is
    UTF-8."""
    if sys.platform != 'win32':
        return
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding='utf-8', errors='replace')  # type: ignore[attr-defined]
        except (AttributeError, ValueError):
            pass


def main(argv: List[str]) -> int:
    _utf8_stdio()
    args = argv[1:]
    if not args:
        from ..tui.app import main as tui_main
        return tui_main()
    cmd = args[0]
    if cmd in ('-h', '--help', 'help'):
        sys.stdout.write(i18n.t('cli.usage', subcommands='|'.join(SUBCOMMANDS)) + '\n')
        return 0
    if cmd in SUBCOMMANDS:
        try:
            mod = importlib.import_module('agentsessions.cli.%s' % _MODULE_NAMES.get(cmd, cmd))
        except ImportError:
            sys.stderr.write(i18n.t('cli.not_implemented', cmd=cmd) + '\n')
            return 2
        return mod.main(args[1:])
    sys.stderr.write(i18n.t('cli.unknown_command', cmd=cmd) + '\n')
    return 2
