/**
 * Portable Repository Interface & In-Memory Implementation.
 * Any database adapter (Azure SQL, PostgreSQL, etc.) must implement these methods
 * so business logic in services/ remains decoupled from the underlying DB engine.
 */

export const DEFAULT_PLAQUE_TYPES = [
  { type_key: 'mmb', display_name: 'Medicine Master Buddha (MMB)', requires_payment: true, default_rows_per_page: 2, svg_template_key: 'mmb', is_active: true, sort_order: 10 },
  { type_key: 'rebirth', display_name: 'Rebirth', requires_payment: true, default_rows_per_page: 2, svg_template_key: 'rebirth', is_active: true, sort_order: 20 },
  { type_key: 'ayw', display_name: 'As You Wish (RuYi)', requires_payment: true, default_rows_per_page: 2, svg_template_key: 'ayw', is_active: true, sort_order: 30 },
  { type_key: 'wmmb', display_name: 'Large Medicine Master Buddha (W-MMB)', requires_payment: true, default_rows_per_page: 1, svg_template_key: 'wmmb', is_active: true, sort_order: 40 },
  { type_key: 'wrebirth', display_name: 'Large Rebirth (W-Rebirth)', requires_payment: true, default_rows_per_page: 1, svg_template_key: 'wrebirth', is_active: true, sort_order: 50 },
  { type_key: '49day', display_name: '49 Days', requires_payment: true, default_rows_per_page: 2, svg_template_key: 'rebirth', is_active: true, sort_order: 60 },
  { type_key: 'pre49', display_name: 'Pre-Arranged 49 Days', requires_payment: true, default_rows_per_page: 2, svg_template_key: 'rebirth', is_active: true, sort_order: 70 },
];

export const DEFAULT_TV_CONFIGS = [
  { tv_key: 'dtttv1', temple_code: 'DTT', type_order: ['mmb', 'wmmb', 'ayw'], scroll_interval_ms: 30000, exclude_events: false, display_schedule_mode: 'auto' },
  { tv_key: 'dtttv2', temple_code: 'DTT', type_order: ['rebirth', 'wrebirth'], scroll_interval_ms: 30000, exclude_events: false, display_schedule_mode: 'auto' },
  { tv_key: 'gftv1', temple_code: 'GF', type_order: ['mmb', 'wmmb', 'ayw'], scroll_interval_ms: 30000, exclude_events: false, display_schedule_mode: 'auto' },
  { tv_key: 'gftv2', temple_code: 'GF', type_order: ['rebirth', 'wrebirth'], scroll_interval_ms: 30000, exclude_events: false, display_schedule_mode: 'auto' },
  { tv_key: 'wmttv1', temple_code: 'WMT', type_order: ['mmb', 'wmmb', 'ayw'], scroll_interval_ms: 30000, exclude_events: false, display_schedule_mode: 'auto' },
  { tv_key: 'wmttv2', temple_code: 'WMT', type_order: ['rebirth', 'wrebirth'], scroll_interval_ms: 30000, exclude_events: false, display_schedule_mode: 'auto' },
  { tv_key: 'wplaque', temple_code: 'DTT', type_order: ['wmmb', 'wrebirth'], scroll_interval_ms: 30000, exclude_events: false, display_schedule_mode: 'auto' },
  { tv_key: 'photoBooth', temple_code: 'ALL', type_order: ['wmmb', 'wrebirth', 'ayw', 'mmb', 'rebirth'], scroll_interval_ms: 10000, exclude_events: true, display_schedule_mode: 'auto' },
];

