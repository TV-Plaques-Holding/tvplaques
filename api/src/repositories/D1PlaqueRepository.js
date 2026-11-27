/**
 * Cloudflare D1 (SQLite) implementation of the Plaque Repository.
 * Keeps queries indexed to minimize D1 rows-read billing/quota usage.
 */

function mapPlaqueRow(row) {
  if (!row) return null;
  return {
    ...row,
    locations: JSON.parse(row.locations_json || '[]'),
    is_public: Boolean(row.is_public),
    volunteer_limit_overridden: Boolean(row.volunteer_limit_overridden),
    payment_required: Boolean(row.payment_required),
    is_volunteer_free: Boolean(row.is_volunteer_free),
  };
}

function mapTvConfigRow(row) {
  if (!row) return null;
  return {
    ...row,
    type_order: JSON.parse(row.type_order_json || '[]'),
    exclude_events: Boolean(row.exclude_events),
  };
}

export class D1PlaqueRepository {
  constructor(db) {
    this.db = db;
  }

  async listPlaqueTypes({ activeOnly = true } = {}) {
    const sql = activeOnly
      ? 'SELECT * FROM plaque_types WHERE is_active = 1 ORDER BY sort_order ASC'
      : 'SELECT * FROM plaque_types ORDER BY sort_order ASC';
    const { results } = await this.db.prepare(sql).all();
    return results.map((r) => ({ ...r, requires_payment: Boolean(r.requires_payment), is_active: Boolean(r.is_active) }));
  }

  async getPlaqueType(typeKey) {
    const row = await this.db.prepare('SELECT * FROM plaque_types WHERE type_key = ?').bind(typeKey).first();
    return row ? { ...row, requires_payment: Boolean(row.requires_payment), is_active: Boolean(row.is_active) } : null;
  }

  _mapEventRow(r) {
    if (!r) return null;
    let allowedTypes = ['mmb', 'rebirth', 'ayw'];
    if (r.allowed_types_json) {
      try {
        const parsed = JSON.parse(r.allowed_types_json);
        if (Array.isArray(parsed) && parsed.length > 0) allowedTypes = parsed;
      } catch {
        // fallback to default
      }
    }
    return {
      ...r,
      allow_volunteer_free: Boolean(r.allow_volunteer_free),
      is_active: Boolean(r.is_active),
      allowed_types: allowedTypes,
      max_plaques_per_submission: Number(r.max_plaques_per_submission || 2),
    };
  }

  async listEvents({ activeOnly = true } = {}) {
    const sql = activeOnly
      ? 'SELECT * FROM events WHERE is_active = 1 ORDER BY start_date DESC'
      : 'SELECT * FROM events ORDER BY start_date DESC';
    const { results } = await this.db.prepare(sql).all();
    return results.map((r) => this._mapEventRow(r));
  }

  async getEventById(eventIdOrCode) {
    const raw = String(eventIdOrCode ?? '').trim();
    if (!raw) return null;
    const byCode = await this.db.prepare('SELECT * FROM events WHERE public_code = ?').bind(raw).first();
    if (byCode) return this._mapEventRow(byCode);
    if (/^\d+$/.test(raw)) {
      const byId = await this.db.prepare('SELECT * FROM events WHERE id = ?').bind(Number(raw)).first();
      return this._mapEventRow(byId);
    }
    return null;
  }

  async createEvent(eventData) {
    const res = await this.db
      .prepare(
        `INSERT INTO events (
          name, description, location_override, start_date, end_date,
          allow_volunteer_free, volunteer_free_limit, allowed_types_json,
          max_plaques_per_submission, public_code, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        eventData.name,
        eventData.description ?? null,
        eventData.location_override ?? null,
        eventData.start_date,
        eventData.end_date,
        eventData.allow_volunteer_free === false ? 0 : 1,
        Number(eventData.volunteer_free_limit ?? 2),
        JSON.stringify(eventData.allowed_types || ['mmb', 'rebirth', 'ayw']),
        Number(eventData.max_plaques_per_submission ?? 2),
        eventData.public_code ?? null,
        eventData.is_active === false ? 0 : 1
      )
      .run();
    const newId = res.meta?.last_row_id;
    return this.getEventById(newId);
  }

  async updateEvent(id, eventData) {
    await this.db
      .prepare(
        `UPDATE events SET
          name = ?,
          description = ?,
          location_override = ?,
          start_date = ?,
          end_date = ?,
          allow_volunteer_free = ?,
          volunteer_free_limit = ?,
          allowed_types_json = ?,
          max_plaques_per_submission = ?,
          public_code = COALESCE(public_code, ?),
          is_active = ?,
          updated_at = datetime('now')
         WHERE id = ?`
      )
      .bind(
        eventData.name,
        eventData.description ?? null,
        eventData.location_override ?? null,
        eventData.start_date,
        eventData.end_date,
        eventData.allow_volunteer_free === false ? 0 : 1,
        Number(eventData.volunteer_free_limit ?? 2),
        JSON.stringify(eventData.allowed_types || ['mmb', 'rebirth', 'ayw']),
        Number(eventData.max_plaques_per_submission ?? 2),
        eventData.public_code ?? null,
        eventData.is_active === false ? 0 : 1,
        Number(id)
      )
      .run();
    return this.getEventById(id);
  }

  async countVolunteerFreePlaques(eventId, normalizedEmail) {
    const row = await this.db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM plaques
         WHERE event_id = ? AND requester_email = ? AND is_volunteer_free = 1 AND approval_status <> 'rejected'`
      )
      .bind(eventId, normalizedEmail)
      .first();
    return row?.cnt || 0;
  }

