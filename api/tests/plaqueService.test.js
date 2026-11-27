import test from 'node:test';
import assert from 'node:assert/strict';
import { InMemoryPlaqueRepository } from '../src/repositories/PlaqueRepository.js';
import { InMemoryEmailService } from '../src/services/emailService.js';
import {
  listAndPruneScheduleRules,
  saveScheduleRule,
  detectScheduleConflicts,
  getRuleSpecificity,
} from '../src/services/scheduleService.js';
import {
  submitPlaqueRequest,
  listAdminPlaques,
  approvePlaque,
  unapprovePlaque,
  updatePlaquePayment,
  setPlaqueVisibility,
  editPlaque,
  bulkUpdatePlaques,
  getTvFeed,
  submitPlaqueUpdateRequest,
  approvePlaqueUpdateRequest,
  updateUpdateRequestPayment,
  getPlaqueHistory,
  listApproverUsers,
  saveApproverUser,
  removeApproverUser,
  listAdminEvents,
  saveEvent,
  withdrawPlaqueRequest,
  withdrawPlaqueUpdateRequest,
  ServiceError,
} from '../src/services/plaqueService.js';

test('requires email and creates pending plaque hidden from TV feed until approved', async () => {
  const repo = new InMemoryPlaqueRepository();

  await assert.rejects(
    () => submitPlaqueRequest(repo, { beneficiary: 'Alice', type_key: 'mmb', requester_email: '' }),
    (err) => err instanceof ServiceError && err.status === 400
  );

  const res = await submitPlaqueRequest(repo, {
    beneficiary: 'Alice',
    sponsor: 'Bob',
    type_key: 'mmb',
    duration_kind: 'months',
    months: 3,
    start_date: '2026-11-01',
    locations: ['DTT'],
    requester_email: 'Bob@Example.com',
  });

  assert.equal(res.plaque.approval_status, 'pending');
  assert.equal(res.plaque.payment_status, 'unpaid');
  assert.equal(res.plaque.requester_email, 'bob@example.com');
  assert.equal(res.plaque.end_date, '2027-01-31');

  const feedBefore = await getTvFeed(repo, 'dtttv1', '2026-11-26');
  assert.equal(feedBefore.plaques.length, 0);

  await updatePlaquePayment(repo, res.plaque.id, 'admin@bodhilight.org', {
    payment_status: 'paid',
    payment_method: 'zelle',
    payment_reference: 'ZELLE-123',
  });
  await approvePlaque(repo, res.plaque.id, 'admin@bodhilight.org');

  const feedAfter = await getTvFeed(repo, 'dtttv1', '2026-11-26');
  assert.equal(feedAfter.plaques.length, 1);
  assert.equal(feedAfter.plaques[0].id, res.plaque.id);
});

test('non-public plaques and hidden plaques never appear on TV feed and change versionHash', async () => {
  const repo = new InMemoryPlaqueRepository();
  const res = await submitPlaqueRequest(repo, {
    beneficiary: 'Private Person',
    type_key: 'mmb',
    duration_kind: 'permanent',
    start_date: '2026-11-01',
    locations: ['DTT'],
    is_public: true,
    requester_email: 'user@example.com',
  });
  await approvePlaque(repo, res.plaque.id, 'admin@bodhilight.org');

  const feed1 = await getTvFeed(repo, 'dtttv1', '2026-11-26');
  assert.equal(feed1.plaques.length, 1);

  await setPlaqueVisibility(repo, res.plaque.id, 'admin@bodhilight.org', false);
  const feed2 = await getTvFeed(repo, 'dtttv1', '2026-11-26');
  assert.equal(feed2.plaques.length, 0);
  assert.notEqual(feed1.versionHash, feed2.versionHash);
});

test('expired temporary plaques stop appearing on TV feed', async () => {
  const repo = new InMemoryPlaqueRepository();
  const res = await submitPlaqueRequest(repo, {
    beneficiary: 'Temp Plaque',
    type_key: 'ayw',
    duration_kind: 'days',
    days: 5,
    start_date: '2026-11-01',
    locations: ['DTT'],
    requester_email: 'user@example.com',
  });
  await approvePlaque(repo, res.plaque.id, 'admin@bodhilight.org');

  const activeFeed = await getTvFeed(repo, 'dtttv1', '2026-11-05');
  assert.equal(activeFeed.plaques.length, 1);

  const expiredFeed = await getTvFeed(repo, 'dtttv1', '2026-11-06');
  assert.equal(expiredFeed.plaques.length, 0);
});

