import test from 'node:test';
import assert from 'node:assert/strict';
import { InMemoryPlaqueRepository } from '../src/repositories/PlaqueRepository.js';
import { InMemoryEmailService } from '../src/services/emailService.js';
import {
  submitPlaqueRequest,
  listAdminPlaques,
  approvePlaque,
  updatePlaquePayment,
  setPlaqueVisibility,
  getTvFeed,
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