  async createPlaque(plaque) {
    await this.db
      .prepare(
        `INSERT INTO plaques (
          id, beneficiary, sponsor, type_key, locations_json, duration_kind,
          start_date, end_date, event_id, is_public, approval_status,
          payment_required, payment_status, requester_name, requester_email,
          requester_phone, is_volunteer_free, media_url
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        plaque.id,
        plaque.beneficiary,
        plaque.sponsor,
        plaque.type_key,
        JSON.stringify(plaque.locations || []),
        plaque.duration_kind,
        plaque.start_date,
        plaque.end_date,
        plaque.event_id || null,
        plaque.is_public ? 1 : 0,
        plaque.approval_status,
        plaque.payment_required ? 1 : 0,
        plaque.payment_status,
        plaque.requester_name || null,
        plaque.requester_email,
        plaque.requester_phone || null,
        plaque.is_volunteer_free ? 1 : 0,
        plaque.media_url || null
      )
      .run();
    return this.getPlaqueById(plaque.id);
  }

  async getPlaqueById(id) {
    const row = await this.db.prepare('SELECT * FROM plaques WHERE id = ?').bind(id).first();
    return mapPlaqueRow(row);
  }

  async updatePlaque(id, patch) {
    const allowedFields = [
      'beneficiary', 'sponsor', 'type_key', 'locations_json', 'duration_kind',
      'approval_status', 'approved_by', 'approved_at', 'rejection_reason',
      'volunteer_limit_overridden', 'payment_status', 'payment_method',
      'payment_reference', 'amount_cents', 'is_public', 'start_date', 'end_date',
      'requester_name', 'requester_email', 'requester_phone', 'media_url',
    ];
    const normalizedPatch = { ...patch };
    if (normalizedPatch.locations !== undefined) {
      normalizedPatch.locations_json = JSON.stringify(normalizedPatch.locations || []);
      delete normalizedPatch.locations;
    }
    const sets = ["updated_at = datetime('now')"];
    const values = [];
    for (const key of allowedFields) {
      if (normalizedPatch[key] !== undefined) {
        sets.push(`${key} = ?`);
        values.push(typeof normalizedPatch[key] === 'boolean' ? (normalizedPatch[key] ? 1 : 0) : normalizedPatch[key]);
      }
    }
    values.push(id);
    await this.db.prepare(`UPDATE plaques SET ${sets.join(', ')} WHERE id = ?`).bind(...values).run();
    return this.getPlaqueById(id);
  }

  async listPlaques(filters = {}) {
    const where = ['1=1'];
    const values = [];
    if (filters.approval_status) {
      where.push('approval_status = ?');
      values.push(filters.approval_status);
    }
    if (filters.payment_status) {
      where.push('payment_status = ?');
      values.push(filters.payment_status);
    }
    if (filters.is_public !== undefined) {
      where.push('is_public = ?');
      values.push(filters.is_public ? 1 : 0);
    }
    if (filters.event_id !== undefined) {
      where.push('event_id = ?');
      values.push(filters.event_id);
    }
    const { results } = await this.db
      .prepare(`SELECT * FROM plaques WHERE ${where.join(' AND ')} ORDER BY created_at DESC`)
      .bind(...values)
      .all();
    let rows = results.map(mapPlaqueRow);
    if (filters.location) {
      rows = rows.filter((r) => r.locations.includes(filters.location));
    }
    return rows;
  }

  async listActiveFeedPlaques(todayIso) {
    const { results } = await this.db
      .prepare(
        `SELECT * FROM plaques
         WHERE approval_status = 'approved'
           AND is_public = 1
           AND start_date <= ?
           AND (end_date IS NULL OR end_date >= ?)
         ORDER BY start_date DESC, id DESC`
      )
      .bind(todayIso, todayIso)
      .all();
    return results.map(mapPlaqueRow);
  }

  async getTvConfig(tvKey) {
    const row = await this.db.prepare('SELECT * FROM tv_configs WHERE tv_key = ?').bind(tvKey).first();
    return mapTvConfigRow(row);
  }

  async listTvConfigs() {
    const { results } = await this.db.prepare('SELECT * FROM tv_configs ORDER BY tv_key ASC').all();
    return results.map(mapTvConfigRow);
  }

  async upsertTvConfig(tvKey, config) {
    await this.db
      .prepare(
        `INSERT INTO tv_configs (tv_key, temple_code, type_order_json, scroll_interval_ms, exclude_events, display_schedule_mode, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
         ON CONFLICT(tv_key) DO UPDATE SET
           temple_code = excluded.temple_code,
           type_order_json = excluded.type_order_json,
           scroll_interval_ms = excluded.scroll_interval_ms,
           exclude_events = excluded.exclude_events,
           display_schedule_mode = excluded.display_schedule_mode,
           updated_at = datetime('now')`
      )
      .bind(
        tvKey,
        config.temple_code,
        JSON.stringify(config.type_order || []),
        config.scroll_interval_ms || 30000,
        config.exclude_events ? 1 : 0,
        config.display_schedule_mode || 'auto'
      )
      .run();
    return this.getTvConfig(tvKey);
  }

  async getApproverUser(normalizedEmail) {
    const row = await this.db
      .prepare('SELECT * FROM approver_users WHERE email = ? AND is_active = 1')
      .bind(normalizedEmail)
      .first();
    return row ? { ...row, is_active: Boolean(row.is_active) } : null;
  }

  async listApproverUsers() {
    const { results } = await this.db
      .prepare('SELECT * FROM approver_users ORDER BY created_at ASC, email ASC')
      .all();
    return results.map((r) => ({ ...r, is_active: Boolean(r.is_active) }));
  }

  async upsertApproverUser({ email, display_name, role, is_active = true }) {
    const normalized = String(email).trim().toLowerCase();
    await this.db
      .prepare(
        `INSERT INTO approver_users (email, display_name, role, is_active)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(email) DO UPDATE SET
           display_name = excluded.display_name,
           role = excluded.role,
           is_active = excluded.is_active`
      )
      .bind(normalized, display_name || normalized, role || 'approver', is_active ? 1 : 0)
      .run();
    const row = await this.db
      .prepare('SELECT * FROM approver_users WHERE email = ?')
      .bind(normalized)
      .first();
    return row ? { ...row, is_active: Boolean(row.is_active) } : null;
  }

  async deleteApproverUser(normalizedEmail) {
    const res = await this.db
      .prepare('DELETE FROM approver_users WHERE email = ?')
      .bind(normalizedEmail)
      .run();
    return (res.meta?.changes || 0) > 0;
  }

  async appendAuditLog(entry) {
    await this.db
      .prepare('INSERT INTO plaque_audit_log (plaque_id, actor_email, action, details_json) VALUES (?, ?, ?, ?)')
      .bind(entry.plaque_id, entry.actor_email, entry.action, entry.details ? JSON.stringify(entry.details) : null)
      .run();
  }

  async listScheduleRules() {
    const { results } = await this.db
      .prepare('SELECT * FROM display_schedule_rules ORDER BY rule_scope DESC, start_date ASC')
      .all();
    return results.map((r) => ({
      ...r,
      days_of_week: r.days_of_week_json ? JSON.parse(r.days_of_week_json) : null,
      is_active: Boolean(r.is_active),
    }));
  }

  async upsertScheduleRule(rule) {
    await this.db
      .prepare(
        `INSERT INTO display_schedule_rules (
          id, name, rule_scope, repeat_kind, days_of_week_json,
          start_date, end_date, on_time, off_time, is_active, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          rule_scope = excluded.rule_scope,
          repeat_kind = excluded.repeat_kind,
          days_of_week_json = excluded.days_of_week_json,
          start_date = excluded.start_date,
          end_date = excluded.end_date,
          on_time = excluded.on_time,
          off_time = excluded.off_time,
          is_active = excluded.is_active,
          updated_at = datetime('now')`
      )
      .bind(
        rule.id,
        rule.name,
        rule.rule_scope,
        rule.repeat_kind,
        rule.days_of_week ? JSON.stringify(rule.days_of_week) : null,
        rule.start_date,
        rule.end_date,
        rule.on_time,
        rule.off_time,
        rule.is_active ? 1 : 0
      )
      .run();
    const rows = await this.listScheduleRules();
    return rows.find((r) => r.id === rule.id);
  }

  async deleteScheduleRule(id) {
    await this.db.prepare('DELETE FROM display_schedule_rules WHERE id = ?').bind(id).run();
  }

  async listPlaquesByEmail(normalizedEmail) {
    const { results } = await this.db
      .prepare('SELECT * FROM plaques WHERE requester_email = ? ORDER BY created_at DESC')
      .bind(normalizedEmail)
      .all();
    return results.map(mapPlaqueRow);
  }

  async createUpdateRequest(reqData) {
    await this.db
      .prepare(
        `INSERT INTO plaque_update_requests (
          id, plaque_id, requester_email, update_kind, proposed_beneficiary,
          proposed_sponsor, extend_months, make_permanent, proposed_end_date, proposed_is_public,
          notes, payment_required, payment_status, approval_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        reqData.id,
        reqData.plaque_id,
        reqData.requester_email,
        reqData.update_kind,
        reqData.proposed_beneficiary ?? null,
        reqData.proposed_sponsor ?? null,
        reqData.extend_months ?? null,
        reqData.make_permanent ? 1 : 0,
        reqData.proposed_end_date ?? null,
        reqData.proposed_is_public === null || reqData.proposed_is_public === undefined
          ? null
          : reqData.proposed_is_public
            ? 1
            : 0,
        reqData.notes ?? null,
        reqData.payment_required ? 1 : 0,
        reqData.payment_status,
        reqData.approval_status
      )
      .run();
    return this.getUpdateRequestById(reqData.id);
  }

  async getUpdateRequestById(id) {
    const row = await this.db
      .prepare('SELECT * FROM plaque_update_requests WHERE id = ?')
      .bind(id)
      .first();
    if (!row) return null;
    return {
      ...row,
      make_permanent: Boolean(row.make_permanent),
      payment_required: Boolean(row.payment_required),
      proposed_is_public: row.proposed_is_public === null || row.proposed_is_public === undefined ? null : Boolean(row.proposed_is_public),
    };
  }

  async listUpdateRequests(filters = {}) {
    const where = ['1=1'];
    const values = [];
    if (filters.approval_status) {
      where.push('approval_status = ?');
      values.push(filters.approval_status);
    }
    if (filters.requester_email) {
      where.push('requester_email = ?');
      values.push(filters.requester_email);
    }
    if (filters.plaque_id) {
      where.push('plaque_id = ?');
      values.push(filters.plaque_id);
    }
    const { results } = await this.db
      .prepare(`SELECT * FROM plaque_update_requests WHERE ${where.join(' AND ')} ORDER BY created_at DESC`)
      .bind(...values)
      .all();
    return results.map((r) => ({
      ...r,
      make_permanent: Boolean(r.make_permanent),
      payment_required: Boolean(r.payment_required),
      proposed_is_public: r.proposed_is_public === null || r.proposed_is_public === undefined ? null : Boolean(r.proposed_is_public),
    }));
  }

  async updateUpdateRequest(id, patch) {
    const allowedFields = [
      'approval_status', 'reviewed_by', 'reviewed_at', 'rejection_reason',
      'payment_status', 'payment_method', 'payment_reference',
    ];
    const sets = ["updated_at = datetime('now')"];
    const values = [];
    for (const key of allowedFields) {
      if (patch[key] !== undefined) {
        sets.push(`${key} = ?`);
        values.push(patch[key]);
      }
    }
    values.push(id);
    await this.db
      .prepare(`UPDATE plaque_update_requests SET ${sets.join(', ')} WHERE id = ?`)
      .bind(...values)
      .run();
    return this.getUpdateRequestById(id);
  }

  async listPlaqueAuditLog(plaqueId) {
    const { results } = await this.db
      .prepare('SELECT * FROM plaque_audit_log WHERE plaque_id = ? ORDER BY created_at DESC, id DESC')
      .bind(plaqueId)
      .all();
    return results.map((r) => ({
      ...r,
      details: r.details_json ? JSON.parse(r.details_json) : null,
    }));
  }
}
