import { app } from '@azure/functions';
import { getRepository } from '../repositories/index.js';
import { requireApprover } from '../auth.js';
import { jsonResponse, handleError } from '../httpHelpers.js';
import {
  submitPlaqueRequest,
  listAdminPlaques,
  approvePlaque,
  rejectPlaque,
  updatePlaquePayment,
  setPlaqueVisibility,
  getTvFeed,
} from '../services/plaqueService.js';

app.http('publicMetadata', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'public/metadata',
  handler: async () => {
    try {
      const repo = getRepository();
      const [plaqueTypes, events] = await Promise.all([
        repo.listPlaqueTypes({ activeOnly: true }),
        repo.listEvents({ activeOnly: true }),
      ]);
      return jsonResponse(200, {
        plaqueTypes,
        events,
        temples: ['DTT', 'GF', 'WMT'],
      });
    } catch (err) {
      return handleError(err);
    }
  },
});

app.http('createRequest', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'requests',
  handler: async (request) => {
    try {
      const repo = getRepository();
      const body = await request.json();
      const result = await submitPlaqueRequest(repo, body);
      return jsonResponse(201, result);
    } catch (err) {
      return handleError(err);
    }
  },
});

app.http('tvFeed', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'tv/feed',
  handler: async (request) => {
    try {
      const repo = getRepository();
      const tvKey = request.query.get('tv') || 'dtttv1';
      const feed = await getTvFeed(repo, tvKey);
      if (request.headers.get('if-none-match') === `"${feed.versionHash}"`) {
        return { status: 304 };
      }
      return jsonResponse(200, feed, { ETag: `"${feed.versionHash}"` });
    } catch (err) {
      return handleError(err);
    }
  },
});

app.http('adminListPlaques', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'admin/plaques',
  handler: async (request) => {
    try {
      const repo = getRepository();
      await requireApprover(request, repo);
      const filters = {
        approval_status: request.query.get('approval_status') || undefined,
        payment_status: request.query.get('payment_status') || undefined,
        location: request.query.get('location') || undefined,
        over_volunteer_limit: request.query.get('over_volunteer_limit') === 'true',
      };
      const items = await listAdminPlaques(repo, filters);
      return jsonResponse(200, { plaques: items });
    } catch (err) {
      return handleError(err);
    }
  },
});

app.http('adminApprovePlaque', {
  methods: ['PATCH'],
  authLevel: 'anonymous',
  route: 'admin/plaques/{id}/approve',
  handler: async (request) => {
    try {
      const repo = getRepository();
      const user = await requireApprover(request, repo);
      const body = await request.json().catch(() => ({}));
      const updated = await approvePlaque(repo, request.params.id, user.email, {
        overrideVolunteerLimit: Boolean(body.override_volunteer_limit),
      });
      return jsonResponse(200, { plaque: updated });
    } catch (err) {
      return handleError(err);
    }
  },
});

app.http('adminRejectPlaque', {
  methods: ['PATCH'],
  authLevel: 'anonymous',
  route: 'admin/plaques/{id}/reject',
  handler: async (request) => {
    try {
      const repo = getRepository();
      const user = await requireApprover(request, repo);
      const body = await request.json().catch(() => ({}));
      const updated = await rejectPlaque(repo, request.params.id, user.email, body.reason || '');
      return jsonResponse(200, { plaque: updated });
    } catch (err) {
      return handleError(err);
    }
  },
});

app.http('adminUpdatePayment', {
  methods: ['PATCH'],
  authLevel: 'anonymous',
  route: 'admin/plaques/{id}/payment',
  handler: async (request) => {
    try {
      const repo = getRepository();
      const user = await requireApprover(request, repo, ['treasurer', 'admin', 'approver']);
      const body = await request.json();
      const updated = await updatePlaquePayment(repo, request.params.id, user.email, body);
      return jsonResponse(200, { plaque: updated });
    } catch (err) {
      return handleError(err);
    }
  },
});

app.http('adminUpdateVisibility', {
  methods: ['PATCH'],
  authLevel: 'anonymous',
  route: 'admin/plaques/{id}/visibility',
  handler: async (request) => {
    try {
      const repo = getRepository();
      const user = await requireApprover(request, repo);
      const body = await request.json();
      const updated = await setPlaqueVisibility(repo, request.params.id, user.email, body.is_public);
      return jsonResponse(200, { plaque: updated });
    } catch (err) {
      return handleError(err);
    }
  },
});

app.http('adminTvConfigs', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'admin/tv-configs',
  handler: async (request) => {
    try {
      const repo = getRepository();
      await requireApprover(request, repo);
      const configs = await repo.listTvConfigs();
      return jsonResponse(200, { configs });
    } catch (err) {
      return handleError(err);
    }
  },
});

app.http('adminUpsertTvConfig', {
  methods: ['PUT'],
  authLevel: 'anonymous',
  route: 'admin/tv-configs/{tvKey}',
  handler: async (request) => {
    try {
      const repo = getRepository();
      await requireApprover(request, repo, ['admin']);
      const body = await request.json();
      const config = await repo.upsertTvConfig(request.params.tvKey, body);
      return jsonResponse(200, { config });
    } catch (err) {
      return handleError(err);
    }
  },
});

app.http('paymentWebhook', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'webhooks/payment',
  handler: async (request) => {
    try {
      const secret = process.env.PAYMENT_WEBHOOK_SECRET;
      if (secret && request.headers.get('x-webhook-secret') !== secret) {
        return jsonResponse(401, { error: 'Invalid webhook signature' });
      }
      const repo = getRepository();
      const body = await request.json();
      if (!body.plaque_id) {
        return jsonResponse(400, { error: 'plaque_id is required' });
      }
      const updated = await updatePlaquePayment(repo, body.plaque_id, 'payment-webhook', {
        payment_status: body.payment_status || 'paid',
        payment_method: body.payment_method || 'stripe',
        payment_reference: body.payment_reference || null,
        amount_cents: body.amount_cents ?? null,
      });
      return jsonResponse(200, { plaque: updated });
    } catch (err) {
      return handleError(err);
    }
  },
});
