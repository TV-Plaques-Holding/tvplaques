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
  Grid,
  InputLabel,
  MenuItem,
  Paper,
  Popover,
  Select,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TablePagination,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import FilterListIcon from '@mui/icons-material/FilterList';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import UnfoldMoreIcon from '@mui/icons-material/UnfoldMore';
import CloseIcon from '@mui/icons-material/Close';
import { PlaqueSelector } from '../SVGPlaqueCard';
import {
  approvePlaque,
  approveUpdateRequest,
  bulkUpdatePlaques,
  deleteAdminUser,
  deleteScheduleRule,
  editPlaque,
  fetchAdminPlaqueHistory,
  fetchAdminPlaques,
  fetchAdminEvents,
  fetchAdminUpdateRequests,
  fetchAdminUsers,
  fetchScheduleRules,
  fetchTvConfigs,
  rejectPlaque,
  rejectUpdateRequest,
  saveAdminEvent,
  saveAdminUser,
  saveScheduleRule,
  saveTvConfig,
  unapprovePlaque,
  updatePlaquePayment,
  updatePlaqueVisibility,
  updateUpdateRequestPayment,
} from './apiClient';

function formatEditPreviewDate(plaque) {
  if (!plaque) return '';
  if (plaque.is_permanent) return `P${plaque.id}`;
  const fmt = (iso) => {
    if (!iso || !iso.includes('-')) return '';
    const [yyyy, mm, dd] = iso.split('-');
    return `${mm}/${dd}/${yyyy}`;
  };
  return `${fmt(plaque.start_date)}-${fmt(plaque.end_date)}`;
}

