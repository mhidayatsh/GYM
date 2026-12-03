import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';

import {
  sanitizeCsvCell,
  isValidImageReference,
  generateRandomHexSecret,
  validatePasswordStrength
} from '../src/utils/media.js';
import {
  hmacSha256Hex,
  createDynamicMemberQrToken,
  verifyDynamicMemberQrToken,
  resolveMemberByQrToken
} from '../src/utils/qr.js';
import { hasFeature } from '../src/config/features.js';

if (typeof globalThis.localStorage === 'undefined') {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
    clear: () => mem.clear()
  };
}
if (typeof globalThis.window === 'undefined') {
  globalThis.window = {
    location: { hash: '', origin: 'http://localhost:3000', pathname: '/' }
  };
}

async function withStoreModules(fn) {
  const server = await createServer({
    logLevel: 'silent',
    server: { middlewareMode: true },
    appType: 'custom'
  });
  try {
    const { store } = await server.ssrLoadModule('/src/services/store.js');
    const { auth, ROLES } = await server.ssrLoadModule('/src/services/auth.js');
    const snap = JSON.stringify(store.data);
    try {
      await fn({ store, auth, ROLES });
    } finally {
      store.data = JSON.parse(snap);
    }
  } finally {
    await server.close();
  }
}

test('Password strength rejects weak passwords and accepts compliant ones', () => {
  assert.equal(validatePasswordStrength('').valid, false);
  assert.equal(validatePasswordStrength('short1').valid, false);
  assert.equal(validatePasswordStrength('OnlyLettersPass').valid, false);
  assert.equal(validatePasswordStrength('1234567890').valid, false);
  assert.equal(validatePasswordStrength('a'.repeat(128) + '1').valid, false);
  assert.equal(validatePasswordStrength('FitPulse2026').valid, true);
});

