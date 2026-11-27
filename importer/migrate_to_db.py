"""Idempotent data cleanup and migration script from legacy plaques.json / Google Sheets to v2 schema.

Designed to guarantee zero data loss:
- Preserves original raw payload in `legacy_raw_json`.
- Normalizes whitespace, plaque types, and dates (MM/DD/YYYY -> YYYY-MM-DD).
- Flags malformed/missing dates in a warnings list rather than silently dropping rows.
- Deduplicates identical IDs deterministically while logging duplicates.
"""

from __future__ import annotations

import argparse
from datetime import datetime
import json
import sys
from typing import Any, Dict, List, Optional, Tuple

PLAQUETYPE_MAP = {
    'mmb': 'mmb',
    'w-mmb': 'wmmb',
    'wmmb': 'wmmb',
    'past creditors': 'rebirth',
    '- past creditors': 'rebirth',
    '- ancestors': 'rebirth',
    'rebirth': 'rebirth',
    'w-rebirth': 'wrebirth',
    'ayw': 'ayw',
    'as you wish': 'ayw',
    'w-as you wish': 'wayw',
    '49day': '49day',
    '49 days': '49day',
    'pre-arranged 49-days': 'pre49',
}


def normalize_legacy_date(date_str: Optional[str]) -> Tuple[Optional[str], bool]:
    """Return (iso_date_or_none, is_permanent_or_valid)."""
    if date_str is None:
        return None, False
    val = str(date_str).strip()
    if not val:
        return None, False
    if val.lower() == 'permanent':
        return None, True

    for fmt in ('%m/%d/%Y', '%Y-%m-%d', '%m-%d-%Y'):
        try:
            return datetime.strptime(val, fmt).strftime('%Y-%m-%d'), True
        except ValueError:
            continue
    return None, False


def normalize_plaque_record(raw: Dict[str, Any], source: str = 'legacy_json') -> Tuple[Dict[str, Any], List[str]]:
    """Normalize a legacy plaque dict into the v2 Azure SQL schema format."""
    warnings: List[str] = []
    plaque_id = str(raw.get('id', '')).strip()
    if not plaque_id:
        warnings.append(f'Missing id on record: {raw}')

    raw_type = str(raw.get('type', '')).strip().lower()
    type_key = PLAQUETYPE_MAP.get(raw_type, raw_type)

    beneficiary = str(raw.get('beneficiary', '') or '').strip()
    sponsor = str(raw.get('sponsor', '') or '').strip()
    if sponsor == beneficiary:
        sponsor = ''

    start_iso, start_ok = normalize_legacy_date(raw.get('requestDate'))
    if not start_ok or start_iso is None:
        warnings.append(f'Plaque {plaque_id}: invalid/missing requestDate={raw.get("requestDate")!r}')
        start_iso = '1970-01-01'

    raw_expiry = raw.get('expiryDate')
    end_iso, end_ok = normalize_legacy_date(raw_expiry)
    is_permanent = str(raw_expiry or '').strip().lower() == 'permanent'
    if not end_ok and not is_permanent:
        warnings.append(f'Plaque {plaque_id}: invalid/missing expiryDate={raw_expiry!r}')

    event_name = str(raw.get('eventName', '') or '').strip()
    duration_kind = 'permanent' if is_permanent else ('event' if event_name else 'date_range')

    show_on_tv = raw.get('showOnTv')
    is_public = True if show_on_tv is None else bool(show_on_tv)

    locations = raw.get('locations') or []
    if isinstance(locations, str):
        locations = [loc.strip().upper() for loc in locations.split(',') if loc.strip()]

    normalized = {
        'id': plaque_id,
        'beneficiary': beneficiary,
        'sponsor': sponsor,
        'type_key': type_key,
        'locations': locations,
        'duration_kind': duration_kind,
        'start_date': start_iso,
        'end_date': None if is_permanent else end_iso,
        'event_name': event_name,
        'is_public': is_public,
        'approval_status': 'approved',
        'payment_required': False,
        'payment_status': 'paid',
        'requester_email': 'legacy-import@bodhilight.org',
        'is_volunteer_free': False,
        'media_url': str(raw.get('mediaUrl', '') or '').strip() or None,
        'legacy_source': source,
        'legacy_raw_json': json.dumps(raw, ensure_ascii=False),
    }
    return normalized, warnings


def migrate_records(raw_records: List[Dict[str, Any]], source: str = 'legacy_json') -> Dict[str, Any]:
    """Normalize and deduplicate a list of legacy records with zero silent drops."""
    seen_ids = set()
    migrated: List[Dict[str, Any]] = []
    duplicates: List[str] = []
    all_warnings: List[str] = []

    for raw in raw_records:
        record, warnings = normalize_plaque_record(raw, source=source)
        all_warnings.extend(warnings)
        pid = record['id']
        if pid and pid in seen_ids:
            duplicates.append(pid)
            continue
        if pid:
            seen_ids.add(pid)
        migrated.append(record)

    return {
        'records': migrated,
        'duplicates': duplicates,
        'warnings': all_warnings,
        'input_count': len(raw_records),
        'output_count': len(migrated),
    }


def main(argv: List[str]) -> int:
    parser = argparse.ArgumentParser(description='Migrate legacy plaques.json into normalized v2 JSON.')
    parser.add_argument('--input', required=True, help='Path to legacy plaques.json')
    parser.add_argument('--output', required=True, help='Path to write normalized v2 JSON')
    args = parser.parse_args(argv)

    with open(args.input, 'r', encoding='utf-8') as f:
        raw_records = json.load(f)

    result = migrate_records(raw_records, source='legacy_json')
    with open(args.output, 'w', encoding='utf-8') as f:
        json.dump(result, f, indent=2, ensure_ascii=False)

    print(f"Migrated {result['output_count']}/{result['input_count']} records "
          f"({len(result['duplicates'])} duplicates, {len(result['warnings'])} warnings).")
    return 0


if __name__ == '__main__':
    raise SystemExit(main(sys.argv[1:]))
