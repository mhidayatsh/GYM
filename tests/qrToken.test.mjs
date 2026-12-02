import test from 'node:test';
import assert from 'node:assert/strict';
import {
  QR_ROTATION_SECONDS,
  getDynamicQrWindowState,
  createDynamicMemberQrToken,
  parseDynamicQrToken,
  verifyDynamicMemberQrToken,
  extractMemberTokenFromQr,
  resolveMemberByQrToken
} from '../src/utils/qr.js';

test('extractMemberTokenFromQr normalizes MEM- prefix, whitespace, URL params, and FPDYN1 tokens', () => {
  assert.deepEqual(extractMemberTokenFromQr('  MEM-IFF-00220 \n'), {
    displayToken: 'MEM-IFF-00220',
    lookupKey: 'iff-00220'
  });
  assert.deepEqual(extractMemberTokenFromQr('IFF-00214'), {
    displayToken: 'IFF-00214',
    lookupKey: 'iff-00214'
  });
  assert.deepEqual(extractMemberTokenFromQr('https://mhidayatsh.github.io/GYM/#/checkin?token=MEM-IFF-00219'), {
    displayToken: 'MEM-IFF-00219',
    lookupKey: 'iff-00219'
  });
  const dynExt = extractMemberTokenFromQr('FPDYN1.IFF-00214.2994419.a1b2c3d4e5f6');
  assert.equal(dynExt.displayToken, 'IFF-00214');
  assert.equal(dynExt.lookupKey, 'iff-00214');
  assert.equal(dynExt.dynamicParsed?.slot, 2994419);
});

test('rotating dynamic QR tokens generate, validate within grace window, reject screenshots, and reject tampering', () => {
  const gym = { gymId: 'gym_iron', gymName: 'Iron Forge Fitness', ownerUid: 'owner_iron_1', slug: 'ironforge' };
  const otherGym = { gymId: 'gym_other', gymName: 'Metro Fit', ownerUid: 'owner_other_2', slug: 'metrofit' };
  const member = { memberId: 'IFF-00214', gymId: 'gym_iron', fullName: 'Vikram Malhotra', phone: '+91 98765 43210', joiningDate: '2026-01-10' };

  const t0 = 1_796_100_000_000;
  const win = getDynamicQrWindowState(t0);
  assert.equal(QR_ROTATION_SECONDS, 60);
  assert.ok(win.secondsRemaining >= 1 && win.secondsRemaining <= 60);
  assert.ok(win.progressPct >= 2 && win.progressPct <= 100);

  const token = createDynamicMemberQrToken({ member, gym, nowMs: t0 });
  assert.ok(token.startsWith('FPDYN1.IFF-00214.'));
  const parsed = parseDynamicQrToken(token);
  assert.ok(parsed);
  assert.equal(parsed.memberId, 'IFF-00214');

  // Same minute & +/- 1 minute grace valid
  assert.equal(verifyDynamicMemberQrToken({ parsed, member, gym, nowMs: t0 }).valid, true);
  assert.equal(verifyDynamicMemberQrToken({ parsed, member, gym, nowMs: t0 + 60_000 }).valid, true);

  // 3 minutes later -> expired screenshot
  const expCheck = verifyDynamicMemberQrToken({ parsed, member, gym, nowMs: t0 + 180_000 });
  assert.equal(expCheck.valid, false);
  assert.equal(expCheck.reason, 'expired');
  assert.equal(expCheck.ageMinutes, 3);

  // Tampered signature or different gym rejected
  const tamperedParsed = { ...parsed, sig: '0000deadbeef' };
  assert.equal(verifyDynamicMemberQrToken({ parsed: tamperedParsed, member, gym, nowMs: t0 }).reason, 'invalid_sig');
  assert.equal(verifyDynamicMemberQrToken({ parsed, member, gym: otherGym, nowMs: t0 }).reason, 'invalid_sig');
});

