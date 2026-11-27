-- Cloudflare D1 (SQLite) Seed Data for TV Plaques v2

INSERT OR IGNORE INTO plaque_types (type_key, display_name, requires_payment, default_rows_per_page, svg_template_key, is_active, sort_order) VALUES
    ('mmb',      'Medicine Master Buddha (MMB)',         1, 2, 'mmb',      1, 10),
    ('rebirth',  'Rebirth',                              1, 2, 'rebirth',  1, 20),
    ('ayw',      'As You Wish (RuYi)',                   1, 2, 'ayw',      1, 30),
    ('wmmb',     'Large Medicine Master Buddha (W-MMB)', 1, 1, 'wmmb',     1, 40),
    ('wrebirth', 'Large Rebirth (W-Rebirth)',            1, 1, 'wrebirth', 1, 50),
    ('49day',    '49 Days',                              1, 2, 'rebirth',  1, 60),
    ('pre49',    'Pre-Arranged 49 Days',                 1, 2, 'rebirth',  1, 70);

INSERT OR IGNORE INTO tv_configs (tv_key, temple_code, type_order_json, scroll_interval_ms, exclude_events, display_schedule_mode) VALUES
    ('dtttv1',     'DTT', '["mmb","wmmb","ayw"]',                      30000, 0, 'auto'),
    ('dtttv2',     'DTT', '["rebirth","wrebirth"]',                    30000, 0, 'auto'),
    ('gftv1',      'GF',  '["mmb","wmmb","ayw"]',                      30000, 0, 'auto'),
    ('gftv2',      'GF',  '["rebirth","wrebirth"]',                    30000, 0, 'auto'),
    ('wmttv1',     'WMT', '["mmb","wmmb","ayw"]',                      30000, 0, 'auto'),
    ('wmttv2',     'WMT', '["rebirth","wrebirth"]',                    30000, 0, 'auto'),
    ('wplaque',    'DTT', '["wmmb","wrebirth"]',                       30000, 0, 'auto'),
    ('photoBooth', 'ALL', '["wmmb","wrebirth","ayw","mmb","rebirth"]', 10000, 1, 'auto');
