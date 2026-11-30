import test from 'node:test';
import assert from 'node:assert/strict';
import { extractMemberTokenFromQr, resolveMemberByQrToken } from '../src/utils/qr.js';

test('extractMemberTokenFromQr normalizes MEM- prefix, whitespace, and URL params', () => {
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
});

test('resolveMemberByQrToken distinguishes active gym members, wrong-gym passes, and non-members', () => {
  const gyms = {
    gym_iron: { gymId: 'gym_iron', gymName: 'Iron Forge Fitness' },
    gym_apex: { gymId: 'gym_apex', gymName: 'Apex Strength Studio' }
  };
  const getGymById = (id) => gyms[id] || null;

  const ironMembers = [
    { memberId: 'IFF-00214', gymId: 'gym_iron', fullName: 'Vikram Malhotra', phone: '+91 98765 43210' }
  ];
  const apexMembers = [
    { memberId: 'APX-00101', gymId: 'gym_apex', fullName: 'Rohan Nair', phone: '+91 90000 11111' }
  ];
  const allMembers = [...ironMembers, ...apexMembers];

  // 1. Valid active gym match (QR token with MEM- prefix)
  const ok = resolveMemberByQrToken('MEM-IFF-00214', ironMembers, allMembers, gyms.gym_iron, getGymById);
  assert.equal(ok.matched, true);
  assert.equal(ok.member.fullName, 'Vikram Malhotra');

  // 2. Wrong gym pass (member belongs to Apex, desk currently set to Iron Forge)
  const wrongGym = resolveMemberByQrToken('MEM-APX-00101', ironMembers, allMembers, gyms.gym_iron, getGymById);
  assert.equal(wrongGym.matched, false);
  assert.equal(wrongGym.reason, 'wrong_gym');
  assert.equal(wrongGym.otherGymName, 'Apex Strength Studio');
  assert.match(wrongGym.message, /belongs to Apex Strength Studio, not Iron Forge Fitness/);

  // 3. Unknown / outsider / non-member pass (MEM-IFF-00220 not in directory)
  const outsider = resolveMemberByQrToken('MEM-IFF-00220', ironMembers, allMembers, gyms.gym_iron, getGymById);
  assert.equal(outsider.matched, false);
  assert.equal(outsider.reason, 'not_found');
  assert.match(outsider.message, /not a registered member of Iron Forge Fitness/);

  // 4. Empty input rejected cleanly
  const empty = resolveMemberByQrToken('   ', ironMembers, allMembers, gyms.gym_iron, getGymById);
  assert.equal(empty.matched, false);
  assert.equal(empty.reason, 'empty');
});
