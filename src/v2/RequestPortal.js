import React, { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Container,
  FormControl,
  FormControlLabel,
  Grid,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { PlaqueSelector } from '../SVGPlaqueCard';
import { fetchPublicMetadata, submitPlaqueRequest } from './apiClient';

const FALLBACK_TYPES = [
  { type_key: 'mmb', display_name: 'Medicine Master Buddha (MMB)', svg_template_key: 'mmb' },
  { type_key: 'rebirth', display_name: 'Rebirth', svg_template_key: 'rebirth' },
  { type_key: 'ayw', display_name: 'As You Wish (RuYi)', svg_template_key: 'ayw' },
  { type_key: 'wmmb', display_name: 'Large Medicine Master Buddha (W-MMB)', svg_template_key: 'wmmb' },
  { type_key: 'wrebirth', display_name: 'Large Rebirth (W-Rebirth)', svg_template_key: 'wrebirth' },
];

const REBIRTH_PRESETS = {
  'rebirth:past_creditors': { type_key: 'rebirth', beneficiary: 'Past Creditors', label: 'Rebirth - Past Creditors' },
  'rebirth:ancestors': { type_key: 'rebirth', beneficiary: 'Ancestors', label: 'Rebirth - Ancestors' },
};

function formatPreviewDate(isEventMode, selectedEvent, form) {
  if (isEventMode && selectedEvent) {
    return selectedEvent.name;
  }
  if (form.duration_kind === 'permanent') {
    return 'P-PREVIEW';
  }
  if (!form.start_date) return '';
  const start = new Date(`${form.start_date}T00:00:00Z`);
  if (Number.isNaN(start.getTime())) return '';
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + Number(form.months || 1));
  end.setUTCDate(end.getUTCDate() - 1);
  const fmt = (d) =>
    `${String(d.getUTCMonth() + 1).padStart(2, '0')}/${String(d.getUTCDate()).padStart(2, '0')}/${d.getUTCFullYear()}`;
  return `${fmt(start)}-${fmt(end)}`;
}

