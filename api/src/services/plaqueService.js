import crypto from 'node:crypto';

export class ServiceError extends Error {
  constructor(status, message, details = null) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

export function computeDateRange({ durationKind, months, days, startDate, endDate, event }) {
  const today = new Date().toISOString().slice(0, 10);

  if (durationKind === 'event') {
    if (!event) throw new ServiceError(400, 'Valid event_id is required for event plaques.');
    return { start_date: event.start_date, end_date: event.end_date };
  }

  const start = startDate || today;
  if (durationKind === 'permanent') {
    return { start_date: start, end_date: null };
  }

  if (durationKind === 'date_range') {
    if (!endDate || endDate < start) {
      throw new ServiceError(400, 'end_date must be on or after start_date.');
    }
    return { start_date: start, end_date: endDate };
  }

  const d = new Date(`${start}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) throw new ServiceError(400, 'Invalid start_date.');

  if (durationKind === 'months') {
    const count = Number(months);
    if (!Number.isInteger(count) || count < 1) throw new ServiceError(400, 'months must be >= 1.');
    d.setUTCMonth(d.getUTCMonth() + count);
    d.setUTCDate(d.getUTCDate() - 1);
    return { start_date: start, end_date: d.toISOString().slice(0, 10) };
  }

  if (durationKind === 'days') {
    const count = Number(days);
    if (!Number.isInteger(count) || count < 1) throw new ServiceError(400, 'days must be >= 1.');
    d.setUTCDate(d.getUTCDate() + count - 1);
    return { start_date: start, end_date: d.toISOString().slice(0, 10) };
  }

  throw new ServiceError(400, `Unsupported duration_kind: ${durationKind}`);
}

export function generatePlaqueId(startDateIso, isPermanent) {
  const [yyyy, mm] = startDateIso.split('-');
  const suffix = String(crypto.randomInt(1000, 9999));
  return isPermanent ? `${yyyy}${mm}0${suffix}` : `${yyyy}${mm}${suffix}`;
}

async function safeSendEmail(repo, plaque, emailFn, emailType) {
  if (!emailFn) return;
  try {
    const res = await emailFn(plaque);
    await repo.appendAuditLog({
      plaque_id: plaque.id,
      actor_email: 'system',
      action: res?.skipped ? 'email_skipped' : 'email_sent',
      details: { email_type: emailType, to: plaque.requester_email, res },
    });
  } catch (err) {
    await repo.appendAuditLog({
      plaque_id: plaque.id,
      actor_email: 'system',
      action: 'email_failed',
      details: { email_type: emailType, to: plaque.requester_email, error: err.message },
    });
  }
}

export async function submitPlaqueRequest(repo, payload, emailService = null) {
  const email = normalizeEmail(payload.requester_email);
  if (!email || !email.includes('@')) {
    throw new ServiceError(400, 'A valid requester_email is required.');
  }

  const plaqueType = await repo.getPlaqueType(payload.type_key);
  if (!plaqueType || !plaqueType.is_active) {
    throw new ServiceError(400, `Unknown or inactive plaque type: ${payload.type_key}`);
  }

  const beneficiary = String(payload.beneficiary || '').trim();
  const sponsor = String(payload.sponsor || '').trim();
  if (!beneficiary && !sponsor) {
    throw new ServiceError(400, 'Either beneficiary or sponsor is required.');
  }

  let event = null;
  if (payload.event_id) {
    event = await repo.getEventById(payload.event_id);
    if (!event || !event.is_active) {
      throw new ServiceError(400, 'Selected event is not active or does not exist.');
    }
  }

  const isVolunteerFree = Boolean(payload.is_volunteer_free);
  if (isVolunteerFree && !event) {
    throw new ServiceError(400, 'Volunteer free plaques must be associated with an event.');
  }
  if (isVolunteerFree && !event.allow_volunteer_free) {
    throw new ServiceError(400, 'This event does not allow volunteer free plaques.');
  }

  const { start_date, end_date } = computeDateRange({
    durationKind: payload.duration_kind || (event ? 'event' : 'months'),
    months: payload.months,
    days: payload.days,
    startDate: payload.start_date,
    endDate: payload.end_date,
    event,
  });

  const locations = event?.location_override
    ? [event.location_override]
    : Array.isArray(payload.locations) && payload.locations.length > 0
      ? payload.locations
      : ['DTT'];

  // Soft-limit check: never hard-block; compute quota and flag for approver
  let volunteerFreeCountAfter = 0;
  let overVolunteerLimit = false;
  if (isVolunteerFree && event) {
    const existingCount = await repo.countVolunteerFreePlaques(event.id, email);
    volunteerFreeCountAfter = existingCount + 1;
    overVolunteerLimit = volunteerFreeCountAfter > (event.volunteer_free_limit ?? 2);
  }

  const paymentRequired = isVolunteerFree ? false : Boolean(plaqueType.requires_payment);
  const id = generatePlaqueId(start_date, end_date === null);

  const created = await repo.createPlaque({
    id,
    beneficiary,
    sponsor,
    type_key: plaqueType.type_key,
    locations,
    duration_kind: payload.duration_kind || (event ? 'event' : 'months'),
    start_date,
    end_date,
    event_id: event ? event.id : null,
    is_public: payload.is_public !== undefined ? Boolean(payload.is_public) : true,
    approval_status: 'pending',
    approved_by: null,
    approved_at: null,
    rejection_reason: null,
    volunteer_limit_overridden: false,
    payment_required: paymentRequired,
    payment_status: paymentRequired ? 'unpaid' : 'not_required',
    payment_method: null,
    payment_reference: null,
    amount_cents: null,
    requester_name: String(payload.requester_name || '').trim() || null,
    requester_email: email,
    requester_phone: String(payload.requester_phone || '').trim() || null,
    is_volunteer_free: isVolunteerFree,
    media_url: payload.media_url || null,
  });

  await repo.appendAuditLog({
    plaque_id: created.id,
    actor_email: email,
    action: 'created',
    details: { is_volunteer_free: isVolunteerFree, over_volunteer_limit: overVolunteerLimit },
  });

  if (emailService) {
    await safeSendEmail(repo, created, (p) => emailService.sendRequestConfirmation(p), 'request_confirmation');
  }

  return {
    plaque: created,
    volunteer_free_count: volunteerFreeCountAfter,
    volunteer_free_limit: event?.volunteer_free_limit ?? 2,
    over_volunteer_limit: overVolunteerLimit,
  };
}

export async function listAdminPlaques(repo, filters = {}) {
  const plaques = await repo.listPlaques(filters);
  const eventCache = new Map();
  const quotaCache = new Map();

  const enriched = [];
  for (const p of plaques) {
    let volunteerInfo = { volunteer_event_free_count: 0, volunteer_free_limit: 2, over_volunteer_limit: false };
    if (p.is_volunteer_free && p.event_id) {
      if (!eventCache.has(p.event_id)) {
        eventCache.set(p.event_id, await repo.getEventById(p.event_id));
      }
      const ev = eventCache.get(p.event_id);
      const limit = ev?.volunteer_free_limit ?? 2;
      const cacheKey = `${p.event_id}:${p.requester_email}`;
      if (!quotaCache.has(cacheKey)) {
        quotaCache.set(cacheKey, await repo.countVolunteerFreePlaques(p.event_id, p.requester_email));
      }
      const count = quotaCache.get(cacheKey);
      volunteerInfo = {
        volunteer_event_free_count: count,
        volunteer_free_limit: limit,
        over_volunteer_limit: count > limit,
      };
    }
    if (filters.over_volunteer_limit && !volunteerInfo.over_volunteer_limit) {
      continue;
    }
    enriched.push({ ...p, ...volunteerInfo });
  }
  return enriched;
}

export async function approvePlaque(repo, plaqueId, actorEmail, { overrideVolunteerLimit = false, emailService = null } = {}) {
  const plaque = await repo.getPlaqueById(plaqueId);
  if (!plaque) throw new ServiceError(404, 'Plaque not found.');

  let isOverLimit = false;
  if (plaque.is_volunteer_free && plaque.event_id) {
    const ev = await repo.getEventById(plaque.event_id);
    const limit = ev?.volunteer_free_limit ?? 2;
    const count = await repo.countVolunteerFreePlaques(plaque.event_id, plaque.requester_email);
    isOverLimit = count > limit;
    if (isOverLimit && !overrideVolunteerLimit) {
      throw new ServiceError(409, `Volunteer email ${plaque.requester_email} exceeds free plaque limit (${count}/${limit}). Explicit override is required.`);
    }
  }

  const updated = await repo.updatePlaque(plaqueId, {
    approval_status: 'approved',
    approved_by: actorEmail,
    approved_at: new Date().toISOString(),
    volunteer_limit_overridden: isOverLimit && overrideVolunteerLimit,
  });

  await repo.appendAuditLog({
    plaque_id: plaqueId,
    actor_email: actorEmail,
    action: isOverLimit ? 'override_approved' : 'approved',
    details: { payment_status: plaque.payment_status, override: isOverLimit },
  });

  if (emailService) {
    await safeSendEmail(repo, updated, (p) => emailService.sendApprovalNotification(p), 'approval_notification');
  }

  return updated;
}

export async function rejectPlaque(repo, plaqueId, actorEmail, reason = '') {
  const plaque = await repo.getPlaqueById(plaqueId);
  if (!plaque) throw new ServiceError(404, 'Plaque not found.');

  const updated = await repo.updatePlaque(plaqueId, {
    approval_status: 'rejected',
    approved_by: actorEmail,
    approved_at: new Date().toISOString(),
    rejection_reason: reason || null,
  });

  await repo.appendAuditLog({
    plaque_id: plaqueId,
    actor_email: actorEmail,
    action: 'rejected',
    details: { reason },
  });

  return updated;
}

export async function unapprovePlaque(repo, plaqueId, actorEmail) {
  const plaque = await repo.getPlaqueById(plaqueId);
  if (!plaque) throw new ServiceError(404, 'Plaque not found.');

  const updated = await repo.updatePlaque(plaqueId, {
    approval_status: 'pending',
    approved_by: null,
    approved_at: null,
  });

  await repo.appendAuditLog({
    plaque_id: plaqueId,
    actor_email: actorEmail,
    action: 'unapproved',
    details: { previous_status: plaque.approval_status },
  });

  return updated;
}

export async function updatePlaquePayment(repo, plaqueId, actorEmail, paymentData) {
  const plaque = await repo.getPlaqueById(plaqueId);
  if (!plaque) throw new ServiceError(404, 'Plaque not found.');

  const updated = await repo.updatePlaque(plaqueId, {
    payment_status: paymentData.payment_status,
    payment_method: paymentData.payment_method || null,
    payment_reference: paymentData.payment_reference || null,
    amount_cents: paymentData.amount_cents ?? plaque.amount_cents,
  });

  await repo.appendAuditLog({
    plaque_id: plaqueId,
    actor_email: actorEmail,
    action: 'payment_updated',
    details: paymentData,
  });

  return updated;
}

export async function setPlaqueVisibility(repo, plaqueId, actorEmail, isPublic) {
  const plaque = await repo.getPlaqueById(plaqueId);
  if (!plaque) throw new ServiceError(404, 'Plaque not found.');

  const updated = await repo.updatePlaque(plaqueId, { is_public: Boolean(isPublic) });
  await repo.appendAuditLog({
    plaque_id: plaqueId,
    actor_email: actorEmail,
    action: 'visibility_changed',
    details: { is_public: Boolean(isPublic) },
  });

  return updated;
}

export async function editPlaque(repo, plaqueId, actorEmail, patch) {
  const plaque = await repo.getPlaqueById(plaqueId);
  if (!plaque) throw new ServiceError(404, 'Plaque not found.');

  const update = {};
  if (patch.beneficiary !== undefined) update.beneficiary = String(patch.beneficiary).trim();
  if (patch.sponsor !== undefined) update.sponsor = String(patch.sponsor).trim();
  if (patch.type_key !== undefined) {
    const pt = await repo.getPlaqueType(patch.type_key);
    if (!pt) throw new ServiceError(400, `Unknown plaque type: ${patch.type_key}`);
    update.type_key = patch.type_key;
  }
  if (patch.locations !== undefined) {
    if (!Array.isArray(patch.locations) || patch.locations.length === 0) {
      throw new ServiceError(400, 'At least one temple location is required.');
    }
    update.locations = patch.locations;
  }
  if (patch.start_date !== undefined) {
    if (!patch.start_date) throw new ServiceError(400, 'start_date cannot be empty.');
    update.start_date = patch.start_date;
  }
  if (patch.end_date !== undefined) {
    const nextStart = update.start_date || plaque.start_date;
    if (patch.end_date !== null && patch.end_date !== '' && patch.end_date < nextStart) {
      throw new ServiceError(400, 'end_date must be on or after start_date.');
    }
    update.end_date = patch.end_date || null;
  }
  if (patch.is_public !== undefined) update.is_public = Boolean(patch.is_public);
  if (patch.requester_email !== undefined) {
    const email = normalizeEmail(patch.requester_email);
    if (!email || !email.includes('@')) throw new ServiceError(400, 'Valid requester_email is required.');
    update.requester_email = email;
  }
  if (patch.requester_name !== undefined) update.requester_name = String(patch.requester_name).trim() || null;
  if (patch.requester_phone !== undefined) update.requester_phone = String(patch.requester_phone).trim() || null;
  if (patch.media_url !== undefined) update.media_url = String(patch.media_url).trim() || null;

  const updated = await repo.updatePlaque(plaqueId, update);
  await repo.appendAuditLog({
    plaque_id: plaqueId,
    actor_email: actorEmail,
    action: 'edited',
    details: update,
  });

  return updated;
}

export async function bulkUpdatePlaques(repo, { ids, action, actorEmail, payment_method = 'zelle', reason = '' }, emailService = null) {
  if (!Array.isArray(ids) || ids.length === 0) {
    throw new ServiceError(400, 'ids array is required.');
  }
  const results = { updated: 0, skipped: 0, errors: [] };
  for (const id of ids) {
    try {
      if (action === 'approve') {
        await approvePlaque(repo, id, actorEmail, { overrideVolunteerLimit: false, emailService });
      } else if (action === 'unapprove') {
        await unapprovePlaque(repo, id, actorEmail);
      } else if (action === 'reject') {
        await rejectPlaque(repo, id, actorEmail, reason);
      } else if (action === 'mark_paid') {
        await updatePlaquePayment(repo, id, actorEmail, { payment_status: 'paid', payment_method });
      } else if (action === 'mark_unpaid') {
        await updatePlaquePayment(repo, id, actorEmail, { payment_status: 'unpaid', payment_method: null });
      } else if (action === 'hide') {
        await setPlaqueVisibility(repo, id, actorEmail, false);
      } else if (action === 'unhide') {
        await setPlaqueVisibility(repo, id, actorEmail, true);
      } else {
        throw new ServiceError(400, `Unsupported bulk action: ${action}`);
      }
      results.updated += 1;
    } catch (err) {
      results.skipped += 1;
      results.errors.push({ id, error: err.message });
    }
  }
  return results;
}

function toLegacyDate(isoDate) {
  if (!isoDate) return 'Permanent';
  const [yyyy, mm, dd] = isoDate.split('-');
  return `${mm}/${dd}/${yyyy}`;
}

export async function getTvFeed(repo, tvKey, todayIso = new Date().toISOString().slice(0, 10)) {
  const config = await repo.getTvConfig(tvKey);
  if (!config) throw new ServiceError(404, `Unknown TV configuration: ${tvKey}`);

  const active = await repo.listActiveFeedPlaques(todayIso);
  const allowedTypes = new Set(config.type_order || []);

  const filtered = active.filter((p) => {
    if (!allowedTypes.has(p.type_key)) return false;
    if (config.temple_code !== 'ALL' && !(p.locations || []).includes(config.temple_code)) return false;
    if (config.exclude_events && p.event_id !== null) return false;
    return true;
  });

  // Map to the exact shape expected by the TV frontend
  const plaques = filtered.map((p) => ({
    id: p.id,
    beneficiary: p.beneficiary,
    sponsor: p.sponsor,
    type: p.type_key,
    locations: p.locations,
    requestDate: toLegacyDate(p.start_date),
    expiryDate: toLegacyDate(p.end_date),
    eventName: p.event_name || '',
    searchable: true,
    mediaUrl: p.media_url || '',
    showOnTv: p.is_public,
  }));

  const digestPayload = JSON.stringify({ config, plaques });
  const versionHash = crypto.createHash('sha256').update(digestPayload).digest('hex').slice(0, 16);

  return { config, plaques, versionHash };
}
