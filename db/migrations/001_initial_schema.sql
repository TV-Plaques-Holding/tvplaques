-- Phase 0: Initial Azure SQL (T-SQL) Schema for TV Plaques v2
-- Designed for Azure SQL Database Lifetime Free Tier with standard relational types
-- so it remains straightforward to port to PostgreSQL if needed.

IF OBJECT_ID('dbo.plaque_audit_log', 'U') IS NULL
CREATE TABLE dbo.plaque_audit_log (
    id BIGINT IDENTITY(1,1) PRIMARY KEY,
    plaque_id NVARCHAR(64) NOT NULL,
    actor_email NVARCHAR(320) NOT NULL,
    action NVARCHAR(64) NOT NULL, -- 'created' | 'approved' | 'rejected' | 'override_approved' | 'payment_updated' | 'visibility_changed' | 'edited' | 'migrated'
    details_json NVARCHAR(MAX) NULL,
    created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);
GO

IF OBJECT_ID('dbo.plaque_types', 'U') IS NULL
CREATE TABLE dbo.plaque_types (
    type_key NVARCHAR(32) PRIMARY KEY,
    display_name NVARCHAR(128) NOT NULL,
    requires_payment BIT NOT NULL DEFAULT 1,
    default_rows_per_page INT NOT NULL DEFAULT 2,
    svg_template_key NVARCHAR(64) NOT NULL,
    is_active BIT NOT NULL DEFAULT 1,
    sort_order INT NOT NULL DEFAULT 100,
    created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);
GO

IF OBJECT_ID('dbo.events', 'U') IS NULL
CREATE TABLE dbo.events (
    id BIGINT IDENTITY(1,1) PRIMARY KEY,
    name NVARCHAR(256) NOT NULL,
    location_override NVARCHAR(32) NULL, -- e.g. 'DTT', 'GF', 'WMT', or NULL if user-selectable
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    allow_volunteer_free BIT NOT NULL DEFAULT 1,
    volunteer_free_limit INT NOT NULL DEFAULT 2,
    is_active BIT NOT NULL DEFAULT 1,
    created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);
GO

IF OBJECT_ID('dbo.plaques', 'U') IS NULL
CREATE TABLE dbo.plaques (
    id NVARCHAR(64) PRIMARY KEY, -- Preserves legacy numeric IDs (e.g. '2024040001') or generated IDs
    beneficiary NVARCHAR(512) NOT NULL DEFAULT '',
    sponsor NVARCHAR(512) NOT NULL DEFAULT '',
    type_key NVARCHAR(32) NOT NULL FOREIGN KEY REFERENCES dbo.plaque_types(type_key),
    locations_json NVARCHAR(256) NOT NULL, -- JSON array, e.g. '["DTT","GF"]'
    duration_kind NVARCHAR(32) NOT NULL, -- 'months' | 'days' | 'date_range' | 'permanent' | 'event'
    start_date DATE NOT NULL,
    end_date DATE NULL, -- NULL represents 'Permanent'
    event_id BIGINT NULL FOREIGN KEY REFERENCES dbo.events(id),
    is_public BIT NOT NULL DEFAULT 1, -- 0 for non-public / hidden plaques
    approval_status NVARCHAR(32) NOT NULL DEFAULT 'pending', -- 'pending' | 'approved' | 'rejected'
    approved_by NVARCHAR(320) NULL,
    approved_at DATETIME2 NULL,
    rejection_reason NVARCHAR(512) NULL,
    volunteer_limit_overridden BIT NOT NULL DEFAULT 0,
    payment_required BIT NOT NULL DEFAULT 1,
    payment_status NVARCHAR(32) NOT NULL DEFAULT 'unpaid', -- 'not_required' | 'unpaid' | 'paid' | 'waived'
    payment_method NVARCHAR(32) NULL, -- 'zelle' | 'check' | 'cash' | 'stripe' | 'paypal' | NULL
    payment_reference NVARCHAR(256) NULL,
    amount_cents INT NULL,
    requester_name NVARCHAR(256) NULL,
    requester_email NVARCHAR(320) NOT NULL, -- Required, normalized lowercase
    requester_phone NVARCHAR(64) NULL,
    is_volunteer_free BIT NOT NULL DEFAULT 0,
    media_url NVARCHAR(1024) NULL,
    legacy_source NVARCHAR(64) NULL, -- 'permanent_sheet' | 'jotform_sheet' | 'dharma_assembly' | NULL
    legacy_raw_json NVARCHAR(MAX) NULL,
    created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_plaques_feed_lookup' AND object_id = OBJECT_ID('dbo.plaques'))
CREATE INDEX IX_plaques_feed_lookup ON dbo.plaques (approval_status, is_public, type_key, start_date, end_date);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_plaques_volunteer_quota' AND object_id = OBJECT_ID('dbo.plaques'))
CREATE INDEX IX_plaques_volunteer_quota ON dbo.plaques (event_id, requester_email, is_volunteer_free, approval_status);
GO

IF OBJECT_ID('dbo.tv_configs', 'U') IS NULL
CREATE TABLE dbo.tv_configs (
    tv_key NVARCHAR(64) PRIMARY KEY, -- e.g. 'dtttv1', 'dtttv2', 'gftv1', 'photoBooth'
    temple_code NVARCHAR(32) NOT NULL, -- 'DTT' | 'GF' | 'WMT' | 'ALL'
    type_order_json NVARCHAR(512) NOT NULL, -- Ordered JSON array e.g. '["mmb","wmmb","ayw"]'
    scroll_interval_ms INT NOT NULL DEFAULT 30000,
    exclude_events BIT NOT NULL DEFAULT 0,
    display_schedule_mode NVARCHAR(32) NOT NULL DEFAULT 'auto',
    updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);
GO

IF OBJECT_ID('dbo.approver_users', 'U') IS NULL
CREATE TABLE dbo.approver_users (
    email NVARCHAR(320) PRIMARY KEY, -- Normalized lowercase BLI Google account email
    display_name NVARCHAR(256) NOT NULL,
    role NVARCHAR(32) NOT NULL DEFAULT 'approver', -- 'approver' | 'treasurer' | 'admin'
    is_active BIT NOT NULL DEFAULT 1,
    created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);
GO