export class InMemoryPlaqueRepository {
  constructor(seed = {}) {
    this.plaqueTypes = structuredClone(seed.plaqueTypes || DEFAULT_PLAQUE_TYPES);
    this.events = structuredClone(seed.events || []);
    this.plaques = structuredClone(seed.plaques || []);
    this.tvConfigs = structuredClone(seed.tvConfigs || DEFAULT_TV_CONFIGS);
    this.approverUsers = structuredClone(seed.approverUsers || [
      { email: 'admin@bodhilight.org', display_name: 'BLI Admin', role: 'admin', is_active: true },
    ]);
    this.scheduleRules = structuredClone(seed.scheduleRules || [
      {
        id: 'default',
        name: 'Default Daily Schedule',
        rule_scope: 'default',
        repeat_kind: 'none',
        days_of_week: null,
        start_date: null,
        end_date: null,
        on_time: '03:50',
        off_time: '21:30',
        is_active: true,
        updated_at: new Date().toISOString(),
      },
    ]);
    this.auditLog = [];
    this.updateRequests = [];
    this._nextEventId = 1;
    this._nextAuditId = 1;
  }

  async listPlaqueTypes({ activeOnly = true } = {}) {
    return this.plaqueTypes
      .filter((t) => !activeOnly || t.is_active)
      .sort((a, b) => a.sort_order - b.sort_order);
  }

  async getPlaqueType(typeKey) {
    return this.plaqueTypes.find((t) => t.type_key === typeKey) || null;
  }

  async listEvents({ activeOnly = true } = {}) {
    return this.events.filter((e) => !activeOnly || e.is_active);
  }

  async getEventById(eventIdOrCode) {
    const raw = String(eventIdOrCode ?? '').trim();
    if (!raw) return null;
    return (
      this.events.find((e) => e.public_code === raw || Number(e.id) === Number(raw)) || null
    );
  }

  async createEvent(eventData) {
    const now = new Date().toISOString();
    const record = {
      id: this._nextEventId++,
      allow_volunteer_free: true,
      volunteer_free_limit: 2,
      allowed_types: ['mmb', 'rebirth', 'ayw'],
      max_plaques_per_submission: 2,
      is_active: true,
      ...eventData,
      created_at: now,
      updated_at: now,
    };
    this.events.push(record);
    return record;
  }

  async updateEvent(id, eventData) {
    const idx = this.events.findIndex((e) => Number(e.id) === Number(id));
    if (idx === -1) return null;
    this.events[idx] = {
      ...this.events[idx],
      ...eventData,
      public_code: this.events[idx].public_code || eventData.public_code,
      id: this.events[idx].id,
      updated_at: new Date().toISOString(),
    };
    return this.events[idx];
  }

  async countVolunteerFreePlaques(eventId, normalizedEmail) {
    return this.plaques.filter(
      (p) =>
        Number(p.event_id) === Number(eventId) &&
        p.requester_email === normalizedEmail &&
        p.is_volunteer_free === true &&
        p.approval_status !== 'rejected'
    ).length;
  }

  async createPlaque(plaque) {
    const now = new Date().toISOString();
    const record = { ...plaque, created_at: now, updated_at: now };
    this.plaques.push(record);
    return record;
  }

  async getPlaqueById(id) {
    return this.plaques.find((p) => String(p.id) === String(id)) || null;
  }

  async updatePlaque(id, patch) {
    const idx = this.plaques.findIndex((p) => String(p.id) === String(id));
    if (idx === -1) return null;
    this.plaques[idx] = {
      ...this.plaques[idx],
      ...patch,
      updated_at: new Date().toISOString(),
    };
    return this.plaques[idx];
  }

  async listPlaques(filters = {}) {
    return this.plaques.filter((p) => {
      if (filters.approval_status && p.approval_status !== filters.approval_status) return false;
      if (filters.payment_status && p.payment_status !== filters.payment_status) return false;
      if (filters.is_public !== undefined && p.is_public !== filters.is_public) return false;
      if (filters.event_id !== undefined && Number(p.event_id) !== Number(filters.event_id)) return false;
      if (filters.type_key && p.type_key !== filters.type_key) return false;
      if (filters.location && !(p.locations || []).includes(filters.location)) return false;
      return true;
    });
  }

