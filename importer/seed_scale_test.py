"""Generate 1,000 fictitious active plaques (900 approved, 100 pending) for scale testing.

All generated IDs use the prefix 'SCALE-' so they can be cleanly removed later:
  DELETE FROM plaque_audit_log WHERE plaque_id LIKE 'SCALE-%';
  DELETE FROM plaques WHERE id LIKE 'SCALE-%';
"""

from __future__ import annotations

import argparse
from datetime import date, timedelta
import json
import random
import sys
from typing import List


FIRST_NAMES = [
    "Wei", "Lin", "Mei", "Hao", "Jing", "Ming", "Xin", "Yu", "Chen", "An",
    "Alice", "David", "Grace", "Daniel", "Sophia", "Benjamin", "Hannah", "Lucas", "Emily", "Ethan",
    "Kuan", "Zhi", "Fang", "Ting", "bo", "Wen", "Li", "Jun", "Hui", "Rui",
]

LAST_NAMES = [
    "Chen", "Lin", "Wang", "Zhang", "Liu", "Huang", "Wu", "Zhou", "Xu", "Sun",
    "Tan", "Ong", "Lim", "Lee", "Ng", "Chou", "Tsai", "Yang", "Kuo", "Hsieh",
    "Miller", "Davis", "Garcia", "Wilson", "Anderson", "Taylor", "Thomas", "Moore",
]

PLAQUE_TYPES = ["mmb", "rebirth", "ayw", "wmmb", "wrebirth", "49day", "pre49"]
LOCATION_SETS = [["DTT"], ["GF"], ["WMT"], ["DTT", "GF"], ["DTT", "WMT"], ["DTT", "GF", "WMT"]]


def sql_str(val: str | None) -> str:
    if val is None:
        return "NULL"
    return "'" + val.replace("'", "''") + "'"


def generate_scale_sql(count: int = 1000, pending_count: int = 100, seed: int = 42, today: date | None = None) -> str:
    rng = random.Random(seed)
    base_date = today or date(2026, 11, 26)
    lines: List[str] = [
        "-- Scale test seed: 1000 active plaques (900 approved, 100 pending)",
        "DELETE FROM plaques WHERE id LIKE 'SCALE-%';",
    ]

    # Batch inserts (50 rows per INSERT) so D1 executes fast and cleanly
    rows_sql: List[str] = []
    for i in range(count):
        plaque_id = f"SCALE-{i + 1:04d}"
        type_key = PLAQUE_TYPES[i % len(PLAQUE_TYPES)]
        is_pending = i < pending_count
        approval_status = "pending" if is_pending else "approved"
        approved_by = "NULL" if is_pending else sql_str("rayver@gmail.com")
        approved_at = "NULL" if is_pending else sql_str(f"{base_date.isoformat()}T00:00:00Z")

        bene = f"{rng.choice(FIRST_NAMES)} {rng.choice(LAST_NAMES)}"
        spon = f"{rng.choice(FIRST_NAMES)} {rng.choice(LAST_NAMES)}"
        if type_key == "rebirth" and i % 4 == 0:
            bene = "Past Creditors"
        elif type_key == "rebirth" and i % 4 == 1:
            bene = "Ancestors"
        elif i % 5 == 0:
            spon = ""

        locations = rng.choice(LOCATION_SETS)
        start_offset = rng.randint(0, 20)
        start_date = (base_date - timedelta(days=start_offset)).isoformat()

        if i % 4 == 0:
            duration_kind = "permanent"
            end_date = None
        else:
            duration_kind = "months"
            end_date = (base_date + timedelta(days=rng.randint(15, 180))).isoformat()

        is_public = 0 if (i % 20 == 0) else 1
        payment_status = "unpaid" if (is_pending and i % 2 == 0) else "paid"
        payment_method = sql_str(None if payment_status == "unpaid" else rng.choice(["zelle", "check", "cash"]))
        email = f"testuser{(i % 250) + 1}@example.com"

        rows_sql.append(
            "("
            + ", ".join([
                sql_str(plaque_id),
                sql_str(bene),
                sql_str(spon),
                sql_str(type_key),
                sql_str(json.dumps(locations)),
                sql_str(duration_kind),
                sql_str(start_date),
                sql_str(end_date),
                "NULL",
                str(is_public),
                sql_str(approval_status),
                approved_by,
                approved_at,
                "1",
                sql_str(payment_status),
                payment_method,
                sql_str(email),
                "0",
            ])
            + ")"
        )

    cols = (
        "(id, beneficiary, sponsor, type_key, locations_json, duration_kind, "
        "start_date, end_date, event_id, is_public, approval_status, approved_by, "
        "approved_at, payment_required, payment_status, payment_method, requester_email, is_volunteer_free)"
    )

    batch_size = 50
    for start in range(0, len(rows_sql), batch_size):
        batch = rows_sql[start : start + batch_size]
        lines.append(f"INSERT INTO plaques {cols} VALUES\n  " + ",\n  ".join(batch) + ";")

    return "\n".join(lines) + "\n"


def main(argv: List[str]) -> int:
    parser = argparse.ArgumentParser(description="Generate SQL to seed 1000 scale-test plaques.")
    parser.add_argument("--output", required=True, help="Output SQL file path")
    parser.add_argument("--count", type=int, default=1000)
    parser.add_argument("--pending", type=int, default=100)
    args = parser.parse_args(argv)

    sql_text = generate_scale_sql(count=args.count, pending_count=args.pending)
    with open(args.output, "w", encoding="utf-8") as f:
        f.write(sql_text)
    print(f"Generated {args.count} plaques ({args.pending} pending) -> {args.output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
