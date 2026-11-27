-- Cloudflare D1 Migration: Separate Plaque Update Requests Table

CREATE TABLE IF NOT EXISTS plaque_update_requests (
    id TEXT PRIMARY KEY,
    plaque_id TEXT NOT NULL REFERENCES plaques(id),
    requester_email TEXT NOT NULL,
    update_kind TEXT NOT NULL, -- 'correction' | 'extend' | 'make_permanent' | 'hide' | 'unhide' | 'combined'
    proposed_beneficiary TEXT NULL,
    proposed_sponsor TEXT NULL,
    extend_months INTEGER NULL,
    make_permanent INTEGER NOT NULL DEFAULT 0,
    proposed_end_date TEXT NULL,
    proposed_is_public INTEGER NULL,
    notes TEXT NULL,
    payment_required INTEGER NOT NULL DEFAULT 0,
    payment_status TEXT NOT NULL DEFAULT 'not_required', -- 'not_required' | 'unpaid' | 'paid' | 'waived'
    payment_method TEXT NULL,
    payment_reference TEXT NULL,
    approval_status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'approved' | 'rejected'
    reviewed_by TEXT NULL,
    reviewed_at TEXT NULL,
    rejection_reason TEXT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_update_requests_plaque
    ON plaque_update_requests (plaque_id, approval_status);

CREATE INDEX IF NOT EXISTS idx_update_requests_email
    ON plaque_update_requests (requester_email, created_at);