  async listActiveFeedPlaques(todayIso) {
    return this.plaques.filter(
      (p) =>
        p.approval_status === 'approved' &&
        p.is_public === true &&
        p.start_date <= todayIso &&
        (p.end_date === null || p.end_date >= todayIso)
    );
  }

  async getTvConfig(tvKey) {
    return this.tvConfigs.find((c) => c.tv_key === tvKey) || null;
  }

  async listTvConfigs() {
    return [...this.tvConfigs];
  }

  async upsertTvConfig(tvKey, config) {
    const idx = this.tvConfigs.findIndex((c) => c.tv_key === tvKey);
    const record = { ...config, tv_key: tvKey, updated_at: new Date().toISOString() };
    if (idx === -1) {
      this.tvConfigs.push(record);
    } else {
      this.tvConfigs[idx] = record;
    }
    return record;
  }

  async getApproverUser(normalizedEmail) {
    return (
      this.approverUsers.find(
        (u) => u.email.toLowerCase() === normalizedEmail && u.is_active
      ) || null
    );
  }

  async listApproverUsers() {
    return [...this.approverUsers];
  }

  async upsertApproverUser({ email, display_name, role, is_active = true }) {
    const normalized = String(email).trim().toLowerCase();
    const idx = this.approverUsers.findIndex((u) => u.email.toLowerCase() === normalized);
    const record = {
      email: normalized,
      display_name: display_name || normalized,
      role: role || 'approver',
      is_active: Boolean(is_active),
      created_at: idx === -1 ? new Date().toISOString() : (this.approverUsers[idx].created_at || new Date().toISOString()),
    };
    if (idx === -1) {
      this.approverUsers.push(record);
    } else {
      this.approverUsers[idx] = record;
    }
    return record;
  }

  async deleteApproverUser(normalizedEmail) {
    const beforeLen = this.approverUsers.length;
    this.approverUsers = this.approverUsers.filter((u) => u.email.toLowerCase() !== normalizedEmail);
    return this.approverUsers.length < beforeLen;
  }

  async appendAuditLog(entry) {
    const record = {
      id: this._nextAuditId++,
      ...entry,
      created_at: new Date().toISOString(),
    };
    this.auditLog.push(record);
    return record;
  }

  async listScheduleRules() {
    return [...this.scheduleRules];
  }

  async upsertScheduleRule(rule) {
    const now = new Date().toISOString();
    const record = { ...rule, updated_at: now };
    const idx = this.scheduleRules.findIndex((r) => r.id === rule.id);
    if (idx === -1) {
      this.scheduleRules.push({ ...record, created_at: now });
    } else {
      this.scheduleRules[idx] = { ...this.scheduleRules[idx], ...record };
    }
    return record;
  }

  async deleteScheduleRule(id) {
    this.scheduleRules = this.scheduleRules.filter((r) => r.id !== id);
  }

  async listPlaquesByEmail(normalizedEmail) {
    return this.plaques.filter((p) => p.requester_email === normalizedEmail);
  }

  async createUpdateRequest(reqData) {
    const now = new Date().toISOString();
    const record = { ...reqData, created_at: now, updated_at: now };
    this.updateRequests.push(record);
    return record;
  }

  async getUpdateRequestById(id) {
    return this.updateRequests.find((r) => r.id === id) || null;
  }

  async listUpdateRequests(filters = {}) {
    return this.updateRequests.filter((r) => {
      if (filters.approval_status && r.approval_status !== filters.approval_status) return false;
      if (filters.requester_email && r.requester_email !== filters.requester_email) return false;
      if (filters.plaque_id && r.plaque_id !== filters.plaque_id) return false;
      return true;
    });
  }

  async updateUpdateRequest(id, patch) {
    const idx = this.updateRequests.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    this.updateRequests[idx] = {
      ...this.updateRequests[idx],
      ...patch,
      updated_at: new Date().toISOString(),
    };
    return this.updateRequests[idx];
  }

  async listPlaqueAuditLog(plaqueId) {
    return this.auditLog.filter((a) => a.plaque_id === plaqueId);
  }
}
