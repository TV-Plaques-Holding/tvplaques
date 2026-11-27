/**
 * Display ON/OFF Schedule Service
 * - Supports a mutable 'default' rule plus custom date / repeating rules
 * - Automatically prunes expired non-repeating rules
 * - Resolves conflicts by specificity (single_date > date_range > weekly > monthly > yearly > default)
 */

import { ServiceError } from './plaqueService.js';

export const SPECIFICITY_RANK = {
  default: 1,
  yearly: 2,
  monthly: 3,
  weekly: 4,
  date_range: 5,
  single_date: 6,
};

export function getRuleSpecificity(rule) {
  if (rule.rule_scope === 'default') return SPECIFICITY_RANK.default;
  if (rule.repeat_kind && rule.repeat_kind !== 'none') {
    return SPECIFICITY_RANK[rule.repeat_kind] || 2;
  }
  if (rule.start_date && (!rule.end_date || rule.end_date === rule.start_date)) {
    return SPECIFICITY_RANK.single_date;
  }
  return SPECIFICITY_RANK.date_range;
}

export function getSpecificityLabel(rule) {
  if (rule.rule_scope === 'default') return 'Default';
  if (rule.repeat_kind && rule.repeat_kind !== 'none') return `Repeating (${rule.repeat_kind})`;
  if (rule.start_date && (!rule.end_date || rule.end_date === rule.start_date)) return 'Single Date';
  return 'Date Range';
}

export function isRuleExpired(rule, todayIso) {
  if (rule.rule_scope === 'default') return false;
  if (rule.repeat_kind && rule.repeat_kind !== 'none') return false;
  const end = rule.end_date || rule.start_date;
  return Boolean(end && end < todayIso);
}

export function doesRuleMatchDate(rule, dateIso) {
  if (!rule.is_active) return false;
  if (rule.rule_scope === 'default') return true;

  const start = rule.start_date;
  const end = rule.end_date || rule.start_date;
  if (!start) return false;

  if (!rule.repeat_kind || rule.repeat_kind === 'none') {
    return dateIso >= start && dateIso <= end;
  }

  const target = new Date(`${dateIso}T00:00:00Z`);
  const sDate = new Date(`${start}T00:00:00Z`);
  const eDate = new Date(`${end}T00:00:00Z`);
  if (dateIso < start) return false;

  if (rule.repeat_kind === 'weekly') {
    if (Array.isArray(rule.days_of_week) && rule.days_of_week.length > 0) {
      return rule.days_of_week.includes(target.getUTCDay());
    }
    const diffDays = Math.round((target - sDate) / 86400000);
    const spanDays = Math.max(0, Math.round((eDate - sDate) / 86400000));
    return (diffDays % 7) <= spanDays;
  }

  if (rule.repeat_kind === 'monthly') {
    return target.getUTCDate() >= sDate.getUTCDate() && target.getUTCDate() <= eDate.getUTCDate();
  }

  if (rule.repeat_kind === 'yearly') {
    const tMmDd = dateIso.slice(5);
    const sMmDd = start.slice(5);
    const eMmDd = end.slice(5);
    if (sMmDd <= eMmDd) {
      return tMmDd >= sMmDd && tMmDd <= eMmDd;
    }
    // Handles year-wrap ranges like Dec 26 - Jan 30
    return tMmDd >= sMmDd || tMmDd <= eMmDd;
  }

  return false;
}