test('volunteer free plaques allow submission over 2 per event by email, flag approver, and require override', async () => {
  const repo = new InMemoryPlaqueRepository();
  const ev = await repo.createEvent({
    name: '2026 Ullambana Dharma Assembly',
    location_override: 'DTT',
    start_date: '2026-11-20',
    end_date: '2026-11-30',
    allow_volunteer_free: true,
    volunteer_free_limit: 2,
  });

  const submitFree = (name) =>
    submitPlaqueRequest(repo, {
      beneficiary: name,
      type_key: 'rebirth',
      duration_kind: 'event',
      event_id: ev.id,
      is_volunteer_free: true,
      requester_email: 'Volunteer@BLI.org',
    });

  const r1 = await submitFree('Ancestor 1');
  const r2 = await submitFree('Ancestor 2');
  const r3 = await submitFree('Ancestor 3');

  assert.equal(r1.over_volunteer_limit, false);
  assert.equal(r2.over_volunteer_limit, false);
  assert.equal(r3.over_volunteer_limit, true);
  assert.equal(r3.volunteer_free_count, 3);

  const adminRows = await listAdminPlaques(repo, { over_volunteer_limit: true });
  assert.equal(adminRows.length, 3);

  await assert.rejects(
    () => approvePlaque(repo, r3.plaque.id, 'admin@bodhilight.org'),
    (err) => err instanceof ServiceError && err.status === 409
  );

  const overridden = await approvePlaque(repo, r3.plaque.id, 'admin@bodhilight.org', {
    overrideVolunteerLimit: true,
  });
  assert.equal(overridden.approval_status, 'approved');
  assert.equal(overridden.volunteer_limit_overridden, true);
});

test('sends confirmation email on request and approval email on approve', async () => {
  const repo = new InMemoryPlaqueRepository();
  const emailService = new InMemoryEmailService();

  const res = await submitPlaqueRequest(
    repo,
    {
      beneficiary: 'Email Test',
      type_key: 'mmb',
      duration_kind: 'months',
      months: 1,
      start_date: '2026-11-01',
      locations: ['DTT'],
      requester_email: 'Donor@Example.com',
    },
    emailService
  );

  assert.equal(emailService.sent.length, 1);
  assert.equal(emailService.sent[0].type, 'request_confirmation');
  assert.equal(emailService.sent[0].to, 'donor@example.com');

  await approvePlaque(repo, res.plaque.id, 'admin@bodhilight.org', { emailService });

  assert.equal(emailService.sent.length, 2);
  assert.equal(emailService.sent[1].type, 'approval_notification');
  assert.equal(emailService.sent[1].to, 'donor@example.com');
});

test('editPlaque updates fields, logs audit entry, and updates TV feed versionHash', async () => {
  const repo = new InMemoryPlaqueRepository();
  const res = await submitPlaqueRequest(repo, {
    beneficiary: 'Typo Name',
    type_key: 'mmb',
    duration_kind: 'months',
    months: 1,
    start_date: '2026-11-27',
    locations: ['DTT'],
    requester_email: 'user@example.com',
  });
  await approvePlaque(repo, res.plaque.id, 'admin@bodhilight.org');

  const beforeFeed = await getTvFeed(repo, 'dtttv1', '2026-11-26');
  assert.equal(beforeFeed.plaques.length, 0);

  const edited = await editPlaque(repo, res.plaque.id, 'admin@bodhilight.org', {
    beneficiary: 'Corrected Name',
    start_date: '2026-11-26',
  });
  assert.equal(edited.beneficiary, 'Corrected Name');
  assert.equal(edited.start_date, '2026-11-26');

  const afterFeed = await getTvFeed(repo, 'dtttv1', '2026-11-26');
  assert.equal(afterFeed.plaques.length, 1);
  assert.equal(afterFeed.plaques[0].beneficiary, 'Corrected Name');
  assert.notEqual(beforeFeed.versionHash, afterFeed.versionHash);

  const unapproved = await unapprovePlaque(repo, res.plaque.id, 'admin@bodhilight.org');
  assert.equal(unapproved.approval_status, 'pending');
  const feedAfterUnapprove = await getTvFeed(repo, 'dtttv1', '2026-11-26');
  assert.equal(feedAfterUnapprove.plaques.length, 0);
});

