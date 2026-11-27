-- Cloudflare D1 Migration: Configurable Display ON/OFF Schedule Rules

CREATE TABLE IF NOT EXISTS display_schedule_rules (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    rule_scope TEXT NOT NULL DEFAULT 'custom', -- 'default' | 'custom'
    repeat_kind TEXT NOT NULL DEFAULT 'none',  -- 'none' | 'weekly' | 'monthly' | 'yearly'
    days_of_week_json TEXT NULL,               -- e.g. '[0,6]' for Sun/Sat when weekly
    start_date TEXT NULL,                      -- YYYY-MM-DD (required for custom rules)
    end_date TEXT NULL,                        -- YYYY-MM-DD (defaults to start_date if single day)
    on_time TEXT NOT NULL,                     -- HH:MM (24h, e.g. '03:50')
    off_time TEXT NOT NULL,                    -- HH:MM (24h, e.g. '21:30')
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO display_schedule_rules (
    id, name, rule_scope, repeat_kind, start_date, end_date, on_time, off_time, is_active
) VALUES (
    'default', 'Default Daily Schedule', 'default', 'none', NULL, NULL, '03:50', '21:30', 1
);
