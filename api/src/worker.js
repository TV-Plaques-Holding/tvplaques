import { D1PlaqueRepository } from './repositories/D1PlaqueRepository.js';
import { InMemoryPlaqueRepository } from './repositories/PlaqueRepository.js';
import { ResendEmailService } from './services/emailService.js';
import {
  ServiceError,
  normalizeEmail,
  submitPlaqueRequest,
  listAdminPlaques,
  approvePlaque,
  rejectPlaque,
  unapprovePlaque,
  updatePlaquePayment,
  setPlaqueVisibility,
  editPlaque,
  bulkUpdatePlaques,
  getTvFeed,
} from './services/plaqueService.js';
import {
  listAndPruneScheduleRules,
  saveScheduleRule,
} from './services/scheduleService.js';

function corsHeaders(env) {
  return {
    'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-dev-email, x-webhook-secret, If-None-Match',
  };
}

function json(status, body, env, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...corsHeaders(env),
      ...extraHeaders,
    },
  });
}

async function verifyGoogleIdToken(idToken, expectedClientId) {
  const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
  if (!res.ok) return null;
  const info = await res.json();
  if (info.email_verified !== 'true' && info.email_verified !== true) return null;
  if (expectedClientId && info.aud !== expectedClientId) return null;
  return normalizeEmail(info.email);
}

