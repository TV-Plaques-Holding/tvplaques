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
  FormControl,
  FormControlLabel,
  InputLabel,
  ListItemText,
  MenuItem,
  Paper,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TablePagination,
  TableRow,
  TableSortLabel,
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

  // Plaque table controls
  const [plaqueQuickView, setPlaqueQuickView] = useState('all');
  const [plaqueSearch, setPlaqueSearch] = useState('');
  const [plaqueSearchLogic, setPlaqueSearchLogic] = useState('AND');
  const [plaqueTypeFilter, setPlaqueTypeFilter] = useState([]);
  const [plaquePaymentFilter, setPlaquePaymentFilter] = useState([]);
  const [plaqueDateFrom, setPlaqueDateFrom] = useState('');
  const [plaqueDateTo, setPlaqueDateTo] = useState('');
  const [plaqueSortBy, setPlaqueSortBy] = useState('id');
  const [plaqueSortDir, setPlaqueSortDir] = useState('desc');
  const [plaquePage, setPlaquePage] = useState(0);
  const [plaqueRowsPerPage, setPlaqueRowsPerPage] = useState(10);

  // Update request table controls
  const [updQuickView, setUpdQuickView] = useState('all');
  const [updSearch, setUpdSearch] = useState('');
  const [updSearchLogic, setUpdSearchLogic] = useState('AND');
  const [updKindFilter, setUpdKindFilter] = useState([]);
  const [updPaymentFilter, setUpdPaymentFilter] = useState([]);
  const [updSortBy, setUpdSortBy] = useState('id');
  const [updSortDir, setUpdSortDir] = useState('desc');
  const [updPage, setUpdPage] = useState(0);
  const [updRowsPerPage, setUpdRowsPerPage] = useState(10);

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
    <Container maxWidth={false} sx={{ py: 3, px: { xs: 1.5, md: 3 } }}>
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

        {(() => {
          const d = new Date();
          const todayIso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          const isPlaqueActiveWindow = (p) => (!p.end_date || p.end_date >= todayIso);
          const matchesQuickView = (p, view) => {
            if (view === 'all') return true;
            if (view === 'pending') return p.approval_status === 'pending';
            if (view === 'approved') return p.approval_status === 'approved';
            if (view === 'showing_now') {
              return p.approval_status === 'approved' && Boolean(p.is_public) && p.start_date <= todayIso && isPlaqueActiveWindow(p);
            }
            if (view === 'showing_future') {
              return p.approval_status === 'approved' && Boolean(p.is_public) && p.start_date > todayIso;
            }
            if (view === 'withdrawn') return p.approval_status === 'withdrawn';
            if (view === 'hidden_active') {
              return p.approval_status === 'approved' && !p.is_public && isPlaqueActiveWindow(p);
            }
            return true;
          };

          const plaqueViews = [
            { key: 'all', label: `All (${plaques.length})`, color: 'primary' },
            { key: 'pending', label: `Pending (${plaques.filter((p) => matchesQuickView(p, 'pending')).length})`, color: 'warning' },
            { key: 'approved', label: `Approved (${plaques.filter((p) => matchesQuickView(p, 'approved')).length})`, color: 'success' },
            { key: 'showing_now', label: `Actively Showing (${plaques.filter((p) => matchesQuickView(p, 'showing_now')).length})`, color: 'success' },
            { key: 'showing_future', label: `Showing in Future (${plaques.filter((p) => matchesQuickView(p, 'showing_future')).length})`, color: 'info' },
            { key: 'withdrawn', label: `Withdrawn (${plaques.filter((p) => matchesQuickView(p, 'withdrawn')).length})`, color: 'inherit' },
            { key: 'hidden_active', label: `Hidden (${plaques.filter((p) => matchesQuickView(p, 'hidden_active')).length})`, color: 'secondary' },
          ];

          const searchTerms = plaqueSearch.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
          const filteredPlaques = plaques.filter((p) => {
            if (!matchesQuickView(p, plaqueQuickView)) return false;
            if (searchTerms.length > 0) {
              const hay = `${p.id} ${p.beneficiary} ${p.sponsor} ${p.type_key} ${p.event_name || ''}`.toLowerCase();
              const matched = plaqueSearchLogic === 'AND'
                ? searchTerms.every((t) => hay.includes(t))
                : searchTerms.some((t) => hay.includes(t));
              if (!matched) return false;
            }
            if (plaqueTypeFilter.length > 0 && !plaqueTypeFilter.includes(p.type_key)) return false;
            if (plaquePaymentFilter.length > 0) {
              const payBucket = (p.is_volunteer_free || p.payment_status === 'not_required') ? 'free' : p.payment_status;
              if (!plaquePaymentFilter.includes(payBucket)) return false;
            }
            if (plaqueDateFrom && p.end_date && p.end_date < plaqueDateFrom) return false;
            if (plaqueDateTo && p.start_date > plaqueDateTo) return false;
            return true;
          });

          const sortedPlaques = [...filteredPlaques].sort((a, b) => {
            const val = (item) => {
              if (plaqueSortBy === 'dates') return item.start_date || '';
              if (plaqueSortBy === 'status') return item.approval_status || '';
              if (plaqueSortBy === 'payment') return (item.is_volunteer_free || item.payment_status === 'not_required') ? 'free' : (item.payment_status || '');
              return String(item[plaqueSortBy] || '');
            };
            const cmp = val(a).localeCompare(val(b), undefined, { numeric: true, sensitivity: 'base' });
            return plaqueSortDir === 'asc' ? cmp : -cmp;
          });

          const pagedPlaques = sortedPlaques.slice(plaquePage * plaqueRowsPerPage, plaquePage * plaqueRowsPerPage + plaqueRowsPerPage);
          const togglePlaqueSort = (col) => {
            if (plaqueSortBy === col) {
              setPlaqueSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
            } else {
              setPlaqueSortBy(col);
              setPlaqueSortDir('asc');
            }
            setPlaquePage(0);
          };

          return (
            <>
              <Stack direction="row" spacing={1} sx={{ mb: 2 }} flexWrap="wrap" useFlexGap alignItems="center">
                {plaqueViews.map((qv) => (
                  <Button
                    key={qv.key}
                    size="small"
                    variant={plaqueQuickView === qv.key ? 'contained' : 'outlined'}
                    color={qv.color}
                    onClick={() => {
                      setPlaqueQuickView(qv.key);
                      setPlaquePage(0);
                    }}
                  >
                    {qv.label}
                  </Button>
                ))}
              </Stack>

              <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ mb: 2 }} alignItems={{ md: 'center' }} flexWrap="wrap">
                <TextField
                  size="small"
                  label="Search (comma-separated)"
                  value={plaqueSearch}
                  onChange={(e) => { setPlaqueSearch(e.target.value); setPlaquePage(0); }}
                  sx={{ minWidth: 220, flex: 1 }}
                />
                <FormControl size="small" sx={{ minWidth: 90 }}>
                  <InputLabel>Match</InputLabel>
                  <Select label="Match" value={plaqueSearchLogic} onChange={(e) => { setPlaqueSearchLogic(e.target.value); setPlaquePage(0); }}>
                    <MenuItem value="AND">AND</MenuItem>
                    <MenuItem value="OR">OR</MenuItem>
                  </Select>
                </FormControl>
                <FormControl size="small" sx={{ minWidth: 130 }}>
                  <InputLabel>Type</InputLabel>
                  <Select
                    multiple
                    label="Type"
                    value={plaqueTypeFilter}
                    onChange={(e) => { setPlaqueTypeFilter(e.target.value); setPlaquePage(0); }}
                    renderValue={(sel) => sel.join(', ')}
                  >
                    {['mmb', 'rebirth', 'ayw', 'wmmb', 'wrebirth', '49day', 'pre49'].map((t) => (
                      <MenuItem key={t} value={t}>
                        <Checkbox size="small" checked={plaqueTypeFilter.includes(t)} />
                        <ListItemText primary={t} />
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <FormControl size="small" sx={{ minWidth: 130 }}>
                  <InputLabel>Payment</InputLabel>
                  <Select
                    multiple
                    label="Payment"
                    value={plaquePaymentFilter}
                    onChange={(e) => { setPlaquePaymentFilter(e.target.value); setPlaquePage(0); }}
                    renderValue={(sel) => sel.join(', ')}
                  >
                    {['free', 'unpaid', 'paid'].map((pay) => (
                      <MenuItem key={pay} value={pay}>
                        <Checkbox size="small" checked={plaquePaymentFilter.includes(pay)} />
                        <ListItemText primary={pay} />
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <TextField
                  size="small"
                  type="date"
                  label="Active From"
                  InputLabelProps={{ shrink: true }}
                  value={plaqueDateFrom}
                  onChange={(e) => { setPlaqueDateFrom(e.target.value); setPlaquePage(0); }}
                  sx={{ width: 145 }}
                />
                <TextField
                  size="small"
                  type="date"
                  label="Active To"
                  InputLabelProps={{ shrink: true }}
                  value={plaqueDateTo}
                  onChange={(e) => { setPlaqueDateTo(e.target.value); setPlaquePage(0); }}
                  sx={{ width: 145 }}
                />
                <Button
                  size="small"
                  variant="outlined"
                  onClick={() => {
                    setPlaqueQuickView('all');
                    setPlaqueSearch('');
                    setPlaqueTypeFilter([]);
                    setPlaquePaymentFilter([]);
                    setPlaqueDateFrom('');
                    setPlaqueDateTo('');
                    setPlaquePage(0);
                  }}
                >
                  Reset
                </Button>
              </Stack>

              <Box sx={{ overflowX: 'auto' }}>
                <Table size="small" sx={{ '& td, & th': { px: 1, py: 0.75 } }}>
                  <TableHead>
                    <TableRow>
                      <TableCell>
                        <TableSortLabel active={plaqueSortBy === 'id'} direction={plaqueSortBy === 'id' ? plaqueSortDir : 'asc'} onClick={() => togglePlaqueSort('id')}>
                          ID
                        </TableSortLabel>
                      </TableCell>
                      <TableCell>
                        <TableSortLabel active={plaqueSortBy === 'type_key'} direction={plaqueSortBy === 'type_key' ? plaqueSortDir : 'asc'} onClick={() => togglePlaqueSort('type_key')}>
                          Type
                        </TableSortLabel>
                      </TableCell>
                      <TableCell>
                        <TableSortLabel active={plaqueSortBy === 'beneficiary'} direction={plaqueSortBy === 'beneficiary' ? plaqueSortDir : 'asc'} onClick={() => togglePlaqueSort('beneficiary')}>
                          Beneficiary / Sponsor
                        </TableSortLabel>
                      </TableCell>
                      <TableCell>
                        <TableSortLabel active={plaqueSortBy === 'dates'} direction={plaqueSortBy === 'dates' ? plaqueSortDir : 'asc'} onClick={() => togglePlaqueSort('dates')}>
                          Dates
                        </TableSortLabel>
                      </TableCell>
                      <TableCell>
                        <TableSortLabel active={plaqueSortBy === 'status'} direction={plaqueSortBy === 'status' ? plaqueSortDir : 'asc'} onClick={() => togglePlaqueSort('status')}>
                          Status
                        </TableSortLabel>
                      </TableCell>
                      <TableCell>
                        <TableSortLabel active={plaqueSortBy === 'payment'} direction={plaqueSortBy === 'payment' ? plaqueSortDir : 'asc'} onClick={() => togglePlaqueSort('payment')}>
                          Payment
                        </TableSortLabel>
                      </TableCell>
                      <TableCell>Actions</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {pagedPlaques.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} align="center" sx={{ py: 3, color: 'text.secondary' }}>
                          No matching plaque requests.
                        </TableCell>
                      </TableRow>
                    ) : pagedPlaques.map((p) => (
              <TableRow key={p.id}>
                <TableCell>{p.id}</TableCell>
                <TableCell>{p.type_key}</TableCell>
                <TableCell>
                  <div><strong>{p.beneficiary}</strong></div>
                  <div>{p.sponsor}</div>
                </TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap', fontSize: '0.82rem' }}>
                  <div>{p.start_date} →</div>
                  <div>{p.end_date || 'Permanent'}</div>
                </TableCell>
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
                <TableCell sx={{ whiteSpace: 'nowrap' }}>
                  <Chip
                    size="small"
                    label={p.is_volunteer_free || p.payment_status === 'not_required' ? 'Free' : p.payment_status}
                    color={
                      p.is_volunteer_free || p.payment_status === 'not_required'
                        ? 'info'
                        : p.payment_status === 'paid'
                          ? 'success'
                          : 'warning'
                    }
                  />
                </TableCell>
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
              </Box>
              <TablePagination
                component="div"
                count={sortedPlaques.length}
                page={plaquePage}
                onPageChange={(_, p) => setPlaquePage(p)}
                rowsPerPage={plaqueRowsPerPage}
                onRowsPerPageChange={(e) => { setPlaqueRowsPerPage(parseInt(e.target.value, 10)); setPlaquePage(0); }}
                rowsPerPageOptions={[10, 25, 50, 100]}
              />
            </>
          );
        })()}

        {updateRequests.length > 0 && (() => {
          const updViews = [
            { key: 'all', label: `All (${updateRequests.length})`, color: 'primary' },
            { key: 'pending', label: `Pending (${updateRequests.filter((u) => u.approval_status === 'pending').length})`, color: 'warning' },
            { key: 'approved', label: `Approved (${updateRequests.filter((u) => u.approval_status === 'approved').length})`, color: 'success' },
            { key: 'rejected', label: `Rejected (${updateRequests.filter((u) => u.approval_status === 'rejected').length})`, color: 'error' },
            { key: 'withdrawn', label: `Withdrawn (${updateRequests.filter((u) => u.approval_status === 'withdrawn').length})`, color: 'inherit' },
          ];
          const uTerms = updSearch.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
          const filteredUpd = updateRequests.filter((u) => {
            if (updQuickView !== 'all' && u.approval_status !== updQuickView) return false;
            if (uTerms.length > 0) {
              const hay = `${u.id} ${u.plaque_id} ${u.update_kind} ${u.proposed_beneficiary || ''} ${u.proposed_sponsor || ''} ${u.notes || ''}`.toLowerCase();
              const matched = updSearchLogic === 'AND' ? uTerms.every((t) => hay.includes(t)) : uTerms.some((t) => hay.includes(t));
              if (!matched) return false;
            }
            if (updKindFilter.length > 0 && !updKindFilter.includes(u.update_kind)) return false;
            if (updPaymentFilter.length > 0 && !updPaymentFilter.includes(u.payment_status)) return false;
            return true;
          });
          const sortedUpd = [...filteredUpd].sort((a, b) => {
            const cmp = String(a[updSortBy] || '').localeCompare(String(b[updSortBy] || ''), undefined, { numeric: true, sensitivity: 'base' });
            return updSortDir === 'asc' ? cmp : -cmp;
          });
          const pagedUpd = sortedUpd.slice(updPage * updRowsPerPage, updPage * updRowsPerPage + updRowsPerPage);
          const toggleUpdSort = (col) => {
            if (updSortBy === col) {
              setUpdSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
            } else {
              setUpdSortBy(col);
              setUpdSortDir('asc');
            }
            setUpdPage(0);
          };

          return (
          <Box sx={{ mt: 4 }}>
            <Typography variant="h6" gutterBottom>My Update Requests</Typography>
            <Stack direction="row" spacing={1} sx={{ mb: 2 }} flexWrap="wrap" useFlexGap alignItems="center">
              {updViews.map((qv) => (
                <Button
                  key={qv.key}
                  size="small"
                  variant={updQuickView === qv.key ? 'contained' : 'outlined'}
                  color={qv.color}
                  onClick={() => { setUpdQuickView(qv.key); setUpdPage(0); }}
                >
                  {qv.label}
                </Button>
              ))}
            </Stack>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ mb: 2 }} alignItems={{ md: 'center' }} flexWrap="wrap">
              <TextField
                size="small"
                label="Search Update Requests (comma-separated)"
                value={updSearch}
                onChange={(e) => { setUpdSearch(e.target.value); setUpdPage(0); }}
                sx={{ minWidth: 220, flex: 1 }}
              />
              <FormControl size="small" sx={{ minWidth: 90 }}>
                <InputLabel>Match</InputLabel>
                <Select label="Match" value={updSearchLogic} onChange={(e) => { setUpdSearchLogic(e.target.value); setUpdPage(0); }}>
                  <MenuItem value="AND">AND</MenuItem>
                  <MenuItem value="OR">OR</MenuItem>
                </Select>
              </FormControl>
              <FormControl size="small" sx={{ minWidth: 140 }}>
                <InputLabel>Kind</InputLabel>
                <Select
                  multiple
                  label="Kind"
                  value={updKindFilter}
                  onChange={(e) => { setUpdKindFilter(e.target.value); setUpdPage(0); }}
                  renderValue={(sel) => sel.join(', ')}
                >
                  {['correction', 'extend', 'make_permanent', 'hide', 'unhide', 'combined'].map((k) => (
                    <MenuItem key={k} value={k}>
                      <Checkbox size="small" checked={updKindFilter.includes(k)} />
                      <ListItemText primary={k} />
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <FormControl size="small" sx={{ minWidth: 140 }}>
                <InputLabel>Payment</InputLabel>
                <Select
                  multiple
                  label="Payment"
                  value={updPaymentFilter}
                  onChange={(e) => { setUpdPaymentFilter(e.target.value); setUpdPage(0); }}
                  renderValue={(sel) => sel.join(', ')}
                >
                  {['not_required', 'unpaid', 'paid'].map((pay) => (
                    <MenuItem key={pay} value={pay}>
                      <Checkbox size="small" checked={updPaymentFilter.includes(pay)} />
                      <ListItemText primary={pay} />
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <Button
                size="small"
                variant="outlined"
                onClick={() => {
                  setUpdQuickView('all');
                  setUpdSearch('');
                  setUpdKindFilter([]);
                  setUpdPaymentFilter([]);
                  setUpdPage(0);
                }}
              >
                Reset
              </Button>
            </Stack>
            <Box sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>
                    <TableSortLabel active={updSortBy === 'id'} direction={updSortBy === 'id' ? updSortDir : 'asc'} onClick={() => toggleUpdSort('id')}>
                      Request ID
                    </TableSortLabel>
                  </TableCell>
                  <TableCell>
                    <TableSortLabel active={updSortBy === 'plaque_id'} direction={updSortBy === 'plaque_id' ? updSortDir : 'asc'} onClick={() => toggleUpdSort('plaque_id')}>
                      Plaque ID
                    </TableSortLabel>
                  </TableCell>
                  <TableCell>
                    <TableSortLabel active={updSortBy === 'update_kind'} direction={updSortBy === 'update_kind' ? updSortDir : 'asc'} onClick={() => toggleUpdSort('update_kind')}>
                      Kind
                    </TableSortLabel>
                  </TableCell>
                  <TableCell>Requested Changes</TableCell>
                  <TableCell>
                    <TableSortLabel active={updSortBy === 'payment_status'} direction={updSortBy === 'payment_status' ? updSortDir : 'asc'} onClick={() => toggleUpdSort('payment_status')}>
                      Payment
                    </TableSortLabel>
                  </TableCell>
                  <TableCell>
                    <TableSortLabel active={updSortBy === 'approval_status'} direction={updSortBy === 'approval_status' ? updSortDir : 'asc'} onClick={() => toggleUpdSort('approval_status')}>
                      Approval
                    </TableSortLabel>
                  </TableCell>
                  <TableCell>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {pagedUpd.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} align="center" sx={{ py: 3, color: 'text.secondary' }}>
                      No matching update requests.
                    </TableCell>
                  </TableRow>
                ) : pagedUpd.map((u) => (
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
            <TablePagination
              component="div"
              count={sortedUpd.length}
              page={updPage}
              onPageChange={(_, p) => setUpdPage(p)}
              rowsPerPage={updRowsPerPage}
              onRowsPerPageChange={(e) => { setUpdRowsPerPage(parseInt(e.target.value, 10)); setUpdPage(0); }}
              rowsPerPageOptions={[10, 25, 50, 100]}
            />
          </Box>
          );
        })()}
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
