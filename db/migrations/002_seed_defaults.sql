-- Phase 0: Seed default plaque types and legacy TV configurations

MERGE dbo.plaque_types AS target
USING (VALUES
    ('mmb',      'Medicine Master Buddha (MMB)',        1, 2, 'mmb',      1, 10),
    ('rebirth',  'Rebirth',                             1, 2, 'rebirth',  1, 20),
    ('ayw',      'As You Wish (RuYi)',                  1, 2, 'ayw',      1, 30),
    ('wmmb',     'Large Medicine Master Buddha (W-MMB)',1, 1, 'wmmb',     1, 40),
    ('wrebirth', 'Large Rebirth (W-Rebirth)',           1, 1, 'wrebirth', 1, 50),
    ('49day',    '49 Days',                             1, 2, 'rebirth',  1, 60),
    ('pre49',    'Pre-Arranged 49 Days',                1, 2, 'rebirth',  1, 70)
) AS source (type_key, display_name, requires_payment, default_rows_per_page, svg_template_key, is_active, sort_order)
ON target.type_key = source.type_key
WHEN NOT MATCHED THEN
    INSERT (type_key, display_name, requires_payment, default_rows_per_page, svg_template_key, is_active, sort_order)
    VALUES (source.type_key, source.display_name, source.requires_payment, source.default_rows_per_page, source.svg_template_key, source.is_active, source.sort_order);
GO

MERGE dbo.tv_configs AS target
USING (VALUES
    ('dtttv1',     'DTT', '["mmb","wmmb","ayw"]',                         30000, 0, 'auto'),
    ('dtttv2',     'DTT', '["rebirth","wrebirth"]',                       30000, 0, 'auto'),
    ('gftv1',      'GF',  '["mmb","wmmb","ayw"]',                         30000, 0, 'auto'),
    ('gftv2',      'GF',  '["rebirth","wrebirth"]',                       30000, 0, 'auto'),
    ('wmttv1',     'WMT', '["mmb","wmmb","ayw"]',                         30000, 0, 'auto'),
    ('wmttv2',     'WMT', '["rebirth","wrebirth"]',                       30000, 0, 'auto'),
    ('wplaque',    'DTT', '["wmmb","wrebirth"]',                          30000, 0, 'auto'),
    ('photoBooth', 'ALL', '["wmmb","wrebirth","ayw","mmb","rebirth"]',    10000, 1, 'auto')
) AS source (tv_key, temple_code, type_order_json, scroll_interval_ms, exclude_events, display_schedule_mode)
ON target.tv_key = source.tv_key
WHEN NOT MATCHED THEN
    INSERT (tv_key, temple_code, type_order_json, scroll_interval_ms, exclude_events, display_schedule_mode)
    VALUES (source.tv_key, source.temple_code, source.type_order_json, source.scroll_interval_ms, source.exclude_events, source.display_schedule_mode);
GO