test('Image reference validator enforces HTTPS and strict base64 image URIs', () => {
  assert.equal(isValidImageReference(''), true);
  assert.equal(isValidImageReference('https://cdn.example.com/gym-logo.png'), true);
  assert.equal(isValidImageReference('data:image/png;base64,iVBORw0KGgoAAAANSUhEUg=='), true);

  assert.equal(isValidImageReference('http://insecure.example.com/logo.png'), false);
  assert.equal(isValidImageReference('javascript:alert(1)'), false);
  assert.equal(isValidImageReference('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isValidImageReference('data:image/png;base64,bad!chars#inside'), false);
  assert.equal(isValidImageReference(`data:image/png;base64,${'A'.repeat(120001)}`), false);
});

test('CSV sanitizer neutralizes spreadsheet formula injection prefixes', () => {
  assert.equal(sanitizeCsvCell('=CMD|"/C calc"!A0'), `"'=CMD|""/C calc""!A0"`);
  assert.equal(sanitizeCsvCell('=SUM(A1:A2)'), `'=SUM(A1:A2)`);
  assert.equal(sanitizeCsvCell('+1234'), `'+1234`);
  assert.equal(sanitizeCsvCell('-99'), `'-99`);
  assert.equal(sanitizeCsvCell('@SUM(A1:A2)'), `'@SUM(A1:A2)`);
  assert.equal(sanitizeCsvCell('\t=1+1'), `'\t=1+1`);
  assert.equal(sanitizeCsvCell('Normal Name'), 'Normal Name');
});

test('Random hex secret generator creates unique 128-bit hex secrets', () => {
  const s1 = generateRandomHexSecret(16);
  const s2 = generateRandomHexSecret(16);
  assert.match(s1, /^[0-9a-f]{32}$/);
  assert.match(s2, /^[0-9a-f]{32}$/);
  assert.notEqual(s1, s2);
});

test('HMAC-SHA256 matches RFC 4231 test vector #2 (Jefe)', () => {
  const mac = hmacSha256Hex('Jefe', 'what do ya want for nothing?');
  assert.equal(mac, '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843');
});

test('Dynamic QR pass binds to per-member passSecret, prevents secret swap, and tightens phone suffix matching', () => {
  const gym = { gymId: 'gym-1', gymName: 'Test Gym', ownerUid: 'owner-uid-1', slug: 'test-gym' };
  const memberA = {
    memberId: 'FP-00001',
    gymId: 'gym-1',
    fullName: 'Alice Test',
    phone: '+919876543210',
    phoneE164: '+919876543210',
    joiningDate: '2026-01-10',
    passSecret: '0123456789abcdef0123456789abcdef'
  };
  const nowMs = 1767225600000;
  const token = createDynamicMemberQrToken({ member: memberA, gym, nowMs });

  const resolved = resolveMemberByQrToken(token, [memberA], [memberA], gym, null, { nowMs, strictDynamicOnly: true });
  assert.equal(resolved.matched, true);
  assert.equal(resolved.verificationMode, 'dynamic_qr');
  assert.equal(typeof resolved.slot, 'number');

  // Tampered/mismatched passSecret must fail verification even when memberId/gymId match
  const memberWrongSecret = { ...memberA, passSecret: 'fedcba9876543210fedcba9876543210' };
  const wrongSecretRes = resolveMemberByQrToken(token, [memberWrongSecret], [memberWrongSecret], gym, null, { nowMs, strictDynamicOnly: true });
  assert.equal(wrongSecretRes.matched, false);
  assert.equal(wrongSecretRes.reason, 'invalid_signature');

  // Direct verification rejects expired slot outside grace window
  assert.equal(
    verifyDynamicMemberQrToken({ parsed: { memberId: 'FP-00001', slot: resolved.slot, sig: token.split('.').pop() }, member: memberA, gym, nowMs: nowMs + 600000, graceSlots: 1 }).valid,
    false
  );

  // Manual entry must NOT match a 6-digit partial phone substring; requires exact 10-digit suffix
  const partialPhone = resolveMemberByQrToken('987654', [memberA], [memberA], gym, null, { strictDynamicOnly: false });
  assert.equal(partialPhone.matched, false);
  const fullPhone = resolveMemberByQrToken('9876543210', [memberA], [memberA], gym, null, { strictDynamicOnly: false });
  assert.equal(fullPhone.matched, true);
});

test('Store RBAC blocks trainer from modifying ptSessionsTotal and member from editing non-photo fields', async () => {
  await withStoreModules(async ({ store }) => {
    store.data.activeGymId = 'gym_ironforge';
    store.data.gyms.gym_ironforge = {
      gymId: 'gym_ironforge',
      gymName: 'IronForge',
      subscriptionTier: { tier: 'white_label_pro', status: 'active' },
      branding: { isWhiteLabelActive: true, memberIdPrefix: 'IFF-' },
      settings: { allowMemberSelfCheckIn: true, gymMaxCapacity: 60 }
    };
    store.data.members = [{
      memberId: 'IFF-00001',
      gymId: 'gym_ironforge',
      fullName: 'Member One',
      phone: '9876543210',
      joiningDate: '2026-01-01',
      status: 'active',
      totalOutstandingBalance: 0,
      ptSessionsTotal: 10,
      ptSessionsRemaining: 8
    }];

    store.data.currentUser = { uid: 'u-trainer', role: 'trainer', gymId: 'gym_ironforge', fullName: 'Coach' };
    await assert.rejects(
      () => store.updateMember('IFF-00001', { ptSessionsTotal: 999 }),
      /Permission denied/i
    );
    await store.updateMember('IFF-00001', { ptSessionsRemaining: 7, notes: 'Focused on form' });
    assert.equal(store.getMemberById('IFF-00001').ptSessionsTotal, 10);
    assert.equal(store.getMemberById('IFF-00001').ptSessionsRemaining, 7);

    store.data.currentUser = { uid: 'u-member', role: 'member', gymId: 'gym_ironforge', memberId: 'IFF-00001', fullName: 'Member One' };
    await assert.rejects(
      () => store.updateMember('IFF-00001', { fullName: 'Hacked', totalOutstandingBalance: 0 }),
      /Permission denied/i
    );
  });
});

test('Store enforces SaaS tier gates for expenses, white-label branding, member limits, and floor capacity', async () => {
  await withStoreModules(async ({ store }) => {
    store.data.activeGymId = 'gym_trial_sec';
    store.data.gyms.gym_trial_sec = {
      gymId: 'gym_trial_sec',
      gymName: 'Trial Gym',
      subscriptionTier: { tier: 'trial', status: 'trial' },
      branding: { isWhiteLabelActive: true, memberIdPrefix: 'TG-' },
      settings: { allowMemberSelfCheckIn: false, gymMaxCapacity: 1 }
    };
    store.data.currentUser = { uid: 'u-owner', role: 'gym_owner', gymId: 'gym_trial_sec', fullName: 'Owner' };
    store.data.members = [];
    store.data.attendance = [];

    // Trial cannot record expenses or apply white-label branding
    await assert.rejects(
      () => store.addExpense({ category: 'Rent', amount: 50000, note: 'Test' }),
      /Expense Ledger requires/i
    );
    await assert.rejects(
      () => store.updateGymBranding({ logoText: 'HACKED' }, { subscriptionTier: { tier: 'white_label_pro', status: 'active' } }),
      /White-Label Studio requires/i
    );

    assert.equal(hasFeature('whiteLabel', store.data.gyms.gym_trial_sec), false);

    // Self-service check-in blocks supervisor overrides and enforces floor capacity
    store.data.gyms.gym_trial_sec.subscriptionTier = { tier: 'professional', status: 'active' };
    store.data.gyms.gym_trial_sec.settings = { allowMemberSelfCheckIn: true, gymMaxCapacity: 1, sessionTrackingMode: 'stopwatch', defaultSessionMinutes: 60 };
    store.data.members = [
      {
        memberId: 'TG-00001',
        gymId: 'gym_trial_sec',
        fullName: 'First Member',
        phone: '9876500001',
        joiningDate: '2026-01-01',
        status: 'active',
        totalOutstandingBalance: 0,
        currentSubscription: { subscriptionId: 'sub1', planName: 'Pro', startDate: '2026-01-01', endDate: '2099-01-01', fee: 100000, status: 'active', daysRemaining: 365 }
      },
      {
        memberId: 'TG-00002',
        gymId: 'gym_trial_sec',
        fullName: 'Second Member',
        phone: '9876500002',
        joiningDate: '2026-01-01',
        status: 'active',
        totalOutstandingBalance: 0,
        currentSubscription: { subscriptionId: 'sub2', planName: 'Pro', startDate: '2026-01-01', endDate: '2099-01-01', fee: 100000, status: 'active', daysRemaining: 365 }
      }
    ];

    store.data.currentUser = { uid: 'u-m1', role: 'member', gymId: 'gym_trial_sec', memberId: 'TG-00001', fullName: 'First Member' };
    await assert.rejects(
      () => store.checkInMember('TG-00001', 'Expired OK', { selfService: true }),
      /cannot authorize supervisor overrides/i
    );
    await store.checkInMember('TG-00001', '', { selfService: true });

    // Second member hits gymMaxCapacity = 1
    store.data.currentUser = { uid: 'u-m2', role: 'member', gymId: 'gym_trial_sec', memberId: 'TG-00002', fullName: 'Second Member' };
    await assert.rejects(
      () => store.checkInMember('TG-00002', '', { selfService: true }),
      /full capacity/i
    );

    // Owner enrolling a member generates passSecret and auditLog includes actorUid
    store.data.currentUser = { uid: 'u-owner', role: 'gym_owner', gymId: 'gym_trial_sec', fullName: 'Owner' };
    store.data.auditLogs = [];
    const created = await store.addMember({ fullName: 'New Member', phone: '9876500003' });
    assert.match(created.passSecret, /^[0-9a-f]{32}$/);
    assert.equal(store.data.auditLogs[0].actorUid, 'u-owner');

    // Enforce trial 25-member limit
    store.data.gyms.gym_trial_sec.subscriptionTier = { tier: 'trial', status: 'trial' };
    while (store.getMembers().length < 25) {
      store.data.members.push({ ...created, memberId: `TG-X${store.data.members.length}` });
    }
    await assert.rejects(
      () => store.addMember({ fullName: 'Over Limit', phone: '9876500099' }),
      /member limit reached/i
    );
  });
});

test('Auth service enforces role checks, privilege boundaries, and strong passwords', async () => {
  await withStoreModules(async ({ auth }) => {
    const prevSession = auth.session;
    try {
      auth.session = { user: { uid: 'guest', role: 'trainer', gymId: 'gym-1', status: 'active' } };
      await assert.rejects(
        () => auth.provisionAccount({ fullName: 'Test User', email: 'test@example.com', password: 'weak' }),
        /Only Super Admins or Gym Owners/i
      );

      // Gym owner cannot escalate by provisioning a gym_owner or super_admin account
      auth.session = { user: { uid: 'owner1', role: 'gym_owner', gymId: 'gym-1', status: 'active' } };
      await assert.rejects(
        () => auth.provisionAccount({ fullName: 'Escalate', email: 'esc@example.com', password: 'StrongPassword1', role: 'super_admin', gymId: 'platform' }),
        /Gym Owners can only provision/i
      );

      // Super admin cannot provision weak passwords
      auth.session = { user: { uid: 'sa1', role: 'super_admin', gymId: 'platform', status: 'active' } };
      await assert.rejects(
        () => auth.provisionAccount({ fullName: 'Test User', email: 'test@example.com', password: 'weak', role: 'gym_owner', gymId: 'gym-1' }),
        /at least 8 characters|requires Live Firebase/i
      );
      await assert.rejects(
        () => auth.provisionAccount({ fullName: 'Test User', email: 'test@example.com', password: 'OnlyLettersPassword', role: 'gym_owner', gymId: 'gym-1' }),
        /letter and one number|requires Live Firebase/i
      );
      await assert.rejects(
        () => auth.provisionBulkTempAccounts({ gyms: [{ gymId: 'gym-1', gymName: 'Gym One', email: 'o@gym.com' }], members: [], ownerPassword: 'weak', randomPerUser: false }),
        /at least 8 characters|requires Live Firebase/i
      );
    } finally {
      auth.session = prevSession;
    }
  });
});

test('Deployment headers allow own-origin camera for QR scanner and harden HSTS/COOP/CSP', () => {
  const fbJson = JSON.parse(fs.readFileSync(path.resolve('firebase.json'), 'utf8'));
  const headers = fbJson.hosting?.headers?.[0]?.headers || [];
  const headerMap = Object.fromEntries(headers.map((h) => [h.key, h.value]));

  assert.equal(headerMap['Permissions-Policy'], 'camera=(self), microphone=(), geolocation=()');
  assert.equal(headerMap['X-Frame-Options'], 'DENY');
  assert.equal(headerMap['X-Content-Type-Options'], 'nosniff');
  assert.match(headerMap['Strict-Transport-Security'], /max-age=31536000/);
  assert.equal(headerMap['Cross-Origin-Opener-Policy'], 'same-origin-allow-popups');
  assert.match(headerMap['Content-Security-Policy'], /frame-ancestors 'none'/);
  assert.match(headerMap['Content-Security-Policy'], /object-src 'none'/);
});

test('Firestore rules enforce fail-closed checks, trainer payment isolation, tier gates, and actor/timestamp bounds', () => {
  const rules = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');

  // Fail-closed gym existence check & HTTPS image ref
  assert.doesNotMatch(rules, /\^https\?:\/\//);
  assert.match(rules, /\^https:\/\/\[\^<>\\"'\\\\s\]\+\$/);
  assert.match(rules, /exists\(\/databases\/\$\(database\)\/documents\/gyms\/\$\(gymId\)\)/);

  // Trainer payment read isolation & ptSessionsTotal removal
  assert.match(rules, /function canReadBillingWithUser/);
  assert.match(rules, /match \/payments\/\{payId\}[\s\S]*canReadBillingWithUser/);
  const trainerSectionMatch = rules.match(/role == 'trainer'[\s\S]{0,400}affectedKeys\(\)\.hasOnly\(\[([^\]]+)\]\)/);
  assert.ok(trainerSectionMatch, 'Expected trainer update member allowlist in rules');
  assert.equal(trainerSectionMatch[1].includes('ptSessionsTotal'), false);

  // Tier gates & array bounds
  assert.match(rules, /canOwnerOrAdminMutateGymFeature\(getUserData\(\),\s*request\.resource\.data\.gymId,\s*'expenses'/);
  assert.match(rules, /canGymOwnerUpdateFeatures/);
  assert.match(rules, /gymHasFeature\(gymData,\s*'memberSelfCheckIn'/);
  assert.match(rules, /us\.size\(\) <= 5/);
  assert.match(rules, /sh\.size\(\) <= 50/);

  // Audit actorUid & self check-in timestamp bounds
  assert.match(rules, /data\.actorUid == request\.auth\.uid/);
  assert.match(rules, /request\.time\.toMillis\(\)/);
  assert.match(rules, /nowMs - 300000/);
  assert.match(rules, /nowMs \+ 300000/);
  assert.match(rules, /isVerifiedInviteClaimUpdate/);
  assert.match(rules, /passSecret/);
});

test('All modified view renderers execute without ReferenceError or missing imports', async () => {
  const server = await createServer({
    logLevel: 'silent',
    server: { middlewareMode: true },
    appType: 'custom'
  });
  try {
    const { store } = await server.ssrLoadModule('/src/services/store.js');
    const { auth } = await server.ssrLoadModule('/src/services/auth.js');
    const snap = JSON.stringify(store.data);
    const prevSession = auth.session;
    try {
      store.data.activeGymId = 'gym_ironforge';
      store.data.gyms.gym_ironforge = {
        gymId: 'gym_ironforge',
        gymName: 'IronForge Fitness',
        ownerUid: 'owner-1',
        slug: 'ironforge',
        subscriptionTier: { tier: 'white_label_pro', status: 'active' },
        branding: { isWhiteLabelActive: true, primaryColor: '#10b981', secondaryColor: '#06b6d4', memberIdPrefix: 'IFF-' },
        settings: { allowMemberSelfCheckIn: true, gymMaxCapacity: 60, sessionTrackingMode: 'stopwatch', defaultSessionMinutes: 60 }
      };
      store.data.members = [{
        memberId: 'IFF-00001',
        gymId: 'gym_ironforge',
        fullName: 'Aarav Member',
        phone: '9876543210',
        phoneE164: '+919876543210',
        email: 'aarav@example.com',
        joiningDate: '2026-01-01',
        status: 'active',
        totalOutstandingBalance: 0,
        passSecret: '0123456789abcdef0123456789abcdef',
        currentSubscription: { subscriptionId: 'sub1', planName: 'Pro', startDate: '2026-01-01', endDate: '2099-01-01', fee: 100000, status: 'active', daysRemaining: 365 }
      }];

      // Render admin/owner/staff views
      store.data.currentUser = { uid: 'sa1', role: 'gym_owner', fullName: 'Owner', email: 'owner@example.com', gymId: 'gym_ironforge', status: 'active' };
      auth.session = { isAuthenticated: true, user: store.data.currentUser };
      for (const [modPath, fnName] of [
        ['/src/views/dashboardView.js', 'renderDashboard'],
        ['/src/views/billingView.js', 'renderBilling'],
        ['/src/views/whiteLabelView.js', 'renderWhiteLabel'],
        ['/src/views/settingsView.js', 'renderSettings'],
        ['/src/views/loginView.js', 'renderLogin'],
        ['/src/views/membersView.js', 'renderMembers'],
        ['/src/views/checkInView.js', 'renderCheckIn'],
        ['/src/views/superAdminView.js', 'renderSuperAdmin']
      ]) {
        const mod = await server.ssrLoadModule(modPath);
        const html = mod[fnName]();
        assert.equal(typeof html, 'string', `${fnName} should return HTML string`);
        assert.ok(html.length > 100, `${fnName} rendered empty HTML`);
      }

      // Render member portal linked to an enrolled member
      store.data.currentUser = { uid: 'm1', role: 'member', fullName: 'Aarav Member', email: 'aarav@example.com', gymId: 'gym_ironforge', memberId: 'IFF-00001', status: 'active' };
      auth.session = { isAuthenticated: true, user: store.data.currentUser };
      const portalMod = await server.ssrLoadModule('/src/views/memberPortalView.js');
      const portalHtml = portalMod.renderMemberPortal();
      assert.equal(typeof portalHtml, 'string');
      assert.ok(portalHtml.length > 100);
    } finally {
      auth.session = prevSession;
      store.data = JSON.parse(snap);
    }
  } finally {
    await server.close();
  }
});
