/**
 * Transactional Email Service ($0/month Resend REST API + In-Memory test implementation).
 */

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export class InMemoryEmailService {
  constructor() {
    this.sent = [];
  }

  async sendRequestConfirmation(plaque) {
    const msg = {
      type: 'request_confirmation',
      to: plaque.requester_email,
      subject: `Plaque Request Received (ID: ${plaque.id})`,
      plaque_id: plaque.id,
    };
    this.sent.push(msg);
    return { ok: true, id: `mem-${this.sent.length}` };
  }

  async sendApprovalNotification(plaque) {
    const msg = {
      type: 'approval_notification',
      to: plaque.requester_email,
      subject: `Plaque Approved (ID: ${plaque.id})`,
      plaque_id: plaque.id,
      payment_status: plaque.payment_status,
    };
    this.sent.push(msg);
    return { ok: true, id: `mem-${this.sent.length}` };
  }
}

export class ResendEmailService {
  constructor({ apiKey, fromEmail }) {
    this.apiKey = apiKey;
    this.fromEmail = fromEmail || 'BLI Plaques <plaques@bodhilight.org>';
  }

  async _send({ to, subject, html }) {
    if (!this.apiKey) {
      return { ok: false, skipped: true, reason: 'RESEND_API_KEY not configured' };
    }
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: this.fromEmail,
        to: [to],
        subject,
        html,
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Resend API error (${res.status}): ${text}`);
    }
    const data = await res.json();
    return { ok: true, id: data.id };
  }

  async sendRequestConfirmation(plaque) {
    const dates = plaque.end_date ? `${plaque.start_date} to ${plaque.end_date}` : `${plaque.start_date} (Permanent)`;
    const html = `
      <h2>Plaque Request Received</h2>
      <p>Thank you for submitting your plaque request. It is currently <strong>pending Sangha approval</strong>.</p>
      <ul>
        <li><strong>Request ID:</strong> ${escapeHtml(plaque.id)}</li>
        <li><strong>Type:</strong> ${escapeHtml(plaque.type_key)}</li>
        <li><strong>Beneficiary:</strong> ${escapeHtml(plaque.beneficiary || '(none)')}</li>
        <li><strong>Sponsor:</strong> ${escapeHtml(plaque.sponsor || '(none)')}</li>
        <li><strong>Dates:</strong> ${escapeHtml(dates)}</li>
        <li><strong>Locations:</strong> ${escapeHtml((plaque.locations || []).join(', '))}</li>
      </ul>
      <p>You will receive another email once your plaque is approved.</p>
    `;
    return this._send({
      to: plaque.requester_email,
      subject: `BLI Plaque Request Received (#${plaque.id})`,
      html,
    });
  }

  async sendApprovalNotification(plaque) {
    const dates = plaque.end_date ? `${plaque.start_date} to ${plaque.end_date}` : `${plaque.start_date} (Permanent)`;
    const paymentNote =
      plaque.payment_required && plaque.payment_status === 'unpaid'
        ? '<p><strong>Payment Note:</strong> Payment is still marked unpaid. Please complete your donation via Zelle, Check, or Cash and notify the temple treasurer.</p>'
        : '<p><strong>Payment Status:</strong> Confirmed / Not Required.</p>';
    const visibilityNote = plaque.is_public
      ? 'Your plaque is scheduled to display on the temple TV(s) during the active dates.'
      : 'As requested, this plaque is marked <strong>Non-Public</strong> and will not be displayed on temple TVs.';

    const html = `
      <h2>Plaque Request Approved</h2>
      <p>Your plaque request (#${escapeHtml(plaque.id)}) has been <strong>approved</strong>.</p>
      <ul>
        <li><strong>Beneficiary:</strong> ${escapeHtml(plaque.beneficiary || '(none)')}</li>
        <li><strong>Sponsor:</strong> ${escapeHtml(plaque.sponsor || '(none)')}</li>
        <li><strong>Active Dates:</strong> ${escapeHtml(dates)}</li>
      </ul>
      ${paymentNote}
      <p>${visibilityNote}</p>
    `;
    return this._send({
      to: plaque.requester_email,
      subject: `BLI Plaque Approved (#${plaque.id})`,
      html,
    });
  }
}
