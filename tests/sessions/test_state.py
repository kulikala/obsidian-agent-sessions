import json
import os
import tempfile
import unittest

from agentsessions.sessions import state


class TestState(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.runtime = self.tmp.name

    def test_remote_links_roundtrip_and_latest_bridge_id_wins(self):
        state.remember_remote('s1', 'bridge-1', self.runtime)
        state.remember_remote('s1', 'bridge-2', self.runtime)
        state.remember_remote('s2', 'bridge-3', self.runtime)
        self.assertEqual(state.remote_links(self.runtime), {'s1': 'bridge-2', 's2': 'bridge-3'})

    def test_forks_roundtrip(self):
        state.remember_fork('new-1', 'old-1', self.runtime)
        state.remember_fork('new-2', 'old-2', self.runtime)
        self.assertEqual(state.forks(self.runtime), {'new-1': 'old-1', 'new-2': 'old-2'})
        self.assertEqual(state.fork_ids(self.runtime), {'new-1', 'new-2'})

    def test_a_missing_or_corrupt_file_reads_as_empty(self):
        self.assertEqual(state.remote_links(self.runtime), {})
        with open(os.path.join(self.runtime, state.REMOTE_FILE), 'w') as f:
            f.write('{not json')
        self.assertEqual(state.remote_links(self.runtime), {})
        with open(os.path.join(self.runtime, state.REMOTE_FILE), 'w') as f:
            json.dump(['not', 'a', 'map'], f)
        self.assertEqual(state.remote_links(self.runtime), {})

    def test_entries_are_bounded_and_the_newest_are_kept(self):
        for i in range(state.MAX_ENTRIES + 5):
            state.remember_remote('s%d' % i, 'b%d' % i, self.runtime)
        links = state.remote_links(self.runtime)
        self.assertEqual(len(links), state.MAX_ENTRIES)
        self.assertNotIn('s0', links)
        self.assertEqual(links['s%d' % (state.MAX_ENTRIES + 4)], 'b%d' % (state.MAX_ENTRIES + 4))

    def test_empty_values_are_ignored(self):
        state.remember_remote('', 'bridge', self.runtime)
        state.remember_fork('new', '', self.runtime)
        self.assertEqual(state.remote_links(self.runtime), {})
        self.assertEqual(state.forks(self.runtime), {})