test('schedule rules auto-prune past non-repeating dates, keep repeating, and detect specificity overrides', async () => {
  const repo = new InMemoryPlaqueRepository();

  // Past non-repeating rule -> should be auto-dropped
  await saveScheduleRule(repo, {
    id: 'past-1',
    name: 'Past Event',
    rule_scope: 'custom',
    repeat_kind: 'none',
    start_date: '2026-10-01',
    end_date: '2026-10-02',
    on_time: '05:00',
    off_time: '22:00',
  });

  // Yearly repeating rule whose anchor date is in the past -> should NOT be dropped
  await saveScheduleRule(repo, {
    id: 'yearly-1',
    name: 'Annual Retreat',
    rule_scope: 'custom',
    repeat_kind: 'yearly',
    start_date: '2025-11-25',
    end_date: '2025-11-30',
    on_time: '04:00',
    off_time: '22:30',
  });

  // Single-date rule overlapping Annual Retreat -> higher specificity, should override
  const single = await saveScheduleRule(repo, {
    id: 'single-1',
    name: 'Special Night',
    rule_scope: 'custom',
    repeat_kind: 'none',
    start_date: '2026-11-27',
    end_date: '2026-11-27',
    on_time: '06:00',
    off_time: '23:30',
  });

  const { rules, conflicts } = await listAndPruneScheduleRules(repo, '2026-11-26');
  assert.equal(rules.some((r) => r.id === 'past-1'), false);
  assert.equal(rules.some((r) => r.id === 'yearly-1'), true);
  assert.equal(rules.some((r) => r.id === 'single-1'), true);

  const yearly = rules.find((r) => r.id === 'yearly-1');
  assert.ok(getRuleSpecificity(single) > getRuleSpecificity(yearly));

  const conflict = conflicts.find((c) => c.winner_id === 'single-1' && c.loser_id === 'yearly-1');
  assert.ok(conflict, 'Expected conflict showing single-1 overrides yearly-1');
});

test('bulkUpdatePlaques approves, hides, and marks paid across multiple IDs', async () => {
  const repo = new InMemoryPlaqueRepository();
  const r1 = await submitPlaqueRequest(repo, { beneficiary: 'Bulk 1', type_key: 'mmb', duration_kind: 'permanent', start_date: '2026-11-26', locations: ['DTT'], requester_email: 'a@example.com' });
  const r2 = await submitPlaqueRequest(repo, { beneficiary: 'Bulk 2', type_key: 'mmb', duration_kind: 'permanent', start_date: '2026-11-26', locations: ['DTT'], requester_email: 'b@example.com' });

  const res = await bulkUpdatePlaques(repo, {
    ids: [r1.plaque.id, r2.plaque.id],
    action: 'approve',
    actorEmail: 'admin@bodhilight.org',
  });
  assert.equal(res.updated, 2);
  assert.equal(res.skipped, 0);

  const feed = await getTvFeed(repo, 'dtttv1', '2026-11-26');
  assert.equal(feed.plaques.length, 2);

  await bulkUpdatePlaques(repo, { ids: [r1.plaque.id], action: 'hide', actorEmail: 'admin@bodhilight.org' });
  const feedAfterHide = await getTvFeed(repo, 'dtttv1', '2026-11-26');
  assert.equal(feedAfterHide.plaques.length, 1);

  await bulkUpdatePlaques(repo, { ids: [r1.plaque.id], action: 'mark_paid', actorEmail: 'admin@bodhilight.org' });
  assert.equal((await repo.getPlaqueById(r1.plaque.id)).payment_status, 'paid');
  await bulkUpdatePlaques(repo, { ids: [r1.plaque.id], action: 'mark_unpaid', actorEmail: 'admin@bodhilight.org' });
  assert.equal((await repo.getPlaqueById(r1.plaque.id)).payment_status, 'unpaid');
});

