"""Safe Git inventory and CI diagnostics (no matched values in logs)."""
import os
import subprocess


def tracked_paths():
    """Enumerate tracked paths exactly; reject a failed Git invocation."""
    raw = subprocess.check_output(
        ['git', 'ls-files', '-z'], stderr=subprocess.DEVNULL,
    )
    return [os.fsdecode(path) for path in raw.split(b'\0') if path]


def privacy_diagnostic(path, line_number, category):
    """Report where and what was found without taking the matched value."""
    return '%r:%d: %s (значение скрыто)' % (path, line_number, category)
