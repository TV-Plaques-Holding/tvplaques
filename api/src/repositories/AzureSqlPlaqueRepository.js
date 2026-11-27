import sql from 'mssql';

let poolPromise = null;

function getPool(connectionString) {
  if (!poolPromise) {
    poolPromise = new sql.ConnectionPool(connectionString).connect();
  }
  return poolPromise;
}

function mapPlaqueRow(row) {
  if (!row) return null;
  return {
    ...row,
    locations: JSON.parse(row.locations_json || '[]'),
    is_public: Boolean(row.is_public),
    volunteer_limit_overridden: Boolean(row.volunteer_limit_overridden),
    payment_required: Boolean(row.payment_required),
    is_volunteer_free: Boolean(row.is_volunteer_free),
    start_date: row.start_date ? new Date(row.start_date).toISOString().slice(0, 10) : null,
    end_date: row.end_date ? new Date(row.end_date).toISOString().slice(0, 10) : null,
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

/**
 * Azure SQL (T-SQL) implementation of the Plaque Repository.
 * Uses parameterized queries exclusively.
 */
export class AzureSqlPlaqueRepository {
  constructor(connectionString) {
    this.connectionString = connectionString;
  }

  async _pool() {
    return getPool(this.connectionString);
  }

  async listPlaqueTypes({ activeOnly = true } = {}) {
    const pool = await this._pool();
    const query = activeOnly
      ? 'SELECT * FROM dbo.plaque_types WHERE is_active = 1 ORDER BY sort_order ASC'
      : 'SELECT * FROM dbo.plaque_types ORDER BY sort_order ASC';
    const result = await pool.request().query(query);
    return result.recordset;
  }

  async getPlaqueType(typeKey) {
    const pool = await this._pool();
    const result = await pool
      .request()
      .input('typeKey', sql.NVarChar(32), typeKey)
      .query('SELECT * FROM dbo.plaque_types WHERE type_key = @typeKey');
    return result.recordset[0] || null;
  }

  async listEvents({ activeOnly = true } = {}) {
    const pool = await this._pool();
    const query = activeOnly
      ? 'SELECT * FROM dbo.events WHERE is_active = 1 ORDER BY start_date DESC'
      : 'SELECT * FROM dbo.events ORDER BY start_date DESC';
    const result = await pool.request().query(query);
    return result.recordset;
  }

  async getEventById(eventId) {
    const pool = await this._pool();
    const result = await pool
      .request()
      .input('eventId', sql.BigInt, eventId)
      .query('SELECT * FROM dbo.events WHERE id = @eventId');
    return result.recordset[0] || null;
  }

  async countVolunteerFreePlaques(eventId, normalizedEmail) {
    const pool = await this._pool();
    const result = await pool
      .request()
      .input('eventId', sql.BigInt, eventId)
      .input('email', sql.NVarChar(320), normalizedEmail)
      .query(`
        SELECT COUNT(*) AS cnt
        FROM dbo.plaques
        WHERE event_id = @eventId
          AND requester_email = @email
          AND is_volunteer_free = 1
          AND approval_status <> 'rejected'
      `);
    return result.recordset[0]?.cnt || 0;
  }

  async createPlaque(plaque) {
    const pool = await this._pool();
    await pool
      .request()
      .input('id', sql.NVarChar(64), plaque.id)
      .input('beneficiary', sql.NVarChar(512), plaque.beneficiary)
      .input('sponsor', sql.NVarChar(512), plaque.sponsor)
      .input('type_key', sql.NVarChar(32), plaque.type_key)
      .input('locations_json', sql.NVarChar(256), JSON.stringify(plaque.locations || []))
      .input('duration_kind', sql.NVarChar(32), plaque.duration_kind)
      .input('start_date', sql.Date, plaque.start_date)
      .input('end_date', sql.Date, plaque.end_date)
      .input('event_id', sql.BigInt, plaque.event_id || null)
      .input('is_public', sql.Bit, plaque.is_public ? 1 : 0)
      .input('approval_status', sql.NVarChar(32), plaque.approval_status)
      .input('payment_required', sql.Bit, plaque.payment_required ? 1 : 0)
      .input('payment_status', sql.NVarChar(32), plaque.payment_status)
      .input('requester_name', sql.NVarChar(256), plaque.requester_name || null)
      .input('requester_email', sql.NVarChar(320), plaque.requester_email)
      .input('requester_phone', sql.NVarChar(64), plaque.requester_phone || null)
      .input('is_volunteer_free', sql.Bit, plaque.is_volunteer_free ? 1 : 0)
      .input('media_url', sql.NVarChar(1024), plaque.media_url || null)
      .query(`
        INSERT INTO dbo.plaques (
          id, beneficiary, sponsor, type_key, locations_json, duration_kind,
          start_date, end_date, event_id, is_public, approval_status,
          payment_required, payment_status, requester_name, requester_email,
          requester_phone, is_volunteer_free, media_url
        ) VALUES (
          @id, @beneficiary, @sponsor, @type_key, @locations_json, @duration_kind,
          @start_date, @end_date, @event_id, @is_public, @approval_status,
          @payment_required, @payment_status, @requester_name, @requester_email,
          @requester_phone, @is_volunteer_free, @media_url
        )
      `);
    return this.getPlaqueById(plaque.id);
  }

  async getPlaqueById(id) {
    const pool = await this._pool();
    const result = await pool
      .request()
      .input('id', sql.NVarChar(64), id)
      .query('SELECT * FROM dbo.plaques WHERE id = @id');
    return mapPlaqueRow(result.recordset[0]);
  }

  async updatePlaque(id, patch) {
    const allowedFields = [
      'beneficiary', 'sponsor', 'type_key', 'locations_json',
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
    const pool = await this._pool();
    const req = pool.request().input('id', sql.NVarChar(64), id);
    const sets = ['updated_at = SYSUTCDATETIME()'];

    for (const key of allowedFields) {
      if (normalizedPatch[key] !== undefined) {
        req.input(key, normalizedPatch[key]);
        sets.push(`${key} = @${key}`);
      }
    }

    await req.query(`UPDATE dbo.plaques SET ${sets.join(', ')} WHERE id = @id`);
    return this.getPlaqueById(id);
  }

  async listPlaques(filters = {}) {
    const pool = await this._pool();
    const req = pool.request();
    const where = ['1=1'];
    if (filters.approval_status) {
      req.input('approval_status', sql.NVarChar(32), filters.approval_status);
      where.push('approval_status = @approval_status');
    }
    if (filters.payment_status) {
      req.input('payment_status', sql.NVarChar(32), filters.payment_status);
      where.push('payment_status = @payment_status');
    }
    if (filters.is_public !== undefined) {
      req.input('is_public', sql.Bit, filters.is_public ? 1 : 0);
      where.push('is_public = @is_public');
    }
    if (filters.event_id !== undefined) {
      req.input('event_id', sql.BigInt, filters.event_id);
      where.push('event_id = @event_id');
    }
    const result = await req.query(`SELECT * FROM dbo.plaques WHERE ${where.join(' AND ')} ORDER BY created_at DESC`);
    let rows = result.recordset.map(mapPlaqueRow);
    if (filters.location) {
      rows = rows.filter((r) => r.locations.includes(filters.location));
    }
    return rows;
  }

  async listActiveFeedPlaques(todayIso) {
    const pool = await this._pool();
    const result = await pool
      .request()
      .input('today', sql.Date, todayIso)
      .query(`
        SELECT * FROM dbo.plaques
        WHERE approval_status = 'approved'
          AND is_public = 1
          AND start_date <= @today
          AND (end_date IS NULL OR end_date >= @today)
        ORDER BY start_date DESC, id DESC
      `);
    return result.recordset.map(mapPlaqueRow);
  }

  async getTvConfig(tvKey) {
    const pool = await this._pool();
    const result = await pool
      .request()
      .input('tvKey', sql.NVarChar(64), tvKey)
      .query('SELECT * FROM dbo.tv_configs WHERE tv_key = @tvKey');
    return mapTvConfigRow(result.recordset[0]);
  }

  async listTvConfigs() {
    const pool = await this._pool();
    const result = await pool.request().query('SELECT * FROM dbo.tv_configs ORDER BY tv_key ASC');
    return result.recordset.map(mapTvConfigRow);
  }

  async upsertTvConfig(tvKey, config) {
    const pool = await this._pool();
    await pool
      .request()
      .input('tv_key', sql.NVarChar(64), tvKey)
      .input('temple_code', sql.NVarChar(32), config.temple_code)
      .input('type_order_json', sql.NVarChar(512), JSON.stringify(config.type_order || []))
      .input('scroll_interval_ms', sql.Int, config.scroll_interval_ms || 30000)
      .input('exclude_events', sql.Bit, config.exclude_events ? 1 : 0)
      .input('display_schedule_mode', sql.NVarChar(32), config.display_schedule_mode || 'auto')
      .query(`
        MERGE dbo.tv_configs AS target
        USING (SELECT @tv_key AS tv_key) AS src
        ON target.tv_key = src.tv_key
        WHEN MATCHED THEN
          UPDATE SET temple_code = @temple_code, type_order_json = @type_order_json,
                     scroll_interval_ms = @scroll_interval_ms, exclude_events = @exclude_events,
                     display_schedule_mode = @display_schedule_mode, updated_at = SYSUTCDATETIME()
        WHEN NOT MATCHED THEN
          INSERT (tv_key, temple_code, type_order_json, scroll_interval_ms, exclude_events, display_schedule_mode)
          VALUES (@tv_key, @temple_code, @type_order_json, @scroll_interval_ms, @exclude_events, @display_schedule_mode);
      `);
    return this.getTvConfig(tvKey);
  }

  async getApproverUser(normalizedEmail) {
    const pool = await this._pool();
    const result = await pool
      .request()
      .input('email', sql.NVarChar(320), normalizedEmail)
      .query('SELECT * FROM dbo.approver_users WHERE email = @email AND is_active = 1');
    return result.recordset[0] || null;
  }

  async appendAuditLog(entry) {
    const pool = await this._pool();
    await pool
      .request()
      .input('plaque_id', sql.NVarChar(64), entry.plaque_id)
      .input('actor_email', sql.NVarChar(320), entry.actor_email)
      .input('action', sql.NVarChar(64), entry.action)
      .input('details_json', sql.NVarChar(sql.MAX), entry.details ? JSON.stringify(entry.details) : null)
      .query(`
        INSERT INTO dbo.plaque_audit_log (plaque_id, actor_email, action, details_json)
        VALUES (@plaque_id, @actor_email, @action, @details_json)
      `);
  }
}