test('User plaque update requests stay separate until approved, track payment, merge, and log history', async () => {
  const repo = new InMemoryPlaqueRepository();
  const created = await submitPlaqueRequest(repo, {
    requester_email: 'member@example.com',
    type_key: 'mmb',
    beneficiary: 'Original Name',
    sponsor: 'Original Sponsor',
    duration_kind: 'months',
    months: 1,
    start_date: '2026-11-26',
    locations: ['DTT'],
  });
  await approvePlaque(repo, created.plaque.id, 'admin@bodhilight.org');

  // 1. Name correction + extend 2 months
  const req1 = await submitPlaqueUpdateRequest(repo, created.plaque.id, 'member@example.com', {
    proposed_beneficiary: 'Corrected Name',
    extend_months: 2,
    notes: 'Fix typo and add 2 months',
  });
  assert.equal(req1.approval_status, 'pending');
  assert.equal(req1.payment_status, 'unpaid');

  // Original plaque remains unchanged while update request is pending
  const beforeMerge = await repo.getPlaqueById(created.plaque.id);
  assert.equal(beforeMerge.beneficiary, 'Original Name');
  assert.equal(beforeMerge.end_date, '2026-12-25');

  // Track update request payment separately
  await updateUpdateRequestPayment(repo, req1.id, 'admin@bodhilight.org', {
    payment_status: 'paid',
    payment_method: 'zelle',
  });
  assert.equal((await repo.getUpdateRequestById(req1.id)).payment_status, 'paid');

  // Approve & merge
  const merged = await approvePlaqueUpdateRequest(repo, req1.id, 'admin@bodhilight.org');
  assert.equal(merged.plaque.beneficiary, 'Corrected Name');
  assert.equal(merged.plaque.end_date, '2027-02-25');

  // 2. Request Hide (no payment required) & approve
  const reqHide = await submitPlaqueUpdateRequest(repo, created.plaque.id, 'member@example.com', {
    proposed_is_public: false,
    notes: 'Temporarily hide',
  });
  assert.equal(reqHide.update_kind, 'hide');
  assert.equal(reqHide.payment_status, 'not_required');
  const mergedHide = await approvePlaqueUpdateRequest(repo, reqHide.id, 'admin@bodhilight.org');
  assert.equal(mergedHide.plaque.is_public, false);

  // 3. Request Unhide & approve
  const reqUnhide = await submitPlaqueUpdateRequest(repo, created.plaque.id, 'member@example.com', {
    proposed_is_public: true,
    notes: 'Show again',
  });
  assert.equal(reqUnhide.update_kind, 'unhide');
  const mergedUnhide = await approvePlaqueUpdateRequest(repo, reqUnhide.id, 'admin@bodhilight.org');
  assert.equal(mergedUnhide.plaque.is_public, true);

  // 4. Convert to permanent
  const req2 = await submitPlaqueUpdateRequest(repo, created.plaque.id, 'member@example.com', {
    make_permanent: true,
    notes: 'Upgrade to permanent',
  });
  assert.equal(req2.update_kind, 'make_permanent');
  const mergedPerm = await approvePlaqueUpdateRequest(repo, req2.id, 'admin@bodhilight.org');
  assert.equal(mergedPerm.plaque.duration_kind, 'permanent');
  assert.equal(mergedPerm.plaque.end_date, null);

  // Modification history contains update_requested and update_merged with before/after
  const history = await getPlaqueHistory(repo, created.plaque.id, 'member@example.com', false);
  const actions = history.history.map((h) => h.action);
  assert.ok(actions.includes('update_requested'));
  assert.ok(actions.includes('update_merged'));
  const mergeLog = history.history.find((h) => h.action === 'update_merged');
  const details = typeof mergeLog.details === 'string' ? JSON.parse(mergeLog.details) : mergeLog.details;
  assert.ok(details.before);
  assert.ok(details.after);
});

