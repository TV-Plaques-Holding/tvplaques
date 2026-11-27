import { ServiceError } from './services/plaqueService.js';

export function jsonResponse(status, body, extraHeaders = {}) {
  return {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  };
}

export function handleError(err) {
  if (err instanceof ServiceError) {
    return jsonResponse(err.status, { error: err.message, details: err.details || null });
  }
  console.error('Unhandled API error:', err);
  return jsonResponse(500, { error: 'Internal server error' });
}