export default function AdminConsole() {
  const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  const googleClientId = process.env.REACT_APP_GOOGLE_CLIENT_ID || '';
  const [tab, setTab] = useState(0);
  const [devEmail, setDevEmail] = useState(isLocalhost ? 'rayver@gmail.com' : '');
  const [signedInEmail, setSignedInEmail] = useState(() => window.sessionStorage?.getItem('bli_user_email') || '');
  const [authStatus, setAuthStatus] = useState('checking');
  const [plaques, setPlaques] = useState([]);
  const [updateRequests, setUpdateRequests] = useState([]);
  const [updatePayTarget, setUpdatePayTarget] = useState(null);
  const [updatePayMethod, setUpdatePayMethod] = useState('zelle');
  const [historyModal, setHistoryModal] = useState({ open: false, plaqueId: '', loading: false, plaque: null, logs: [] });
  const [adminUsers, setAdminUsers] = useState([]);
  const [canManageUsers, setCanManageUsers] = useState(false);
  const [userForm, setUserForm] = useState({ email: '', display_name: '', role: 'approver', is_active: true });
  const [events, setEvents] = useState([]);
  const [eventForm, setEventForm] = useState({
    id: null,
    name: '',
    description: '',
    start_date: '',
    end_date: '',
    max_plaques_per_submission: 2,
    volunteer_free_limit: 2,
    allow_volunteer_free: true,
    allowed_types: ['mmb', 'rebirth', 'ayw'],
    is_active: true,
  });
  const [tvConfigs, setTvConfigs] = useState([]);
  const activeAdminCount = adminUsers.filter((u) => u.is_active && u.role === 'admin').length;
  const isEditingSelf = Boolean(userForm.email && (signedInEmail || devEmail || '').toLowerCase() === userForm.email.trim().toLowerCase());
  const [scheduleRules, setScheduleRules] = useState([]);
  const [scheduleConflicts, setScheduleConflicts] = useState([]);
  const [defaultSchedule, setDefaultSchedule] = useState({ on_time: '03:50', off_time: '21:30' });
  const [newRule, setNewRule] = useState({
    name: '',
    on_time: '03:50',
    off_time: '22:00',
    start_date: new Date().toISOString().slice(0, 10),
    end_date: new Date().toISOString().slice(0, 10),
    repeat_kind: 'none',
  });
  const [editingPlaque, setEditingPlaque] = useState(null);
  const [markPaidTarget, setMarkPaidTarget] = useState(null); // { mode: 'single', plaque } | { mode: 'bulk', ids }
  const [paymentSource, setPaymentSource] = useState('');
  const [paymentRef, setPaymentRef] = useState('');
  const [confirmAction, setConfirmAction] = useState(null); // { kind: 'mark_unpaid'|'unapprove', mode: 'single'|'bulk', plaque?, ids? }
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  // Scale-friendly filtering, field search, pagination & bulk selection
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [searchField, setSearchField] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchLogic, setSearchLogic] = useState('OR'); // 'AND' | 'OR'
  const [filterApproval, setFilterApproval] = useState(['pending']); // Default to Pending review mode
  const [filterPayment, setFilterPayment] = useState([]); // multi-select OR
  const [filterType, setFilterType] = useState([]); // multi-select OR
  const [filterLocation, setFilterLocation] = useState([]); // multi-select OR
  const [filterVisibility, setFilterVisibility] = useState([]); // multi-select OR
  const [filterId, setFilterId] = useState('');
  const [filterIdLogic, setFilterIdLogic] = useState('OR');
  const [filterBene, setFilterBene] = useState('');
  const [filterBeneLogic, setFilterBeneLogic] = useState('AND');
  const [filterDates, setFilterDates] = useState({ kind: 'all', from: '', to: '' });
  const [filterCreated, setFilterCreated] = useState({ from: '', to: '' });
  const [filterPopover, setFilterPopover] = useState({ anchorEl: null, column: null });
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [sortBy, setSortBy] = useState('id');
  const [sortDir, setSortDir] = useState('desc');

  const loadData = async () => {
    setError('');
    try {
      const [pList, updList, cList, schedData, evList, usersRes] = await Promise.all([
        fetchAdminPlaques({}, devEmail),
        fetchAdminUpdateRequests('', devEmail),
        fetchTvConfigs(devEmail),
        fetchScheduleRules(devEmail),
        fetchAdminEvents(devEmail).catch(() => []),
        fetchAdminUsers(devEmail).then((u) => ({ ok: true, users: u })).catch(() => ({ ok: false, users: [] })),
      ]);
      setPlaques(pList);
      setUpdateRequests(updList || []);
      setTvConfigs(cList);
      setEvents(evList || []);
      setCanManageUsers(usersRes.ok);
      setAdminUsers(usersRes.users || []);
      setScheduleRules(schedData.rules || []);
      setScheduleConflicts(schedData.conflicts || []);
      const def = (schedData.rules || []).find((r) => r.rule_scope === 'default');
      if (def) {
        setDefaultSchedule({ on_time: def.on_time, off_time: def.off_time });
      }
      setAuthStatus('authenticated');
    } catch (err) {
      const status = err.response?.status;
      if (status === 401 || status === 403) {
        setAuthStatus('unauthenticated');
        setError(
          status === 403
            ? err.response?.data?.error || 'Your Google account is not in the approver allowlist.'
            : 'Not logged in. Click "Sign in with Google" to authenticate.'
        );
      } else {
        setError(err.response?.data?.error || err.message || 'Failed to load admin data.');
      }
    }
  };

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
              loadData();
            }
          },
        });
      }
    };
    document.body.appendChild(script);
  }, [googleClientId]);

  const handleLoginClick = () => {
    if (isLocalhost) {
      loadData();
      return;
    }
    if (!googleClientId) {
      setError('Google Sign-In is not configured yet (REACT_APP_GOOGLE_CLIENT_ID is missing in the build).');
      return;
    }
    if (window.google?.accounts?.id) {
      window.google.accounts.id.prompt();
    } else {
      setError('Google Sign-In script is still loading. Please try again in a moment.');
    }
  };

  const handleLogout = () => {
    window.sessionStorage.removeItem('bli_id_token');
    window.sessionStorage.removeItem('bli_user_email');
    setSignedInEmail('');
    setPlaques([]);
    setAuthStatus('unauthenticated');
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleApprove = async (p) => {
    try {
      await approvePlaque(p.id, { overrideVolunteerLimit: p.over_volunteer_limit }, devEmail);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    }
  };

  const openMarkPaidSingle = (p) => {
    setPaymentSource('');
    setPaymentRef('');
    setMarkPaidTarget({ mode: 'single', plaque: p });
  };

  const openMarkPaidBulk = () => {
    setPaymentSource('');
    setPaymentRef('');
    setMarkPaidTarget({ mode: 'bulk', ids: [...selectedIds] });
  };

  const handleConfirmMarkPaid = async () => {
    if (!markPaidTarget) return;
    const method = paymentSource || null;
    const ref = paymentRef.trim() || null;
    try {
      if (markPaidTarget.mode === 'single') {
        await updatePlaquePayment(
          markPaidTarget.plaque.id,
          { payment_status: 'paid', payment_method: method, payment_reference: ref },
          devEmail
        );
        setMarkPaidTarget(null);
        await loadData();
      } else {
        setMarkPaidTarget(null);
        await handleBulkAction('mark_paid', { payment_method: method });
      }
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    }
  };

  const handleMarkUnpaid = (p) => {
    setConfirmAction({ kind: 'mark_unpaid', mode: 'single', plaque: p });
  };

  const handleToggleVisibility = async (p) => {
    try {
      await updatePlaqueVisibility(p.id, !p.is_public, devEmail);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    }
  };

  const handleReject = async (p) => {
    try {
      await rejectPlaque(p.id, 'Rejected by approver', devEmail);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    }
  };

  const handleUnapprove = (p) => {
    setConfirmAction({ kind: 'unapprove', mode: 'single', plaque: p });
  };

  const handleExecuteConfirmAction = async () => {
    if (!confirmAction) return;
    const current = confirmAction;
    setConfirmAction(null);
    try {
      if (current.mode === 'single') {
        if (current.kind === 'mark_unpaid') {
          await updatePlaquePayment(current.plaque.id, { payment_status: 'unpaid', payment_method: null, payment_reference: null }, devEmail);
        } else if (current.kind === 'unapprove') {
          await unapprovePlaque(current.plaque.id, devEmail);
        }
        await loadData();
      } else {
        await handleBulkAction(current.kind);
      }
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    }
  };

  const openEditDialog = (p) => {
    setEditingPlaque({
      id: p.id,
      beneficiary: p.beneficiary || '',
      sponsor: p.sponsor || '',
      type_key: p.type_key || 'mmb',
      locations: p.locations || ['DTT'],
      start_date: p.start_date || '',
      end_date: p.end_date || '',
      is_permanent: !p.end_date,
      is_public: Boolean(p.is_public),
      requester_email: p.requester_email || '',
      payment_status: p.payment_status,
      over_volunteer_limit: p.over_volunteer_limit,
      volunteer_event_free_count: p.volunteer_event_free_count,
      volunteer_free_limit: p.volunteer_free_limit,
    });
  };

  const handleSaveEdit = async () => {
    if (!editingPlaque) return;
    try {
      await editPlaque(
        editingPlaque.id,
        {
          beneficiary: editingPlaque.beneficiary,
          sponsor: editingPlaque.sponsor,
          type_key: editingPlaque.type_key,
          locations: editingPlaque.locations,
          start_date: editingPlaque.start_date,
          end_date: editingPlaque.is_permanent ? null : editingPlaque.end_date,
          is_public: editingPlaque.is_public,
          requester_email: editingPlaque.requester_email,
        },
        devEmail
      );
      setEditingPlaque(null);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    }
  };

  const matchesTextTerms = (text, rawQuery, logic) => {
    const terms = String(rawQuery || '')
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    if (terms.length === 0) return true;
    const hay = String(text || '').toLowerCase();
    return logic === 'AND' ? terms.every((t) => hay.includes(t)) : terms.some((t) => hay.includes(t));
  };

  const toggleMulti = (setter, value) => {
    setter((prev) => (prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value]));
    setPage(0);
  };

  const filteredPlaques = plaques.filter((p) => {
    if (filterApproval.length > 0 && !filterApproval.includes(p.approval_status)) return false;
    if (filterPayment.length > 0 && !filterPayment.includes(p.payment_status)) return false;
    if (filterType.length > 0 && !filterType.includes(p.type_key)) return false;
    if (filterLocation.length > 0 && !filterLocation.some((loc) => (p.locations || []).includes(loc))) return false;
    if (filterVisibility.length > 0) {
      const visVal = p.is_public ? 'public' : 'hidden';
      if (!filterVisibility.includes(visVal)) return false;
    }
    if (!matchesTextTerms(p.id, filterId, filterIdLogic)) return false;
    if (!matchesTextTerms(`${p.beneficiary} ${p.sponsor} ${p.requester_email}`, filterBene, filterBeneLogic)) return false;

    if (filterDates.kind === 'permanent' && p.end_date) return false;
    if (filterDates.kind === 'temporary' && !p.end_date) return false;
    if (filterDates.from && p.end_date && p.end_date < filterDates.from) return false;
    if (filterDates.to && p.start_date && p.start_date > filterDates.to) return false;

    const createdDate = p.created_at ? String(p.created_at).slice(0, 10) : '';
    if (filterCreated.from && (!createdDate || createdDate < filterCreated.from)) return false;
    if (filterCreated.to && (!createdDate || createdDate > filterCreated.to)) return false;

    if (searchQuery.trim()) {
      const targetText =
        searchField === 'beneficiary'
          ? p.beneficiary
          : searchField === 'sponsor'
            ? p.sponsor
            : searchField === 'requester_email'
              ? p.requester_email
              : searchField === 'id'
                ? p.id
                : `${p.id} ${p.beneficiary} ${p.sponsor} ${p.requester_email}`;
      if (!matchesTextTerms(targetText, searchQuery, searchLogic)) return false;
    }
    return true;
  });

  const handleSort = (column) => {
    if (sortBy === column) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(column);
      setSortDir('asc');
    }
    setPage(0);
  };

  const sortedPlaques = [...filteredPlaques].sort((a, b) => {
    const dir = sortDir === 'asc' ? 1 : -1;
    const getVal = (p) => {
      if (sortBy === 'id') return String(p.id || '');
      if (sortBy === 'created_at') return String(p.created_at || '');
      if (sortBy === 'beneficiary') return String(p.beneficiary || '').toLowerCase();
      if (sortBy === 'dates') return String(p.start_date || '');
      if (sortBy === 'status') return String(p.approval_status || '');
      if (sortBy === 'payment') return String(p.payment_status || '');
      if (sortBy === 'type') return String(p.type_key || '');
      if (sortBy === 'locations') return (p.locations || []).join(',');
      return String(p.id || '');
    };
    return getVal(a).localeCompare(getVal(b)) * dir;
  });

  const pagedPlaques = sortedPlaques.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage);
  const selectedSet = new Set(selectedIds);
  const allOnPageSelected = pagedPlaques.length > 0 && pagedPlaques.every((p) => selectedSet.has(p.id));

  const toggleSelectOne = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectPage = (checked) => {
    if (checked) {
      const merged = new Set([...selectedIds, ...pagedPlaques.map((p) => p.id)]);
      setSelectedIds(Array.from(merged));
    } else {
      const pageIds = new Set(pagedPlaques.map((p) => p.id));
      setSelectedIds((prev) => prev.filter((id) => !pageIds.has(id)));
    }
  };

  const handleBulkAction = async (action, extraPayload = {}) => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    setError('');
    setStatusMessage('');
    let totalUpdated = 0;
    let totalSkipped = 0;
    try {
      // Chunk into batches of 15 to stay well within Cloudflare Worker's 50 D1 subrequests/invocation limit
      for (let i = 0; i < selectedIds.length; i += 15) {
        const chunk = selectedIds.slice(i, i + 15);
        const res = await bulkUpdatePlaques({ ids: chunk, action, ...extraPayload }, devEmail);
        totalUpdated += res.updated || 0;
        totalSkipped += res.skipped || 0;
      }
      setStatusMessage(`Bulk ${action}: ${totalUpdated} updated${totalSkipped ? `, ${totalSkipped} skipped` : ''}.`);
      setSelectedIds([]);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Bulk action failed.');
    } finally {
      setBulkBusy(false);
    }
  };

  const resetAllFilters = () => {
    setSearchField('all');
    setSearchQuery('');
    setSearchLogic('OR');
    setFilterApproval([]);
    setFilterPayment([]);
    setFilterType([]);
    setFilterLocation([]);
    setFilterVisibility([]);
    setFilterId('');
    setFilterIdLogic('OR');
    setFilterBene('');
    setFilterBeneLogic('AND');
    setFilterDates({ kind: 'all', from: '', to: '' });
    setFilterCreated({ from: '', to: '' });
    setSelectedIds([]);
    setPage(0);
  };

  const renderColumnHeader = (column, label, filterText, onClearFilter) => {
    const isSorted = sortBy === column;
    return (
      <TableCell sx={{ verticalAlign: 'top', whiteSpace: 'nowrap' }}>
        <Stack direction="row" alignItems="center" spacing={0.25}>
          <Box
            component="span"
            onClick={(e) => setFilterPopover({ anchorEl: e.currentTarget, column })}
            sx={{
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 0.4,
              fontWeight: 600,
              color: filterText ? '#1565c0' : 'inherit',
              '&:hover': { textDecoration: 'underline', color: '#1565c0' },
            }}
            title={`Click to filter ${label}`}
          >
            {label}
            <FilterListIcon sx={{ fontSize: 14, opacity: filterText ? 1 : 0.45 }} />
          </Box>
          <Box
            component="span"
            onClick={() => handleSort(column)}
            sx={{
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              ml: 0.25,
              color: isSorted ? '#1565c0' : 'text.secondary',
              '&:hover': { color: '#1565c0' },
            }}
            title={`Sort by ${label}`}
          >
            {isSorted ? (
              sortDir === 'asc' ? <ArrowUpwardIcon sx={{ fontSize: 15 }} /> : <ArrowDownwardIcon sx={{ fontSize: 15 }} />
            ) : (
              <UnfoldMoreIcon sx={{ fontSize: 15, opacity: 0.55 }} />
            )}
          </Box>
        </Stack>
        {filterText && (
          <Stack direction="row" alignItems="center" spacing={0.25} sx={{ mt: 0.25 }}>
            <Typography variant="caption" sx={{ color: '#2e7d32', fontWeight: 600, fontSize: '11px', lineHeight: 1.2 }}>
              {filterText}
            </Typography>
            <CloseIcon
              onClick={onClearFilter}
              sx={{ fontSize: 13, color: '#2e7d32', cursor: 'pointer', '&:hover': { color: '#d32f2f' } }}
              titleAccess="Clear filter"
            />
          </Stack>
        )}
      </TableCell>
    );
  };

  return (
    <Container maxWidth={false} sx={{ py: 3, px: { xs: 1.5, md: 3 } }}>
      <Paper sx={{ p: { xs: 2, md: 3 } }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
          <Typography variant="h4">Sangha Approval & Admin Console (v2)</Typography>
          <Stack direction="row" spacing={1} alignItems="center">
            <Chip
              size="small"
              onClick={authStatus === 'unauthenticated' ? handleLoginClick : undefined}
              label={
                authStatus === 'authenticated'
                  ? `Signed in${signedInEmail || devEmail ? ` (${signedInEmail || devEmail})` : ''}`
                  : authStatus === 'unauthenticated'
                    ? 'Not logged in'
                    : 'Checking session...'
              }
              color={authStatus === 'authenticated' ? 'success' : authStatus === 'unauthenticated' ? 'warning' : 'default'}
            />
            {isLocalhost && (
              <TextField
                size="small"
                label="Dev/Approver Email"
                placeholder="Not logged in"
                value={devEmail}
                onChange={(e) => setDevEmail(e.target.value)}
              />
            )}
            <Button variant="outlined" onClick={loadData}>Refresh</Button>
            {authStatus !== 'authenticated' ? (
              <Button variant="contained" onClick={handleLoginClick}>
                Sign in with Google
              </Button>
            ) : (
              <Button variant="text" onClick={handleLogout}>
                Sign out
              </Button>
            )}
          </Stack>
        </Stack>

        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {statusMessage && <Alert severity="success" sx={{ mb: 2 }}>{statusMessage}</Alert>}

        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2 }}>
          <Tab label={`Plaques (${filteredPlaques.length} / ${plaques.length})`} />
          <Tab label={`TV Display Configs (${tvConfigs.length})`} />
          <Tab label={`Display ON/OFF Schedule (${scheduleRules.length})`} />
          <Tab label={`Events (${events.length})`} />
          {canManageUsers && <Tab label={`Admin Users (${adminUsers.length})`} />}
        </Tabs>

        {tab === 0 && (
          <Box>
            {(() => {
              const pendingCount = plaques.filter((p) => p.approval_status === 'pending').length;
              const approvedCount = plaques.filter((p) => p.approval_status === 'approved').length;
              const rejectedCount = plaques.filter((p) => p.approval_status === 'rejected').length;
              const pendingUpdates = updateRequests.filter((u) => u.approval_status === 'pending');
              const activeQuickView =
                filterApproval.length === 1 ? filterApproval[0] : filterApproval.length === 0 ? 'all' : 'custom';
              const quickViews = [
                { key: 'pending', label: `Pending (${pendingCount})`, next: ['pending'] },
                { key: 'approved', label: `Approved (${approvedCount})`, next: ['approved'] },
                { key: 'rejected', label: `Rejected (${rejectedCount})`, next: ['rejected'] },
                { key: 'all', label: `All (${plaques.length})`, next: [] },
              ];
              return (
                <>
                  <Stack direction="row" spacing={1} sx={{ mb: 2 }} flexWrap="wrap" alignItems="center">
                    {quickViews.map((qv) => (
                      <Button
                        key={qv.key}
                        size="small"
                        variant={activeQuickView === qv.key ? 'contained' : 'outlined'}
                        color={qv.key === 'pending' ? 'warning' : qv.key === 'approved' ? 'success' : qv.key === 'rejected' ? 'error' : 'primary'}
                        onClick={() => {
                          setFilterApproval(qv.next);
                          setSelectedIds([]);
                          setPage(0);
                        }}
                      >
                        {qv.label}
                      </Button>
                    ))}
                    {pendingUpdates.length > 0 && (
                      <Chip
                        size="small"
                        color="info"
                        label={`${pendingUpdates.length} Pending Update Request${pendingUpdates.length > 1 ? 's' : ''}`}
                      />
                    )}
                  </Stack>

                  {pendingUpdates.length > 0 && (activeQuickView === 'pending' || activeQuickView === 'all') && (
                    <Paper variant="outlined" sx={{ p: 2, mb: 2, borderColor: 'info.main', bgcolor: '#f4f9ff' }}>
                      <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
                        Pending Plaque Update / Edit Requests ({pendingUpdates.length})
                      </Typography>
                      <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1.5 }}>
                        Update requests remain separate from original plaques until approved and merged.
                      </Typography>
                      <Stack spacing={1.5}>
                        {pendingUpdates.map((upd) => {
                          const orig = upd.original_plaque || {};
                          return (
                            <Paper key={upd.id} variant="outlined" sx={{ p: 1.5, bgcolor: '#fff' }}>
                              <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" spacing={1.5} alignItems={{ md: 'center' }}>
                                <Box>
                                  <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" sx={{ mb: 0.5 }}>
                                    <Chip size="small" color="info" label="UPDATE REQUEST" />
                                    <Chip size="small" variant="outlined" label={upd.update_kind} />
                                    <Typography variant="body2" fontWeight="bold">
                                      {upd.id} → Plaque {upd.plaque_id}
                                    </Typography>
                                    <Chip
                                      size="small"
                                      label={`Payment: ${upd.payment_status}${upd.payment_method ? ` (${upd.payment_method})` : ''}`}
                                      color={upd.payment_status === 'paid' || upd.payment_status === 'not_required' ? 'success' : 'warning'}
                                    />
                                  </Stack>
                                  <Typography variant="caption" color="text.secondary" display="block">
                                    Requester: {upd.requester_email} • Requested: {upd.created_at ? String(upd.created_at).slice(0, 16).replace('T', ' ') : '—'}
                                  </Typography>
                                  <Box sx={{ mt: 0.75, fontSize: '0.82rem' }}>
                                    {upd.proposed_beneficiary !== null && upd.proposed_beneficiary !== undefined && upd.proposed_beneficiary !== orig.beneficiary && (
                                      <div><strong>Beneficiary:</strong> {orig.beneficiary} → <strong>{upd.proposed_beneficiary}</strong></div>
                                    )}
                                    {upd.proposed_sponsor !== null && upd.proposed_sponsor !== undefined && upd.proposed_sponsor !== orig.sponsor && (
                                      <div><strong>Sponsor:</strong> {orig.sponsor || '(none)'} → <strong>{upd.proposed_sponsor || '(none)'}</strong></div>
                                    )}
                                    {upd.extend_months > 0 && (
                                      <div><strong>Extend Duration:</strong> +{upd.extend_months} month{upd.extend_months > 1 ? 's' : ''} (Current end: {orig.end_date || 'Permanent'} → {upd.proposed_end_date})</div>
                                    )}
                                    {upd.make_permanent && (
                                      <div><strong>Convert to Permanent:</strong> {orig.end_date || orig.duration_kind} → <strong>Permanent</strong></div>
                                    )}
                                    {upd.proposed_is_public !== null && upd.proposed_is_public !== undefined && (
                                      <div><strong>Visibility:</strong> {orig.is_public ? 'Public' : 'Hidden'} → <strong>{upd.proposed_is_public ? 'Public (On TV)' : 'Hidden'}</strong></div>
                                    )}
                                    {upd.notes && (
                                      <div><strong>Notes:</strong> {upd.notes}</div>
                                    )}
                                  </Box>
                                </Box>
                                <Stack direction="row" spacing={1} flexWrap="wrap" alignItems="center">
                                  <Button
                                    size="small"
                                    variant="outlined"
                                    onClick={() => {
                                      setHistoryModal({ open: true, plaqueId: upd.plaque_id, loading: true, plaque: null, logs: [] });
                                      fetchAdminPlaqueHistory(upd.plaque_id, devEmail)
                                        .then((data) => setHistoryModal({ open: true, plaqueId: upd.plaque_id, loading: false, plaque: data.plaque, logs: data.history || [] }))
                                        .catch((err) => {
                                          setHistoryModal({ open: false, plaqueId: '', loading: false, plaque: null, logs: [] });
                                          setError(err.response?.data?.error || err.message);
                                        });
                                    }}
                                  >
                                    History
                                  </Button>
                                  {upd.payment_status === 'unpaid' && (
                                    <Button
                                      size="small"
                                      variant="outlined"
                                      onClick={() => {
                                        setUpdatePayMethod('zelle');
                                        setUpdatePayTarget(upd);
                                      }}
                                    >
                                      Mark Paid
                                    </Button>
                                  )}
                                  {upd.payment_status === 'paid' && (
                                    <Button
                                      size="small"
                                      variant="outlined"
                                      color="warning"
                                      onClick={() =>
                                        updateUpdateRequestPayment(upd.id, { payment_status: 'unpaid', payment_method: null }, devEmail)
                                          .then(loadData)
                                          .catch((err) => setError(err.response?.data?.error || err.message))
                                      }
                                    >
                                      Mark Unpaid
                                    </Button>
                                  )}
                                  <Button
                                    size="small"
                                    variant="contained"
                                    onClick={() =>
                                      approveUpdateRequest(upd.id, devEmail)
                                        .then(loadData)
                                        .catch((err) => setError(err.response?.data?.error || err.message))
                                    }
                                  >
                                    Approve &amp; Merge
                                  </Button>
                                  <Button
                                    size="small"
                                    variant="outlined"
                                    color="error"
                                    onClick={() => {
                                      const reason = window.prompt('Rejection reason (optional):') || '';
                                      rejectUpdateRequest(upd.id, reason, devEmail)
                                        .then(loadData)
                                        .catch((err) => setError(err.response?.data?.error || err.message));
                                    }}
                                  >
                                    Reject
                                  </Button>
                                </Stack>
                              </Stack>
                            </Paper>
                          );
                        })}
                      </Stack>
                    </Paper>
                  )}
                </>
              );
            })()}
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: 'repeat(4, minmax(130px, 1fr))', lg: '135px minmax(170px, 1.4fr) 82px 115px 115px 110px 110px 110px 76px' },
                gap: 1.5,
                mb: 2,
                alignItems: 'center',
              }}
            >
              <FormControl size="small" fullWidth>
                <InputLabel>Search Field</InputLabel>
                <Select label="Search Field" value={searchField} onChange={(e) => { setSearchField(e.target.value); setPage(0); }}>
                  <MenuItem value="all">All Fields</MenuItem>
                  <MenuItem value="beneficiary">Beneficiary</MenuItem>
                  <MenuItem value="sponsor">Sponsor</MenuItem>
                  <MenuItem value="requester_email">Requester Email</MenuItem>
                  <MenuItem value="id">Plaque ID</MenuItem>
                </Select>
              </FormControl>
              <TextField
                size="small"
                fullWidth
                label="Search (comma-separated)"
                placeholder="e.g. Ray, Lin"
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setPage(0); }}
              />
              <FormControl size="small" fullWidth>
                <InputLabel>Match</InputLabel>
                <Select label="Match" value={searchLogic} onChange={(e) => { setSearchLogic(e.target.value); setPage(0); }}>
                  <MenuItem value="OR">OR</MenuItem>
                  <MenuItem value="AND">AND</MenuItem>
                </Select>
              </FormControl>
              <FormControl size="small" fullWidth>
                <InputLabel>Status</InputLabel>
                <Select
                  multiple
                  label="Status"
                  value={filterApproval}
                  renderValue={(sel) => sel.join(' OR ')}
                  onChange={(e) => { setFilterApproval(e.target.value); setPage(0); }}
                >
                  {['pending', 'approved', 'rejected'].map((v) => (
                    <MenuItem key={v} value={v}>
                      <Checkbox size="small" checked={filterApproval.includes(v)} />
                      {v}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <FormControl size="small" fullWidth>
                <InputLabel>Payment</InputLabel>
                <Select
                  multiple
                  label="Payment"
                  value={filterPayment}
                  renderValue={(sel) => sel.join(' OR ')}
                  onChange={(e) => { setFilterPayment(e.target.value); setPage(0); }}
                >
                  {['unpaid', 'paid', 'not_required', 'waived'].map((v) => (
                    <MenuItem key={v} value={v}>
                      <Checkbox size="small" checked={filterPayment.includes(v)} />
                      {v}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <FormControl size="small" fullWidth>
                <InputLabel>Type</InputLabel>
                <Select
                  multiple
                  label="Type"
                  value={filterType}
                  renderValue={(sel) => sel.join(' OR ')}
                  onChange={(e) => { setFilterType(e.target.value); setPage(0); }}
                >
                  {['mmb', 'rebirth', 'ayw', 'wmmb', 'wrebirth', '49day', 'pre49'].map((t) => (
                    <MenuItem key={t} value={t}>
                      <Checkbox size="small" checked={filterType.includes(t)} />
                      {t}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <FormControl size="small" fullWidth>
                <InputLabel>Temple</InputLabel>
                <Select
                  multiple
                  label="Temple"
                  value={filterLocation}
                  renderValue={(sel) => sel.join(' OR ')}
                  onChange={(e) => { setFilterLocation(e.target.value); setPage(0); }}
                >
                  {['DTT', 'GF', 'WMT'].map((loc) => (
                    <MenuItem key={loc} value={loc}>
                      <Checkbox size="small" checked={filterLocation.includes(loc)} />
                      {loc}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <FormControl size="small" fullWidth>
                <InputLabel>Visibility</InputLabel>
                <Select
                  multiple
                  label="Visibility"
                  value={filterVisibility}
                  renderValue={(sel) => sel.join(' OR ')}
                  onChange={(e) => { setFilterVisibility(e.target.value); setPage(0); }}
                >
                  {['public', 'hidden'].map((v) => (
                    <MenuItem key={v} value={v}>
                      <Checkbox size="small" checked={filterVisibility.includes(v)} />
                      {v}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <Button
                size="small"
                variant="outlined"
                fullWidth
                sx={{ height: 40 }}
                onClick={resetAllFilters}
              >
                Reset
              </Button>
            </Box>

            {selectedIds.length > 0 && (
              <Paper variant="outlined" sx={{ p: 1.5, mb: 2, bgcolor: '#f5f7fa' }}>
                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                  <Typography variant="body2"><strong>{selectedIds.length}</strong> selected</Typography>
                  {selectedIds.length < filteredPlaques.length && (
                    <Button size="small" onClick={() => setSelectedIds(filteredPlaques.map((p) => p.id))}>
                      Select all {filteredPlaques.length} filtered results
                    </Button>
                  )}
                  <Button size="small" variant="contained" disabled={bulkBusy} onClick={() => handleBulkAction('approve')}>Approve</Button>
                  <Button size="small" variant="outlined" color="warning" disabled={bulkBusy} onClick={() => setConfirmAction({ kind: 'unapprove', mode: 'bulk', ids: [...selectedIds] })}>Unapprove</Button>
                  <Button size="small" variant="outlined" color="error" disabled={bulkBusy} onClick={() => handleBulkAction('reject')}>Reject</Button>
                  <Button size="small" variant="outlined" disabled={bulkBusy} onClick={openMarkPaidBulk}>Mark Paid</Button>
                  <Button size="small" variant="outlined" color="warning" disabled={bulkBusy} onClick={() => setConfirmAction({ kind: 'mark_unpaid', mode: 'bulk', ids: [...selectedIds] })}>Mark Unpaid</Button>
                  <Button size="small" variant="outlined" disabled={bulkBusy} onClick={() => handleBulkAction('hide')}>Hide</Button>
                  <Button size="small" variant="outlined" disabled={bulkBusy} onClick={() => handleBulkAction('unhide')}>Unhide</Button>
                  <Button size="small" onClick={() => setSelectedIds([])}>Clear</Button>
                </Stack>
              </Paper>
            )}

            <Box sx={{ overflowX: 'auto' }}>
            <Table size="small" sx={{ '& td, & th': { px: 1, py: 0.75 } }}>
              <TableHead>
                <TableRow>
                  <TableCell padding="checkbox" sx={{ verticalAlign: 'top' }}>
                    <Checkbox
                      checked={allOnPageSelected}
                      onChange={(e) => toggleSelectPage(e.target.checked)}
                    />
                  </TableCell>
                  {renderColumnHeader('id', 'ID', filterId.trim() ? `${filterIdLogic}: ${filterId.trim()}` : '', () => { setFilterId(''); setPage(0); })}
                  {renderColumnHeader('beneficiary', 'Beneficiary / Sponsor', filterBene.trim() ? `${filterBeneLogic}: ${filterBene.trim()}` : '', () => { setFilterBene(''); setPage(0); })}
                  {renderColumnHeader(
                    'dates',
                    'Dates',
                    [
                      filterDates.kind !== 'all' ? filterDates.kind : '',
                      filterDates.from || filterDates.to ? `${filterDates.from || '*'}..${filterDates.to || '*'}` : '',
                    ].filter(Boolean).join(' '),
                    () => { setFilterDates({ kind: 'all', from: '', to: '' }); setPage(0); }
                  )}
                  {renderColumnHeader(
                    'created_at',
                    'Requested On',
                    filterCreated.from || filterCreated.to ? `${filterCreated.from || '*'}..${filterCreated.to || '*'}` : '',
                    () => { setFilterCreated({ from: '', to: '' }); setPage(0); }
                  )}
                  {renderColumnHeader(
                    'status',
                    'Status',
                    [filterApproval.join(' OR '), filterVisibility.join(' OR ')].filter(Boolean).join(' & '),
                    () => { setFilterApproval([]); setFilterVisibility([]); setPage(0); }
                  )}
                  {renderColumnHeader('payment', 'Payment', filterPayment.join(' OR '), () => { setFilterPayment([]); setPage(0); })}
                  {renderColumnHeader('type', 'Type', filterType.join(' OR '), () => { setFilterType([]); setPage(0); })}
                  {renderColumnHeader('locations', 'Temple', filterLocation.join(' OR '), () => { setFilterLocation([]); setPage(0); })}
                  <TableCell sx={{ verticalAlign: 'top', fontWeight: 600 }}>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {pagedPlaques.map((p) => (
                  <TableRow key={p.id} selected={selectedSet.has(p.id)}>
                    <TableCell padding="checkbox">
                      <Checkbox
                        checked={selectedSet.has(p.id)}
                        onChange={() => toggleSelectOne(p.id)}
                      />
                    </TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      <div>{p.id}</div>
                      <Button
                        size="small"
                        sx={{ p: 0, minWidth: 0, fontSize: '0.7rem', textTransform: 'none' }}
                        onClick={() => {
                          setHistoryModal({ open: true, plaqueId: p.id, loading: true, plaque: null, logs: [] });
                          fetchAdminPlaqueHistory(p.id, devEmail)
                            .then((data) => setHistoryModal({ open: true, plaqueId: p.id, loading: false, plaque: data.plaque, logs: data.history || [] }))
                            .catch((err) => {
                              setHistoryModal({ open: false, plaqueId: '', loading: false, plaque: null, logs: [] });
                              setError(err.response?.data?.error || err.message);
                            });
                        }}
                      >
                        History
                      </Button>
                    </TableCell>
                    <TableCell sx={{ minWidth: 165 }}>
                      <div><strong>{p.beneficiary}</strong></div>
                      <div>{p.sponsor}</div>
                      <Typography variant="caption" color="text.secondary">{p.requester_email}</Typography>
                    </TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap', fontSize: '0.8rem' }}>
                      <div>{p.start_date} →</div>
                      <div>{p.end_date || 'Permanent'}</div>
                    </TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      <Typography variant="caption" color="text.secondary">
                        {p.created_at ? String(p.created_at).slice(0, 16).replace('T', ' ') : '—'}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Stack direction="row" spacing={0.5} flexWrap="wrap">
                        <Chip size="small" label={p.approval_status} color={p.approval_status === 'approved' ? 'success' : 'default'} />
                        {!p.is_public && <Chip size="small" label="Hidden" color="default" />}
                        {p.event_id && (
                          <Chip
                            size="small"
                            variant="outlined"
                            color="info"
                            label={`Event: ${p.event_name || `#${p.event_id}`}`}
                          />
                        )}
                        {p.over_volunteer_limit && (
                          <Chip
                            size="small"
                            color="error"
                            label={`Over Limit (${p.volunteer_event_free_count}/${p.volunteer_free_limit})`}
                          />
                        )}
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={
                          p.is_volunteer_free || p.payment_status === 'not_required'
                            ? 'Free'
                            : `${p.payment_status}${p.payment_method ? ` (${p.payment_method})` : ''}`
                        }
                        color={
                          p.is_volunteer_free || p.payment_status === 'not_required'
                            ? 'info'
                            : p.payment_status === 'paid'
                              ? 'success'
                              : 'warning'
                        }
                      />
                    </TableCell>
                    <TableCell>{p.type_key}</TableCell>
                    <TableCell>{(p.locations || []).join(', ')}</TableCell>
                    <TableCell sx={{ minWidth: 400 }}>
                      <Box
                        sx={{
                          display: 'grid',
                          gridTemplateColumns: '94px 104px 62px 52px 66px',
                          gap: 0.5,
                          alignItems: 'center',
                          '& .MuiButton-root': { fontSize: '0.72rem', minWidth: 0, px: 0.5, whiteSpace: 'nowrap' },
                        }}
                      >
                        {p.payment_status === 'unpaid' ? (
                          <Button size="small" variant="outlined" fullWidth sx={{ px: 0.5, whiteSpace: 'nowrap' }} onClick={() => openMarkPaidSingle(p)}>
                            Mark Paid
                          </Button>
                        ) : p.payment_status === 'paid' ? (
                          <Button size="small" variant="outlined" color="warning" fullWidth sx={{ px: 0.5, whiteSpace: 'nowrap' }} onClick={() => handleMarkUnpaid(p)}>
                            Mark Unpaid
                          </Button>
                        ) : (
                          <Box />
                        )}
                        {p.approval_status !== 'approved' ? (
                          <Button size="small" variant="contained" fullWidth sx={{ px: 0.5, whiteSpace: 'nowrap' }} color={p.over_volunteer_limit ? 'warning' : 'primary'} onClick={() => handleApprove(p)}>
                            {p.over_volunteer_limit ? 'Override' : 'Approve'}
                          </Button>
                        ) : (
                          <Button size="small" variant="outlined" fullWidth sx={{ px: 0.5, whiteSpace: 'nowrap' }} color="warning" onClick={() => handleUnapprove(p)}>
                            Unapprove
                          </Button>
                        )}
                        {p.approval_status === 'pending' ? (
                          <Button size="small" variant="outlined" fullWidth sx={{ px: 0.5, whiteSpace: 'nowrap' }} color="error" onClick={() => handleReject(p)}>
                            Reject
                          </Button>
                        ) : (
                          <Box />
                        )}
                        <Button size="small" variant="outlined" fullWidth sx={{ px: 0.5, whiteSpace: 'nowrap' }} onClick={() => openEditDialog(p)}>
                          Edit
                        </Button>
                        <Button size="small" variant="outlined" fullWidth sx={{ px: 0.5, whiteSpace: 'nowrap' }} onClick={() => handleToggleVisibility(p)}>
                          {p.is_public ? 'Hide' : 'Unhide'}
                        </Button>
                      </Box>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            </Box>
            <TablePagination
              component="div"
              count={filteredPlaques.length}
              page={page}
              onPageChange={(_, newPage) => setPage(newPage)}
              rowsPerPage={rowsPerPage}
              onRowsPerPageChange={(e) => {
                setRowsPerPage(parseInt(e.target.value, 10));
                setPage(0);
              }}
              rowsPerPageOptions={[25, 50, 100, 250]}
            />
          </Box>
        )}

        {tab === 1 && (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>TV Key</TableCell>
                <TableCell>Temple</TableCell>
                <TableCell>Ordered Plaque Types</TableCell>
                <TableCell>Action</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {tvConfigs.map((cfg) => (
                <TableRow key={cfg.tv_key}>
                  <TableCell><strong>{cfg.tv_key}</strong></TableCell>
                  <TableCell>{cfg.temple_code}</TableCell>
                  <TableCell>
                    <TextField
                      size="small"
                      fullWidth
                      defaultValue={(cfg.type_order || []).join(', ')}
                      onBlur={(e) => {
                        const type_order = e.target.value.split(',').map((s) => s.trim()).filter(Boolean);
                        saveTvConfig(cfg.tv_key, { ...cfg, type_order }, devEmail).then(loadData);
                      }}
                    />
                  </TableCell>
                  <TableCell>
                    <Typography variant="caption" color="text.secondary">Edit comma-separated order & blur to save</Typography>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        {tab === 2 && (
          <Stack spacing={3}>
            <Paper variant="outlined" sx={{ p: 2 }}>
              <Typography variant="h6" gutterBottom>Default Daily ON/OFF Rule</Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems="center">
                <TextField
                  type="time"
                  label="ON Time"
                  InputLabelProps={{ shrink: true }}
                  value={defaultSchedule.on_time}
                  onChange={(e) => setDefaultSchedule({ ...defaultSchedule, on_time: e.target.value })}
                />
                <TextField
                  type="time"
                  label="OFF Time"
                  InputLabelProps={{ shrink: true }}
                  value={defaultSchedule.off_time}
                  onChange={(e) => setDefaultSchedule({ ...defaultSchedule, off_time: e.target.value })}
                />
                <Button
                  variant="contained"
                  onClick={() =>
                    saveScheduleRule(
                      { id: 'default', name: 'Default Daily Schedule', rule_scope: 'default', ...defaultSchedule },
                      devEmail
                    )
                      .then(loadData)
                      .catch((err) => setError(err.response?.data?.error || err.message))
                  }
                >
                  Save Default
                </Button>
              </Stack>
            </Paper>

            {scheduleConflicts.length > 0 && (
              <Alert severity="warning">
                <strong>Schedule Conflicts Detected (More specific rules override less specific ones):</strong>
                <ul style={{ margin: '6px 0 0 18px', padding: 0 }}>
                  {scheduleConflicts.map((c, idx) => (
                    <li key={idx}>{c.message}</li>
                  ))}
                </ul>
              </Alert>
            )}

            <Paper variant="outlined" sx={{ p: 2 }}>
              <Typography variant="h6" gutterBottom>Add Custom Date / Repeating ON/OFF Rule</Typography>
              <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems="center" flexWrap="wrap">
                <TextField
                  size="small"
                  label="Rule Name"
                  placeholder="e.g. FoQi Retreat"
                  value={newRule.name}
                  onChange={(e) => setNewRule({ ...newRule, name: e.target.value })}
                />
                <TextField
                  size="small"
                  type="date"
                  label="Start Date"
                  InputLabelProps={{ shrink: true }}
                  value={newRule.start_date}
                  onChange={(e) => setNewRule({ ...newRule, start_date: e.target.value })}
                />
                <TextField
                  size="small"
                  type="date"
                  label="End Date"
                  InputLabelProps={{ shrink: true }}
                  value={newRule.end_date}
                  onChange={(e) => setNewRule({ ...newRule, end_date: e.target.value })}
                />
                <TextField
                  size="small"
                  type="time"
                  label="ON Time"
                  InputLabelProps={{ shrink: true }}
                  value={newRule.on_time}
                  onChange={(e) => setNewRule({ ...newRule, on_time: e.target.value })}
                />
                <TextField
                  size="small"
                  type="time"
                  label="OFF Time"
                  InputLabelProps={{ shrink: true }}
                  value={newRule.off_time}
                  onChange={(e) => setNewRule({ ...newRule, off_time: e.target.value })}
                />
                <FormControl size="small" sx={{ minWidth: 140 }}>
                  <InputLabel>Repeat</InputLabel>
                  <Select
                    label="Repeat"
                    value={newRule.repeat_kind}
                    onChange={(e) => setNewRule({ ...newRule, repeat_kind: e.target.value })}
                  >
                    <MenuItem value="none">One-time</MenuItem>
                    <MenuItem value="weekly">Weekly</MenuItem>
                    <MenuItem value="monthly">Monthly</MenuItem>
                    <MenuItem value="yearly">Yearly</MenuItem>
                  </Select>
                </FormControl>
                <Button
                  variant="contained"
                  onClick={() =>
                    saveScheduleRule({ ...newRule, rule_scope: 'custom' }, devEmail)
                      .then(() => {
                        setNewRule({ ...newRule, name: '' });
                        return loadData();
                      })
                      .catch((err) => setError(err.response?.data?.error || err.message))
                  }
                >
                  Add Rule
                </Button>
              </Stack>
            </Paper>

            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell>Dates</TableCell>
                  <TableCell>Repeat</TableCell>
                  <TableCell>ON – OFF</TableCell>
                  <TableCell>Precedence</TableCell>
                  <TableCell>Action</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {scheduleRules
                  .filter((r) => r.rule_scope !== 'default')
                  .map((r) => {
                    const hasConflict = scheduleConflicts.some((c) => c.winner_id === r.id || c.loser_id === r.id);
                    const specificity = r.repeat_kind !== 'none'
                      ? `Repeating (${r.repeat_kind})`
                      : r.start_date === (r.end_date || r.start_date)
                        ? 'Single Date (Highest)'
                        : 'Date Range';
                    return (
                      <TableRow key={r.id}>
                        <TableCell><strong>{r.name}</strong></TableCell>
                        <TableCell>{r.start_date}{r.end_date && r.end_date !== r.start_date ? ` → ${r.end_date}` : ''}</TableCell>
                        <TableCell>{r.repeat_kind}</TableCell>
                        <TableCell>{r.on_time} – {r.off_time}</TableCell>
                        <TableCell>
                          <Stack direction="row" spacing={0.5}>
                            <Chip size="small" label={specificity} />
                            {hasConflict && <Chip size="small" color="warning" label="Conflict / Override" />}
                          </Stack>
                        </TableCell>
                        <TableCell>
                          <Button
                            size="small"
                            color="error"
                            onClick={() => deleteScheduleRule(r.id, devEmail).then(loadData)}
                          >
                            Delete
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
              </TableBody>
            </Table>
          </Stack>
        )}

        {tab === 3 && (
          <Stack spacing={3}>
            <Paper variant="outlined" sx={{ p: 2 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
                <Typography variant="h6">
                  {eventForm.id ? `Edit Temple Event #${eventForm.id}` : 'Create Temple Event'}
                </Typography>
                {eventForm.id && (
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() =>
                      setEventForm({
                        id: null,
                        name: '',
                        description: '',
                        start_date: '',
                        end_date: '',
                        max_plaques_per_submission: 2,
                        volunteer_free_limit: 2,
                        allow_volunteer_free: true,
                        allowed_types: ['mmb', 'rebirth', 'ayw'],
                        is_active: true,
                      })
                    }
                  >
                    + New Event
                  </Button>
                )}
              </Stack>
              <Stack spacing={2}>
                <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
                  <TextField
                    size="small"
                    label="Event Name"
                    placeholder="e.g. Fo Qi"
                    value={eventForm.name}
                    onChange={(e) => setEventForm({ ...eventForm, name: e.target.value })}
                    sx={{ minWidth: 220 }}
                  />
                  <TextField
                    size="small"
                    type="date"
                    label="Start Date"
                    InputLabelProps={{ shrink: true }}
                    value={eventForm.start_date}
                    onChange={(e) => setEventForm({ ...eventForm, start_date: e.target.value })}
                  />
                  <TextField
                    size="small"
                    type="date"
                    label="End Date"
                    InputLabelProps={{ shrink: true }}
                    value={eventForm.end_date}
                    onChange={(e) => setEventForm({ ...eventForm, end_date: e.target.value })}
                  />
                  <TextField
                    size="small"
                    type="number"
                    label="Max Plaques / Form"
                    inputProps={{ min: 1, max: 10 }}
                    value={eventForm.max_plaques_per_submission}
                    onChange={(e) => setEventForm({ ...eventForm, max_plaques_per_submission: Number(e.target.value || 2) })}
                    sx={{ width: 150 }}
                  />
                  <TextField
                    size="small"
                    type="number"
                    label="Free Quota / Email"
                    inputProps={{ min: 0, max: 20 }}
                    value={eventForm.volunteer_free_limit}
                    onChange={(e) => setEventForm({ ...eventForm, volunteer_free_limit: Number(e.target.value || 0) })}
                    sx={{ width: 150 }}
                  />
                </Stack>
                <TextField
                  size="small"
                  fullWidth
                  multiline
                  rows={2}
                  label="Event Description / Instructions (shown on request form)"
                  placeholder="e.g. Our Fo Qi is coming up. Master YongHua is offering selected individuals two plaques."
                  value={eventForm.description}
                  onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })}
                />
                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                  <Typography variant="body2" sx={{ mr: 1 }}>Allowed Plaque Types:</Typography>
                  {['mmb', 'rebirth', 'ayw', 'wmmb', 'wrebirth', '49day', 'pre49'].map((t) => (
                    <FormControlLabel
                      key={t}
                      control={
                        <Checkbox
                          size="small"
                          checked={(eventForm.allowed_types || []).includes(t)}
                          onChange={() => {
                            const cur = eventForm.allowed_types || [];
                            const next = cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t];
                            setEventForm({ ...eventForm, allowed_types: next });
                          }}
                        />
                      }
                      label={t.toUpperCase()}
                    />
                  ))}
                </Stack>
                <Stack direction="row" spacing={2} alignItems="center">
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={Boolean(eventForm.allow_volunteer_free)}
                        onChange={(e) => setEventForm({ ...eventForm, allow_volunteer_free: e.target.checked })}
                      />
                    }
                    label="Allow Free / Volunteer Plaques"
                  />
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={Boolean(eventForm.is_active)}
                        onChange={(e) => setEventForm({ ...eventForm, is_active: e.target.checked })}
                      />
                    }
                    label="Active"
                  />
                  <Button
                    variant="contained"
                    onClick={() =>
                      saveAdminEvent(eventForm, devEmail)
                        .then((saved) => {
                          setStatusMessage(`Event "${saved.name}" saved (ID: ${saved.id}).`);
                          setEventForm({
                            id: null,
                            name: '',
                            description: '',
                            start_date: '',
                            end_date: '',
                            max_plaques_per_submission: 2,
                            volunteer_free_limit: 2,
                            allow_volunteer_free: true,
                            allowed_types: ['mmb', 'rebirth', 'ayw'],
                            is_active: true,
                          });
                          return loadData();
                        })
                        .catch((err) => setError(err.response?.data?.error || err.message))
                    }
                  >
                    {eventForm.id ? 'Update Event' : 'Create Event'}
                  </Button>
                  {eventForm.id && (
                    <Button
                      onClick={() =>
                        setEventForm({
                          id: null,
                          name: '',
                          description: '',
                          start_date: '',
                          end_date: '',
                          max_plaques_per_submission: 2,
                          volunteer_free_limit: 2,
                          allow_volunteer_free: true,
                          allowed_types: ['mmb', 'rebirth', 'ayw'],
                          is_active: true,
                        })
                      }
                    >
                      Cancel Edit
                    </Button>
                  )}
                </Stack>
              </Stack>
            </Paper>

            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>ID</TableCell>
                  <TableCell>Event Name</TableCell>
                  <TableCell>Dates</TableCell>
                  <TableCell>Max / Free Limit</TableCell>
                  <TableCell>Allowed Types</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {events.map((ev) => {
                  const eventCode = ev.public_code || ev.id;
                  const formUrl = `${window.location.origin}/?mode=event&eventId=${eventCode}`;
                  return (
                    <TableRow key={ev.id}>
                      <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>{eventCode}</TableCell>
                      <TableCell>
                        <strong>{ev.name}</strong>
                        {ev.description && (
                          <Typography variant="caption" color="text.secondary" display="block">
                            {ev.description}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>{ev.start_date} → {ev.end_date}</TableCell>
                      <TableCell>{ev.max_plaques_per_submission || 2} plaques / {ev.volunteer_free_limit} free</TableCell>
                      <TableCell>{(ev.allowed_types || ['mmb', 'rebirth', 'ayw']).join(', ')}</TableCell>
                      <TableCell>
                        <Chip size="small" label={ev.is_active ? 'Active' : 'Inactive'} color={ev.is_active ? 'success' : 'default'} />
                      </TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={1}>
                          <Button
                            size="small"
                            variant="outlined"
                            onClick={() => {
                              navigator.clipboard?.writeText(formUrl);
                              setStatusMessage(`Copied event form link: ${formUrl}`);
                            }}
                          >
                            Copy Link
                          </Button>
                          <Button size="small" variant="outlined" onClick={() => window.open(formUrl, '_blank')}>
                            Open
                          </Button>
                          <Button
                            size="small"
                            onClick={() =>
                              setEventForm({
                                id: ev.id,
                                name: ev.name || '',
                                description: ev.description || '',
                                start_date: ev.start_date || '',
                                end_date: ev.end_date || '',
                                max_plaques_per_submission: ev.max_plaques_per_submission || 2,
                                volunteer_free_limit: ev.volunteer_free_limit ?? 2,
                                allow_volunteer_free: ev.allow_volunteer_free !== false,
                                allowed_types: ev.allowed_types || ['mmb', 'rebirth', 'ayw'],
                                is_active: ev.is_active !== false,
                              })
                            }
                          >
                            Edit
                          </Button>
                        </Stack>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Stack>
        )}

        {tab === 4 && canManageUsers && (
          <Stack spacing={3}>
            <Paper variant="outlined" sx={{ p: 2 }}>
              <Typography variant="h6" gutterBottom>Add / Update Admin or Approver</Typography>
              <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems="center" flexWrap="wrap">
                <TextField
                  size="small"
                  label="Google Email"
                  placeholder="user@example.com"
                  value={userForm.email}
                  onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                  sx={{ minWidth: 240 }}
                />
                <TextField
                  size="small"
                  label="Display Name"
                  placeholder="Full Name"
                  value={userForm.display_name}
                  onChange={(e) => setUserForm({ ...userForm, display_name: e.target.value })}
                  sx={{ minWidth: 180 }}
                />
                <FormControl size="small" sx={{ minWidth: 140 }}>
                  <InputLabel>Role</InputLabel>
                  <Select
                    label="Role"
                    disabled={isEditingSelf}
                    value={userForm.role}
                    onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                  >
                    <MenuItem value="admin">Admin (Full Access)</MenuItem>
                    <MenuItem value="approver">Approver</MenuItem>
                    <MenuItem value="treasurer">Treasurer</MenuItem>
                  </Select>
                </FormControl>
                <FormControlLabel
                  control={
                    <Checkbox
                      disabled={isEditingSelf}
                      checked={Boolean(userForm.is_active)}
                      onChange={(e) => setUserForm({ ...userForm, is_active: e.target.checked })}
                    />
                  }
                  label="Active"
                />
                <Button
                  variant="contained"
                  onClick={() =>
                    saveAdminUser(userForm, devEmail)
                      .then(() => {
                        setUserForm({ email: '', display_name: '', role: 'approver', is_active: true });
                        setStatusMessage('Admin user saved.');
                        return loadData();
                      })
                      .catch((err) => setError(err.response?.data?.error || err.message))
                  }
                >
                  Save User
                </Button>
              </Stack>
            </Paper>

            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Email</TableCell>
                  <TableCell>Display Name</TableCell>
                  <TableCell>Role</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {adminUsers.map((u) => {
                  const isSelf = (signedInEmail || devEmail || '').toLowerCase() === u.email.toLowerCase();
                  return (
                    <TableRow key={u.email}>
                      <TableCell>{u.email}{isSelf ? ' (You)' : ''}</TableCell>
                      <TableCell>{u.display_name}</TableCell>
                      <TableCell>
                        <Chip size="small" label={u.role} color={u.role === 'admin' ? 'primary' : 'default'} />
                      </TableCell>
                      <TableCell>
                        <Chip size="small" label={u.is_active ? 'Active' : 'Inactive'} color={u.is_active ? 'success' : 'default'} />
                      </TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={1}>
                          <Button
                            size="small"
                            variant="outlined"
                            onClick={() =>
                              setUserForm({
                                email: u.email,
                                display_name: u.display_name,
                                role: u.role,
                                is_active: u.is_active,
                              })
                            }
                          >
                            Edit
                          </Button>
                          <Button
                            size="small"
                            variant="outlined"
                            color="error"
                            disabled={isSelf || (u.is_active && u.role === 'admin' && activeAdminCount <= 1)}
                            onClick={() =>
                              deleteAdminUser(u.email, devEmail)
                                .then(() => {
                                  setStatusMessage(`Removed ${u.email}.`);
                                  return loadData();
                                })
                                .catch((err) => setError(err.response?.data?.error || err.message))
                            }
                          >
                            Remove
                          </Button>
                        </Stack>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Stack>
        )}
      </Paper>

      <Dialog open={Boolean(editingPlaque)} onClose={() => setEditingPlaque(null)} maxWidth="md" fullWidth>
        <DialogTitle>Edit Plaque {editingPlaque?.id}</DialogTitle>
        {editingPlaque && (() => {
          const d = new Date();
          const localToday = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          const trimmedBene = editingPlaque.beneficiary.trim();
          const trimmedSpon = editingPlaque.sponsor.trim();
          const sameNameHint = trimmedSpon && trimmedSpon === trimmedBene
            ? 'Same as Beneficiary — legacy system hid sponsor; you can keep or clear it here.'
            : '';
          const beneHint = editingPlaque.type_key === 'rebirth' && !trimmedBene
            ? "Tip: Rebirth plaques commonly use 'Past Creditors' or 'Ancestors'."
            : '';
          const startHint = editingPlaque.start_date > localToday
            ? `Future start date (today is ${localToday}) — will stay hidden on TV until ${editingPlaque.start_date}.`
            : '';
          const endHint = !editingPlaque.is_permanent && editingPlaque.end_date && editingPlaque.end_date < localToday
            ? `Expired (before ${localToday}) — will not appear on TV.`
            : '';

          return (
          <DialogContent>
            <Grid container spacing={3} alignItems="flex-start" sx={{ mt: 0.5 }}>
              <Grid item xs={12} md={8}>
                <Stack spacing={2}>
                  {editingPlaque.over_volunteer_limit && (
                    <Alert severity="warning">
                      Volunteer free-plaque quota exceeded ({editingPlaque.volunteer_event_free_count}/{editingPlaque.volunteer_free_limit}). You can still edit and override.
                    </Alert>
                  )}
                  {editingPlaque.payment_status === 'unpaid' && (
                    <Alert severity="info">
                      Payment status is currently unpaid. You can still edit and save changes.
                    </Alert>
                  )}
                  <TextField
                    fullWidth
                    label="Beneficiary"
                    value={editingPlaque.beneficiary}
                    helperText={beneHint}
                    onChange={(e) => setEditingPlaque({ ...editingPlaque, beneficiary: e.target.value })}
                  />
                  <TextField
                    fullWidth
                    label="Sponsor"
                    value={editingPlaque.sponsor}
                    helperText={sameNameHint}
                    onChange={(e) => setEditingPlaque({ ...editingPlaque, sponsor: e.target.value })}
                  />
                  <FormControl fullWidth>
                    <InputLabel>Plaque Type</InputLabel>
                    <Select
                      label="Plaque Type"
                      value={editingPlaque.type_key}
                      onChange={(e) => setEditingPlaque({ ...editingPlaque, type_key: e.target.value })}
                    >
                      {['mmb', 'rebirth', 'ayw', 'wmmb', 'wrebirth', '49day', 'pre49'].map((t) => (
                        <MenuItem key={t} value={t}>{t}</MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                  <TextField
                    fullWidth
                    type="email"
                    label="Requester Email"
                    value={editingPlaque.requester_email}
                    onChange={(e) => setEditingPlaque({ ...editingPlaque, requester_email: e.target.value })}
                  />
                  <Stack direction="row" spacing={2}>
                    <TextField
                      fullWidth
                      type="date"
                      label="Start Date"
                      InputLabelProps={{ shrink: true }}
                      value={editingPlaque.start_date}
                      helperText={startHint}
                      onChange={(e) => setEditingPlaque({ ...editingPlaque, start_date: e.target.value })}
                    />
                    {!editingPlaque.is_permanent && (
                      <TextField
                        fullWidth
                        type="date"
                        label="End Date"
                        InputLabelProps={{ shrink: true }}
                        value={editingPlaque.end_date}
                        helperText={endHint}
                        onChange={(e) => setEditingPlaque({ ...editingPlaque, end_date: e.target.value })}
                      />
                    )}
                  </Stack>
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={editingPlaque.is_permanent}
                        onChange={(e) => setEditingPlaque({ ...editingPlaque, is_permanent: e.target.checked })}
                      />
                    }
                    label="Permanent"
                  />
                  <Stack direction="row" spacing={2}>
                    {['DTT', 'GF', 'WMT'].map((loc) => (
                      <FormControlLabel
                        key={loc}
                        control={
                          <Checkbox
                            checked={editingPlaque.locations.includes(loc)}
                            onChange={() => {
                              const next = editingPlaque.locations.includes(loc)
                                ? editingPlaque.locations.filter((l) => l !== loc)
                                : [...editingPlaque.locations, loc];
                              setEditingPlaque({ ...editingPlaque, locations: next });
                            }}
                          />
                        }
                        label={loc}
                      />
                    ))}
                  </Stack>
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={editingPlaque.is_public}
                        onChange={(e) => setEditingPlaque({ ...editingPlaque, is_public: e.target.checked })}
                      />
                    }
                    label="Public (Display on TV)"
                  />
                </Stack>
              </Grid>
              <Grid item xs={12} md={4}>
                <Paper variant="outlined" sx={{ p: 2, bgcolor: '#111', color: '#fff', minHeight: 400 }}>
                  <Typography variant="subtitle2" sx={{ mb: 1, color: '#ccc' }}>
                    Live Plaque Preview
                  </Typography>
                  <Box sx={{ position: 'relative', height: 360, overflow: 'hidden', display: 'flex', justifyContent: 'center', color: '#000' }}>
                    <Box sx={{ width: 170, color: '#000' }}>
                      <PlaqueSelector
                        isHighlight={false}
                        item={{
                          id: editingPlaque.id,
                          beneficiary: editingPlaque.beneficiary.trim() || 'Beneficiary Name',
                          sponsor: editingPlaque.sponsor.trim(),
                          type: editingPlaque.type_key === '49day' || editingPlaque.type_key === 'pre49' ? 'rebirth' : editingPlaque.type_key,
                          dateString: formatEditPreviewDate(editingPlaque),
                          targetHeight: 350,
                          beneficiaryTextSize: editingPlaque.type_key.startsWith('w') ? 38 : 26,
                          sponsorTextSize: editingPlaque.type_key.startsWith('w') ? 24 : 18,
                          dateStringSize: 10,
                        }}
                      />
                    </Box>
                  </Box>
                </Paper>
              </Grid>
            </Grid>
          </DialogContent>
          );
        })()}
        <DialogActions>
          {editingPlaque && (
            <Button
              onClick={() => {
                const pid = editingPlaque.id;
                setHistoryModal({ open: true, plaqueId: pid, loading: true, plaque: null, logs: [] });
                fetchAdminPlaqueHistory(pid, devEmail)
                  .then((data) => setHistoryModal({ open: true, plaqueId: pid, loading: false, plaque: data.plaque, logs: data.history || [] }))
                  .catch((err) => {
                    setHistoryModal({ open: false, plaqueId: '', loading: false, plaque: null, logs: [] });
                    setError(err.response?.data?.error || err.message);
                  });
              }}
            >
              View History
            </Button>
          )}
          <Button onClick={() => setEditingPlaque(null)}>Cancel</Button>
          <Button variant="contained" onClick={handleSaveEdit}>Save Changes</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(markPaidTarget)} onClose={() => setMarkPaidTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle>
          {markPaidTarget?.mode === 'bulk'
            ? `Mark ${markPaidTarget.ids.length} Plaques Paid`
            : `Mark Plaque ${markPaidTarget?.plaque?.id} Paid`}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <FormControl fullWidth size="small">
              <InputLabel>Payment Source (Optional)</InputLabel>
              <Select
                label="Payment Source (Optional)"
                value={paymentSource}
                onChange={(e) => setPaymentSource(e.target.value)}
              >
                <MenuItem value="">Unspecified / Leave Blank</MenuItem>
                <MenuItem value="zelle">Zelle</MenuItem>
                <MenuItem value="check">Check</MenuItem>
                <MenuItem value="cash">Cash</MenuItem>
                <MenuItem value="stripe">Stripe</MenuItem>
                <MenuItem value="paypal">PayPal</MenuItem>
              </Select>
            </FormControl>
            {markPaidTarget?.mode === 'single' && (
              <TextField
                size="small"
                fullWidth
                label="Reference / Check # (Optional)"
                value={paymentRef}
                onChange={(e) => setPaymentRef(e.target.value)}
              />
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setMarkPaidTarget(null)}>Cancel</Button>
          <Button variant="contained" onClick={handleConfirmMarkPaid}>Confirm Mark Paid</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(confirmAction)} onClose={() => setConfirmAction(null)} maxWidth="xs" fullWidth>
        <DialogTitle>
          {confirmAction?.kind === 'mark_unpaid' ? 'Confirm Mark Unpaid' : 'Confirm Unapprove'}
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            {confirmAction?.kind === 'mark_unpaid'
              ? confirmAction?.mode === 'bulk'
                ? `Are you sure you want to mark ${confirmAction.ids.length} selected plaques as Unpaid?`
                : `Are you sure you want to mark plaque ${confirmAction?.plaque?.id} as Unpaid?`
              : confirmAction?.mode === 'bulk'
                ? `Are you sure you want to unapprove ${confirmAction.ids.length} selected plaques? They will revert to Pending and stop showing on TVs.`
                : `Are you sure you want to unapprove plaque ${confirmAction?.plaque?.id}? It will revert to Pending and stop showing on TVs.`}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmAction(null)}>Cancel</Button>
          <Button variant="contained" color="warning" onClick={handleExecuteConfirmAction}>
            {confirmAction?.kind === 'mark_unpaid' ? 'Confirm Mark Unpaid' : 'Confirm Unapprove'}
          </Button>
        </DialogActions>
      </Dialog>
      <Popover
        open={Boolean(filterPopover.anchorEl)}
        anchorEl={filterPopover.anchorEl}
        onClose={() => setFilterPopover({ anchorEl: null, column: null })}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      >
        <Box sx={{ p: 2, minWidth: 250 }}>
          {filterPopover.column === 'id' && (
            <Stack spacing={1.5}>
              <TextField
                size="small"
                autoFocus
                fullWidth
                label="Filter ID (comma-separated)"
                value={filterId}
                onChange={(e) => { setFilterId(e.target.value); setPage(0); }}
              />
              <FormControl size="small" fullWidth>
                <InputLabel>Match</InputLabel>
                <Select label="Match" value={filterIdLogic} onChange={(e) => { setFilterIdLogic(e.target.value); setPage(0); }}>
                  <MenuItem value="OR">OR (any term)</MenuItem>
                  <MenuItem value="AND">AND (all terms)</MenuItem>
                </Select>
              </FormControl>
            </Stack>
          )}
          {filterPopover.column === 'beneficiary' && (
            <Stack spacing={1.5}>
              <TextField
                size="small"
                autoFocus
                fullWidth
                label="Terms (comma-separated)"
                placeholder="e.g. Ray, Lin"
                value={filterBene}
                onChange={(e) => { setFilterBene(e.target.value); setPage(0); }}
              />
              <FormControl size="small" fullWidth>
                <InputLabel>Match</InputLabel>
                <Select label="Match" value={filterBeneLogic} onChange={(e) => { setFilterBeneLogic(e.target.value); setPage(0); }}>
                  <MenuItem value="AND">AND (all terms)</MenuItem>
                  <MenuItem value="OR">OR (any term)</MenuItem>
                </Select>
              </FormControl>
            </Stack>
          )}
          {filterPopover.column === 'dates' && (
            <Stack spacing={1.5}>
              <TextField
                size="small"
                type="date"
                label="From Date (Optional)"
                InputLabelProps={{ shrink: true }}
                value={filterDates.from}
                onChange={(e) => { setFilterDates({ ...filterDates, from: e.target.value }); setPage(0); }}
              />
              <TextField
                size="small"
                type="date"
                label="To Date (Optional)"
                InputLabelProps={{ shrink: true }}
                value={filterDates.to}
                onChange={(e) => { setFilterDates({ ...filterDates, to: e.target.value }); setPage(0); }}
              />
              <FormControl size="small" fullWidth>
                <InputLabel>Duration</InputLabel>
                <Select label="Duration" value={filterDates.kind} onChange={(e) => { setFilterDates({ ...filterDates, kind: e.target.value }); setPage(0); }}>
                  <MenuItem value="all">All</MenuItem>
                  <MenuItem value="permanent">Permanent</MenuItem>
                  <MenuItem value="temporary">Temporary</MenuItem>
                </Select>
              </FormControl>
            </Stack>
          )}
          {filterPopover.column === 'created_at' && (
            <Stack spacing={1.5}>
              <TextField
                size="small"
                type="date"
                label="Requested From (Optional)"
                InputLabelProps={{ shrink: true }}
                value={filterCreated.from}
                onChange={(e) => { setFilterCreated({ ...filterCreated, from: e.target.value }); setPage(0); }}
              />
              <TextField
                size="small"
                type="date"
                label="Requested To (Optional)"
                InputLabelProps={{ shrink: true }}
                value={filterCreated.to}
                onChange={(e) => { setFilterCreated({ ...filterCreated, to: e.target.value }); setPage(0); }}
              />
            </Stack>
          )}
          {filterPopover.column === 'status' && (
            <Stack spacing={1}>
              <Typography variant="caption" color="text.secondary">Status (OR)</Typography>
              {['pending', 'approved', 'rejected'].map((v) => (
                <FormControlLabel
                  key={v}
                  control={<Checkbox size="small" checked={filterApproval.includes(v)} onChange={() => toggleMulti(setFilterApproval, v)} />}
                  label={v}
                />
              ))}
              <Typography variant="caption" color="text.secondary" sx={{ pt: 0.5 }}>Visibility (OR)</Typography>
              {['public', 'hidden'].map((v) => (
                <FormControlLabel
                  key={v}
                  control={<Checkbox size="small" checked={filterVisibility.includes(v)} onChange={() => toggleMulti(setFilterVisibility, v)} />}
                  label={v}
                />
              ))}
            </Stack>
          )}
          {filterPopover.column === 'payment' && (
            <Stack spacing={0.5}>
              <Typography variant="caption" color="text.secondary">Payment (OR)</Typography>
              {['unpaid', 'paid', 'not_required', 'waived'].map((v) => (
                <FormControlLabel
                  key={v}
                  control={<Checkbox size="small" checked={filterPayment.includes(v)} onChange={() => toggleMulti(setFilterPayment, v)} />}
                  label={v}
                />
              ))}
            </Stack>
          )}
          {filterPopover.column === 'type' && (
            <Stack spacing={0.5}>
              <Typography variant="caption" color="text.secondary">Type (OR)</Typography>
              {['mmb', 'rebirth', 'ayw', 'wmmb', 'wrebirth', '49day', 'pre49'].map((t) => (
                <FormControlLabel
                  key={t}
                  control={<Checkbox size="small" checked={filterType.includes(t)} onChange={() => toggleMulti(setFilterType, t)} />}
                  label={t}
                />
              ))}
            </Stack>
          )}
          {filterPopover.column === 'locations' && (
            <Stack spacing={0.5}>
              <Typography variant="caption" color="text.secondary">Temple (OR)</Typography>
              {['DTT', 'GF', 'WMT'].map((loc) => (
                <FormControlLabel
                  key={loc}
                  control={<Checkbox size="small" checked={filterLocation.includes(loc)} onChange={() => toggleMulti(setFilterLocation, loc)} />}
                  label={loc}
                />
              ))}
            </Stack>
          )}
          <Stack direction="row" justifyContent="flex-end" sx={{ mt: 1.5 }}>
            <Button size="small" onClick={() => setFilterPopover({ anchorEl: null, column: null })}>Done</Button>
          </Stack>
        </Box>
      </Popover>

      <Dialog open={Boolean(updatePayTarget)} onClose={() => setUpdatePayTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Mark Update Request {updatePayTarget?.id} Paid</DialogTitle>
        <DialogContent>
          <FormControl fullWidth sx={{ mt: 1 }}>
            <InputLabel>Payment Method</InputLabel>
            <Select
              label="Payment Method"
              value={updatePayMethod}
              onChange={(e) => setUpdatePayMethod(e.target.value)}
            >
              <MenuItem value="zelle">Zelle</MenuItem>
              <MenuItem value="check">Check</MenuItem>
              <MenuItem value="cash">Cash</MenuItem>
              <MenuItem value="other">Other</MenuItem>
            </Select>
          </FormControl>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setUpdatePayTarget(null)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={() => {
              const target = updatePayTarget;
              setUpdatePayTarget(null);
              updateUpdateRequestPayment(target.id, { payment_status: 'paid', payment_method: updatePayMethod }, devEmail)
                .then(loadData)
                .catch((err) => setError(err.response?.data?.error || err.message));
            }}
          >
            Confirm Paid
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={historyModal.open} onClose={() => setHistoryModal({ open: false, plaqueId: '', loading: false, plaque: null, logs: [] })} maxWidth="md" fullWidth>
        <DialogTitle>Modification History — {historyModal.plaqueId}</DialogTitle>
        <DialogContent>
          {historyModal.loading ? (
            <Typography variant="body2">Loading history...</Typography>
          ) : historyModal.logs.length === 0 ? (
            <Typography variant="body2" color="text.secondary">No audit history recorded for this plaque.</Typography>
          ) : (
            <Stack spacing={1.5} sx={{ mt: 1 }}>
              {historyModal.logs.map((entry) => {
                let detailsObj = null;
                try {
                  detailsObj = entry.details ? JSON.parse(entry.details) : null;
                } catch {
                  detailsObj = entry.details;
                }
                return (
                  <Paper key={entry.id} variant="outlined" sx={{ p: 1.5 }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 0.5 }}>
                      <Chip size="small" label={entry.action} color={entry.action === 'update_merged' ? 'info' : 'default'} />
                      <Typography variant="caption" color="text.secondary">
                        {entry.actor_email || 'system'} • {entry.created_at ? String(entry.created_at).slice(0, 19).replace('T', ' ') : ''}
                      </Typography>
                    </Stack>
                    {detailsObj && typeof detailsObj === 'object' ? (
                      <Box component="pre" sx={{ m: 0, mt: 0.5, fontSize: '0.75rem', whiteSpace: 'pre-wrap', bgcolor: '#fafafa', p: 1, borderRadius: 1 }}>
                        {JSON.stringify(detailsObj, null, 2)}
                      </Box>
                    ) : detailsObj ? (
                      <Typography variant="body2">{String(detailsObj)}</Typography>
                    ) : null}
                  </Paper>
                );
              })}
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setHistoryModal({ open: false, plaqueId: '', loading: false, plaque: null, logs: [] })}>Close</Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