function getLocalTodayIso() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export default function RequestPortal({ mode = 'request' }) {
  const isEventMode = mode === 'event';
  const queryParams = new URLSearchParams(window.location.search);
  const urlEventId = queryParams.get('eventId') || queryParams.get('event') || '';

  const [metadata, setMetadata] = useState({ plaqueTypes: FALLBACK_TYPES, events: [], temples: ['DTT', 'GF', 'WMT'] });
  const [metadataLoaded, setMetadataLoaded] = useState(false);
  const [selectedTypeChoice, setSelectedTypeChoice] = useState('mmb');
  const [hideSponsor, setHideSponsor] = useState(false);
  const [form, setForm] = useState({
    requester_name: '',
    requester_email: window.sessionStorage.getItem('bli_user_email') || '',
    requester_phone: '',
    type_key: 'mmb',
    beneficiary: '',
    sponsor: '',
    locations: ['DTT'],
    duration_kind: isEventMode ? 'event' : 'months',
    months: 1,
    start_date: getLocalTodayIso(),
    event_id: urlEventId,
    is_volunteer_free: false,
    is_public: true,
  });
  const [result, setResult] = useState(null);
  const [eventPlaques, setEventPlaques] = useState([
    { type_key: 'mmb', beneficiary: '', sponsor: '' },
  ]);
  const [activePreviewIdx, setActivePreviewIdx] = useState(0);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchPublicMetadata()
      .then((data) => {
        setMetadata(data);
        setMetadataLoaded(true);
      })
      .catch(() => {
        setMetadataLoaded(true);
      });
  }, []);

  const selectedEvent = isEventMode
    ? metadata.events.find(
        (ev) =>
          (ev.public_code && String(ev.public_code) === String(urlEventId)) ||
          (!ev.public_code && String(ev.id) === String(urlEventId))
      ) || null
    : null;

  useEffect(() => {
    if (isEventMode && selectedEvent) {
      setForm((prev) => ({
        ...prev,
        duration_kind: 'event',
        event_id: String(selectedEvent.id),
        start_date: selectedEvent.start_date,
        is_volunteer_free: Boolean(selectedEvent.allow_volunteer_free),
        locations: selectedEvent.location_override ? [selectedEvent.location_override] : prev.locations,
      }));
    }
  }, [isEventMode, selectedEvent]);

  const preset = REBIRTH_PRESETS[selectedTypeChoice] || null;
  const isPresetBeneficiary = Boolean(preset);

  const handleTypeChange = (choice) => {
    setSelectedTypeChoice(choice);
    const nextPreset = REBIRTH_PRESETS[choice];
    if (nextPreset) {
      setForm((prev) => ({
        ...prev,
        type_key: nextPreset.type_key,
        beneficiary: nextPreset.beneficiary,
      }));
    } else {
      setForm((prev) => ({
        ...prev,
        type_key: choice,
        beneficiary: isPresetBeneficiary ? '' : prev.beneficiary,
      }));
    }
  };

  const trimmedBeneficiary = form.beneficiary.trim();
  const trimmedSponsor = form.sponsor.trim();
  const displaySponsor =
    hideSponsor || (!isPresetBeneficiary && trimmedSponsor === trimmedBeneficiary) ? '' : trimmedSponsor;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setResult(null);
    setSubmitting(true);
    try {
      if (isEventMode && selectedEvent) {
        const maxCount = form.is_volunteer_free ? (selectedEvent.max_plaques_per_submission || 2) : 10;
        const filled = eventPlaques
          .slice(0, maxCount)
          .filter((ep) => ep.beneficiary.trim() || ep.sponsor.trim());
        if (filled.length === 0) {
          throw new Error('Please enter at least one plaque (Beneficiary or Sponsor).');
        }
        const createdList = [];
        for (const ep of filled) {
          const b = ep.beneficiary.trim();
          const s = ep.sponsor.trim();
          const ds = hideSponsor || (s && s === b) ? '' : s;
          const res = await submitPlaqueRequest({
            ...form,
            type_key: ep.type_key || 'mmb',
            beneficiary: b,
            sponsor: ds,
            duration_kind: 'event',
            event_id: Number(selectedEvent.id),
          });
          createdList.push(res);
        }
        const last = createdList[createdList.length - 1];
        setResult({
          ...last,
          batchIds: createdList.map((r) => r.plaque.id),
        });
      } else {
        const payload = {
          ...form,
          beneficiary: trimmedBeneficiary,
          sponsor: displaySponsor,
          duration_kind: isEventMode ? 'event' : form.duration_kind,
          event_id: isEventMode && selectedEvent ? Number(selectedEvent.id) : null,
        };
        const res = await submitPlaqueRequest(payload);
        setResult(res);
      }
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleLocation = (loc) => {
    if (isEventMode && selectedEvent?.location_override) return;
    setForm((prev) => ({
      ...prev,
      locations: prev.locations.includes(loc)
        ? prev.locations.filter((l) => l !== loc)
        : [...prev.locations, loc],
    }));
  };

  const activeEventPlaque = isEventMode ? (eventPlaques[activePreviewIdx] || eventPlaques[0]) : null;
  const activeTypeKey = isEventMode ? (activeEventPlaque?.type_key || 'mmb') : form.type_key;
  const selectedTypeMeta = metadata.plaqueTypes.find((t) => t.type_key === activeTypeKey);
  const svgTemplateKey = selectedTypeMeta?.svg_template_key || activeTypeKey;
  const previewBene = isEventMode ? (activeEventPlaque?.beneficiary?.trim() || 'Beneficiary Name') : (trimmedBeneficiary || 'Beneficiary Name');
  const previewSponsorRaw = isEventMode ? (activeEventPlaque?.sponsor?.trim() || '') : displaySponsor;
  const previewSponsor = isEventMode
    ? (hideSponsor || (previewSponsorRaw && previewSponsorRaw === previewBene) ? '' : previewSponsorRaw)
    : displaySponsor;
  const previewItem = {
    id: 'PREVIEW',
    beneficiary: previewBene,
    sponsor: previewSponsor,
    type: svgTemplateKey,
    dateString: formatPreviewDate(isEventMode, selectedEvent, form),
    targetHeight: 360,
    beneficiaryTextSize: svgTemplateKey.startsWith('w') ? 38 : 26,
    sponsorTextSize: svgTemplateKey.startsWith('w') ? 24 : 18,
    dateStringSize: 10,
  };

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Paper sx={{ p: 4 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} spacing={1} sx={{ mb: 1 }}>
          <Typography variant="h4">
            {isEventMode ? (selectedEvent ? `${selectedEvent.name} — Plaque Request` : 'Dharma Assembly / Event Plaque Request') : 'BLI Plaque Request Portal'}
          </Typography>
          <Button
            variant="outlined"
            size="small"
            onClick={() => {
              window.location.href = '/?mode=my-plaques';
            }}
          >
            ← My Plaques
          </Button>
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          All requests require Sangha approval before appearing on temple TVs.
        </Typography>
        {isEventMode && selectedEvent?.description && (
          <Alert severity="info" sx={{ mb: 2, whiteSpace: 'pre-line' }}>
            {selectedEvent.description}
          </Alert>
        )}

        {isEventMode && metadataLoaded && !selectedEvent && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            No active event found for this link (eventId={urlEventId || 'missing'}). Please check your event URL with the temple.
          </Alert>
        )}

        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {result && (
          <Alert severity={result.over_volunteer_limit ? 'warning' : 'success'} sx={{ mb: 2 }}>
            {result.batchIds && result.batchIds.length > 1 ? (
              <>Submitted <strong>{result.batchIds.length}</strong> plaques (IDs: <strong>{result.batchIds.join(', ')}</strong>, status: <strong>{result.plaque.approval_status}</strong>).</>
            ) : (
              <>Request submitted (ID: <strong>{result.plaque.id}</strong>, status: <strong>{result.plaque.approval_status}</strong>).</>
            )}
            {result.over_volunteer_limit && (
              <div>
                Note: This email has {result.volunteer_free_count} free requests for this event (limit {result.volunteer_free_limit}). An approver will review.
              </div>
            )}
          </Alert>
        )}

        <Grid container spacing={4} alignItems="flex-start">
          <Grid item xs={12} md={8}>
            <Box component="form" onSubmit={handleSubmit}>
              <Stack spacing={2.5}>
                {isEventMode && selectedEvent && (
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                    <TextField
                      fullWidth
                      label="Event"
                      value={selectedEvent.name}
                      InputProps={{ readOnly: true }}
                    />
                    <TextField
                      fullWidth
                      label="Event Date Range"
                      value={`${selectedEvent.start_date} to ${selectedEvent.end_date}`}
                      InputProps={{ readOnly: true }}
                    />
                  </Stack>
                )}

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

                {isEventMode && selectedEvent ? (
                  <Stack spacing={2}>
                    {(() => {
                      const maxCount = form.is_volunteer_free ? (selectedEvent.max_plaques_per_submission || 2) : 10;
                      const visiblePlaques = eventPlaques.slice(0, maxCount);
                      return (
                        <>
                          {visiblePlaques.map((ep, idx) => {
                            const allowed = selectedEvent.allowed_types || ['mmb', 'rebirth', 'ayw'];
                            const typeOptions = metadata.plaqueTypes.filter((t) => allowed.includes(t.type_key));
                            return (
                              <Paper
                                key={idx}
                                variant="outlined"
                                onClick={() => setActivePreviewIdx(idx)}
                                sx={{
                                  p: 2,
                                  borderColor: activePreviewIdx === idx ? 'primary.main' : 'divider',
                                  bgcolor: activePreviewIdx === idx ? '#fafcff' : '#fff',
                                }}
                              >
                                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
                                  <Typography variant="subtitle1" fontWeight="bold">
                                    Plaque #{idx + 1} {idx === 0 ? '*' : form.is_volunteer_free ? '(Optional)' : ''}
                                  </Typography>
                                  {idx > 0 && (
                                    <Button
                                      size="small"
                                      color="error"
                                      onClick={(ev) => {
                                        ev.stopPropagation();
                                        setEventPlaques((prev) => prev.filter((_, i) => i !== idx));
                                        setActivePreviewIdx(0);
                                      }}
                                    >
                                      Remove
                                    </Button>
                                  )}
                                </Stack>
                                <Stack spacing={2}>
                                  <FormControl fullWidth size="small">
                                    <InputLabel>Plaque #{idx + 1} Type</InputLabel>
                                    <Select
                                      label={`Plaque #${idx + 1} Type`}
                                      value={ep.type_key}
                                      onChange={(e) => {
                                        const next = [...eventPlaques];
                                        next[idx] = { ...next[idx], type_key: e.target.value };
                                        setEventPlaques(next);
                                        setActivePreviewIdx(idx);
                                      }}
                                    >
                                      {(typeOptions.length > 0 ? typeOptions : metadata.plaqueTypes).map((t) => (
                                        <MenuItem key={t.type_key} value={t.type_key}>
                                          {t.display_name}
                                        </MenuItem>
                                      ))}
                                    </Select>
                                  </FormControl>
                                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                                    <TextField
                                      required={idx === 0}
                                      fullWidth
                                      size="small"
                                      label={`Beneficiary #${idx + 1}`}
                                      value={ep.beneficiary}
                                      onChange={(e) => {
                                        const next = [...eventPlaques];
                                        next[idx] = { ...next[idx], beneficiary: e.target.value };
                                        setEventPlaques(next);
                                        setActivePreviewIdx(idx);
                                      }}
                                    />
                                    <TextField
                                      fullWidth
                                      size="small"
                                      label={`Sponsor #${idx + 1}`}
                                      disabled={hideSponsor}
                                      value={ep.sponsor}
                                      onChange={(e) => {
                                        const next = [...eventPlaques];
                                        next[idx] = { ...next[idx], sponsor: e.target.value };
                                        setEventPlaques(next);
                                        setActivePreviewIdx(idx);
                                      }}
                                    />
                                  </Stack>
                                </Stack>
                              </Paper>
                            );
                          })}
                          {visiblePlaques.length < maxCount && (
                            <Button
                              size="small"
                              variant="outlined"
                              onClick={() => setEventPlaques([...visiblePlaques, { type_key: 'mmb', beneficiary: '', sponsor: '' }])}
                            >
                              + Add Plaque
                            </Button>
                          )}
                        </>
                      );
                    })()}
                  </Stack>
                ) : (
                  <>
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                      <FormControl fullWidth>
                        <InputLabel>Plaque Type</InputLabel>
                        <Select
                          label="Plaque Type"
                          value={selectedTypeChoice}
                          onChange={(e) => handleTypeChange(e.target.value)}
                        >
                          {metadata.plaqueTypes.map((t) => (
                            <MenuItem key={t.type_key} value={t.type_key}>
                              {t.display_name}
                            </MenuItem>
                          ))}
                          {Object.entries(REBIRTH_PRESETS).map(([key, item]) => (
                            <MenuItem key={key} value={key}>
                              {item.label}
                            </MenuItem>
                          ))}
                        </Select>
                      </FormControl>

                      {!isEventMode && (
                        <FormControl fullWidth>
                          <InputLabel>Duration</InputLabel>
                          <Select
                            label="Duration"
                            value={form.duration_kind}
                            onChange={(e) => setForm({ ...form, duration_kind: e.target.value })}
                          >
                            <MenuItem value="months">Months</MenuItem>
                            <MenuItem value="permanent">Permanent</MenuItem>
                          </Select>
                        </FormControl>
                      )}
                    </Stack>

                    {!isEventMode && form.duration_kind === 'months' && (
                      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                        <TextField
                          fullWidth
                          type="number"
                          label="Number of Months"
                          inputProps={{ min: 1, max: 60 }}
                          value={form.months}
                          onChange={(e) => setForm({ ...form, months: Number(e.target.value) })}
                        />
                        <TextField
                          fullWidth
                          type="date"
                          label="Start Date"
                          InputLabelProps={{ shrink: true }}
                          value={form.start_date}
                          onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                        />
                      </Stack>
                    )}

                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                      <TextField
                        fullWidth
                        label="Beneficiary Name"
                        value={form.beneficiary}
                        InputProps={{ readOnly: isPresetBeneficiary }}
                        helperText={isPresetBeneficiary ? 'Auto-filled for this Rebirth preset' : ''}
                        onChange={(e) => setForm({ ...form, beneficiary: e.target.value })}
                      />
                      <TextField
                        fullWidth
                        label="Sponsor Name"
                        disabled={hideSponsor}
                        value={form.sponsor}
                        helperText={
                          !isPresetBeneficiary && trimmedSponsor && trimmedSponsor === trimmedBeneficiary
                            ? 'Same as Beneficiary — hidden on TV display automatically'
                            : ''
                        }
                        onChange={(e) => setForm({ ...form, sponsor: e.target.value })}
                      />
                    </Stack>
                  </>
                )}

                <Box>
                  <Typography variant="subtitle2" gutterBottom>
                    Temple Locations {isEventMode && selectedEvent?.location_override ? `(Locked to ${selectedEvent.location_override} for this event)` : ''}
                  </Typography>
                  <Stack direction="row" spacing={2}>
                    {metadata.temples.map((loc) => (
                      <FormControlLabel
                        key={loc}
                        control={
                          <Checkbox
                            disabled={Boolean(isEventMode && selectedEvent?.location_override)}
                            checked={form.locations.includes(loc)}
                            onChange={() => toggleLocation(loc)}
                          />
                        }
                        label={loc}
                      />
                    ))}
                  </Stack>
                </Box>

                <Stack direction="row" spacing={3} flexWrap="wrap">
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={hideSponsor}
                        onChange={(e) => setHideSponsor(e.target.checked)}
                      />
                    }
                    label="Hide Sponsor on TV display"
                  />
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={!form.is_public}
                        onChange={(e) => setForm({ ...form, is_public: !e.target.checked })}
                      />
                    }
                    label="Non-Public (Do not display on temple TVs)"
                  />
                  {isEventMode && selectedEvent?.allow_volunteer_free && (
                    <FormControlLabel
                      control={
                        <Checkbox
                          checked={form.is_volunteer_free}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setForm({ ...form, is_volunteer_free: checked });
                            if (checked) {
                              const targetCount = selectedEvent.max_plaques_per_submission || 2;
                              setEventPlaques((prev) => {
                                const next = [...prev];
                                while (next.length < targetCount) {
                                  next.push({ type_key: 'mmb', beneficiary: '', sponsor: '' });
                                }
                                return next;
                              });
                            } else {
                              setEventPlaques((prev) => {
                                const nonEmpty = prev.filter((p, i) => i === 0 || p.beneficiary.trim() || p.sponsor.trim());
                                return nonEmpty.length > 0 ? nonEmpty : [{ type_key: 'mmb', beneficiary: '', sponsor: '' }];
                              });
                              setActivePreviewIdx(0);
                            }
                          }}
                        />
                      }
                      label={`Volunteer Free Plaque (${selectedEvent.volunteer_free_limit || 2} free per event)`}
                    />
                  )}
                </Stack>

                <Button
                  type="submit"
                  variant="contained"
                  size="large"
                  disabled={submitting || (isEventMode && !selectedEvent)}
                >
                  {submitting ? 'Submitting...' : 'Submit Plaque Request'}
                </Button>
              </Stack>
            </Box>
          </Grid>

          <Grid item xs={12} md={4}>
            <Paper variant="outlined" sx={{ p: 2, bgcolor: '#111', color: '#fff', minHeight: 420 }}>
              <Typography variant="subtitle2" sx={{ mb: 1, color: '#ccc' }}>
                Live TV Plaque Preview
              </Typography>
              <Box sx={{ position: 'relative', height: 370, overflow: 'hidden', display: 'flex', justifyContent: 'center', color: '#000' }}>
                <Box sx={{ width: 170, color: '#000' }}>
                  <PlaqueSelector item={previewItem} isHighlight={false} />
                </Box>
              </Box>
            </Paper>
          </Grid>
        </Grid>
      </Paper>
    </Container>
  );
}
