import React, { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Container,
  Paper,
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
import {
  approvePlaque,
  fetchAdminPlaques,
  fetchTvConfigs,
  rejectPlaque,
  saveTvConfig,
  updatePlaquePayment,
  updatePlaqueVisibility,
} from './apiClient';

export default function AdminConsole() {
  const [tab, setTab] = useState(0);
  const [devEmail, setDevEmail] = useState('admin@bodhilight.org');
  const [plaques, setPlaques] = useState([]);
  const [tvConfigs, setTvConfigs] = useState([]);
  const [error, setError] = useState('');

  const loadData = async () => {
    setError('');
    try {
      const [pList, cList] = await Promise.all([
        fetchAdminPlaques({}, devEmail),
        fetchTvConfigs(devEmail),
      ]);
      setPlaques(pList);
      setTvConfigs(cList);
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Failed to load admin data.');
    }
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

  return (
    <Container maxWidth="xl" sx={{ py: 4 }}>
      <Paper sx={{ p: 3 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
          <Typography variant="h4">Sangha Approval & Admin Console (v2)</Typography>
          <Stack direction="row" spacing={1} alignItems="center">
            <TextField
              size="small"
              label="Dev/Approver Email"
              value={devEmail}
              onChange={(e) => setDevEmail(e.target.value)}
            />
            <Button variant="outlined" onClick={loadData}>Refresh</Button>
            <Button variant="contained" href="/.auth/login/google">Google Sign-In</Button>
          </Stack>
        </Stack>

        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2 }}>
          <Tab label={`Plaques (${plaques.length})`} />
          <Tab label={`TV Display Configs (${tvConfigs.length})`} />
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
                        {p.approval_status !== 'approved' && (
                          <Button size="small" variant="contained" color={p.over_volunteer_limit ? 'warning' : 'primary'} onClick={() => handleApprove(p)}>
                            {p.over_volunteer_limit ? 'Override & Approve' : 'Approve'}
                          </Button>
                        )}
                        {p.approval_status === 'pending' && (
                          <Button size="small" color="error" onClick={() => handleReject(p)}>
                            Reject
                          </Button>
                        )}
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
      </Paper>
    </Container>
  );
}
