import React, { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Container,
  FormControl,
  FormControlLabel,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { fetchPublicMetadata, submitPlaqueRequest } from './apiClient';

const FALLBACK_TYPES = [
  { type_key: 'mmb', display_name: 'Medicine Master Buddha (MMB)' },
  { type_key: 'rebirth', display_name: 'Rebirth' },
  { type_key: 'ayw', display_name: 'As You Wish (RuYi)' },
  { type_key: 'wmmb', display_name: 'Large Medicine Master Buddha (W-MMB)' },
  { type_key: 'wrebirth', display_name: 'Large Rebirth (W-Rebirth)' },
];

export default function RequestPortal() {
  const [metadata, setMetadata] = useState({ plaqueTypes: FALLBACK_TYPES, events: [], temples: ['DTT', 'GF', 'WMT'] });
  const [form, setForm] = useState({
    requester_name: '',
    requester_email: '',
    requester_phone: '',
    type_key: 'mmb',
    beneficiary: '',
    sponsor: '',
    locations: ['DTT'],
    duration_kind: 'months',
    months: 1,
    days: 7,
    start_date: new Date().toISOString().slice(0, 10),
    end_date: '',
    event_id: '',
    is_volunteer_free: false,
    is_public: true,
  });
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchPublicMetadata()
      .then((data) => setMetadata(data))
      .catch(() => {
        // Keep fallback types when API is offline in local static preview
      });
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setResult(null);
    setSubmitting(true);
    try {
      const payload = {
        ...form,
        event_id: form.event_id ? Number(form.event_id) : null,
      };
      const res = await submitPlaqueRequest(payload);
      setResult(res);
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleLocation = (loc) => {
    setForm((prev) => ({
      ...prev,
      locations: prev.locations.includes(loc)
        ? prev.locations.filter((l) => l !== loc)
        : [...prev.locations, loc],
    }));
  };

  return (
    <Container maxWidth="md" sx={{ py: 4 }}>
      <Paper sx={{ p: 4 }}>
        <Typography variant="h4" gutterBottom>
          BLI Plaque Request Portal (v2)
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          All requests require Sangha approval before appearing on temple TVs.
        </Typography>

        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {result && (
          <Alert severity={result.over_volunteer_limit ? 'warning' : 'success'} sx={{ mb: 2 }}>
            Request submitted (ID: <strong>{result.plaque.id}</strong>, status: <strong>{result.plaque.approval_status}</strong>).
            {result.over_volunteer_limit && (
              <div>
                Note: This email has {result.volunteer_free_count} free requests for this event (limit {result.volunteer_free_limit}). An approver will review.
              </div>
            )}
          </Alert>
        )}

        <Box component="form" onSubmit={handleSubmit}>
          <Stack spacing={2.5}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                required
                fullWidth
                type="email"
                label="Requester Email"
                value={form.requester_email}
                onChange={(e) => setForm({ ...form, requester_email: e.target.value })}
              />
              <TextField
                fullWidth
                label="Requester Name"
                value={form.requester_name}
                onChange={(e) => setForm({ ...form, requester_name: e.target.value })}
              />
              <TextField
                fullWidth
                label="Phone (Optional)"
                value={form.requester_phone}
                onChange={(e) => setForm({ ...form, requester_phone: e.target.value })}
              />
            </Stack>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <FormControl fullWidth>
                <InputLabel>Plaque Type</InputLabel>
                <Select
                  label="Plaque Type"
                  value={form.type_key}
                  onChange={(e) => setForm({ ...form, type_key: e.target.value })}
                >
                  {metadata.plaqueTypes.map((t) => (
                    <MenuItem key={t.type_key} value={t.type_key}>
                      {t.display_name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>

              <FormControl fullWidth>
                <InputLabel>Duration</InputLabel>
                <Select
                  label="Duration"
                  value={form.duration_kind}
                  onChange={(e) => setForm({ ...form, duration_kind: e.target.value })}
                >
                  <MenuItem value="months">Months</MenuItem>
                  <MenuItem value="days">Specific Days</MenuItem>
                  <MenuItem value="date_range">Custom Date Range</MenuItem>
                  <MenuItem value="permanent">Permanent</MenuItem>
                  <MenuItem value="event">Dharma Assembly / Event</MenuItem>
                </Select>
              </FormControl>
            </Stack>

            {form.duration_kind === 'months' && (
              <TextField
                type="number"
                label="Number of Months"
                inputProps={{ min: 1, max: 60 }}
                value={form.months}
                onChange={(e) => setForm({ ...form, months: Number(e.target.value) })}
              />
            )}

            {form.duration_kind === 'days' && (
              <TextField
                type="number"
                label="Number of Days"
                inputProps={{ min: 1, max: 365 }}
                value={form.days}
                onChange={(e) => setForm({ ...form, days: Number(e.target.value) })}
              />
            )}

            {(form.duration_kind === 'date_range' || form.duration_kind === 'months' || form.duration_kind === 'days') && (
              <Stack direction="row" spacing={2}>
                <TextField
                  type="date"
                  label="Start Date"
                  InputLabelProps={{ shrink: true }}
                  value={form.start_date}
                  onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                />
                {form.duration_kind === 'date_range' && (
                  <TextField
                    type="date"
                    label="End Date"
                    InputLabelProps={{ shrink: true }}
                    value={form.end_date}
                    onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                  />
                )}
              </Stack>
            )}

            {metadata.events.length > 0 && (
              <FormControl fullWidth>
                <InputLabel>Event (Optional)</InputLabel>
                <Select
                  label="Event (Optional)"
                  value={form.event_id}
                  onChange={(e) => setForm({ ...form, event_id: e.target.value })}
                >
                  <MenuItem value="">None</MenuItem>
                  {metadata.events.map((ev) => (
                    <MenuItem key={ev.id} value={ev.id}>
                      {ev.name} ({ev.start_date} to {ev.end_date})
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            )}

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                fullWidth
                label="Beneficiary Name"
                value={form.beneficiary}
                onChange={(e) => setForm({ ...form, beneficiary: e.target.value })}
              />
              <TextField
                fullWidth
                label="Sponsor Name"
                value={form.sponsor}
                onChange={(e) => setForm({ ...form, sponsor: e.target.value })}
              />
            </Stack>

            <Box>
              <Typography variant="subtitle2" gutterBottom>
                Temple Locations
              </Typography>
              <Stack direction="row" spacing={2}>
                {metadata.temples.map((loc) => (
                  <FormControlLabel
                    key={loc}
                    control={
                      <Checkbox
                        checked={form.locations.includes(loc)}
                        onChange={() => toggleLocation(loc)}
                      />
                    }
                    label={loc}
                  />
                ))}
              </Stack>
            </Box>

            <Stack direction="row" spacing={3}>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={!form.is_public}
                    onChange={(e) => setForm({ ...form, is_public: !e.target.checked })}
                  />
                }
                label="Non-Public (Do not display on temple TVs)"
              />
              {form.event_id && (
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={form.is_volunteer_free}
                      onChange={(e) => setForm({ ...form, is_volunteer_free: e.target.checked })}
                    />
                  }
                  label="Volunteer Free Plaque (2 free per event)"
                />
              )}
            </Stack>

            <Button type="submit" variant="contained" size="large" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Submit Plaque Request'}
            </Button>
          </Stack>
        </Box>
      </Paper>
    </Container>
  );
}