async function requireWorkerApprover(request, repo, env, allowedRoles = ['approver', 'treasurer', 'admin']) {
  const cfEmail = request.headers.get('cf-access-authenticated-user-email');
  const devEmail = (!env.DB || env.ALLOW_DEV_AUTH === 'true') ? request.headers.get('x-dev-email') : null;
  let bearerEmail = null;

  const authHeader = request.headers.get('authorization') || '';
  if (authHeader.startsWith('Bearer ')) {
    bearerEmail = await verifyGoogleIdToken(authHeader.slice(7).trim(), env.GOOGLE_CLIENT_ID);
  }

  const email = normalizeEmail(cfEmail || bearerEmail || devEmail || '');
  if (!email) {
    throw new ServiceError(401, 'Authentication required (Google Sign-In).');
  }
  const user = await repo.getApproverUser(email);
  if (!user || !allowedRoles.includes(user.role)) {
    throw new ServiceError(403, `Access denied for ${email}.`);
  }
  return user;
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(env) });
    }

    const url = new URL(request.url);
    const path = url.pathname;
    const repo = env.DB ? new D1PlaqueRepository(env.DB) : new InMemoryPlaqueRepository();
    const emailService = new ResendEmailService({
      apiKey: env.RESEND_API_KEY,
      fromEmail: env.FROM_EMAIL,
    });

    try {
      if (request.method === 'GET' && path === '/api/public/metadata') {
        const [plaqueTypes, events] = await Promise.all([
          repo.listPlaqueTypes({ activeOnly: true }),
          repo.listEvents({ activeOnly: true }),
        ]);
        return json(200, { plaqueTypes, events, temples: ['DTT', 'GF', 'WMT'] }, env);
      }

      if (request.method === 'POST' && path === '/api/requests') {
        const body = await request.json();
        const result = await submitPlaqueRequest(repo, body, emailService);
        return json(201, result, env);
      }

      if (request.method === 'GET' && path === '/api/tv/feed') {
        const tvKey = url.searchParams.get('tv') || 'dtttv1';
        const [feed, schedule] = await Promise.all([
          getTvFeed(repo, tvKey),
          listAndPruneScheduleRules(repo).catch(() => ({ rules: [] })),
        ]);
        const body = { ...feed, displaySchedule: schedule.rules };
        if (request.headers.get('if-none-match') === `"${feed.versionHash}"`) {
          return new Response(null, { status: 304, headers: corsHeaders(env) });
        }
        return json(200, body, env, { ETag: `"${feed.versionHash}"` });
      }

      if (request.method === 'GET' && path === '/api/admin/plaques') {
        await requireWorkerApprover(request, repo, env);
        const filters = {
          approval_status: url.searchParams.get('approval_status') || undefined,
          payment_status: url.searchParams.get('payment_status') || undefined,
          location: url.searchParams.get('location') || undefined,
          over_volunteer_limit: url.searchParams.get('over_volunteer_limit') === 'true',
        };
        const plaques = await listAdminPlaques(repo, filters);
        return json(200, { plaques }, env);
      }

      const approveMatch = path.match(/^\/api\/admin\/plaques\/([^/]+)\/approve$/);
      if (request.method === 'PATCH' && approveMatch) {
        const user = await requireWorkerApprover(request, repo, env);
        const body = await request.json().catch(() => ({}));
        const plaque = await approvePlaque(repo, approveMatch[1], user.email, {
          overrideVolunteerLimit: Boolean(body.override_volunteer_limit),
          emailService,
        });
        return json(200, { plaque }, env);
      }

      const rejectMatch = path.match(/^\/api\/admin\/plaques\/([^/]+)\/reject$/);
      if (request.method === 'PATCH' && rejectMatch) {
        const user = await requireWorkerApprover(request, repo, env);
        const body = await request.json().catch(() => ({}));
        const plaque = await rejectPlaque(repo, rejectMatch[1], user.email, body.reason || '');
        return json(200, { plaque }, env);
      }

      const unapproveMatch = path.match(/^\/api\/admin\/plaques\/([^/]+)\/unapprove$/);
      if (request.method === 'PATCH' && unapproveMatch) {
        const user = await requireWorkerApprover(request, repo, env);
        const plaque = await unapprovePlaque(repo, unapproveMatch[1], user.email);
        return json(200, { plaque }, env);
      }

      const paymentMatch = path.match(/^\/api\/admin\/plaques\/([^/]+)\/payment$/);
      if (request.method === 'PATCH' && paymentMatch) {
        const user = await requireWorkerApprover(request, repo, env, ['treasurer', 'admin', 'approver']);
        const body = await request.json();
        const plaque = await updatePlaquePayment(repo, paymentMatch[1], user.email, body);
        return json(200, { plaque }, env);
      }

      const visMatch = path.match(/^\/api\/admin\/plaques\/([^/]+)\/visibility$/);
      if (request.method === 'PATCH' && visMatch) {
        const user = await requireWorkerApprover(request, repo, env);
        const body = await request.json();
        const plaque = await setPlaqueVisibility(repo, visMatch[1], user.email, body.is_public);
        return json(200, { plaque }, env);
      }

      if (request.method === 'POST' && path === '/api/admin/plaques/bulk') {
        const user = await requireWorkerApprover(request, repo, env);
        const body = await request.json();
        const result = await bulkUpdatePlaques(
          repo,
          { ...body, actorEmail: user.email },
          emailService
        );
        return json(200, result, env);
      }

      const editMatch = path.match(/^\/api\/admin\/plaques\/([^/]+)$/);
      if (request.method === 'PATCH' && editMatch) {
        const user = await requireWorkerApprover(request, repo, env);
        const body = await request.json();
        const plaque = await editPlaque(repo, editMatch[1], user.email, body);
        return json(200, { plaque }, env);
      }

      if (request.method === 'GET' && path === '/api/admin/tv-configs') {
        await requireWorkerApprover(request, repo, env);
        const configs = await repo.listTvConfigs();
        return json(200, { configs }, env);
      }

      const tvMatch = path.match(/^\/api\/admin\/tv-configs\/([^/]+)$/);
      if (request.method === 'PUT' && tvMatch) {
        await requireWorkerApprover(request, repo, env, ['admin']);
        const body = await request.json();
        const config = await repo.upsertTvConfig(tvMatch[1], body);
        return json(200, { config }, env);
      }

      if (request.method === 'GET' && path === '/api/admin/schedule-rules') {
        await requireWorkerApprover(request, repo, env);
        const result = await listAndPruneScheduleRules(repo);
        return json(200, result, env);
      }

      if (request.method === 'POST' && path === '/api/admin/schedule-rules') {
        await requireWorkerApprover(request, repo, env, ['admin', 'approver']);
        const body = await request.json();
        const rule = await saveScheduleRule(repo, body);
        return json(200, { rule }, env);
      }

      const schedDelMatch = path.match(/^\/api\/admin\/schedule-rules\/([^/]+)$/);
      if (request.method === 'DELETE' && schedDelMatch) {
        await requireWorkerApprover(request, repo, env, ['admin', 'approver']);
        if (schedDelMatch[1] === 'default') {
          return json(400, { error: 'Default schedule rule cannot be deleted; modify it instead.' }, env);
        }
        await repo.deleteScheduleRule(schedDelMatch[1]);
        return json(200, { deleted: schedDelMatch[1] }, env);
      }

      if (request.method === 'POST' && path === '/api/webhooks/payment') {
        if (env.PAYMENT_WEBHOOK_SECRET && request.headers.get('x-webhook-secret') !== env.PAYMENT_WEBHOOK_SECRET) {
          return json(401, { error: 'Invalid webhook signature' }, env);
        }
        const body = await request.json();
        const plaque = await updatePlaquePayment(repo, body.plaque_id, 'payment-webhook', {
          payment_status: body.payment_status || 'paid',
          payment_method: body.payment_method || 'stripe',
          payment_reference: body.payment_reference || null,
          amount_cents: body.amount_cents ?? null,
        });
        return json(200, { plaque }, env);
      }

      if (request.method === 'POST' && path === '/api/webhooks/jotform') {
        const formData = await request.formData();
        const rawRequest = formData.get('rawRequest');
        const parsed = rawRequest ? JSON.parse(rawRequest) : Object.fromEntries(formData.entries());
        const result = await submitPlaqueRequest(
          repo,
          {
            requester_email: parsed.email || parsed.requester_email || 'jotform-import@bodhilight.org',
            requester_name: parsed.sponsorName || parsed.requester_name || '',
            beneficiary: parsed.beneficiaryName || parsed.beneficiary || '',
            sponsor: parsed.sponsorName || parsed.sponsor || '',
            type_key: (parsed.plaqueType || parsed.type_key || 'mmb').toLowerCase(),
            duration_kind: parsed.duration_kind || 'months',
            months: Number(parsed.months || 1),
            locations: parsed.locations || ['DTT'],
          },
          emailService
        );
        return json(201, result, env);
      }

      return json(404, { error: 'Not found' }, env);
    } catch (err) {
      if (err instanceof ServiceError) {
        return json(err.status, { error: err.message, details: err.details || null }, env);
      }
      return json(500, { error: 'Internal server error' }, env);
    }
  },
};
