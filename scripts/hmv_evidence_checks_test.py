"""Exercise evidence validation without a browser, patient data or video tools."""
import tempfile
import unittest
from pathlib import Path

from hmv_evidence_checks import CLIPS, PRINTS, STEPS, archive_name, digest, validate_index, verify_files


class EvidenceChecks(unittest.TestCase):
    def setUp(self):
        rows = []
        for step in STEPS:
            rows.append(dict(step=step, file=step+'-1.png'))
            if step in PRINTS:
                rows.append(dict(step=step, file=step+'.pdf'))
        self.index = dict(files=rows, video='record.webm', testDate='2026-12-16', profile='prf',
                          complete=True, clips={key: dict(start=i, end=i+1) for i, key in enumerate(CLIPS)})

    def test_complete_ordered_run(self):
        self.assertEqual(len(STEPS), 27)
        self.assertEqual(len(PRINTS), 19)
        validate_index(self.index)

    def test_partial_or_wrong_profile(self):
        for key, value in [('complete', False), ('profile', 'auto'), ('testDate', '2026-12-17'),
                           ('video', '../record.webm')]:
            with self.subTest(key=key), self.assertRaises(ValueError):
                validate_index({**self.index, key: value})

    def test_missing_repetition_extra_print_or_wrong_order(self):
        rows = self.index['files']
        for invalid in [rows[:-1], [r for r in rows if r['step'] != '01.7.3'],
                        [r for r in rows if r['file'] != '06.1.pdf'],
                        rows+[dict(step='08.3', file='08.3.pdf')], [rows[1], rows[0], *rows[2:]],
                        [dict(step='01.1', file='../01.1-1.png'), *rows[1:]]]:
            with self.assertRaises(ValueError):
                validate_index({**self.index, 'files': invalid})

    def test_missing_or_overlapping_clips(self):
        for bad in [{}, {'PF06_1': dict(start=0, end=1)}, {'PF06_1': dict(start=6, end=6)},
                    {'PF06_2': dict(start=7, end=float('inf'))}]:
            with self.assertRaises(ValueError):
                validate_index({**self.index, 'clips': {**self.index['clips'], **bad} if bad else {}})

    def test_input_hashes(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            for name in ['record.webm', 'statistik.csv', *(row['file'] for row in self.index['files'])]:
                (folder/name).write_bytes(b'test')
            self.index['hashes'] = {file.name: digest(file) for file in folder.iterdir()}
            verify_files(folder, self.index)
            file = folder/'06.1.pdf'
            file.write_bytes(b'changed')
            with self.assertRaises(ValueError):
                verify_files(folder, self.index)
            file.unlink()
            file.symlink_to(folder/'06.2.pdf')
            with self.assertRaises(ValueError):
                verify_files(folder, self.index)
            del self.index['hashes'][file.name]
            with self.assertRaises(ValueError):
                verify_files(folder, self.index)

    def test_system_id(self):
        self.assertEqual(archive_name(None), 'Zert_495_LOKAL.zip')
        self.assertEqual(archive_name('0A1'), 'Zert_495_0A1.zip')
        for bad in ['', '1234', '../', '000\n']:
            with self.assertRaises(ValueError):
                archive_name(bad)
