import json
import unittest

from importer.migrate_to_db import migrate_records, normalize_legacy_date, normalize_plaque_record


class TestMigrateToDb(unittest.TestCase):
    def test_normalize_legacy_date(self):
        self.assertEqual(normalize_legacy_date('04/01/2024'), ('2024-04-01', True))
        self.assertEqual(normalize_legacy_date('Permanent'), (None, True))
        self.assertEqual(normalize_legacy_date('bad-date'), (None, False))

    def test_preserves_permanent_and_temporary_with_zero_loss(self):
        raw = [
            {
                'id': '2024040001',
                'beneficiary': '  Alice  ',
                'sponsor': '  Alice  ',
                'type': 'MMB',
                'locations': ['DTT'],
                'requestDate': '04/01/2024',
                'expiryDate': 'Permanent',
                'showOnTv': True,
            },
            {
                'id': '2024040002',
                'beneficiary': 'Bob',
                'sponsor': 'Carol',
                'type': 'As You Wish',
                'locations': ['GF', 'DTT'],
                'requestDate': '04/01/2024',
                'expiryDate': '07/01/2024',
                'showOnTv': False,
            },
        ]
        result = migrate_records(raw)
        self.assertEqual(result['input_count'], 2)
        self.assertEqual(result['output_count'], 2)
        self.assertEqual(len(result['warnings']), 0)

        perm, temp = result['records']
        self.assertEqual(perm['beneficiary'], 'Alice')
        self.assertEqual(perm['sponsor'], '')
        self.assertEqual(perm['duration_kind'], 'permanent')
        self.assertIsNone(perm['end_date'])
        self.assertTrue(perm['is_public'])
        self.assertEqual(json.loads(perm['legacy_raw_json'])['id'], '2024040001')

        self.assertEqual(temp['type_key'], 'ayw')
        self.assertEqual(temp['end_date'], '2024-07-01')
        self.assertFalse(temp['is_public'])

    def test_flags_malformed_dates_without_dropping_record(self):
        record, warnings = normalize_plaque_record({
            'id': '999',
            'beneficiary': 'Test',
            'type': 'rebirth',
            'requestDate': '',
            'expiryDate': 'invalid',
        })
        self.assertEqual(record['id'], '999')
        self.assertEqual(len(warnings), 2)


if __name__ == '__main__':
    unittest.main()
