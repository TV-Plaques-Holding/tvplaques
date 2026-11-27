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
  Select,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import { PlaqueSelector } from '../SVGPlaqueCard';
import {
  approvePlaque,
  deleteScheduleRule,
  editPlaque,
  fetchAdminPlaques,
  fetchScheduleRules,
  fetchTvConfigs,
  rejectPlaque,
  saveScheduleRule,
  saveTvConfig,
  unapprovePlaque,
  updatePlaquePayment,
  updatePlaqueVisibility,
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
  const [tvConfigs, setTvConfigs] = useState([]);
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
  const [error, setError] = useState('');

  const loadData = async () => {
    setError('');
    try {
      const [pList, cList, schedData] = await Promise.all([
        fetchAdminPlaques({}, devEmail),
        fetchTvConfigs(devEmail),
        fetchScheduleRules(devEmail),
      ]);
      setPlaques(pList);
      setTvConfigs(cList);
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

  const handleMarkPaid = async (p, method = 'zelle') => {
    try {
      await updatePlaquePayment(p.id, { payment_status: 'paid', payment_method: method }, devEmail);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    }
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

  const handleUnapprove = async (p) => {
    try {
      await unapprovePlaque(p.id, devEmail);
      await loadData();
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

  return (
    <Container maxWidth="xl" sx={{ py: 4 }}>
      <Paper sx={{ p: 3 }}>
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

        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2 }}>
          <Tab label={`Plaques (${plaques.length})`} />
          <Tab label={`TV Display Configs (${tvConfigs.length})`} />
          <Tab label={`Display ON/OFF Schedule (${scheduleRules.length})`} />
        </Tabs>

        {tab === 0 && (
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>ID</TableCell>
                  <TableCell>Type</TableCell>
                  <TableCell>Beneficiary / Sponsor</TableCell>
                  <TableCell>Dates</TableCell>
                  <TableCell>Payment</TableCell>
                  <TableCell>Status / Quota</TableCell>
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
                      <Typography variant="caption" color="text.secondary">{p.requester_email}</Typography>
                    </TableCell>
                    <TableCell>{p.start_date} → {p.end_date || 'Permanent'}</TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={`${p.payment_status}${p.payment_method ? ` (${p.payment_method})` : ''}`}
                        color={p.payment_status === 'paid' || p.payment_status === 'not_required' ? 'success' : 'warning'}
                      />
                    </TableCell>
                    <TableCell>
                      <Stack direction="row" spacing={0.5} flexWrap="wrap">
                        <Chip size="small" label={p.approval_status} color={p.approval_status === 'approved' ? 'success' : 'default'} />
                        {!p.is_public && <Chip size="small" label="Hidden" color="default" />}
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
                      <Stack direction="row" spacing={1}>
                        {p.payment_status === 'unpaid' && (
                          <Button size="small" variant="outlined" onClick={() => handleMarkPaid(p, 'zelle')}>
                            Mark Paid
                          </Button>
                        )}
                        {p.approval_status !== 'approved' ? (
                          <Button size="small" variant="contained" color={p.over_volunteer_limit ? 'warning' : 'primary'} onClick={() => handleApprove(p)}>
                            {p.over_volunteer_limit ? 'Override & Approve' : 'Approve'}
                          </Button>
                        ) : (
                          <Button size="small" variant="outlined" color="warning" onClick={() => handleUnapprove(p)}>
                            Unapprove
                          </Button>
                        )}
                        {p.approval_status === 'pending' && (
                          <Button size="small" color="error" onClick={() => handleReject(p)}>
                            Reject
                          </Button>
                        )}
                        <Button size="small" onClick={() => openEditDialog(p)}>
                          Edit
                        </Button>
                        <Button size="small" onClick={() => handleToggleVisibility(p)}>
                          {p.is_public ? 'Hide' : 'Unhide'}
                        </Button>
                      </Stack>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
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
                  <Box sx={{ position: 'relative', height: 360, overflow: 'hidden', display: 'flex', justifyContent: 'center' }}>
                    <Box sx={{ width: 170 }}>
                      <PlaqueSelector
                        isHighlight={true}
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
          <Button onClick={() => setEditingPlaque(null)}>Cancel</Button>
          <Button variant="contained" onClick={handleSaveEdit}>Save Changes</Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
