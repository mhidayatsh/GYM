import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

// Minimal DOM/Storage shims for Node test execution via Vite SSR loader
const memStore = new Map();
globalThis.localStorage = {
  getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
  setItem: (k, v) => memStore.set(k, String(v)),
  removeItem: (k) => memStore.delete(k)
};
globalThis.window = {
  location: { hash: '', origin: 'http://localhost:3000', pathname: '/' }
};

test('StoreService check-in timer, extend, checkout, auto-close, retention, and analytics flow', async () => {
  const server = await createServer({
    logLevel: 'silent',
    server: { middlewareMode: true },
    appType: 'custom'
  });

  try {
    const { store } = await server.ssrLoadModule('/src/services/store.js');
    const { auth, ROLES } = await server.ssrLoadModule('/src/services/auth.js');
    store.resetToDefault();

    const gym = store.getActiveGym();
    assert.equal(gym.gymId, 'gym_ironforge');

    // Member IFF-00215 is on plan_3m (inherit gym timed 60m) -> expects 60m planned limit
    const rec = await store.checkInMember('IFF-00215', '', { method: 'Front Desk Terminal' });
    assert.equal(rec.status, 'active');
    assert.equal(rec.plannedDurationMinutes, 60);
    assert.ok(rec.checkInTimestamp > 0);
    assert.equal(store.getActiveFloorAttendance().some(a => a.attendanceId === rec.attendanceId), true);

    // VIP member IFF-00214 on plan_12m (sessionLimitMinutes: 0) -> expects unlimited (0)
    const vipRec = await store.checkInMember('IFF-00214', '', { selfService: true, method: 'Self Check-In QR' });
    assert.equal(vipRec.status, 'active');
    assert.equal(vipRec.plannedDurationMinutes, 0);

    // Prevent double open session for already on-floor member
    await assert.rejects(
      () => store.checkInMember('IFF-00215'),
      /already on the gym floor/i
    );

    // Extend slot by +30m
    const extended = await store.extendAttendanceSession(rec.attendanceId, 30);
    assert.equal(extended.extendedMinutes, 30);

    // Check out member cleanly
    const closed = await store.checkOutMember(rec.attendanceId, { checkedOutBy: 'Desk Test' });
    assert.equal(closed.status, 'checked_out');
    assert.ok(closed.durationMinutes >= 1);
    assert.ok(closed.checkOutTime);
    assert.equal(store.getActiveFloorAttendance().some(a => a.attendanceId === rec.attendanceId), false);

    // Prevent self-service override spoofing
    await assert.rejects(
      () => store.checkInMember('IFF-00218', 'Try override', { selfService: true }),
      /cannot authorize supervisor overrides/i
    );

    // Stale previous-day open session auto-close safety net
    store.data.attendance.unshift({
      attendanceId: 'att_stale_demo',
      gymId: 'gym_ironforge',
      memberId: 'IFF-00218',
      memberName: 'Priya Nair',
      checkInTime: '06:00 AM',
      checkInTimestamp: Date.now() - 36 * 3600 * 1000,
      dateString: '2026-11-01',
      recordedBy: 'Rahul Sharma',
      overrideUsed: false,
      method: 'Front Desk Terminal',
      status: 'active',
      plannedDurationMinutes: 60,
      extendedMinutes: 0
    });
    store._lastAttendanceReconcileAt = 0;
    const closedCount = await store.reconcileStaleAttendanceSessions();
    assert.equal(closedCount, 1);
    const staleAfter = store.data.attendance.find(a => a.attendanceId === 'att_stale_demo');
    assert.equal(staleAfter.status, 'auto_closed');
    assert.equal(staleAfter.autoClosed, true);
    assert.equal(staleAfter.durationMinutes, 60);

    // Analytics & Retention helpers return clean structures
    const analytics = store.getAttendanceAnalytics();
    assert.ok(analytics.totalVisits >= 5);
    assert.ok(analytics.completedSessions >= 4);
    assert.ok(analytics.autoClosedCount >= 1);
    assert.equal(analytics.hourlyBuckets.length, 5);

    const atRisk = store.getAtRiskMembers(14);
    assert.ok(Array.isArray(atRisk));

    // Active member check-in must block unnecessary supervisor override (prevents accidental OVERRIDE badge)
    await assert.rejects(
      () => store.checkInMember('IFF-00216', 'Accidental override click'),
      /override is not needed.*already active/i
    );

    // Locker conflict detector checks other active members while excluding self
    const selfConflicts = store.findLockerConflicts('#42', 'IFF-00214');
    assert.equal(selfConflicts.length, 0);
    const otherConflicts = store.findLockerConflicts('#42', 'IFF-00215');
    assert.equal(otherConflicts.length, 1);
    assert.equal(otherConflicts[0].memberId, 'IFF-00214');
    assert.equal(store.findLockerConflicts('42', 'IFF-00215').length, 1);

    // POS Add-On sale credits PT sessions + Locker # automatically
    const addonReceipt = await store.recordAddOnSale({
      memberId: 'IFF-00216',
      itemName: 'Personal Training Pack (12 Sessions)',
      amountPaise: 600000,
      method: 'UPI',
      reference: 'UTRTEST9911',
      ptCredits: 12,
      lockerNumber: 'L-28'
    });
    assert.ok(addonReceipt.receiptNo);
    const updatedM = store.getMemberById('IFF-00216');
    assert.equal(updatedM.ptSessionsTotal, 12);
    assert.equal(updatedM.ptSessionsRemaining, 12);
    assert.equal(updatedM.lockerNumber, 'L-28');

    // Consume 1 PT session cleanly
    const ptAfter = await store.consumePtSession('IFF-00216', 'Push day session');
    assert.equal(ptAfter.ptSessionsRemaining, 11);

    // Voiding an Add-On receipt must NOT inject fake membership dues into balance
    const balBeforeAddonVoid = updatedM.totalOutstandingBalance || 0;
    await store.voidPayment(addonReceipt.paymentId, true);
    assert.equal(store.getMemberById('IFF-00216').totalOutstandingBalance, balBeforeAddonVoid);

    // Interactive Workout & PR Tracker detects Personal Records and deletes logs cleanly
    const prRes = await store.addWorkoutLog({
      memberId: 'IFF-00214',
      exercise: 'Bench Press',
      weightKg: 110,
      sets: 3,
      reps: 5,
      notes: 'Clean PR pause reps'
    });
    assert.equal(prRes.isNewPr, true);
    const prs = store.getPersonalRecords('IFF-00214');
    const benchPr = prs.find(p => p.exercise === 'Bench Press');
    assert.equal(benchPr?.weightKg, 110);
    const deleted = await store.deleteWorkoutLog(prRes.record.logId);
    assert.equal(deleted, true);

    // Coach / Trainer role RBAC check (helper guards + least-privilege billing block)
    assert.equal(ROLES.TRAINER, 'trainer');
    auth.session = {
      isAuthenticated: true,
      user: { uid: 'u_coach_test', role: ROLES.TRAINER, gymId: 'gym_ironforge', fullName: 'Coach Arjun' }
    };
    store.setCurrentUser(auth.session.user);
    assert.equal(auth.isTrainer(), true);
    assert.equal(auth.isMember(), false);
    assert.equal(auth.isOwner(), false);
    assert.equal(auth.isReceptionist(), false);
    const coachUpdated = await store.updateMember('IFF-00216', { goal: 'Lean Hypertrophy', lockerNumber: 'L-29' });
    assert.equal(coachUpdated.goal, 'Lean Hypertrophy');
    assert.equal(coachUpdated.lockerNumber, 'L-29');
    await assert.rejects(
      () => store.recordAddOnSale({ memberId: 'IFF-00216', itemName: 'Whey Shake', amountPaise: 18000 }),
      /only front-desk|billing|permission|authorized/i
    );
    await assert.rejects(
      () => store.addMember({ fullName: 'Test Deny', phone: '9876543299' }),
      /only front-desk|enroll|permission/i
    );

    // Setting allowExpiredCheckInOverride=false blocks non-owner expired overrides
    gym.settings.allowExpiredCheckInOverride = false;
    await assert.rejects(
      () => store.checkInMember('IFF-00217', 'Coach grace'),
      /expiry overrides are disabled/i
    );
  } finally {
    await server.close();
  }
});