test('Admin user management adds, updates, removes, and prevents self-removal', async () => {
  const repo = new InMemoryPlaqueRepository();
  const initial = await listApproverUsers(repo);
  assert.equal(initial.length, 1);

  await saveApproverUser(repo, 'admin@bodhilight.org', {
    email: 'helper@bodhilight.org',
    display_name: 'Helper',
    role: 'approver',
  });
  assert.equal((await listApproverUsers(repo)).length, 2);

  await assert.rejects(
    () => removeApproverUser(repo, 'admin@bodhilight.org', 'admin@bodhilight.org'),
    (err) => err instanceof ServiceError && err.status === 400
  );

  await assert.rejects(
    () => saveApproverUser(repo, 'admin@bodhilight.org', { email: 'admin@bodhilight.org', role: 'approver', is_active: true }),
    (err) => err instanceof ServiceError && err.status === 400
  );

  await assert.rejects(
    () => removeApproverUser(repo, 'other-admin@bodhilight.org', 'admin@bodhilight.org'),
    (err) => err instanceof ServiceError && err.status === 400
  );

  await removeApproverUser(repo, 'admin@bodhilight.org', 'helper@bodhilight.org');
  assert.equal((await listApproverUsers(repo)).length, 1);
});

test('Sangha can create and update temple events with allowed types and max plaques', async () => {
  const repo = new InMemoryPlaqueRepository();
  const created = await saveEvent(repo, {
    name: 'Fo Qi 2026',
    description: 'Master YongHua is offering two plaques.',
    start_date: '2026-12-01',
    end_date: '2026-12-07',
    max_plaques_per_submission: 2,
    volunteer_free_limit: 2,
    allowed_types: ['mmb', 'rebirth', 'ayw'],
  });
  assert.equal(created.name, 'Fo Qi 2026');
  assert.equal(created.max_plaques_per_submission, 2);
  assert.ok(created.public_code && created.public_code.length === 10);
  const byCode = await repo.getEventById(created.public_code);
  assert.equal(byCode.id, created.id);

  const updated = await saveEvent(repo, {
    id: created.id,
    name: 'Fo Qi 2026 Updated',
    start_date: '2026-12-01',
    end_date: '2026-12-08',
    max_plaques_per_submission: 3,
  });
  assert.equal(updated.name, 'Fo Qi 2026 Updated');
  assert.equal(updated.max_plaques_per_submission, 3);
  assert.equal((await listAdminEvents(repo)).length, 1);
});

test('Users can withdraw their own pending plaque and update requests, but not approved ones', async () => {
  const repo = new InMemoryPlaqueRepository();
  const created = await submitPlaqueRequest(repo, {
    requester_email: 'member@example.com',
    type_key: 'mmb',
    beneficiary: 'Pending Bene',
    duration_kind: 'months',
    months: 1,
    start_date: '2026-11-26',
    locations: ['DTT'],
  });
  const withdrawn = await withdrawPlaqueRequest(repo, created.plaque.id, 'member@example.com');
  assert.equal(withdrawn.approval_status, 'withdrawn');

  await assert.rejects(
    () => withdrawPlaqueRequest(repo, created.plaque.id, 'member@example.com'),
    (err) => err instanceof ServiceError && err.status === 409
  );
  await assert.rejects(
    () => submitPlaqueUpdateRequest(repo, created.plaque.id, 'member@example.com', { proposed_beneficiary: 'Nope' }),
    (err) => err instanceof ServiceError && err.status === 409
  );

  const created2 = await submitPlaqueRequest(repo, {
    requester_email: 'member@example.com',
    type_key: 'mmb',
    beneficiary: 'Approved Bene',
    duration_kind: 'months',
    months: 1,
    start_date: '2026-11-26',
    locations: ['DTT'],
  });
  await approvePlaque(repo, created2.plaque.id, 'admin@bodhilight.org');
  const upd = await submitPlaqueUpdateRequest(repo, created2.plaque.id, 'member@example.com', {
    proposed_beneficiary: 'Changed Bene',
  });
  const withdrawnUpd = await withdrawPlaqueUpdateRequest(repo, upd.id, 'member@example.com');
  assert.equal(withdrawnUpd.approval_status, 'withdrawn');
});
