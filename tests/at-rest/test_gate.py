import importlib.util
import tempfile
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location('gate', Path(__file__).resolve().parents[2] / 'deploy/at-rest/verify.py')
gate = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gate)
UUID = '8d5be799-711b-4410-90ac-304107e813dc'
MAPPER = 'CRYPT-LUKS2-' + UUID.replace('-', '') + '-crm'
DEV = '253:7'


class GateTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.m = self.root / 'mount'
        self.m.mkdir()
        (self.m / 'data').mkdir()
        self.rows = [(self.m, DEV, '/', 'ext4')]
        self.uuid = MAPPER
        self.covered = [self.m / 'data']

    def check(self, device=lambda _: DEV):
        gate.check(self.m, self.covered, UUID, self.rows, lambda _: self.uuid, device)

    def test_correct(self):
        self.check()

    def test_plain_or_wrong_version_or_another_luks_volume(self):
        for value in ('', MAPPER.replace('LUKS2', 'LUKS1'), MAPPER.replace('8d5be799', '0d5be799')):
            self.uuid = value
            with self.assertRaises(gate.GateError):
                self.check()

    def test_empty_mount_and_subdirectory_bind_rejected(self):
        for rows in ([], [(self.m, DEV, '/fake', 'ext4')], self.rows*2,
                     [(self.m, DEV, '/', 'overlay')]):
            self.rows = rows
            with self.assertRaises(gate.GateError):
                self.check()

    def test_nested_plaintext_volume_rejected(self):
        self.rows.append((self.m / 'data/uploads', '9:9', '/', 'ext4'))
        with self.assertRaises(gate.GateError):
            self.check()

    def test_link_to_external_pg_tablespace_rejected(self):
        other = self.root / 'external'
        other.mkdir()
        (self.m / 'tblspc').symlink_to(other)
        self.covered.append(self.m / 'tblspc')
        with self.assertRaises(gate.GateError):
            self.check(lambda p: '9:9' if p == other else DEV)

    def test_missing_target_rejected(self):
        self.covered.append(self.m / 'missing')
        with self.assertRaises(FileNotFoundError):
            self.check()

    def test_mountinfo_escaping(self):
        self.assertEqual(gate.mountpoints([r'45 23 253:7 / /var/test\040space rw - ext4 /dev/dm-3 rw']),
                         [(Path('/var/test space'), DEV, '/', 'ext4')])


if __name__ == '__main__':
    unittest.main()
