import React, { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import {
  fetchMyPlaqueHistory,
  fetchMyPlaques,
  submitPlaqueUpdateRequest,
  withdrawMyPlaque,
  withdrawMyUpdateRequest,
} from './apiClient';

export default function MyPlaques() {
  const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  const googleClientId = process.env.REACT_APP_GOOGLE_CLIENT_ID || '';

  const [devEmail, setDevEmail] = useState(isLocalhost ? 'user@example.com' : '');
  const [signedInEmail, setSignedInEmail] = useState(() => window.sessionStorage?.getItem('bli_user_email') || '');
  const [authStatus, setAuthStatus] = useState('checking');
  const [plaques, setPlaques] = useState([]);
  const [updateRequests, setUpdateRequests] = useState([]);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const [updateTarget, setUpdateTarget] = useState(null);
  const [updateForm, setUpdateForm] = useState({
    proposed_beneficiary: '',
    proposed_sponsor: '',
    extend_months: '',
    make_permanent: false,
    notes: '',
  });
  const [historyData, setHistoryData] = useState(null);

  const loadMyData = async () => {
    setError('');
    try {
      const data = await fetchMyPlaques(devEmail);
      setPlaques(data.plaques || []);
      setUpdateRequests(data.updateRequests || []);
      setSignedInEmail(data.email || signedInEmail);
      setAuthStatus('authenticated');
    } catch (err) {
      const status = err.response?.status;
      if (status === 401 || status === 403) {
        setAuthStatus('unauthenticated');
        setError('Not logged in. Please sign in with Google to view your plaques.');
      } else {
        setError(err.response?.data?.error || err.message || 'Failed to load plaques.');
      }
    }
  };

  useEffect(() => {
    loadMyData();
  }, []);

  useEffect(() => {
    if (!googleClientId) return;
    if (document.getElementById('google-gsi-script')) return;
    const script = document.createElement('script');
    script.id = 'google-gsi-script';
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.google?.accounts?.id) {
        window.google.accounts.id.initialize({
          client_id: googleClientId,
          callback: (response) => {
            if (response?.credential) {
              window.sessionStorage.setItem('bli_id_token', response.credential);
              try {
                const payload = JSON.parse(atob(response.credential.split('.')[1]));
                window.sessionStorage.setItem('bli_user_email', payload.email || '');
                setSignedInEmail(payload.email || '');
              } catch {
                setSignedInEmail('');
              }
              loadMyData();
            }
          },
        });
      }
    };
    document.body.appendChild(script);
  }, [googleClientId]);

  const handleLoginClick = () => {
    if (isLocalhost) {
      loadMyData();
      return;
    }
    if (!googleClientId) {
      setError('Google Sign-In is not configured (REACT_APP_GOOGLE_CLIENT_ID missing).');
      return;
    }
    if (window.google?.accounts?.id) {
      window.google.accounts.id.prompt();
    }
  };

  const handleLogout = () => {
    window.sessionStorage.removeItem('bli_id_token');
    window.sessionStorage.removeItem('bli_user_email');
    setSignedInEmail('');
    setPlaques([]);
    setUpdateRequests([]);
    setAuthStatus('unauthenticated');
  };

  const openUpdateDialog = (p) => {
    setUpdateTarget(p);
    setUpdateForm({
      proposed_beneficiary: p.beneficiary || '',
      proposed_sponsor: p.sponsor || '',
      extend_months: '',
      make_permanent: false,
      toggle_visibility: false,
      notes: '',
    });
  };

  const handleQuickVisibilityRequest = async (p) => {
    setError('');
    setStatusMessage('');
    try {
      const nextPublic = !p.is_public;
      const created = await submitPlaqueUpdateRequest(
        p.id,
        {
          proposed_is_public: nextPublic,
          notes: nextPublic ? 'User requested to unhide plaque on TV' : 'User requested to hide plaque from TV',
        },
        devEmail
      );
      setStatusMessage(
        `${nextPublic ? 'Unhide' : 'Hide'} request ${created.id} submitted for Sangha approval.`
      );
      await loadMyData();
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Visibility request failed.');
    }
  };

  const handleSubmitUpdate = async () => {
    if (!updateTarget) return;
    setError('');
    setStatusMessage('');
    try {
      const payload = {
        proposed_beneficiary: updateForm.proposed_beneficiary,
        proposed_sponsor: updateForm.proposed_sponsor,
        extend_months: updateForm.extend_months ? Number(updateForm.extend_months) : null,
        make_permanent: updateForm.make_permanent,
        ...(updateForm.toggle_visibility ? { proposed_is_public: !updateTarget.is_public } : {}),
        notes: updateForm.notes,
      };
      const created = await submitPlaqueUpdateRequest(updateTarget.id, payload, devEmail);
      setUpdateTarget(null);
      setStatusMessage(`Update request ${created.id} submitted for Sangha approval.`);
      await loadMyData();
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Update request failed.');
    }
  };

  const openHistory = async (plaqueId) => {
    try {
      const data = await fetchMyPlaqueHistory(plaqueId, devEmail);
      setHistoryData(data);
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    }
  };

  const formatHistoryEntry = (entry) => {
    let d = null;
    if (entry.details) {
      if (typeof entry.details === 'string') {
        try {
          d = JSON.parse(entry.details);
        } catch {
          d = null;
        }
      } else if (typeof entry.details === 'object') {
        d = entry.details;
      }
    }

    const actionLabels = {
      created: 'Plaque Requested',
      approved: 'Approved',
      override_approved: 'Approved (Override)',
      rejected: 'Rejected',
      withdrawn: 'Withdrawn',
      unapproved: 'Approval Revoked',
      payment_updated: 'Payment Updated',
      visibility_changed: 'Visibility Changed',
      edited: 'Edited by Sangha',
      update_requested: 'Update Requested',
      update_merged: 'Update Approved & Applied',
      update_rejected: 'Update Rejected',
      update_withdrawn: 'Update Withdrawn',
      update_payment_updated: 'Update Payment Updated',
      email_sent: 'Email Sent',
      email_skipped: 'Email Not Sent',
      email_failed: 'Email Failed',
    };

    const label = actionLabels[entry.action] || String(entry.action || '').replace(/_/g, ' ');
    const lines = [];

    if (entry.action === 'created') {
      lines.push('Plaque request submitted.');
    } else if (entry.action === 'withdrawn') {
      lines.push('Plaque request was withdrawn by requester.');
    } else if (entry.action === 'update_withdrawn') {
      lines.push(`Update request${d?.update_request_id ? ` (${d.update_request_id})` : ''} was withdrawn by requester.`);
    } else if (entry.action === 'approved' || entry.action === 'override_approved') {
      lines.push(`Approved for TV display${d?.payment_status ? ` (Payment: ${d.payment_status})` : ''}.`);
    } else if (entry.action === 'rejected') {
      lines.push(d?.reason ? `Reason: ${d.reason}` : 'Plaque request was rejected.');
    } else if (entry.action === 'unapproved') {
      lines.push('Moved back to pending review.');
    } else if (entry.action === 'payment_updated') {
      lines.push(`Payment marked as ${d?.payment_status || 'updated'}${d?.payment_method ? ` (${d.payment_method})` : ''}.`);
    } else if (entry.action === 'visibility_changed') {
      lines.push(d?.is_public ? 'Set to Public (displayed on TV).' : 'Hidden from TV display.');
    } else if (entry.action === 'edited' && d) {
      if (d.beneficiary !== undefined) lines.push(`Beneficiary set to "${d.beneficiary}"`);
      if (d.sponsor !== undefined) lines.push(`Sponsor set to "${d.sponsor || '(none)'}"`);
      if (d.duration_kind !== undefined) lines.push(`Duration set to ${d.duration_kind}`);
      if (d.end_date !== undefined) lines.push(`End date set to ${d.end_date || 'Permanent'}`);
      if (d.is_public !== undefined) lines.push(`Visibility set to ${d.is_public ? 'Public (On TV)' : 'Hidden'}`);
      if (lines.length === 0) lines.push('Plaque details updated by Sangha.');
    } else if (entry.action === 'update_requested') {
      const kindText = String(d?.update_kind || 'update').replace(/_/g, ' ');
      lines.push(`Submitted ${kindText} request${d?.update_request_id ? ` (${d.update_request_id})` : ''}.`);
    } else if (entry.action === 'update_merged' && d?.before && d?.after) {
      const b = d.before;
      const a = d.after;
      if (b.beneficiary !== a.beneficiary) {
        lines.push(`Beneficiary: "${b.beneficiary}" → "${a.beneficiary}"`);
      }
      if (b.sponsor !== a.sponsor) {
        lines.push(`Sponsor: "${b.sponsor || '(none)'}" → "${a.sponsor || '(none)'}"`);
      }
      if (b.duration_kind !== a.duration_kind) {
        lines.push(`Duration: ${b.duration_kind} → ${a.duration_kind}`);
      }
      if (b.end_date !== a.end_date) {
        lines.push(`End Date: ${b.end_date || 'Permanent'} → ${a.end_date || 'Permanent'}`);
      }
      if (b.is_public !== a.is_public) {
        lines.push(`Visibility: ${b.is_public ? 'Public (On TV)' : 'Hidden'} → ${a.is_public ? 'Public (On TV)' : 'Hidden'}`);
      }
      if (lines.length === 0) lines.push('Update request approved and applied.');
    } else if (entry.action === 'update_rejected') {
      lines.push(d?.reason ? `Update rejected: ${d.reason}` : 'Update request was rejected.');
    } else if (entry.action === 'update_payment_updated') {
      lines.push(`Update request payment marked as ${d?.payment_status || 'updated'}${d?.payment_method ? ` (${d.payment_method})` : ''}.`);
    } else if (entry.action === 'email_sent' || entry.action === 'email_skipped' || entry.action === 'email_failed') {
      const kind = d?.email_type ? `${d.email_type} email` : 'Notification email';
      lines.push(
        entry.action === 'email_sent'
          ? `${kind} sent to ${d?.to || 'requester'}.`
          : entry.action === 'email_skipped'
            ? `${kind} was skipped.`
            : `${kind} failed to send.`
      );
    }

    return { label, lines: lines.length > 0 ? lines : ['Recorded'] };
  };

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Paper sx={{ p: 3 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
          <Typography variant="h4">My Plaque Requests</Typography>
          <Stack direction="row" spacing={1} alignItems="center">
            <Chip
              size="small"
              onClick={authStatus === 'unauthenticated' ? handleLoginClick : undefined}
              label={
                authStatus === 'authenticated'
                  ? `Signed in (${signedInEmail || devEmail})`
                  : authStatus === 'unauthenticated'
                    ? 'Not logged in'
                    : 'Checking session...'
              }
              color={authStatus === 'authenticated' ? 'success' : 'warning'}
            />
            {isLocalhost && (
              <TextField
                size="small"
                label="Dev Email"
                value={devEmail}
                onChange={(e) => setDevEmail(e.target.value)}
              />
            )}
            <Button variant="outlined" onClick={loadMyData}>Refresh</Button>
            {authStatus === 'authenticated' && (
              <Button
                variant="contained"
                onClick={() => {
                  window.location.href = '/?mode=request';
                }}
              >
                + New Plaque Request
              </Button>
            )}
            {authStatus !== 'authenticated' ? (
              <Button variant="contained" onClick={handleLoginClick}>Sign in with Google</Button>
            ) : (
              <Button variant="text" onClick={handleLogout}>Sign out</Button>
            )}
          </Stack>
        </Stack>

        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {statusMessage && <Alert severity="success" sx={{ mb: 2 }}>{statusMessage}</Alert>}

        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>ID</TableCell>
              <TableCell>Type</TableCell>
              <TableCell>Beneficiary / Sponsor</TableCell>
              <TableCell>Dates</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Payment</TableCell>
              <TableCell>Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {plaques.map((p) => (
              <TableRow key={p.id}>
                <TableCell>{p.id}</TableCell>
                <TableCell>{p.type_key}</TableCell>
                <TableCell>
                  <div><strong>{p.beneficiary}</strong></div>
                  <div>{p.sponsor}</div>
                </TableCell>
                <TableCell>{p.start_date} → {p.end_date || 'Permanent'}</TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'nowrap' }}>
                    <Chip
                      size="small"
                      label={p.approval_status}
                      color={p.approval_status === 'approved' ? 'success' : p.approval_status === 'rejected' ? 'error' : 'default'}
                    />
                    <Chip
                      size="small"
                      variant="outlined"
                      label={p.is_public ? 'Public (On TV)' : 'Hidden'}
                      color={p.is_public ? 'primary' : 'default'}
                    />
                  </Box>
                  {p.approval_status === 'rejected' && p.rejection_reason && (
                    <Typography variant="caption" color="error" display="block">
                      Reason: {p.rejection_reason}
                    </Typography>
                  )}
                </TableCell>
                <TableCell><Chip size="small" label={p.payment_status} color={p.payment_status === 'paid' || p.payment_status === 'not_required' ? 'success' : 'warning'} /></TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'nowrap' }}>
                    {p.approval_status !== 'withdrawn' && (() => {
                      const pendingVisReq = updateRequests.find(
                        (u) =>
                          u.plaque_id === p.id &&
                          u.approval_status === 'pending' &&
                          u.proposed_is_public !== null &&
                          u.proposed_is_public !== undefined
                      );
                      return (
                        <>
                          <Button size="small" variant="outlined" sx={{ whiteSpace: 'nowrap' }} onClick={() => openUpdateDialog(p)}>Request Update</Button>
                          <Button
                            size="small"
                            variant="outlined"
                            sx={{ whiteSpace: 'nowrap' }}
                            disabled={Boolean(pendingVisReq)}
                            color={pendingVisReq ? 'inherit' : (p.is_public ? 'warning' : 'success')}
                            onClick={() => handleQuickVisibilityRequest(p)}
                          >
                            {pendingVisReq
                              ? (pendingVisReq.proposed_is_public ? 'Unhide Requested' : 'Hide Requested')
                              : (p.is_public ? 'Request Hide' : 'Request Unhide')}
                          </Button>
                        </>
                      );
                    })()}
                    <Button size="small" sx={{ whiteSpace: 'nowrap' }} onClick={() => openHistory(p.id)}>History</Button>
                    {p.approval_status === 'pending' && (
                      <Button
                        size="small"
                        variant="outlined"
                        color="error"
                        sx={{ whiteSpace: 'nowrap' }}
                        onClick={async () => {
                          if (!window.confirm(`Withdraw pending plaque request ${p.id}?`)) return;
                          setError('');
                          setStatusMessage('');
                          try {
                            await withdrawMyPlaque(p.id, devEmail);
                            setStatusMessage(`Plaque request ${p.id} withdrawn.`);
                            await loadMyData();
                          } catch (err) {
                            setError(err.response?.data?.error || err.message || 'Failed to withdraw request.');
                          }
                        }}
                      >
                        Withdraw
                      </Button>
                    )}
                  </Box>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        {updateRequests.length > 0 && (
          <Box sx={{ mt: 4 }}>
            <Typography variant="h6" gutterBottom>My Update Requests</Typography>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Request ID</TableCell>
                  <TableCell>Plaque ID</TableCell>
                  <TableCell>Kind</TableCell>
                  <TableCell>Requested Changes</TableCell>
                  <TableCell>Payment</TableCell>
                  <TableCell>Approval</TableCell>
                  <TableCell>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {updateRequests.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell>{u.id}</TableCell>
                    <TableCell>{u.plaque_id}</TableCell>
                    <TableCell><Chip size="small" label={u.update_kind} /></TableCell>
                    <TableCell>
                      {u.proposed_beneficiary !== null && <div>Beneficiary: {u.proposed_beneficiary}</div>}
                      {u.proposed_sponsor !== null && <div>Sponsor: {u.proposed_sponsor}</div>}
                      {u.extend_months && <div>Extend +{u.extend_months} mo (to {u.proposed_end_date})</div>}
                      {u.make_permanent && <div>Convert to Permanent</div>}
                      {u.proposed_is_public !== null && u.proposed_is_public !== undefined && (
                        <div>Visibility: {u.proposed_is_public ? 'Unhide (Display on TV)' : 'Hide from TV'}</div>
                      )}
                    </TableCell>
                    <TableCell><Chip size="small" label={u.payment_status} color={u.payment_status === 'paid' || u.payment_status === 'not_required' ? 'success' : 'warning'} /></TableCell>
                    <TableCell>
                      <Chip size="small" label={u.approval_status} color={u.approval_status === 'approved' ? 'success' : u.approval_status === 'rejected' ? 'error' : 'default'} />
                      {u.approval_status === 'rejected' && u.rejection_reason && (
                        <Typography variant="caption" color="error" display="block">
                          Reason: {u.rejection_reason}
                        </Typography>
                      )}
                      {u.reviewed_at && (
                        <Typography variant="caption" color="text.secondary" display="block">
                          Reviewed: {String(u.reviewed_at).slice(0, 16).replace('T', ' ')}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      {u.approval_status === 'pending' && (
                        <Button
                          size="small"
                          variant="outlined"
                          color="error"
                          onClick={async () => {
                            if (!window.confirm(`Withdraw pending update request ${u.id}?`)) return;
                            setError('');
                            setStatusMessage('');
                            try {
                              await withdrawMyUpdateRequest(u.id, devEmail);
                              setStatusMessage(`Update request ${u.id} withdrawn.`);
                              await loadMyData();
                            } catch (err) {
                              setError(err.response?.data?.error || err.message || 'Failed to withdraw update request.');
                            }
                          }}
                        >
                          Withdraw
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        )}
      </Paper>

      <Dialog open={Boolean(updateTarget)} onClose={() => setUpdateTarget(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Request Update for Plaque {updateTarget?.id}</DialogTitle>
        {updateTarget && (
          <DialogContent>
            <Stack spacing={2} sx={{ mt: 1 }}>
              <TextField
                fullWidth
                label="Beneficiary Name"
                value={updateForm.proposed_beneficiary}
                onChange={(e) => setUpdateForm({ ...updateForm, proposed_beneficiary: e.target.value })}
              />
              <TextField
                fullWidth
                label="Sponsor Name"
                value={updateForm.proposed_sponsor}
                onChange={(e) => setUpdateForm({ ...updateForm, proposed_sponsor: e.target.value })}
              />
              {updateTarget.end_date && (
                <>
                  <TextField
                    fullWidth
                    type="number"
                    label="Extend Date Range (Add Months)"
                    inputProps={{ min: 1, max: 60 }}
                    disabled={updateForm.make_permanent}
                    value={updateForm.extend_months}
                    onChange={(e) => setUpdateForm({ ...updateForm, extend_months: e.target.value })}
                  />
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={updateForm.make_permanent}
                        onChange={(e) => setUpdateForm({ ...updateForm, make_permanent: e.target.checked, extend_months: '' })}
                      />
                    }
                    label="Convert Plaque to Permanent (requires approval & payment)"
                  />
                </>
              )}
              <FormControlLabel
                control={
                  <Checkbox
                    checked={Boolean(updateForm.toggle_visibility)}
                    onChange={(e) => setUpdateForm({ ...updateForm, toggle_visibility: e.target.checked })}
                  />
                }
                label={updateTarget.is_public ? 'Request to Hide Plaque from TV' : 'Request to Unhide Plaque on TV'}
              />
              <TextField
                fullWidth
                multiline
                rows={2}
                label="Notes for Approver (Optional)"
                value={updateForm.notes}
                onChange={(e) => setUpdateForm({ ...updateForm, notes: e.target.value })}
              />
            </Stack>
          </DialogContent>
        )}
        <DialogActions>
          <Button onClick={() => setUpdateTarget(null)}>Cancel</Button>
          <Button variant="contained" onClick={handleSubmitUpdate}>Submit Update Request</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(historyData)} onClose={() => setHistoryData(null)} maxWidth="md" fullWidth>
        <DialogTitle>Modification History — Plaque {historyData?.plaque?.id}</DialogTitle>
        <DialogContent>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>When</TableCell>
                <TableCell>Action</TableCell>
                <TableCell>Actor</TableCell>
                <TableCell>Details</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {(historyData?.history || []).map((h, idx) => {
                const formatted = formatHistoryEntry(h);
                return (
                  <TableRow key={h.id || idx}>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{String(h.created_at || '').slice(0, 16).replace('T', ' ')}</TableCell>
                    <TableCell><Chip size="small" label={formatted.label} /></TableCell>
                    <TableCell>{h.actor_email === 'system' ? 'System' : h.actor_email}</TableCell>
                    <TableCell sx={{ fontSize: '0.82rem' }}>
                      {formatted.lines.map((line, i) => (
                        <div key={i}>{line}</div>
                      ))}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setHistoryData(null)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
