import axios from 'axios';

const API_BASE = process.env.REACT_APP_API_BASE || '/api';

function buildAdminHeaders(devEmail = '') {
  const headers = {};
  if (devEmail) headers['x-dev-email'] = devEmail;
  const idToken = window.sessionStorage?.getItem('bli_id_token');
  if (idToken) headers.Authorization = `Bearer ${idToken}`;
  return headers;
}

export async function fetchPublicMetadata() {
  const res = await axios.get(`${API_BASE}/public/metadata`);
  return res.data;
}

export async function submitPlaqueRequest(payload) {
  const res = await axios.post(`${API_BASE}/requests`, payload);
  return res.data;
}

export async function fetchAdminPlaques(params = {}, devEmail = '') {
  const res = await axios.get(`${API_BASE}/admin/plaques`, { params, headers: buildAdminHeaders(devEmail) });
  return res.data.plaques;
}

export async function approvePlaque(id, { overrideVolunteerLimit = false } = {}, devEmail = '') {
  const res = await axios.patch(
    `${API_BASE}/admin/plaques/${id}/approve`,
    { override_volunteer_limit: overrideVolunteerLimit },
    { headers: buildAdminHeaders(devEmail) }
  );
  return res.data.plaque;
}

export async function rejectPlaque(id, reason = '', devEmail = '') {
  const res = await axios.patch(
    `${API_BASE}/admin/plaques/${id}/reject`,
    { reason },
    { headers: buildAdminHeaders(devEmail) }
  );
  return res.data.plaque;
}

export async function unapprovePlaque(id, devEmail = '') {
  const res = await axios.patch(
    `${API_BASE}/admin/plaques/${id}/unapprove`,
    {},
    { headers: buildAdminHeaders(devEmail) }
  );
  return res.data.plaque;
}

export async function updatePlaquePayment(id, paymentData, devEmail = '') {
  const res = await axios.patch(`${API_BASE}/admin/plaques/${id}/payment`, paymentData, {
    headers: buildAdminHeaders(devEmail),
  });
  return res.data.plaque;
}

export async function updatePlaqueVisibility(id, isPublic, devEmail = '') {
  const res = await axios.patch(
    `${API_BASE}/admin/plaques/${id}/visibility`,
    { is_public: isPublic },
    { headers: buildAdminHeaders(devEmail) }
  );
  return res.data.plaque;
}

export async function editPlaque(id, patch, devEmail = '') {
  const res = await axios.patch(`${API_BASE}/admin/plaques/${id}`, patch, {
    headers: buildAdminHeaders(devEmail),
  });
  return res.data.plaque;
}

export async function bulkUpdatePlaques(payload, devEmail = '') {
  const res = await axios.post(`${API_BASE}/admin/plaques/bulk`, payload, {
    headers: buildAdminHeaders(devEmail),
  });
  return res.data;
}

export async function fetchTvConfigs(devEmail = '') {
  const res = await axios.get(`${API_BASE}/admin/tv-configs`, { headers: buildAdminHeaders(devEmail) });
  return res.data.configs;
}

export async function saveTvConfig(tvKey, config, devEmail = '') {
  const res = await axios.put(`${API_BASE}/admin/tv-configs/${tvKey}`, config, {
    headers: buildAdminHeaders(devEmail),
  });
  return res.data.config;
}

export async function fetchScheduleRules(devEmail = '') {
  const res = await axios.get(`${API_BASE}/admin/schedule-rules`, {
    headers: buildAdminHeaders(devEmail),
  });
  return res.data;
}

export async function saveScheduleRule(rule, devEmail = '') {
  const res = await axios.post(`${API_BASE}/admin/schedule-rules`, rule, {
    headers: buildAdminHeaders(devEmail),
  });
  return res.data.rule;
}

export async function deleteScheduleRule(id, devEmail = '') {
  const res = await axios.delete(`${API_BASE}/admin/schedule-rules/${id}`, {
    headers: buildAdminHeaders(devEmail),
  });
  return res.data;
}

