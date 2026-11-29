import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeSessionTrackingMode,
  resolvePlanSessionLimitMinutes,
  getAttendanceTimerState,
  formatDurationClock,
  formatDurationCompact,
  computeGstBreakdown
} from '../src/utils/sessionTimer.js';
import {
  WORKOUT_ROUTINE_PRESETS,
  DIET_GUIDANCE_PRESETS,
  POS_ADDON_PRESETS,
  POPULAR_EXERCISES,
  parseClassScheduleLines
} from '../src/utils/workoutPresets.js';

test('normalizeSessionTrackingMode defaults safely to stopwatch', () => {
  assert.equal(normalizeSessionTrackingMode(undefined), 'stopwatch');
  assert.equal(normalizeSessionTrackingMode('invalid'), 'stopwatch');
  assert.equal(normalizeSessionTrackingMode('off'), 'off');
  assert.equal(normalizeSessionTrackingMode('timed'), 'timed');
});

test('resolvePlanSessionLimitMinutes respects gym mode and plan overrides', () => {
  const gymTimed = { settings: { sessionTrackingMode: 'timed', defaultSessionMinutes: 60 } };
  const gymStopwatch = { settings: { sessionTrackingMode: 'stopwatch', defaultSessionMinutes: 60 } };
  const gymOff = { settings: { sessionTrackingMode: 'off', defaultSessionMinutes: 60 } };

  assert.equal(resolvePlanSessionLimitMinutes(null, gymOff), 0);
  assert.equal(resolvePlanSessionLimitMinutes({ sessionLimitMinutes: 45 }, gymOff), 0);

  assert.equal(resolvePlanSessionLimitMinutes({ sessionLimitMinutes: -1 }, gymStopwatch), 0);
  assert.equal(resolvePlanSessionLimitMinutes({ sessionLimitMinutes: 45 }, gymStopwatch), 45);

  assert.equal(resolvePlanSessionLimitMinutes(null, gymTimed), 60);
  assert.equal(resolvePlanSessionLimitMinutes({ sessionLimitMinutes: -1 }, gymTimed), 60);
  assert.equal(resolvePlanSessionLimitMinutes({ sessionLimitMinutes: 0 }, gymTimed), 0); // VIP unlimited
  assert.equal(resolvePlanSessionLimitMinutes({ sessionLimitMinutes: 90 }, gymTimed), 90);
});

test('getAttendanceTimerState transitions across normal, ending_soon, extended, overstay, and closed states', () => {
  const gym = { settings: { sessionAlertLeadMinutes: 10 } };
  const t0 = 1_700_000_000_000;
  const baseAtt = {
    attendanceId: 'att_test_1',
    status: 'active',
    checkInTimestamp: t0,
    plannedDurationMinutes: 60,
    extendedMinutes: 0
  };

  const normal = getAttendanceTimerState(baseAtt, gym, t0 + 20 * 60000);
  assert.equal(normal.isActive, true);
  assert.equal(normal.phase, 'normal');
  assert.equal(normal.remainingMinutes, 40);
  assert.equal(normal.progressPct, 33);

  const endingSoon = getAttendanceTimerState(baseAtt, gym, t0 + 52 * 60000);
  assert.equal(endingSoon.phase, 'ending_soon');
  assert.equal(endingSoon.remainingMinutes, 8);
  assert.equal(endingSoon.badgeText, '8m left');

  const overstay = getAttendanceTimerState(baseAtt, gym, t0 + 72 * 60000);
  assert.equal(overstay.phase, 'overstay');
  assert.equal(overstay.overstayMinutes, 12);
  assert.equal(overstay.progressPct, 100);
  assert.equal(overstay.remainingClock, '+12:00');

  const extended = getAttendanceTimerState({ ...baseAtt, extendedMinutes: 30 }, gym, t0 + 72 * 60000);
  assert.equal(extended.phase, 'normal');
  assert.equal(extended.totalAllowedMinutes, 90);
  assert.equal(extended.remainingMinutes, 18);

  const stopwatch = getAttendanceTimerState({ ...baseAtt, plannedDurationMinutes: 0 }, gym, t0 + 42 * 60000);
  assert.equal(stopwatch.phase, 'stopwatch');
  assert.equal(stopwatch.elapsedMinutes, 42);
  assert.equal(stopwatch.elapsedClock, '42:00');

  const closed = getAttendanceTimerState({ ...baseAtt, status: 'checked_out', durationMinutes: 54 }, gym, t0 + 99 * 60000);
  assert.equal(closed.isActive, false);
  assert.equal(closed.phase, 'completed');
  assert.equal(closed.badgeText, 'Out (54m)');

  const autoClosed = getAttendanceTimerState({ ...baseAtt, status: 'auto_closed', durationMinutes: 90 }, gym, t0 + 180 * 60000);
  assert.equal(autoClosed.isActive, false);
  assert.equal(autoClosed.phase, 'auto_closed');

  const legacy = getAttendanceTimerState({ attendanceId: 'att_old', dateString: '2026-01-01', checkInTime: '07:00 AM' }, gym, t0);
  assert.equal(legacy.isActive, false);
  assert.equal(legacy.phase, 'completed');
});

test('duration formatters render expected strings', () => {
  assert.equal(formatDurationClock(125000), '02:05');
  assert.equal(formatDurationClock(3725000), '1:02:05');
  assert.equal(formatDurationCompact(45), '45m');
  assert.equal(formatDurationCompact(60), '1h');
  assert.equal(formatDurationCompact(75), '1h 15m');
});

test('computeGstBreakdown splits tax-inclusive paise accurately without rounding drift', () => {
  const zero = computeGstBreakdown(100000, 0);
  assert.equal(zero.enabled, false);
  assert.equal(zero.taxablePaise, 100000);

  const gst18 = computeGstBreakdown(118000, 18);
  assert.equal(gst18.enabled, true);
  assert.equal(gst18.halfRatePercent, 9);
  assert.equal(gst18.taxablePaise, 100000);
  assert.equal(gst18.cgstPaise, 9000);
  assert.equal(gst18.sgstPaise, 9000);
  assert.equal(gst18.taxablePaise + gst18.cgstPaise + gst18.sgstPaise, 118000);

  const odd = computeGstBreakdown(10000, 18);
  assert.equal(odd.taxablePaise + odd.cgstPaise + odd.sgstPaise, 10000);
});

test('parseClassScheduleLines parses timetable entries and presets cleanly', () => {
  const rows = parseClassScheduleLines('06:30 AM | HIIT Burn | Coach Arjun | 15 spots\n\n07:00 PM | Boxing | Coach Kabir\nSingle Title Line');
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0], { time: '06:30 AM', title: 'HIIT Burn', coach: 'Coach Arjun', slots: '15 spots' });
  assert.deepEqual(rows[1], { time: '07:00 PM', title: 'Boxing', coach: 'Coach Kabir', slots: 'Open Batch' });
  assert.equal(rows[2].title, 'Single Title Line');
  assert.equal(rows[2].coach, 'Gym Floor Coach');

  assert.ok(WORKOUT_ROUTINE_PRESETS.ppl?.text?.length > 20);
  assert.ok(DIET_GUIDANCE_PRESETS.veg_protein?.text?.length > 20);
  assert.ok(POS_ADDON_PRESETS.some(p => p.id === 'addon_pt_12' && p.ptCredits === 12));
  assert.ok(POPULAR_EXERCISES.includes('Bench Press'));
});