export function rulesCanOverlap(a, b) {
  if (a.id === b.id) return false;
  if (a.rule_scope === 'default' || b.rule_scope === 'default') return true;
  if (a.repeat_kind === 'none' && b.repeat_kind === 'none') {
    const aStart = a.start_date;
    const aEnd = a.end_date || a.start_date;
    const bStart = b.start_date;
    const bEnd = b.end_date || b.start_date;
    return aStart <= bEnd && bStart <= aEnd;
  }
  // If one is repeating and the other is a specific date/range, check if the repeating rule matches any day in the range (or both repeat)
  if (a.repeat_kind !== 'none' && b.repeat_kind !== 'none') return true;
  const fixed = a.repeat_kind === 'none' ? a : b;
  const repeating = a.repeat_kind === 'none' ? b : a;
  const cur = new Date(`${fixed.start_date}T00:00:00Z`);
  const end = new Date(`${(fixed.end_date || fixed.start_date)}T00:00:00Z`);
  for (let i = 0; i < 370 && cur <= end; i++) {
    if (doesRuleMatchDate(repeating, cur.toISOString().slice(0, 10))) return true;
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return false;
}

export function detectScheduleConflicts(rules) {
  const conflicts = [];
  const active = rules.filter((r) => r.is_active);
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i];
      const b = active[j];
      // Don't clutter with default vs custom unless custom actually changes times; actually reporting custom overrides default is helpful too,
      // but let's report custom-vs-custom overlaps AND custom-vs-default overrides clearly.
      if (!rulesCanOverlap(a, b)) continue;
      const specA = getRuleSpecificity(a);
      const specB = getRuleSpecificity(b);
      let winner = a;
      let loser = b;
      if (specB > specA || (specB === specA && String(b.updated_at || '') >= String(a.updated_at || ''))) {
        winner = b;
        loser = a;
      }
      conflicts.push({
        winner_id: winner.id,
        winner_name: winner.name,
        winner_specificity: getSpecificityLabel(winner),
        loser_id: loser.id,
        loser_name: loser.name,
        loser_specificity: getSpecificityLabel(loser),
        message: `"${winner.name}" (${getSpecificityLabel(winner)}: ${winner.on_time}–${winner.off_time}) overrides "${loser.name}" (${getSpecificityLabel(loser)}: ${loser.on_time}–${loser.off_time}).`,
      });
    }
  }
  return conflicts;
}

export async function listAndPruneScheduleRules(repo, todayIso = new Date().toISOString().slice(0, 10)) {
  const all = await repo.listScheduleRules();
  const kept = [];
  for (const r of all) {
    if (isRuleExpired(r, todayIso)) {
      await repo.deleteScheduleRule(r.id);
    } else {
      kept.push(r);
    }
  }
  const conflicts = detectScheduleConflicts(kept);
  return { rules: kept, conflicts };
}

export async function saveScheduleRule(repo, payload) {
  const onTime = String(payload.on_time || '').trim();
  const offTime = String(payload.off_time || '').trim();
  if (!/^\d{2}:\d{2}$/.test(onTime) || !/^\d{2}:\d{2}$/.test(offTime)) {
    throw new ServiceError(400, 'on_time and off_time must be in HH:MM format.');
  }

  const ruleScope = payload.rule_scope === 'default' ? 'default' : 'custom';
  const repeatKind = ruleScope === 'default' ? 'none' : (payload.repeat_kind || 'none');
  if (!['none', 'weekly', 'monthly', 'yearly'].includes(repeatKind)) {
    throw new ServiceError(400, `Unsupported repeat_kind: ${repeatKind}`);
  }

  let startDate = payload.start_date || null;
  let endDate = payload.end_date || startDate;
  if (ruleScope === 'custom') {
    if (!startDate) throw new ServiceError(400, 'start_date is required for custom rules.');
    if (endDate < startDate && repeatKind !== 'yearly') {
      throw new ServiceError(400, 'end_date must be on or after start_date.');
    }
  } else {
    startDate = null;
    endDate = null;
  }

  const id = ruleScope === 'default' ? 'default' : (payload.id || `rule-${Date.now()}`);
  const rule = {
    id,
    name: String(payload.name || (ruleScope === 'default' ? 'Default Daily Schedule' : 'Custom Schedule')).trim(),
    rule_scope: ruleScope,
    repeat_kind: repeatKind,
    days_of_week: Array.isArray(payload.days_of_week) ? payload.days_of_week : null,
    start_date: startDate,
    end_date: endDate,
    on_time: onTime,
    off_time: offTime,
    is_active: payload.is_active !== undefined ? Boolean(payload.is_active) : true,
  };

  return repo.upsertScheduleRule(rule);
}