export async function fetchMyPlaques(devEmail = '') {
  const res = await axios.get(`${API_BASE}/my/plaques`, { headers: buildAdminHeaders(devEmail) });
  return res.data;
}

export async function submitPlaqueUpdateRequest(plaqueId, payload, devEmail = '') {
  const res = await axios.post(`${API_BASE}/my/plaques/${plaqueId}/update-requests`, payload, {
    headers: buildAdminHeaders(devEmail),
  });
  return res.data.updateRequest;
}

export async function fetchMyPlaqueHistory(plaqueId, devEmail = '') {
  const res = await axios.get(`${API_BASE}/my/plaques/${plaqueId}/history`, {
    headers: buildAdminHeaders(devEmail),
  });
  return res.data;
}

export async function withdrawMyPlaque(plaqueId, devEmail = '') {
  const res = await axios.post(`${API_BASE}/my/plaques/${plaqueId}/withdraw`, {}, {
    headers: buildAdminHeaders(devEmail),
  });
  return res.data.plaque;
}

export async function withdrawMyUpdateRequest(updateRequestId, devEmail = '') {
  const res = await axios.post(`${API_BASE}/my/update-requests/${updateRequestId}/withdraw`, {}, {
    headers: buildAdminHeaders(devEmail),
  });
  return res.data.updateRequest;
}

export async function fetchAdminUpdateRequests(approvalStatus = '', devEmail = '') {
  const params = approvalStatus ? { approval_status: approvalStatus } : {};
  const res = await axios.get(`${API_BASE}/admin/update-requests`, {
    params,
    headers: buildAdminHeaders(devEmail),
  });
  return res.data.updateRequests;
}

export async function approveUpdateRequest(id, devEmail = '') {
  const res = await axios.patch(`${API_BASE}/admin/update-requests/${id}/approve`, {}, {
    headers: buildAdminHeaders(devEmail),
  });
  return res.data;
}

export async function rejectUpdateRequest(id, reason = '', devEmail = '') {
  const res = await axios.patch(`${API_BASE}/admin/update-requests/${id}/reject`, { reason }, {
    headers: buildAdminHeaders(devEmail),
  });
  return res.data.updateRequest;
}

export async function updateUpdateRequestPayment(id, paymentData, devEmail = '') {
  const res = await axios.patch(`${API_BASE}/admin/update-requests/${id}/payment`, paymentData, {
    headers: buildAdminHeaders(devEmail),
  });
  return res.data.updateRequest;
}

export async function fetchAdminPlaqueHistory(plaqueId, devEmail = '') {
  const res = await axios.get(`${API_BASE}/admin/plaques/${plaqueId}/history`, {
    headers: buildAdminHeaders(devEmail),
  });
  return res.data;
}

export async function fetchAdminUsers(devEmail = '') {
  const res = await axios.get(`${API_BASE}/admin/users`, {
    headers: buildAdminHeaders(devEmail),
  });
  return res.data.users;
}

export async function saveAdminUser(userData, devEmail = '') {
  const res = await axios.post(`${API_BASE}/admin/users`, userData, {
    headers: buildAdminHeaders(devEmail),
  });
  return res.data.user;
}

export async function deleteAdminUser(email, devEmail = '') {
  const res = await axios.delete(`${API_BASE}/admin/users/${encodeURIComponent(email)}`, {
    headers: buildAdminHeaders(devEmail),
  });
  return res.data;
}

export async function fetchAdminEvents(devEmail = '') {
  const res = await axios.get(`${API_BASE}/admin/events`, {
    headers: buildAdminHeaders(devEmail),
  });
  return res.data.events;
}

export async function saveAdminEvent(eventData, devEmail = '') {
  const res = await axios.post(`${API_BASE}/admin/events`, eventData, {
    headers: buildAdminHeaders(devEmail),
  });
  return res.data.event;
}
