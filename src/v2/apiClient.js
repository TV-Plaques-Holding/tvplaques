import axios from 'axios';

const API_BASE = process.env.REACT_APP_API_BASE || '/api';

export async function fetchPublicMetadata() {
  const res = await axios.get(`${API_BASE}/public/metadata`);
  return res.data;
}

export async function submitPlaqueRequest(payload) {
  const res = await axios.post(`${API_BASE}/requests`, payload);
  return res.data;
}

export async function fetchAdminPlaques(params = {}, devEmail = '') {
  const headers = devEmail ? { 'x-dev-email': devEmail } : {};
  const res = await axios.get(`${API_BASE}/admin/plaques`, { params, headers });
  return res.data.plaques;
}

export async function approvePlaque(id, { overrideVolunteerLimit = false } = {}, devEmail = '') {
  const headers = devEmail ? { 'x-dev-email': devEmail } : {};
  const res = await axios.patch(
    `${API_BASE}/admin/plaques/${id}/approve`,
    { override_volunteer_limit: overrideVolunteerLimit },
    { headers }
  );
  return res.data.plaque;
}

export async function rejectPlaque(id, reason = '', devEmail = '') {
  const headers = devEmail ? { 'x-dev-email': devEmail } : {};
  const res = await axios.patch(
    `${API_BASE}/admin/plaques/${id}/reject`,
    { reason },
    { headers }
  );
  return res.data.plaque;
}

export async function updatePlaquePayment(id, paymentData, devEmail = '') {
  const headers = devEmail ? { 'x-dev-email': devEmail } : {};
  const res = await axios.patch(`${API_BASE}/admin/plaques/${id}/payment`, paymentData, { headers });
  return res.data.plaque;
}

export async function updatePlaqueVisibility(id, isPublic, devEmail = '') {
  const headers = devEmail ? { 'x-dev-email': devEmail } : {};
  const res = await axios.patch(
    `${API_BASE}/admin/plaques/${id}/visibility`,
    { is_public: isPublic },
    { headers }
  );
  return res.data.plaque;
}

export async function fetchTvConfigs(devEmail = '') {
  const headers = devEmail ? { 'x-dev-email': devEmail } : {};
  const res = await axios.get(`${API_BASE}/admin/tv-configs`, { headers });
  return res.data.configs;
}

export async function saveTvConfig(tvKey, config, devEmail = '') {
  const headers = devEmail ? { 'x-dev-email': devEmail } : {};
  const res = await axios.put(`${API_BASE}/admin/tv-configs/${tvKey}`, config, { headers });
  return res.data.config;
}
