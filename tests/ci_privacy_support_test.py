"""Synthetic regression tests; never read repository data."""
import os
import subprocess
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'scripts'))
from ci_privacy_support import privacy_diagnostic, tracked_paths


class PrivacySupportTest(unittest.TestCase):
    def test_exact_inventory(self):
        names = ['docs/first draft.md', 'src/файл.js', 'data.txt']
        raw = b'\0'.join(os.fsencode(name) for name in names) + b'\0'
        with patch('ci_privacy_support.subprocess.check_output', return_value=raw) as cmd:
            self.assertEqual(tracked_paths(), names)
            cmd.assert_called_once_with(
                ['git', 'ls-files', '-z'], stderr=subprocess.DEVNULL,
            )

    def test_empty_inventory(self):
        with patch('ci_privacy_support.subprocess.check_output', return_value=b''):
            self.assertEqual(tracked_paths(), [])

    def test_git_failure_propagates(self):
        error = subprocess.CalledProcessError(1, ['git'])
        with patch('ci_privacy_support.subprocess.check_output', side_effect=error):
            with self.assertRaises(subprocess.CalledProcessError):
                tracked_paths()

    def test_diagnostic_never_accepts_matched_value(self):
        message = privacy_diagnostic('docs/example.md', 12, 'protected value')
        self.assertIn('docs/example.md', message)
        self.assertIn(':12:', message)
        self.assertIn('protected value', message)
        self.assertIn('значение скрыто', message)


if __name__ == '__main__':
    unittest.main()