test('resolveMemberByQrToken handles live rotating QR, expired screenshots, strict static blocking, wrong-gym passes, and outsiders', () => {
  const gyms = {
    gym_iron: { gymId: 'gym_iron', gymName: 'Iron Forge Fitness', ownerUid: 'uid_iron', slug: 'ironforge' },
    gym_apex: { gymId: 'gym_apex', gymName: 'Apex Strength Studio', ownerUid: 'uid_apex', slug: 'apex' }
  };
  const getGymById = (id) => gyms[id] || null;

  const ironMembers = [
    { memberId: 'IFF-00214', gymId: 'gym_iron', fullName: 'Vikram Malhotra', phone: '+91 98765 43210', joiningDate: '2026-01-10' }
  ];
  const apexMembers = [
    { memberId: 'APX-00101', gymId: 'gym_apex', fullName: 'Rohan Nair', phone: '+91 90000 11111', joiningDate: '2026-02-01' }
  ];
  const allMembers = [...ironMembers, ...apexMembers];

  const nowMs = 1_796_100_000_000;
  const liveDynToken = createDynamicMemberQrToken({ member: ironMembers[0], gym: gyms.gym_iron, nowMs });

  // 1. Live dynamic QR passes strict camera check
  const liveOk = resolveMemberByQrToken(liveDynToken, ironMembers, allMembers, gyms.gym_iron, getGymById, {
    nowMs,
    strictDynamicOnly: true
  });
  assert.equal(liveOk.matched, true);
  assert.equal(liveOk.verificationMode, 'dynamic_qr');
  assert.equal(liveOk.member.fullName, 'Vikram Malhotra');

  // 2. Old screenshot of rotating QR (5 minutes old) is rejected with expired_qr and returns member preview
  const staleRes = resolveMemberByQrToken(liveDynToken, ironMembers, allMembers, gyms.gym_iron, getGymById, {
    nowMs: nowMs + 5 * 60_000,
    strictDynamicOnly: true
  });
  assert.equal(staleRes.matched, false);
  assert.equal(staleRes.reason, 'expired_qr');
  assert.equal(staleRes.member?.memberId, 'IFF-00214');
  assert.match(staleRes.message, /screenshot expired/i);

  // 3. Static MEM- token blocked in strict camera mode, allowed in manual/legacy mode
  const staticBlocked = resolveMemberByQrToken('MEM-IFF-00214', ironMembers, allMembers, gyms.gym_iron, getGymById, {
    nowMs,
    strictDynamicOnly: true
  });
  assert.equal(staticBlocked.matched, false);
  assert.equal(staticBlocked.reason, 'static_blocked');
  assert.equal(staticBlocked.member?.memberId, 'IFF-00214');

  const manualAllowed = resolveMemberByQrToken('MEM-IFF-00214', ironMembers, allMembers, gyms.gym_iron, getGymById, {
    nowMs,
    strictDynamicOnly: false
  });
  assert.equal(manualAllowed.matched, true);
  assert.equal(manualAllowed.verificationMode, 'static_token');

  // 4. Wrong gym pass (member belongs to Apex, desk currently set to Iron Forge)
  const wrongGym = resolveMemberByQrToken('MEM-APX-00101', ironMembers, allMembers, gyms.gym_iron, getGymById, {
    nowMs,
    strictDynamicOnly: true
  });
  assert.equal(wrongGym.matched, false);
  assert.equal(wrongGym.reason, 'wrong_gym');
  assert.equal(wrongGym.otherGymName, 'Apex Strength Studio');
  assert.match(wrongGym.message, /belongs to Apex Strength Studio, not Iron Forge Fitness/);

  // 5. Unknown / outsider / non-member pass (MEM-IFF-00220 not in directory)
  const outsider = resolveMemberByQrToken('MEM-IFF-00220', ironMembers, allMembers, gyms.gym_iron, getGymById, {
    nowMs,
    strictDynamicOnly: true
  });
  assert.equal(outsider.matched, false);
  assert.equal(outsider.reason, 'not_found');
  assert.match(outsider.message, /not a registered member of Iron Forge Fitness/);

  // 6. Empty input rejected cleanly
  const empty = resolveMemberByQrToken('   ', ironMembers, allMembers, gyms.gym_iron, getGymById);
  assert.equal(empty.matched, false);
  assert.equal(empty.reason, 'empty');
});
