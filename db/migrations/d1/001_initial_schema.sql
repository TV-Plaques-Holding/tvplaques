-- Cloudflare D1 (SQLite) Schema for TV Plaques v2

CREATE TABLE IF NOT EXISTS plaque_audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plaque_id TEXT NOT NULL,
    actor_email TEXT NOT NULL,
    action TEXT NOT NULL,
    details_json TEXT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS plaque_types (
    type_key TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    requires_payment INTEGER NOT NULL DEFAULT 1,
    default_rows_per_page INTEGER NOT NULL DEFAULT 2,
    svg_template_key TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 100,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    location_override TEXT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    allow_volunteer_free INTEGER NOT NULL DEFAULT 1,
    volunteer_free_limit INTEGER NOT NULL DEFAULT 2,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS plaques (
    id TEXT PRIMARY KEY,
    beneficiary TEXT NOT NULL DEFAULT '',
    sponsor TEXT NOT NULL DEFAULT '',
    type_key TEXT NOT NULL REFERENCES plaque_types(type_key),
    locations_json TEXT NOT NULL,
    duration_kind TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NULL,
    event_id INTEGER NULL REFERENCES events(id),
    is_public INTEGER NOT NULL DEFAULT 1,
    approval_status TEXT NOT NULL DEFAULT 'pending',
    approved_by TEXT NULL,
    approved_at TEXT NULL,
    rejection_reason TEXT NULL,
    volunteer_limit_overridden INTEGER NOT NULL DEFAULT 0,
    payment_required INTEGER NOT NULL DEFAULT 1,
    payment_status TEXT NOT NULL DEFAULT 'unpaid',
    payment_method TEXT NULL,
    payment_reference TEXT NULL,
    amount_cents INTEGER NULL,
    requester_name TEXT NULL,
    requester_email TEXT NOT NULL,
    requester_phone TEXT NULL,
    is_volunteer_free INTEGER NOT NULL DEFAULT 0,
    media_url TEXT NULL,
    legacy_source TEXT NULL,
    legacy_raw_json TEXT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_plaques_feed_lookup
    ON plaques (approval_status, is_public, type_key, start_date, end_date);

CREATE INDEX IF NOT EXISTS idx_plaques_volunteer_quota
    ON plaques (event_id, requester_email, is_volunteer_free, approval_status);

CREATE TABLE IF NOT EXISTS tv_configs (
    tv_key TEXT PRIMARY KEY,
    temple_code TEXT NOT NULL,
    type_order_json TEXT NOT NULL,
    scroll_interval_ms INTEGER NOT NULL DEFAULT 30000,
    exclude_events INTEGER NOT NULL DEFAULT 0,
    display_schedule_mode TEXT NOT NULL DEFAULT 'auto',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS approver_users (
    email TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'approver',
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
