// Shared Session Stay-Timer, Floor Occupancy & GST Tax Invoice Helpers

export function normalizeSessionTrackingMode(mode) {
  return ['off', 'stopwatch', 'timed'].includes(mode) ? mode : 'stopwatch';
}

export function formatDurationClock(ms) {
  const totalSecs = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const hrs = Math.floor(totalSecs / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatDurationCompact(minutes) {
  const totalMins = Math.max(0, Math.round(Number(minutes) || 0));
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h`;
  return `${mins}m`;
}

/**
 * Resolves a member's allotted workout duration (in minutes) at check-in time.
 * Returns 0 when open-ended (stopwatch or off mode without explicit plan limit).
 */
export function resolvePlanSessionLimitMinutes(plan, gym) {
  const settings = gym?.settings || {};
  const mode = normalizeSessionTrackingMode(settings.sessionTrackingMode);
  if (mode === 'off') return 0;

  const rawPlanLimit = plan?.sessionLimitMinutes;
  const planLimit = (rawPlanLimit !== undefined && rawPlanLimit !== null && rawPlanLimit !== '')
    ? Math.round(Number(rawPlanLimit))
    : -1;

  if (planLimit === 0) return 0; // Explicitly unlimited (e.g. VIP plan)
  if (Number.isFinite(planLimit) && planLimit > 0) {
    return Math.max(15, Math.min(480, planLimit));
  }

  if (mode === 'timed') {
    const def = Math.round(Number(settings.defaultSessionMinutes ?? 60));
    return Number.isFinite(def) ? Math.max(15, Math.min(480, def)) : 60;
  }

  return 0;
}

/**
 * Computes live timer metrics for an attendance record without relying on
 * client tick counters (safe across screen sleep / background tabs).
 */
export function getAttendanceTimerState(att, gym, nowMs = Date.now()) {
  const settings = gym?.settings || {};
  const leadMinutes = Math.max(1, Math.min(60, Math.round(Number(settings.sessionAlertLeadMinutes ?? 10)) || 10));
  const status = String(att?.status || '');
  const checkInTs = Number(att?.checkInTimestamp || 0);
  const checkOutTs = Number(att?.checkOutTimestamp || 0);

  const plannedBase = Math.max(0, Math.round(Number(att?.plannedDurationMinutes || 0)));
  const extendedMins = Math.max(0, Math.round(Number(att?.extendedMinutes || 0)));
  const totalAllowedMinutes = plannedBase > 0 ? Math.min(720, plannedBase + extendedMins) : 0;

  // Completed or auto-closed record (or legacy record missing checkInTimestamp)
  if (status === 'checked_out' || status === 'auto_closed' || (!status && checkInTs <= 0)) {
    const mins = Number(att?.durationMinutes || 0) > 0
      ? Math.round(Number(att.durationMinutes))
      : (checkInTs > 0 && checkOutTs > checkInTs ? Math.max(1, Math.round((checkOutTs - checkInTs) / 60000)) : 0);
    return {
      isActive: false,
      hasLiveClock: false,
      elapsedMs: mins * 60000,
      elapsedMinutes: mins,
      elapsedClock: formatDurationCompact(mins),
      elapsedCompact: formatDurationCompact(mins),
      totalAllowedMinutes,
      extendedMinutes: extendedMins,
      remainingMs: 0,
      remainingMinutes: 0,
      remainingClock: '00:00',
      overstayMinutes: 0,
      progressPct: 100,
      leadMinutes,
      phase: status === 'auto_closed' ? 'auto_closed' : 'completed',
      badgeText: status === 'auto_closed' ? 'Auto Closed' : (mins > 0 ? `Out (${formatDurationCompact(mins)})` : 'Logged')
    };
  }

  const effectiveStart = checkInTs > 0 ? checkInTs : nowMs;
  const elapsedMs = Math.max(0, nowMs - effectiveStart);
  const elapsedMinutes = Math.floor(elapsedMs / 60000);
  const elapsedClock = formatDurationClock(elapsedMs);
  const elapsedCompact = formatDurationCompact(elapsedMinutes);

  if (totalAllowedMinutes <= 0) {
    return {
      isActive: true,
      hasLiveClock: checkInTs > 0,
      elapsedMs,
      elapsedMinutes,
      elapsedClock,
      elapsedCompact,
      totalAllowedMinutes: 0,
      extendedMinutes: extendedMins,
      remainingMs: 0,
      remainingMinutes: 0,
      remainingClock: '',
      overstayMinutes: 0,
      progressPct: 0,
      leadMinutes,
      phase: 'stopwatch',
      badgeText: checkInTs > 0 ? `In • ${elapsedCompact}` : 'On Floor'
    };
  }

  const allowedMs = totalAllowedMinutes * 60000;
  const remainingMs = allowedMs - elapsedMs;
  const progressPct = Math.min(100, Math.max(0, Math.round((elapsedMs / allowedMs) * 100)));

  if (remainingMs <= 0) {
    const overstayMs = Math.abs(remainingMs);
    const overstayMinutes = Math.max(1, Math.ceil(overstayMs / 60000));
    return {
      isActive: true,
      hasLiveClock: checkInTs > 0,
      elapsedMs,
      elapsedMinutes,
      elapsedClock,
      elapsedCompact,
      totalAllowedMinutes,
      extendedMinutes: extendedMins,
      remainingMs: 0,
      remainingMinutes: 0,
      remainingClock: `+${formatDurationClock(overstayMs)}`,
      overstayMinutes,
      progressPct: 100,
      leadMinutes,
      phase: 'overstay',
      badgeText: `Slot Ended +${overstayMinutes}m`
    };
  }

  const remainingMinutes = Math.ceil(remainingMs / 60000);
  const isEndingSoon = remainingMinutes <= leadMinutes;
  return {
    isActive: true,
    hasLiveClock: checkInTs > 0,
    elapsedMs,
    elapsedMinutes,
    elapsedClock,
    elapsedCompact,
    totalAllowedMinutes,
    extendedMinutes: extendedMins,
    remainingMs,
    remainingMinutes,
    remainingClock: formatDurationClock(remainingMs),
    overstayMinutes: 0,
    progressPct,
    leadMinutes,
    phase: isEndingSoon ? 'ending_soon' : 'normal',
    badgeText: isEndingSoon ? `${remainingMinutes}m left` : `${elapsedCompact} / ${totalAllowedMinutes}m`
  };
}

/**
 * Computes Tax-Inclusive GST split (Taxable Value + CGST + SGST) in integer paise
 * so subtotal + CGST + SGST always reconciles identically to amount paid.
 */
export function computeGstBreakdown(totalPaise, taxRatePercent) {
  const total = Math.max(0, Math.round(Number(totalPaise || 0)));
  const rate = Math.max(0, Math.min(50, Number(taxRatePercent || 0)));
  if (!Number.isFinite(rate) || rate <= 0 || total <= 0) {
    return {
      enabled: false,
      ratePercent: 0,
      halfRatePercent: 0,
      taxablePaise: total,
      cgstPaise: 0,
      sgstPaise: 0,
      totalTaxPaise: 0,
      totalPaise: total
    };
  }
  const taxablePaise = Math.round(total / (1 + rate / 100));
  const totalTaxPaise = Math.max(0, total - taxablePaise);
  const cgstPaise = Math.floor(totalTaxPaise / 2);
  const sgstPaise = totalTaxPaise - cgstPaise;
  return {
    enabled: true,
    ratePercent: Number(rate.toFixed(2)),
    halfRatePercent: Number((rate / 2).toFixed(2)),
    taxablePaise,
    cgstPaise,
    sgstPaise,
    totalTaxPaise,
    totalPaise: total
  };
}
