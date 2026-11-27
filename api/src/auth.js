import { ServiceError, normalizeEmail } from './services/plaqueService.js';

/**
 * Extracts the authenticated user from Azure Static Web Apps' `x-ms-client-principal`
 * Google OAuth header, or falls back to `x-dev-email` / `DEV_APPROVER_EMAIL` only in local dev.
 */
export async function requireApprover(request, repo, allowedRoles = ['approver', 'treasurer', 'admin']) {
  let email = null;

  const principalHeader = request.headers.get('x-ms-client-principal');
  if (principalHeader) {
    try {
      const decoded = JSON.parse(Buffer.from(principalHeader, 'base64').toString('utf8'));
      email = normalizeEmail(decoded.userDetails);
    } catch {
      throw new ServiceError(401, 'Invalid client principal header.');
    }
  } else if (!process.env.AZURE_SQL_CONNECTION_STRING) {
    email = normalizeEmail(request.headers.get('x-dev-email') || process.env.DEV_APPROVER_EMAIL);
  }

  if (!email) {
    throw new ServiceError(401, 'Authentication required (Google OAuth).');
  }

  const user = await repo.getApproverUser(email);
  if (!user || !allowedRoles.includes(user.role)) {
    throw new ServiceError(403, `Access denied for ${email}.`);
  }

  return user;
}
