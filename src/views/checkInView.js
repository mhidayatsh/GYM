import { store } from '../services/store.js';
import { auth } from '../services/auth.js';
import { hasFeature } from '../config/features.js';
import { playSuccessChime, playAlertChime, playSoftWarningChime } from '../utils/audio.js';
import { escapeHtml, getAvatarFallbackDataUrl, getContrastTextColor } from '../utils/media.js';
import { generateQrDataUrl, resolveMemberByQrToken } from '../utils/qr.js';
import {
  getAttendanceTimerState,
  normalizeSessionTrackingMode,
  formatDurationCompact
} from '../utils/sessionTimer.js';

const _warnedLeadIds = new Set();
const _warnedOverstayIds = new Set();
let _deskAttSig = '';
let _activeQrCleanup = null;
let _selectedDeskMemberId = '';
let _lastScanVerification = null; // { memberId, gymId, mode, methodLabel, atMs }
const _consumedDynamicQrSlots = new Map(); // `${gymId}:${memberId}:${slot}` -> scannedAtMs

function getStrictQrMode(gymId) {
  if (!gymId || typeof localStorage === 'undefined') return true;
  try {
    const val = localStorage.getItem(`fitpulse_strict_qr_${gymId}`);
    return val === null ? true : val !== '0';
  } catch (_) {
    return true;
  }
}

function setStrictQrMode(gymId, enabled) {
  if (!gymId || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(`fitpulse_strict_qr_${gymId}`, enabled ? '1' : '0');
  } catch (_) {}
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('hashchange', () => {
    const route = window.location?.hash?.replace(/^#\/?/, '').split('?')[0] || '';
    if (route !== 'checkin' && _activeQrCleanup) {
      try { _activeQrCleanup(); } catch (_) {}
      _activeQrCleanup = null;
    }
  });
}

function getDeskAttendanceSignature() {
  const active = store.getActiveFloorAttendance();
  const today = store.getTodayAttendance();
  const parts = new Map();
  [...active, ...today].forEach(a => {
    parts.set(a.attendanceId, `${a.attendanceId}:${a.status || ''}:${a.extendedMinutes || 0}:${a.checkOutTime || ''}`);
  });
  return Array.from(parts.values()).sort().join('|');
}

export function syncCheckInLive() {
  if (!document.getElementById('attendance-tbody')) return;
  const nextSig = getDeskAttendanceSignature();
  if (!_deskAttSig) {
    _deskAttSig = nextSig;
    return;
  }
  if (_deskAttSig === nextSig) return;
  const qrHidden = document.getElementById('modal-qr-scanner')?.classList.contains('hidden') !== false;
  const posterHidden = document.getElementById('modal-gate-qr-poster')?.classList.contains('hidden') !== false;
  const hasSearchVal = Boolean(document.getElementById('input-member-search')?.value?.trim());
  const isTyping = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName || '');
  if (qrHidden && posterHidden && !hasSearchVal && !isTyping) {
    _deskAttSig = nextSig;
    window.fitpulseRefreshView?.();
  }
}

function getTimerStyling(timer) {
  if (timer.phase === 'overstay') {
    return {
      cardCls: 'border-rose-500/40 bg-rose-950/25',
      badgeCls: 'bg-rose-500/15 text-rose-400 border border-rose-500/30',
      barCls: 'bg-rose-500',
      clockCls: 'text-rose-400'
    };
  }
  if (timer.phase === 'ending_soon') {
    return {
      cardCls: 'border-amber-500/40 bg-amber-950/20',
      badgeCls: 'bg-amber-500/20 text-amber-300 border border-amber-500/40',
      barCls: 'bg-amber-400',
      clockCls: 'text-amber-300'
    };
  }
  if (timer.phase === 'normal') {
    return {
      cardCls: 'border-emerald-500/30 bg-slate-950/80',
      badgeCls: 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30',
      barCls: 'bg-emerald-500',
      clockCls: 'text-emerald-400'
    };
  }
  return {
    cardCls: 'border-cyan-500/30 bg-slate-950/80',
    badgeCls: 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30',
    barCls: 'bg-cyan-400',
    clockCls: 'text-cyan-300'
  };
}

export function renderCheckIn() {
  const gym = store.getActiveGym();
  const members = store.getMembers();
  const todayAttendance = store.getTodayAttendance();
  const activeFloor = store.getActiveFloorAttendance();
  const primaryColor = gym.branding.primaryColor || '#10b981';
  const sessionMode = normalizeSessionTrackingMode(gym.settings?.sessionTrackingMode);
  const maxCapacity = Math.max(0, Math.round(Number(gym.settings?.gymMaxCapacity ?? 60)));
  const selfCheckInFeature = hasFeature('memberSelfCheckIn', gym);
  const selfCheckInEnabled = selfCheckInFeature && Boolean(gym.settings?.allowMemberSelfCheckIn);
  const gateBaseUrl = typeof window !== 'undefined'
    ? `${window.location.origin}${window.location.pathname}#/member-portal?gate=checkin&clubId=${encodeURIComponent(gym.gymId || '')}`
    : '';
  const gateQrUrl = gateBaseUrl ? generateQrDataUrl(gateBaseUrl, 240) : '';

  const occPct = maxCapacity > 0 ? Math.min(100, Math.round((activeFloor.length / maxCapacity) * 100)) : 0;
  const occPillCls = occPct >= 95
    ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
    : occPct >= 70
      ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
      : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20';

  const hashParts = window.location.hash.split('?');
  const requestedMemberId = hashParts[1] ? new URLSearchParams(hashParts[1]).get('member') : null;
  if (requestedMemberId) _selectedDeskMemberId = requestedMemberId;
  const firstMember =
    (requestedMemberId && members.find(m => m.memberId === requestedMemberId)) ||
    (_selectedDeskMemberId && members.find(m => m.memberId === _selectedDeskMemberId)) ||
    members[0] ||
    null;
  const expiredSample = members.find(m => m.currentSubscription?.status === 'expired') || null;
  const strictQrDefault = getStrictQrMode(gym.gymId);
  const scanStampActive = Boolean(
    firstMember &&
    _lastScanVerification &&
    _lastScanVerification.gymId === gym.gymId &&
    _lastScanVerification.memberId === firstMember.memberId &&
    (Date.now() - _lastScanVerification.atMs) < 25000
  );
  const todayMap = new Map();
  for (const a of todayAttendance) {
    if (!todayMap.has(a.memberId) || a.status === 'active') todayMap.set(a.memberId, a);
  }
  const nowMs = Date.now();

  return `
    <div class="flex flex-col w-full gap-6 pb-12 animate-fadeIn">
      <!-- Desk Terminal Context Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 rounded-2xl bg-slate-900 border border-white/5">
        <div class="flex items-center gap-3 min-w-0">
          <div class="p-2.5 sm:p-3 rounded-xl bg-emerald-500/10 text-emerald-400 shrink-0">
            <span class="material-symbols-outlined text-xl sm:text-2xl">sensors</span>
          </div>
          <div class="min-w-0">
            <h1 class="text-lg sm:text-xl font-bold text-white tracking-tight">Front-Desk Check-In Terminal</h1>
            <p class="text-xs text-slate-400 truncate">
              Terminal #01 (Operator: <strong class="text-white">${escapeHtml(store.data.currentUser?.fullName || 'Operator')}</strong>) • ${sessionMode === 'timed' ? 'Timed Batch Mode' : sessionMode === 'stopwatch' ? 'Live Stay Timer Active' : 'Entry Log Mode'}
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2 flex-wrap">
          <button type="button" id="btn-open-qr-scanner" class="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-400 border border-cyan-500/30 transition-colors">
            <span class="material-symbols-outlined text-base">qr_code_scanner</span>
            <span>Scan Member QR</span>
          </button>
          <button type="button" id="btn-open-gate-poster" class="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold ${selfCheckInEnabled ? 'bg-violet-500/15 hover:bg-violet-500/25 text-violet-300 border-violet-500/30' : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-white/10'} border transition-colors">
            <span class="material-symbols-outlined text-base">qr_code_2</span>
            <span>Gate QR Poster</span>
          </button>
          ${sessionMode !== 'off' ? `
            <span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border ${occPillCls}">
              <span class="w-1.5 h-1.5 rounded-full bg-current"></span>
              <span>On Floor: <strong id="desk-on-floor-count">${activeFloor.length}</strong>${maxCapacity > 0 ? ` / ${maxCapacity}` : ''}</span>
            </span>
          ` : `
            <span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
              <span>Live Gate Active</span>
            </span>
          `}
          <span class="text-xs text-slate-400 px-3 py-1.5 rounded-lg bg-slate-800">
            Today: <strong class="text-white">${todayAttendance.length}</strong> Visits
          </span>
        </div>
      </div>

      ${sessionMode !== 'off' ? `
      <!-- Live Floor Occupancy & Stay Timer Board -->
      <div class="bg-slate-900/90 border border-white/10 rounded-2xl p-4 sm:p-5 shadow-xl space-y-3">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-white/5">
          <div>
            <h2 class="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <span class="material-symbols-outlined text-emerald-400 text-lg">timer</span>
              <span>Currently On Gym Floor</span>
              <span class="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">${activeFloor.length} Active</span>
            </h2>
            <p class="text-[11px] text-slate-400 mt-0.5">
              ${sessionMode === 'timed'
                ? `Timed batches active (Default: ${gym.settings?.defaultSessionMinutes ?? 60}m • Warning ${gym.settings?.sessionAlertLeadMinutes ?? 10}m before end • Auto-close safety: ${gym.settings?.autoCheckoutHours ?? 4}h).`
                : `Live workout duration stopwatch active (Auto-close safety timeout: ${gym.settings?.autoCheckoutHours ?? 4}h).`}
            </p>
          </div>
          <a href="#/settings?tab=gym" class="text-[11px] font-bold text-cyan-400 hover:underline shrink-0">Configure Timer Rules →</a>
        </div>

        ${activeFloor.length === 0 ? `
          <div class="py-4 px-3 rounded-xl bg-slate-950/60 border border-white/5 text-center text-xs text-slate-500">
            Floor is clear — check in a member below to start tracking live occupancy &amp; session stay duration.
          </div>
        ` : `
          <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            ${activeFloor.map(att => {
              const timer = getAttendanceTimerState(att, gym, nowMs);
              const sty = getTimerStyling(timer);
              return `
                <div class="p-3.5 rounded-xl border ${sty.cardCls} flex flex-col justify-between gap-3 transition-colors" data-floor-card="${escapeHtml(att.attendanceId)}">
                  <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0">
                      <button type="button" class="btn-select-member text-sm font-bold text-white hover:text-emerald-400 truncate block text-left" data-id="${escapeHtml(att.memberId)}">
                        ${escapeHtml(att.memberName)}
                      </button>
                      <div class="text-[11px] font-mono text-slate-400">${escapeHtml(att.memberId)} · In @ ${escapeHtml(att.checkInTime)}</div>
                    </div>
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0 ${sty.badgeCls}" data-floor-badge="${escapeHtml(att.attendanceId)}">
                      ${escapeHtml(timer.badgeText)}
                    </span>
                  </div>

                  <div class="space-y-1.5">
                    <div class="flex items-center justify-between text-xs">
                      <span class="text-slate-400 font-semibold">${timer.totalAllowedMinutes > 0 ? (timer.phase === 'overstay' ? 'Overtime:' : 'Slot Remaining:') : 'Elapsed Stay:'}</span>
                      <span class="font-mono text-sm font-extrabold ${sty.clockCls}" data-floor-timer="${escapeHtml(att.attendanceId)}">
                        ${timer.totalAllowedMinutes > 0 ? escapeHtml(timer.remainingClock) : escapeHtml(timer.elapsedClock)}
                      </span>
                    </div>
                    ${timer.totalAllowedMinutes > 0 ? `
                      <div class="w-full h-1.5 rounded-full bg-slate-950 overflow-hidden border border-white/5">
                        <div class="h-full rounded-full transition-all ${sty.barCls}" data-floor-bar="${escapeHtml(att.attendanceId)}" style="width:${timer.progressPct}%;"></div>
                      </div>
                      <div class="flex items-center justify-between text-[10px] text-slate-500">
                        <span data-floor-elapsed-sub="${escapeHtml(att.attendanceId)}">Elapsed: ${escapeHtml(timer.elapsedCompact)}</span>
                        <span>Allowed: ${timer.totalAllowedMinutes}m${timer.extendedMinutes > 0 ? ` (+${timer.extendedMinutes}m)` : ''}</span>
                      </div>
                    ` : ''}
                  </div>

                  <div class="flex items-center gap-2 pt-2 border-t border-white/5">
                    ${timer.totalAllowedMinutes > 0 ? `
                      <button type="button" class="btn-extend-session px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 transition-colors" data-att-id="${escapeHtml(att.attendanceId)}" title="Extend slot by 30 minutes">
                        +30m
                      </button>
                    ` : ''}
                    <button type="button" class="btn-checkout-att flex-1 py-1.5 px-3 rounded-lg text-[11px] font-extrabold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 transition-colors flex items-center justify-center gap-1" data-att-id="${escapeHtml(att.attendanceId)}">
                      <span class="material-symbols-outlined text-sm">logout</span>
                      <span>Check Out</span>
                    </button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
      ` : ''}

      <!-- Giant Instant Search Station -->
      <div class="bg-slate-900/90 border border-white/10 rounded-2xl p-4 sm:p-6 shadow-xl relative">
        <div class="flex items-center justify-between gap-2 mb-2 flex-wrap">
          <label for="input-member-search" class="block text-xs uppercase tracking-wider text-slate-400 font-bold">
            Instant Member Lookup (Name, Phone, Member ID, or Scanned QR Token)
          </label>
          <span class="text-[11px] text-slate-500">
            Ask member for <strong class="text-slate-300">Member Portal → Pass QR / MEM-ID</strong>
          </span>
        </div>
        <div class="relative">
          <span class="material-symbols-outlined absolute left-3.5 sm:left-4 top-1/2 -translate-y-1/2 text-slate-400 text-xl sm:text-2xl pointer-events-none select-none">
            search
          </span>
          <input 
            type="text" 
            id="input-member-search" 
            autofocus
            placeholder="Name, phone, ID, or MEM-ID token (e.g. IFF-00214)..."
            class="w-full pl-11 sm:pl-14 pr-10 sm:pr-36 py-3.5 sm:py-4 bg-slate-950 border border-white/10 rounded-xl text-sm sm:text-lg text-white font-medium placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all shadow-inner"
          />
          <button
            type="button"
            id="btn-clear-checkin-search"
            class="hidden absolute right-3 sm:right-24 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-white bg-slate-800/80"
            title="Clear Search"
          >
            <span class="material-symbols-outlined text-base leading-none">close</span>
          </button>
          <div class="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 items-center gap-1 pointer-events-none">
            <span class="px-2 py-1 rounded bg-slate-800 text-slate-400 font-mono text-xs border border-white/5">
              Enter ↵
            </span>
          </div>
        </div>

        <!-- Live Multi-Match Search Results -->
        <div id="checkin-search-results" class="hidden mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-0.5"></div>

        <!-- Quick Member Suggestion Chips -->
        <div class="flex items-center gap-2 mt-4 flex-wrap">
          <span class="text-xs text-slate-500 font-semibold">Quick Select:</span>
          ${members.slice(0, 5).map(m => {
            const att = todayMap.get(m.memberId);
            const onFloor = att?.status === 'active';
            const doneToday = Boolean(att && !onFloor);
            return `
            <button 
              type="button" 
              class="btn-select-member px-3 py-1 rounded-lg text-xs font-medium ${onFloor ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' : doneToday ? 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30' : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-white/10'} border transition-colors inline-flex items-center gap-1.5"
              data-id="${escapeHtml(m.memberId)}"
            >
              <span>${escapeHtml(m.fullName)} (${escapeHtml(m.memberId)})</span>
              ${onFloor ? '<span class="text-[10px] font-semibold text-emerald-400">On Floor</span>' : doneToday ? '<span class="text-[10px] font-semibold text-cyan-400">Done</span>' : ''}
            </button>
          `; }).join('')}
        </div>
      </div>

      <!-- Member Verification & Access Card (Dynamic Focus) -->
      ${!firstMember ? `
        <div class="p-6 sm:p-8 rounded-2xl bg-slate-900 border border-white/10 text-center">
          <span class="material-symbols-outlined text-slate-600 text-5xl mb-2">person_add</span>
          <h3 class="text-base font-bold text-white mb-1">No Members Enrolled in ${escapeHtml(gym.gymName)} Yet</h3>
          <p class="text-xs text-slate-400 mb-4">Register your first gym member to start tracking gate check-ins.</p>
          <a href="#/members" class="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-500 text-slate-950">Go to Members Directory</a>
        </div>
      ` : `
      <div id="member-verification-card" class="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        <!-- Dynamic First Member Preview -->
        <div class="lg:col-span-7 bg-slate-900 border border-white/10 rounded-xl p-4 sm:p-6 flex flex-col justify-between relative overflow-hidden">

          <div>
            <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4 mb-5 sm:mb-6">
              <div class="flex items-start gap-3.5 sm:gap-4 min-w-0">
                <button type="button" id="btn-desk-photo-zoom" class="relative group shrink-0 rounded-2xl focus:outline-none focus:ring-2 focus:ring-emerald-500/60" title="Click to enlarge member verification photo">
                  <img 
                    id="target-member-photo"
                    src="${escapeHtml(firstMember.photoUrl || getAvatarFallbackDataUrl(firstMember.fullName, primaryColor))}" 
                    class="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl object-cover border-2 border-white/15 group-hover:border-emerald-400/70 transition-colors"
                    alt="${escapeHtml(firstMember.fullName)}"
                  />
                  <span class="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-slate-950/85 border border-white/10 text-[9px] font-semibold text-slate-200 flex items-center gap-0.5">
                    <span class="material-symbols-outlined text-[11px]">zoom_in</span>
                  </span>
                </button>
                <div class="min-w-0">
                  <div class="flex items-center gap-2 flex-wrap">
                    <h2 id="target-member-name" class="text-xl sm:text-2xl font-bold text-white tracking-tight">${escapeHtml(firstMember.fullName)}</h2>
                    <span id="target-member-badge" class="px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase tracking-wide ${firstMember.currentSubscription?.status === 'frozen' ? 'bg-sky-500/15 text-sky-300 border border-sky-500/30' : firstMember.currentSubscription?.status === 'expired' ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30' : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'}">
                      ${firstMember.currentSubscription?.status === 'frozen' ? 'FROZEN' : firstMember.currentSubscription?.status === 'expired' ? 'EXPIRED' : 'ACTIVE'}
                    </span>
                    <span id="target-photo-verify-pill" class="px-2 py-0.5 rounded-md text-[10px] font-semibold inline-flex items-center gap-1 ${firstMember.photoUrl ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/25' : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'}">
                      <span class="material-symbols-outlined text-xs">${firstMember.photoUrl ? 'verified_user' : 'no_photography'}</span>
                      <span>${firstMember.photoUrl ? 'Photo on File' : 'No Photo — Check Govt ID'}</span>
                    </span>
                  </div>
                  <div class="text-xs sm:text-sm font-mono text-slate-400 mt-1 flex flex-wrap items-center gap-x-2">
                    <span>ID: <span id="target-member-id" class="text-slate-200 font-bold whitespace-nowrap">${escapeHtml(firstMember.memberId)}</span></span>
                    <span class="text-slate-600">•</span>
                    <span>Phone: <span id="target-member-phone" class="whitespace-nowrap text-slate-300">${escapeHtml(firstMember.phone)}</span></span>
                  </div>
                  <div id="desk-verification-stamp" class="${scanStampActive ? 'mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-[11px] font-semibold text-emerald-300' : 'hidden'}">
                    <span class="material-symbols-outlined text-sm">qr_code_2</span>
                    <span id="desk-verification-stamp-text">${scanStampActive ? `${escapeHtml(_lastScanVerification.methodLabel)} — Verify face matches photo` : ''}</span>
                  </div>
                </div>
              </div>

              <div class="text-left sm:text-right pt-2 sm:pt-0 border-t sm:border-t-0 border-white/5 shrink-0">
                <span class="text-xs uppercase tracking-wider text-slate-400 font-bold">Enrolled Plan</span>
                <div id="target-member-plan" class="text-base font-bold text-white">${escapeHtml(firstMember.currentSubscription?.planName || 'No Active Plan')}</div>
                <div id="target-member-expiry" class="text-xs font-semibold text-emerald-400">${firstMember.currentSubscription ? `${firstMember.currentSubscription.daysRemaining} Days Remaining` : '—'}</div>
              </div>
            </div>

            <!-- Access Rule & Status Banner -->
            <div id="access-rule-banner" class="p-3.5 sm:p-4 rounded-xl bg-emerald-950/40 border border-emerald-500/30 flex items-center gap-3 mb-5 sm:mb-6">
              <span class="material-symbols-outlined text-emerald-400 text-2xl shrink-0">verified</span>
              <div>
                <div class="text-sm font-bold text-emerald-300">Member Ready For Check-In</div>
                <div class="text-xs text-slate-300 mt-0.5">Click below or press Enter to verify check-in at ${escapeHtml(gym.gymName)}.</div>
              </div>
            </div>
          </div>

          <!-- Giant Check-In / Check-Out Action Button -->
          <div class="flex flex-col sm:flex-row items-center gap-2.5 sm:gap-3">
            <button 
              id="btn-confirm-checkin"
              data-id="${escapeHtml(firstMember.memberId)}"
              class="w-full sm:flex-1 py-3.5 sm:py-4 px-4 sm:px-6 rounded-xl text-sm sm:text-base font-bold text-slate-950 flex items-center justify-center gap-2 shadow-sm active:scale-98 transition-all hover:brightness-110"
              style="background: ${primaryColor};"
            >
              <span class="material-symbols-outlined text-xl">bolt</span>
              <span>CONFIRM CHECK-IN</span>
            </button>
            <button
              type="button"
              id="btn-confirm-checkout"
              data-id="${escapeHtml(firstMember.memberId)}"
              data-att-id=""
              class="hidden w-full sm:w-auto px-5 py-3.5 sm:py-4 rounded-xl text-sm font-bold bg-cyan-500 hover:bg-cyan-400 text-slate-950 transition-colors items-center justify-center gap-1.5 shadow-sm"
            >
              <span class="material-symbols-outlined text-lg">logout</span>
              <span>CHECK OUT NOW</span>
            </button>
            ${auth.isTrainer() ? '' : `
              <a id="btn-checkin-billing-link" href="#/billing?member=${encodeURIComponent(firstMember.memberId)}" class="w-full sm:w-auto px-5 py-3.5 sm:py-4 rounded-xl text-sm font-bold bg-slate-800 hover:bg-slate-700 text-white border border-white/10 transition-colors text-center">
                Renew / Pay Fee
              </a>
            `}
          </div>
        </div>

        <!-- Right Side: Selected Member Gate Override & Expired Queue -->
        <div class="lg:col-span-5 bg-slate-900 border border-white/10 rounded-2xl p-4 sm:p-6 shadow-xl flex flex-col justify-between">
          <div>
            <div class="flex items-center justify-between gap-2 pb-3 border-b border-white/5 mb-4">
              <div class="flex items-center gap-2">
                <span class="material-symbols-outlined text-amber-400 text-xl">security</span>
                <h3 class="text-base font-bold text-white">Exception &amp; Override Protocol</h3>
              </div>
            </div>

            <div id="override-status-box" class="p-4 rounded-xl ${firstMember.currentSubscription?.status === 'expired' ? 'bg-rose-950/30 border border-rose-500/30' : 'bg-emerald-950/20 border border-emerald-500/20'} mb-4">
              <div class="flex items-center justify-between mb-1">
                <span id="override-target-label" class="text-xs font-bold ${firstMember.currentSubscription?.status === 'expired' ? 'text-rose-300' : 'text-emerald-300'}">
                  ${firstMember.currentSubscription?.status === 'expired' ? `SELECTED EXPIRED: ${escapeHtml(firstMember.fullName)}` : `SELECTED CLEAR: ${escapeHtml(firstMember.fullName)}`}
                </span>
                <span id="override-target-id" class="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-slate-300 font-mono">${escapeHtml(firstMember.memberId)}</span>
              </div>
              <div id="override-target-desc" class="text-xs text-slate-300">
                ${firstMember.currentSubscription?.status === 'expired'
                  ? `Pending Dues: ₹${((firstMember.totalOutstandingBalance || 0) / 100).toLocaleString('en-IN')} — Authorize 1-day override below or renew.`
                  : 'Membership is valid — standard gate check-in works without override.'}
              </div>
            </div>

            ${expiredSample ? `
              <div class="mb-4">
                <div class="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">Expired Members Queue (Click to inspect):</div>
                <div class="flex flex-wrap gap-1.5">
                  ${members.filter(m => m.currentSubscription?.status === 'expired').slice(0, 4).map(em => `
                    <button type="button" class="btn-select-member px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/20" data-id="${escapeHtml(em.memberId)}">
                      ${escapeHtml(em.fullName)}
                    </button>
                  `).join('')}
                </div>
              </div>
            ` : ''}

            <!-- Override Input -->
            <div class="mb-4">
              <label class="block text-xs text-slate-400 mb-1">Supervisor Override Reason (for expired members):</label>
              <input 
                type="text" 
                id="input-override-reason" 
                placeholder="e.g. 'Owner allowed 1-day extension for trial'"
                class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-xs text-white focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>

          <button 
            id="btn-override-checkin"
            data-id="${escapeHtml(firstMember.memberId)}"
            class="w-full py-3 px-4 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors flex items-center justify-center gap-2"
          >
            <span class="material-symbols-outlined text-base">emergency</span>
            <span>AUTHORIZE 1-DAY OVERRIDE FOR SELECTED MEMBER</span>
          </button>
        </div>
      </div>
      `}

      <!-- Today's Check-in Log Table -->
      <div class="bg-slate-900 border border-white/5 rounded-2xl p-4 sm:p-6 shadow-md">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-white/5 mb-4">
          <h3 class="text-base font-bold text-white flex items-center gap-2">
            <span class="material-symbols-outlined text-emerald-400">history</span>
            <span>Today's Real-Time Attendance Stream</span>
          </h3>
          <span class="text-xs text-slate-400 font-mono">${todayAttendance.length} records verified today</span>
        </div>

        <!-- Mobile Attendance Cards -->
        <div class="md:hidden space-y-2.5">
          ${todayAttendance.length === 0 ? `
            <div class="py-6 text-center text-xs text-slate-500">No check-ins recorded today yet.</div>
          ` : todayAttendance.map(att => {
            const isActiveFloor = att.status === 'active';
            const timer = getAttendanceTimerState(att, gym, nowMs);
            return `
            <div class="p-3.5 rounded-xl bg-slate-950/70 border ${isActiveFloor ? 'border-emerald-500/30' : 'border-white/10'} flex items-center justify-between gap-3 text-xs">
              <div class="min-w-0">
                <div class="font-bold text-white truncate">${escapeHtml(att.memberName)}</div>
                <div class="font-mono text-[11px] text-slate-400 mt-0.5">${escapeHtml(att.memberId)} · ${escapeHtml(att.method)}</div>
                <div class="text-[10px] text-slate-500 mt-0.5">
                  ${isActiveFloor ? `In @ ${escapeHtml(att.checkInTime)} · Live: <span class="text-cyan-300 font-mono font-bold" data-floor-timer="${escapeHtml(att.attendanceId)}">${escapeHtml(timer.totalAllowedMinutes > 0 ? timer.remainingClock : timer.elapsedClock)}</span>` : `Out: ${escapeHtml(att.checkOutTime || '—')}${att.durationMinutes > 0 ? ` (${formatDurationCompact(att.durationMinutes)})` : ''}`}
                </div>
              </div>
              <div class="text-right shrink-0 space-y-1">
                <div class="font-mono font-bold text-emerald-400">${escapeHtml(att.checkInTime)}</div>
                ${isActiveFloor ? `
                  <button type="button" class="btn-checkout-att px-2.5 py-1 rounded-lg text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30" data-att-id="${escapeHtml(att.attendanceId)}">
                    Check Out
                  </button>
                ` : att.overrideUsed ? `
                  <span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">OVERRIDE</span>
                ` : att.status === 'auto_closed' ? `
                  <span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-slate-300 border border-white/10">AUTO OUT</span>
                ` : `
                  <span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">COMPLETED</span>
                `}
              </div>
            </div>
          `; }).join('')}
        </div>

        <!-- Desktop Table -->
        <div class="hidden md:block overflow-x-auto">
          <table class="w-full text-left text-sm">
            <thead>
              <tr class="text-xs text-slate-400 uppercase tracking-wider border-b border-white/5">
                <th class="py-3 px-3">Check-In</th>
                <th class="py-3 px-3">Athlete</th>
                <th class="py-3 px-3">Out / Stay</th>
                <th class="py-3 px-3">Method</th>
                <th class="py-3 px-3">Operator</th>
                <th class="py-3 px-3">Status / Action</th>
              </tr>
            </thead>
            <tbody id="attendance-tbody" class="divide-y divide-white/5">
              ${todayAttendance.map(att => {
                const isActiveFloor = att.status === 'active';
                const timer = getAttendanceTimerState(att, gym, nowMs);
                return `
                <tr class="hover:bg-slate-800/40 transition-colors">
                  <td class="py-3 px-3 text-emerald-400 font-mono font-bold">${escapeHtml(att.checkInTime)}</td>
                  <td class="py-3 px-3">
                    <div class="font-semibold text-white">${escapeHtml(att.memberName)}</div>
                    <div class="font-mono text-[11px] text-slate-500">${escapeHtml(att.memberId)}</div>
                  </td>
                  <td class="py-3 px-3 font-mono text-xs text-slate-300">
                    ${isActiveFloor
                      ? `<span class="text-cyan-300 font-bold" data-floor-timer="${escapeHtml(att.attendanceId)}">${escapeHtml(timer.totalAllowedMinutes > 0 ? timer.remainingClock : timer.elapsedClock)}</span>`
                      : `${escapeHtml(att.checkOutTime || '—')}${att.durationMinutes > 0 ? ` <span class="text-slate-500">(${formatDurationCompact(att.durationMinutes)})</span>` : ''}`}
                  </td>
                  <td class="py-3 px-3 text-xs text-slate-300">${escapeHtml(att.method)}</td>
                  <td class="py-3 px-3 text-xs text-slate-400">${escapeHtml(att.recordedBy)}</td>
                  <td class="py-3 px-3">
                    ${isActiveFloor ? `
                      <button type="button" class="btn-checkout-att px-3 py-1 rounded-lg text-xs font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 transition-colors" data-att-id="${escapeHtml(att.attendanceId)}">
                        Check Out
                      </button>
                    ` : att.overrideUsed ? `
                      <span class="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                        OVERRIDE
                      </span>
                    ` : att.status === 'auto_closed' ? `
                      <span class="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-800 text-slate-300 border border-white/10">
                        AUTO CLOSED
                      </span>
                    ` : `
                      <span class="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                        COMPLETED
                      </span>
                    `}
                  </td>
                </tr>
              `; }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- Printable Desk Gate Self-Scan QR Poster Modal -->
    <div id="modal-gate-qr-poster" class="hidden fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm">
      <div class="bg-slate-900 border border-violet-500/30 rounded-2xl w-full max-w-md p-4 sm:p-6 shadow-2xl animate-scaleUp space-y-4 max-h-[92vh] overflow-y-auto">
        <div class="flex items-center justify-between pb-3 border-b border-white/5 no-print">
          <div class="flex items-center gap-2">
            <span class="material-symbols-outlined text-violet-400">qr_code_2</span>
            <h3 class="text-base font-bold text-white">Reception Self Check-In QR Poster</h3>
          </div>
          <button type="button" id="btn-close-gate-poster" class="text-slate-400 hover:text-white p-1">
            <span class="material-symbols-outlined">close</span>
          </button>
        </div>

        ${selfCheckInEnabled ? `
          <div class="printable-area bg-white text-slate-950 rounded-2xl p-6 text-center space-y-4 border border-slate-200 shadow-lg">
            <div class="space-y-1">
              <div class="text-xs font-black uppercase tracking-widest text-emerald-700">${escapeHtml(gym.gymName)}</div>
              <h4 class="text-xl font-black text-slate-950">Scan For Gate Check-In</h4>
              <p class="text-xs text-slate-600">Scan with your phone camera or open Member Portal to start your live workout session timer.</p>
            </div>
            <div class="inline-block p-3 rounded-2xl bg-slate-50 border border-slate-200">
              <img src="${gateQrUrl}" alt="Gym Gate Self Check-In QR" class="w-52 h-52 object-contain mx-auto" />
            </div>
            <div class="text-[11px] font-mono font-bold text-slate-700 bg-slate-100 rounded-xl px-3 py-2 break-all">
              ${escapeHtml(gateBaseUrl)}
            </div>
            <div class="text-[10px] text-slate-500">
              Active membership required • Tap <strong>Finish Workout</strong> when leaving
            </div>
          </div>
          <div class="flex items-center gap-2 no-print">
            <button type="button" id="btn-copy-gate-url" data-url="${escapeHtml(gateBaseUrl)}" class="flex-1 py-2.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-white/10">
              Copy Check-In Link
            </button>
            <button type="button" data-action="print" class="flex-1 py-2.5 rounded-xl text-xs font-extrabold bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center justify-center gap-1.5">
              <span class="material-symbols-outlined text-base">print</span>
              <span>Print QR Poster</span>
            </button>
          </div>
        ` : `
          <div class="p-4 rounded-xl bg-slate-950/70 border border-white/10 text-xs text-slate-300 space-y-3">
            <div class="font-bold text-white flex items-center gap-2">
              <span class="material-symbols-outlined text-amber-400">lock_open</span>
              <span>${selfCheckInFeature ? 'Self Check-In QR Is Currently Turned Off' : 'Requires Professional Plan'}</span>
            </div>
            <p class="text-slate-400 leading-relaxed">
              ${selfCheckInFeature
                ? 'Enable "Gate QR Self Check-In & Portal Entry" in Gym Settings so members can scan this printed QR at reception.'
                : 'Upgrade to the Professional or White-Label Pro tier to let members scan at the door via Self Check-In QR.'}
            </p>
            <a href="#/settings?tab=gym" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-500 text-slate-950">
              Open Facility Timer Settings →
            </a>
          </div>
        `}
      </div>
    </div>

    <!-- Live QR Scanner Modal -->
    <div id="modal-qr-scanner" class="hidden fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm">
      <div class="bg-slate-900 border border-cyan-500/30 rounded-2xl w-full max-w-md p-4 sm:p-6 shadow-2xl animate-scaleUp space-y-4 max-h-[90vh] overflow-y-auto">
        <div class="flex items-center justify-between pb-3 border-b border-white/5">
          <div class="flex items-center gap-2">
            <span class="material-symbols-outlined text-cyan-400">qr_code_scanner</span>
            <h3 class="text-base font-bold text-white">Scan Member Portal QR Pass</h3>
          </div>
          <button type="button" id="btn-close-qr-scanner" class="text-slate-400 hover:text-white p-1">
            <span class="material-symbols-outlined">close</span>
          </button>
        </div>
        <div class="relative rounded-2xl overflow-hidden bg-slate-950 border border-white/10 aspect-video flex items-center justify-center">
          <video id="qr-scanner-video" class="w-full h-full object-cover" autoplay muted playsinline></video>
          <div id="qr-scanner-status" class="absolute inset-x-0 bottom-0 p-2.5 bg-slate-950/85 text-center text-[11px] text-slate-300 border-t border-white/10">
            Initializing camera...
          </div>
        </div>
        <label class="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-slate-950 border border-white/10 cursor-pointer text-[11px]">
          <div class="min-w-0">
            <div class="font-semibold text-white flex items-center gap-1.5">
              <span class="material-symbols-outlined text-sm text-emerald-400">shield</span>
              <span>Anti-Screenshot Guard (Live 60s QR Only)</span>
            </div>
            <div class="text-[10px] text-slate-400 mt-0.5">Blocks WhatsApp screenshots &amp; static QR images on camera</div>
          </div>
          <input type="checkbox" id="toggle-strict-qr-mode" ${strictQrDefault ? 'checked' : ''} class="rounded bg-slate-900 border-white/20 text-emerald-500 h-4 w-4 shrink-0" />
        </label>
        <form id="form-qr-manual-token" class="flex items-center gap-2 text-xs">
          <input type="text" id="input-qr-manual-token" placeholder="Manual Backup ID (e.g. IFF-00214 or phone)" class="flex-1 min-w-0 px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white font-mono" />
          <button type="submit" class="px-4 py-2.5 rounded-xl font-bold brand-accent-btn shrink-0">Verify &amp; Enter</button>
        </form>
      </div>
    </div>

    <!-- Desk Member Photo Lightbox Modal (Visual Anti-Proxy Check) -->
    <div id="modal-desk-photo-zoom" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm">
      <div class="bg-slate-900 border border-white/10 rounded-2xl w-full max-w-xs p-5 shadow-2xl animate-scaleUp text-center space-y-3">
        <div class="flex items-center justify-between pb-2 border-b border-white/5">
          <span class="text-xs font-bold uppercase tracking-wider text-slate-400">Desk Visual Verification</span>
          <button type="button" id="btn-close-desk-photo-zoom" class="text-slate-400 hover:text-white p-1">
            <span class="material-symbols-outlined text-lg">close</span>
          </button>
        </div>
        <img id="zoom-member-photo-img" src="${firstMember ? escapeHtml(firstMember.photoUrl || getAvatarFallbackDataUrl(firstMember.fullName, primaryColor)) : ''}" alt="" class="w-56 h-56 mx-auto rounded-2xl object-cover border-2 border-white/15 bg-slate-950" />
        <div>
          <div id="zoom-member-photo-name" class="text-base font-bold text-white">${firstMember ? escapeHtml(firstMember.fullName) : ''}</div>
          <div id="zoom-member-photo-meta" class="text-xs font-mono text-slate-400 mt-0.5">${firstMember ? `${escapeHtml(firstMember.memberId)} • ${escapeHtml(firstMember.currentSubscription?.planName || 'No Active Plan')}` : ''}</div>
          <p class="text-[11px] text-emerald-400 mt-1.5">Confirm athlete face matches profile before entry.</p>
        </div>
      </div>
    </div>
  `;
}

export function initCheckInEvents() {
  if (_activeQrCleanup) {
    try { _activeQrCleanup(); } catch (_) {}
    _activeQrCleanup = null;
  }
  _deskAttSig = getDeskAttendanceSignature();
  const inputSearch = document.getElementById('input-member-search');
  const resultsBox = document.getElementById('checkin-search-results');
  const btnClearSearch = document.getElementById('btn-clear-checkin-search');
  const btnConfirm = document.getElementById('btn-confirm-checkin');
  const btnOverride = document.getElementById('btn-override-checkin');

  const renderSearchResults = (rawValue) => {
    const raw = String(rawValue || '').trim().toLowerCase();
    if (btnClearSearch) btnClearSearch.classList.toggle('hidden', !raw);
    if (!resultsBox) return;

    if (!raw) {
      resultsBox.classList.add('hidden');
      resultsBox.innerHTML = '';
      return;
    }

    const q = raw.replace(/^mem-/, '').trim();
    if (!q) {
      resultsBox.classList.add('hidden');
      resultsBox.innerHTML = '';
      return;
    }

    const gym = store.getActiveGym();
    const accent = gym?.branding?.primaryColor || '#10b981';
    const allowMulti = Boolean(gym?.settings?.allowMultipleDailyCheckIns);
    const todayAttMap = new Map();
    for (const a of store.getTodayAttendance()) {
      if (!todayAttMap.has(a.memberId) || a.status === 'active') todayAttMap.set(a.memberId, a);
    }

    const matches = store.getMembers().filter(m =>
      (m.fullName || '').toLowerCase().includes(q) ||
      (m.phone || '').includes(q) ||
      (m.memberId || '').toLowerCase().includes(q)
    );

    resultsBox.classList.remove('hidden');
    if (matches.length === 0) {
      resultsBox.innerHTML = `
        <div class="sm:col-span-2 p-3 rounded-xl bg-slate-950/80 border border-white/10 text-xs text-slate-400 flex items-center justify-between gap-2">
          <span>No member matches "<strong>${escapeHtml(rawValue)}</strong>"</span>
          <a href="#/members" class="text-emerald-400 font-bold hover:underline shrink-0">+ Register Member</a>
        </div>
      `;
      return;
    }

    const exactMatch = matches.find(m => m.memberId.toLowerCase() === q) || (matches.length === 1 ? matches[0] : null);
    if (exactMatch) selectMember(exactMatch);

    resultsBox.innerHTML = matches.slice(0, 8).map(m => {
      const att = todayAttMap.get(m.memberId);
      const isOnFloor = att?.status === 'active';
      const st = m.status === 'inactive' ? 'inactive' : (m.currentSubscription?.status || 'none');
      const canFastCheckIn = m.status !== 'inactive' && m.currentSubscription && st !== 'expired' && st !== 'frozen' && st !== 'cancelled' && !isOnFloor && (!att || allowMulti);
      const pillHtml = isOnFloor
        ? `<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">ON FLOOR • ${escapeHtml(att.checkInTime)}</span>`
        : att
          ? `<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">DONE @ ${escapeHtml(att.checkInTime)}</span>`
          : st === 'expired'
            ? `<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30">EXPIRED</span>`
            : st === 'frozen'
              ? `<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30">FROZEN</span>`
              : st === 'cancelled' || st === 'inactive' || st === 'none'
                ? `<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-slate-400 border border-white/10">${st.toUpperCase()}</span>`
                : `<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">ACTIVE</span>`;

      return `
        <div class="p-2.5 rounded-xl bg-slate-950/90 border border-white/10 hover:border-emerald-500/40 flex items-center justify-between gap-2 transition-colors">
          <button type="button" class="btn-pick-search-member flex items-center gap-2.5 min-w-0 flex-1 text-left" data-id="${escapeHtml(m.memberId)}">
            <img src="${escapeHtml(m.photoUrl || getAvatarFallbackDataUrl(m.fullName, accent))}" class="w-9 h-9 rounded-xl object-cover border border-white/10 shrink-0" alt="" />
            <div class="min-w-0">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="text-xs font-bold text-white truncate">${escapeHtml(m.fullName)}</span>
                ${pillHtml}
              </div>
              <div class="text-[11px] font-mono text-slate-400 truncate">${escapeHtml(m.memberId)} • ${escapeHtml(m.phone)}</div>
            </div>
          </button>
          ${isOnFloor ? `
            <button type="button" class="btn-fast-search-checkout px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold bg-cyan-500 hover:bg-cyan-400 text-slate-950 shrink-0" data-att-id="${escapeHtml(att.attendanceId)}">
              Check Out
            </button>
          ` : canFastCheckIn ? `
            <button type="button" class="btn-fast-search-checkin px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold text-slate-950 shrink-0 hover:brightness-110" style="background:${accent};" data-id="${escapeHtml(m.memberId)}">
              Check In
            </button>
          ` : `
            <button type="button" class="btn-pick-search-member px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 shrink-0" data-id="${escapeHtml(m.memberId)}">
              Select
            </button>
          `}
        </div>
      `;
    }).join('');

    resultsBox.querySelectorAll('.btn-pick-search-member').forEach(btn => {
      btn.addEventListener('click', () => {
        const found = store.getMembers().find(x => x.memberId === btn.getAttribute('data-id'));
        if (found) selectMember(found);
      });
    });

    resultsBox.querySelectorAll('.btn-fast-search-checkin').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        const found = store.getMembers().find(x => x.memberId === id);
        if (found) {
          selectMember(found);
          triggerCheckIn(found.memberId);
        }
      });
    });

    resultsBox.querySelectorAll('.btn-fast-search-checkout').forEach(btn => {
      btn.addEventListener('click', () => {
        const attId = btn.getAttribute('data-att-id');
        if (attId) triggerCheckOut(attId);
      });
    });
  };

  if (btnClearSearch) {
    btnClearSearch.addEventListener('click', () => {
      if (inputSearch) {
        inputSearch.value = '';
        inputSearch.focus();
      }
      renderSearchResults('');
    });
  }

  // Search by name, phone, or ID (including scanned MEM-... token prefix)
  if (inputSearch) {
    inputSearch.addEventListener('input', (e) => {
      renderSearchResults(e.target.value);
    });

    inputSearch.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        inputSearch.value = '';
        renderSearchResults('');
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        const id = btnConfirm?.getAttribute('data-id');
        if (!id) return;
        if (btnConfirm?.disabled) {
          showToast('Member cannot use standard check-in — see status banner or use 1-day Override / Renew.', 'warning');
          return;
        }
        triggerCheckIn(id);
      }
    });
  }

  // Camera QR Pass Scanner Modal
  const qrModal = document.getElementById('modal-qr-scanner');
  const qrVideo = document.getElementById('qr-scanner-video');
  const qrStatus = document.getElementById('qr-scanner-status');
  const qrDefaultStatusCls = 'absolute inset-x-0 bottom-0 p-2.5 text-center text-[11px] border-t border-white/10';
  const qrErrorStatusCls = 'absolute inset-x-0 bottom-0 p-2.5 text-center text-[11px] font-semibold border-t border-rose-500/40';
  let _qrStream = null;
  let _qrRaf = null;
  let _qrDelayTimer = null;
  let _lastRejectedKey = '';
  let _lastRejectedAt = 0;
  let _emptyFramesSinceMiss = 0;
  const QR_REJECT_COOLDOWN_MS = 4000;

  const setQrBanner = (text, isError = false) => {
    if (!qrStatus) return;
    qrStatus.textContent = text;
    qrStatus.className = isError ? qrErrorStatusCls : qrDefaultStatusCls;
    qrStatus.style.backgroundColor = isError ? 'rgba(127, 29, 29, 0.94)' : 'rgba(9, 9, 11, 0.88)';
    qrStatus.style.color = isError ? '#fecdd3' : '#e2e8f0';
  };

  const stopQrScanner = () => {
    if (_qrRaf) { cancelAnimationFrame(_qrRaf); _qrRaf = null; }
    if (_qrDelayTimer) { clearTimeout(_qrDelayTimer); _qrDelayTimer = null; }
    if (_qrStream) {
      _qrStream.getTracks().forEach(t => t.stop());
      _qrStream = null;
    }
    if (qrVideo) qrVideo.srcObject = null;
    _lastRejectedKey = '';
    _lastRejectedAt = 0;
    _emptyFramesSinceMiss = 0;
    qrModal?.classList.add('hidden');
  };
  _activeQrCleanup = stopQrScanner;

  document.getElementById('btn-close-qr-scanner')?.addEventListener('click', stopQrScanner);
  qrModal?.addEventListener('click', (e) => { if (e.target === qrModal) stopQrScanner(); });

  const strictToggleEl = document.getElementById('toggle-strict-qr-mode');
  strictToggleEl?.addEventListener('change', (e) => {
    const g = store.getActiveGym();
    setStrictQrMode(g?.gymId, Boolean(e.target.checked));
    _lastRejectedKey = '';
    _lastRejectedAt = 0;
    setQrBanner(
      e.target.checked
        ? 'Anti-Screenshot Guard ON — scan member\'s live 60s Pass QR.'
        : 'Legacy QR Mode — accepts printed cards & live rotating passes.',
      false
    );
  });

  // Photo Zoom Lightbox for Visual Face Check
  const zoomModal = document.getElementById('modal-desk-photo-zoom');
  const closeZoomModal = () => zoomModal?.classList.add('hidden');
  document.getElementById('btn-desk-photo-zoom')?.addEventListener('click', () => zoomModal?.classList.remove('hidden'));
  document.getElementById('btn-close-desk-photo-zoom')?.addEventListener('click', closeZoomModal);
  zoomModal?.addEventListener('click', (e) => { if (e.target === zoomModal) closeZoomModal(); });

  const processQrToken = (rawToken, { fromCamera = false } = {}) => {
    const activeGym = store.getActiveGym();
    const strictDynamicOnly = fromCamera ? getStrictQrMode(activeGym?.gymId) : false;
    const res = resolveMemberByQrToken(
      rawToken,
      store.getMembers(),
      store.data.members || [],
      activeGym,
      (id) => store.getGymById(id),
      { strictDynamicOnly }
    );
    if (!res.matched) {
      const now = Date.now();
      const rejectKey = `${res.reason || 'err'}:${res.lookupKey || res.displayToken || 'unknown'}`;
      const inCooldown = fromCamera && _lastRejectedKey === rejectKey && (now - _lastRejectedAt) < QR_REJECT_COOLDOWN_MS;
      if (res.member && (res.reason === 'expired_qr' || res.reason === 'static_blocked' || res.reason === 'invalid_signature')) {
        selectMember(res.member);
      }
      setQrBanner(res.message, true);
      if (!inCooldown) {
        _lastRejectedKey = rejectKey;
        _lastRejectedAt = now;
        playAlertChime();
        showToast(res.message, 'error', 4000);
      }
      return false;
    }

    const found = res.member;
    if (res.verificationMode === 'dynamic_qr' && res.slot != null) {
      const now = Date.now();
      for (const [k, ts] of _consumedDynamicQrSlots.entries()) {
        if ((now - ts) > 300000) _consumedDynamicQrSlots.delete(k);
      }
      const slotKey = `${activeGym?.gymId || ''}:${found.memberId}:${res.slot}`;
      if (_consumedDynamicQrSlots.has(slotKey)) {
        const msg = `This 60-second rotating QR code for ${found.fullName} was already scanned. Wait for the next code or verify at desk.`;
        setQrBanner(msg, true);
        playAlertChime();
        showToast(msg, 'error', 4000);
        return false;
      }
      _consumedDynamicQrSlots.set(slotKey, now);
    }
    const verifiedMethod = res.verificationMode === 'dynamic_qr'
      ? 'Live Rotating QR Pass'
      : 'Desk Token Entry';
    _lastScanVerification = {
      memberId: found.memberId,
      gymId: activeGym?.gymId || '',
      mode: res.verificationMode,
      methodLabel: res.verificationMode === 'dynamic_qr' ? 'Verified via Live 60s QR' : 'Verified via Desk Backup Token',
      atMs: Date.now()
    };
    stopQrScanner();
    selectMember(found);
    const activeOnFloor = store.getActiveFloorAttendance().find(a => a.memberId === found.memberId);
    if (activeOnFloor) {
      triggerCheckOut(activeOnFloor.attendanceId);
    } else {
      triggerCheckIn(found.memberId, '', verifiedMethod);
    }
    return true;
  };

  document.getElementById('form-qr-manual-token')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = document.getElementById('input-qr-manual-token')?.value;
    if (val) processQrToken(val, { fromCamera: false });
  });

  document.getElementById('btn-open-qr-scanner')?.addEventListener('click', async () => {
    _lastRejectedKey = '';
    _lastRejectedAt = 0;
    _emptyFramesSinceMiss = 0;
    setQrBanner('Initializing camera...', false);
    qrModal?.classList.remove('hidden');
    const manualInput = document.getElementById('input-qr-manual-token');
    if (!navigator.mediaDevices?.getUserMedia) {
      setQrBanner('Camera unavailable — enter/paste MEM-ID token below.', false);
      manualInput?.focus();
      return;
    }
    try {
      _qrStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      if (qrVideo) {
        qrVideo.srcObject = _qrStream;
        await qrVideo.play();
      }
      if (!('BarcodeDetector' in window)) {
        setQrBanner('Camera preview active (auto-QR requires Chrome/Android — type MEM-ID below).', false);
        manualInput?.focus();
        return;
      }
      setQrBanner('Point Member Portal QR code at camera...', false);
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      const tick = async () => {
        if (!_qrStream || !qrVideo || qrModal?.classList.contains('hidden')) return;
        if (qrVideo.readyState < 2) {
          _qrRaf = requestAnimationFrame(tick);
          return;
        }
        let sawRejectedFrame = false;
        try {
          const codes = await detector.detect(qrVideo);
          if (codes && codes.length > 0 && codes[0].rawValue) {
            _emptyFramesSinceMiss = 0;
            if (processQrToken(codes[0].rawValue, { fromCamera: true })) return;
            sawRejectedFrame = true;
          } else if (_lastRejectedKey) {
            _emptyFramesSinceMiss += 1;
            if (_emptyFramesSinceMiss > 35) {
              _lastRejectedKey = '';
              _lastRejectedAt = 0;
              _emptyFramesSinceMiss = 0;
              setQrBanner('Point Member Portal QR code at camera...', false);
            }
          }
        } catch (_) {}
        if (!_qrStream || qrModal?.classList.contains('hidden')) return;
        if (sawRejectedFrame) {
          // Pause briefly after an unmatched scan so we never spin or flood UI alerts
          _qrDelayTimer = setTimeout(() => {
            _qrRaf = requestAnimationFrame(tick);
          }, 450);
        } else {
          _qrRaf = requestAnimationFrame(tick);
        }
      };
      _qrRaf = requestAnimationFrame(tick);
    } catch (err) {
      setQrBanner(`Camera permission blocked (${err.message}). Type MEM-ID below.`, false);
    }
  });

  // Quick select chips
  document.querySelectorAll('.btn-select-member').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-id');
      const found = store.getMembers().find(m => m.memberId === id);
      if (found) selectMember(found);
    });
  });

  // Confirm Check In
  if (btnConfirm) {
    btnConfirm.addEventListener('click', () => {
      const id = btnConfirm.getAttribute('data-id');
      triggerCheckIn(id);
    });
  }

  // Gate Self-Scan QR Poster Modal
  const posterModal = document.getElementById('modal-gate-qr-poster');
  document.getElementById('btn-open-gate-poster')?.addEventListener('click', () => posterModal?.classList.remove('hidden'));
  document.getElementById('btn-close-gate-poster')?.addEventListener('click', () => posterModal?.classList.add('hidden'));
  posterModal?.addEventListener('click', (e) => { if (e.target === posterModal) posterModal.classList.add('hidden'); });
  document.getElementById('btn-copy-gate-url')?.addEventListener('click', async (e) => {
    const url = e.currentTarget.getAttribute('data-url') || '';
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      showToast('Gate QR link copied to clipboard!', 'success');
    } catch (_) {
      showToast(url, 'info', 4000);
    }
  });

  // Floor Check-Out & Session Extension Buttons
  document.querySelectorAll('.btn-checkout-att').forEach(btn => {
    btn.addEventListener('click', () => {
      const attId = btn.getAttribute('data-att-id');
      if (attId) triggerCheckOut(attId);
    });
  });

  document.querySelectorAll('.btn-extend-session').forEach(btn => {
    btn.addEventListener('click', async () => {
      const attId = btn.getAttribute('data-att-id');
      if (!attId) return;
      btn.disabled = true;
      try {
        const updated = await store.extendAttendanceSession(attId, 30);
        playSuccessChime();
        showToast(`⏱ Extended ${updated.memberName}'s workout slot by +30 mins.`, 'info');
        window.fitpulseRefreshView?.();
      } catch (err) {
        showToast(err.message || 'Could not extend session.', 'error');
        btn.disabled = false;
      }
    });
  });

  const btnCheckoutSelected = document.getElementById('btn-confirm-checkout');
  if (btnCheckoutSelected) {
    btnCheckoutSelected.addEventListener('click', () => {
      const attId = btnCheckoutSelected.getAttribute('data-att-id') || btnCheckoutSelected.getAttribute('data-id');
      if (attId) triggerCheckOut(attId);
    });
  }

  // Override Check In
  if (btnOverride) {
    btnOverride.addEventListener('click', () => {
      const id = btnOverride.getAttribute('data-id');
      const reason = document.getElementById('input-override-reason')?.value || 'Supervisor 1-day grace override';
      triggerCheckIn(id, reason);
    });
  }

  // Live 1s Floor Timer Updater + Gentle Desk Alert + Cleanup on Route Leave
  const tickFloorTimers = () => {
    const gym = store.getActiveGym();
    const activeFloor = store.getActiveFloorAttendance();
    if (!activeFloor.length) return;
    const nowMs = Date.now();
    for (const att of activeFloor) {
      const timer = getAttendanceTimerState(att, gym, nowMs);
      const sty = getTimerStyling(timer);
      document.querySelectorAll(`[data-floor-timer="${att.attendanceId}"]`).forEach(el => {
        el.textContent = timer.totalAllowedMinutes > 0 ? timer.remainingClock : timer.elapsedClock;
        if (el.closest('[data-floor-card]')) {
          el.className = `font-mono text-sm font-extrabold ${sty.clockCls}`;
        }
      });
      document.querySelectorAll(`[data-floor-badge="${att.attendanceId}"]`).forEach(el => {
        el.textContent = timer.badgeText;
        el.className = `px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0 ${sty.badgeCls}`;
      });
      document.querySelectorAll(`[data-floor-elapsed-sub="${att.attendanceId}"]`).forEach(el => {
        el.textContent = `Elapsed: ${timer.elapsedCompact}`;
      });
      document.querySelectorAll(`[data-floor-bar="${att.attendanceId}"]`).forEach(el => {
        el.style.width = `${timer.progressPct}%`;
        el.className = `h-full rounded-full transition-all ${sty.barCls}`;
      });

      const key = `${att.attendanceId}:${timer.totalAllowedMinutes}`;
      if (timer.phase === 'ending_soon' && !_warnedLeadIds.has(key)) {
        _warnedLeadIds.add(key);
        playSoftWarningChime();
        showToast(`${att.memberName}: ${timer.remainingMinutes}m left in gym slot`, 'warning', 4500);
      } else if (timer.phase === 'overstay' && !_warnedOverstayIds.has(key)) {
        _warnedOverstayIds.add(key);
        playSoftWarningChime();
        showToast(`${att.memberName}'s ${timer.totalAllowedMinutes}m workout slot finished (+${timer.overstayMinutes}m)`, 'warning', 5000);
      }
    }
  };

  tickFloorTimers();
  const floorInterval = window.setInterval(tickFloorTimers, 1000);
  store.reconcileStaleAttendanceSessions().then(closedCount => {
    if (closedCount > 0) {
      showToast(`Auto-closed ${closedCount} expired open floor session(s) from earlier.`, 'info', 3500);
      window.fitpulseRefreshView?.();
    }
  });
  window.setFitpulseViewCleanup?.(() => {
    window.clearInterval(floorInterval);
    stopQrScanner();
  });

  // Synchronize initial member status styling accurately (honoring ?member=... deep-link)
  const initialMembers = store.getMembers();
  if (initialMembers.length) {
    const hashParts = window.location.hash.split('?');
    const requestedId = hashParts[1] ? new URLSearchParams(hashParts[1]).get('member') : null;
    const initialMember = (requestedId && initialMembers.find(m => m.memberId === requestedId)) || initialMembers[0];
    selectMember(initialMember);
  }
}

function setConfirmBtnState(btnConfirm, accent, { disabled, label, icon = 'bolt', variant = 'ready' }) {
  if (!btnConfirm) return;
  btnConfirm.disabled = Boolean(disabled);
  if (variant === 'ready') {
    btnConfirm.className = 'w-full sm:flex-1 py-3.5 sm:py-4 px-4 sm:px-6 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 active:scale-98 transition-all hover:brightness-105';
    btnConfirm.style.background = accent;
    btnConfirm.style.color = getContrastTextColor(accent);
  } else if (variant === 'checked_in') {
    btnConfirm.className = 'w-full sm:flex-1 py-3.5 sm:py-4 px-4 sm:px-6 rounded-xl text-sm font-semibold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 flex items-center justify-center gap-2 cursor-not-allowed';
    btnConfirm.style.background = '';
    btnConfirm.style.color = '';
  } else {
    btnConfirm.className = 'w-full sm:flex-1 py-3.5 sm:py-4 px-4 sm:px-6 rounded-xl text-sm font-semibold bg-slate-800 text-slate-400 border border-white/10 flex items-center justify-center gap-2 cursor-not-allowed';
    btnConfirm.style.background = '';
    btnConfirm.style.color = '';
  }
  btnConfirm.innerHTML = `<span class="material-symbols-outlined text-lg">${icon}</span><span>${escapeHtml(label)}</span>`;
}

function selectMember(member) {
  _selectedDeskMemberId = member?.memberId || '';
  const gym = store.getActiveGym();
  const accent = gym.branding?.primaryColor || '#10b981';
  const allowMulti = Boolean(gym.settings?.allowMultipleDailyCheckIns);
  const todayAtts = store.getTodayAttendance();
  const activeOpenSession = store.getActiveFloorAttendance().find(a => a.memberId === member.memberId) || null;
  const alreadyToday = activeOpenSession || todayAtts.find(a => a.memberId === member.memberId) || null;
  const photo = document.getElementById('target-member-photo');
  const name = document.getElementById('target-member-name');
  const idEl = document.getElementById('target-member-id');
  const phone = document.getElementById('target-member-phone');
  const plan = document.getElementById('target-member-plan');
  const expiry = document.getElementById('target-member-expiry');
  const badge = document.getElementById('target-member-badge');
  const btnConfirm = document.getElementById('btn-confirm-checkin');
  const btnCheckout = document.getElementById('btn-confirm-checkout');
  const btnOverride = document.getElementById('btn-override-checkin');
  const banner = document.getElementById('access-rule-banner');

  if (btnCheckout) {
    btnCheckout.classList.toggle('hidden', !activeOpenSession);
    btnCheckout.classList.toggle('flex', Boolean(activeOpenSession));
    btnCheckout.setAttribute('data-id', member.memberId);
    btnCheckout.setAttribute('data-att-id', activeOpenSession ? activeOpenSession.attendanceId : '');
  }

  const photoSrc = member.photoUrl || getAvatarFallbackDataUrl(member.fullName, accent);
  if (photo) photo.src = photoSrc;
  const photoVerifyPill = document.getElementById('target-photo-verify-pill');
  if (photoVerifyPill) {
    photoVerifyPill.className = member.photoUrl
      ? 'px-2 py-0.5 rounded-md text-[10px] font-semibold inline-flex items-center gap-1 bg-emerald-500/10 text-emerald-400 border border-emerald-500/25'
      : 'px-2 py-0.5 rounded-md text-[10px] font-semibold inline-flex items-center gap-1 bg-amber-500/15 text-amber-300 border border-amber-500/30';
    photoVerifyPill.innerHTML = `<span class="material-symbols-outlined text-xs">${member.photoUrl ? 'verified_user' : 'no_photography'}</span><span>${member.photoUrl ? 'Photo on File' : 'No Photo — Check Govt ID'}</span>`;
  }
  const zoomImg = document.getElementById('zoom-member-photo-img');
  const zoomName = document.getElementById('zoom-member-photo-name');
  const zoomMeta = document.getElementById('zoom-member-photo-meta');
  if (zoomImg) zoomImg.src = photoSrc;
  if (zoomName) zoomName.textContent = member.fullName;
  if (zoomMeta) zoomMeta.textContent = `${member.memberId} • ${member.currentSubscription?.planName || 'No Active Plan'}`;
  const scanStamp = document.getElementById('desk-verification-stamp');
  const scanStampText = document.getElementById('desk-verification-stamp-text');
  const hasFreshScanStamp = Boolean(
    _lastScanVerification &&
    _lastScanVerification.gymId === gym.gymId &&
    _lastScanVerification.memberId === member.memberId &&
    (Date.now() - _lastScanVerification.atMs) < 25000
  );
  if (scanStamp) {
    scanStamp.className = hasFreshScanStamp
      ? 'mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-[11px] font-semibold text-emerald-300'
      : 'hidden';
  }
  if (scanStampText) {
    scanStampText.textContent = hasFreshScanStamp
      ? `${_lastScanVerification.methodLabel} — Verify face matches photo`
      : '';
  }
  if (name) name.textContent = member.fullName;
  if (idEl) idEl.textContent = member.memberId;
  if (phone) phone.textContent = member.phone;
  if (btnConfirm) btnConfirm.setAttribute('data-id', member.memberId);
  if (btnOverride) btnOverride.setAttribute('data-id', member.memberId);
  const btnBilling = document.getElementById('btn-checkin-billing-link');
  if (btnBilling) {
    btnBilling.classList.toggle('hidden', auth.isTrainer());
    btnBilling.href = `#/billing?member=${encodeURIComponent(member.memberId)}`;
    const isExpOrNone = !member.currentSubscription || member.currentSubscription?.status === 'expired';
    btnBilling.textContent = isExpOrNone ? 'Renew Plan / Pay Fee' : 'Billing / Upgrade Plan';
  }

  const overrideBox = document.getElementById('override-status-box');
  const overrideLabel = document.getElementById('override-target-label');
  const overrideId = document.getElementById('override-target-id');
  const overrideDesc = document.getElementById('override-target-desc');
  const overrideReasonInput = document.getElementById('input-override-reason');
  const mSubSt = member.currentSubscription?.status;
  const isExpOrBlockedPlan = member.status !== 'inactive' && (!member.currentSubscription || mSubSt === 'expired' || mSubSt === 'cancelled');
  if (overrideBox) {
    overrideBox.className = `p-4 rounded-xl ${isExpOrBlockedPlan ? 'bg-rose-950/30 border border-rose-500/30' : 'bg-emerald-950/20 border border-emerald-500/20'} mb-4`;
  }
  if (overrideLabel) {
    overrideLabel.className = `text-xs font-bold ${isExpOrBlockedPlan ? 'text-rose-300' : 'text-emerald-300'}`;
    overrideLabel.textContent = isExpOrBlockedPlan ? `OVERRIDE ELIGIBLE: ${member.fullName}` : `SELECTED CLEAR: ${member.fullName}`;
  }
  if (overrideId) overrideId.textContent = member.memberId;
  if (overrideDesc) {
    overrideDesc.textContent = isExpOrBlockedPlan
      ? `Pending Dues: ₹${((member.totalOutstandingBalance || 0) / 100).toLocaleString('en-IN')} — Authorize 1-day override below or renew.`
      : 'Membership is already active — standard check-in works without supervisor override.';
  }
  if (overrideReasonInput) {
    overrideReasonInput.disabled = !isExpOrBlockedPlan;
    if (!isExpOrBlockedPlan) overrideReasonInput.value = '';
  }
  if (btnOverride) {
    btnOverride.disabled = !isExpOrBlockedPlan;
    btnOverride.className = isExpOrBlockedPlan
      ? 'w-full py-3 px-4 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors flex items-center justify-center gap-2'
      : 'w-full py-3 px-4 rounded-xl text-xs font-bold bg-slate-800 text-slate-500 border border-white/10 flex items-center justify-center gap-2 cursor-not-allowed opacity-70';
  }

  if (member.status === 'inactive') {
    if (plan) plan.textContent = 'Account Deactivated';
    if (expiry) {
      expiry.className = 'text-xs font-semibold text-rose-400';
      expiry.textContent = 'Access Suspended';
    }
    if (badge) {
      badge.className = 'px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30';
      badge.textContent = 'INACTIVE';
    }
    if (banner) {
      banner.className = 'p-4 rounded-xl bg-rose-950/40 border border-rose-500/30 flex items-center gap-3 mb-6';
      banner.innerHTML = `
        <span class="material-symbols-outlined text-rose-400 text-2xl">person_off</span>
        <div>
          <div class="text-sm font-semibold text-rose-300">Member Profile Inactive</div>
          <div class="text-xs text-slate-300 mt-0.5">Reactivate member in Members Directory before checking in.</div>
        </div>
      `;
    }
    setConfirmBtnState(btnConfirm, accent, { disabled: true, label: 'ACCOUNT INACTIVE', icon: 'block', variant: 'blocked' });
    return;
  }

  const sub = member.currentSubscription;
  if (!sub) {
    if (plan) plan.textContent = 'No Active Plan';
    if (expiry) {
      expiry.className = 'text-xs font-semibold text-amber-400';
      expiry.textContent = 'Needs Enrollment';
    }
    if (badge) {
      badge.className = 'px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-800 text-slate-400 border border-white/10';
      badge.textContent = 'NO PLAN';
    }
    if (banner) {
      banner.className = 'p-4 rounded-xl bg-amber-950/40 border border-amber-500/30 flex items-center gap-3 mb-6';
      banner.innerHTML = `
        <span class="material-symbols-outlined text-amber-400 text-2xl">warning</span>
        <div>
          <div class="text-sm font-semibold text-amber-300">No Active Plan Attached</div>
          <div class="text-xs text-slate-300 mt-0.5">Assign a plan in POS Billing before gate check-in.</div>
        </div>
      `;
    }
    setConfirmBtnState(btnConfirm, accent, { disabled: true, label: 'NO PLAN ASSIGNED — OPEN BILLING', icon: 'block', variant: 'blocked' });
    return;
  }

  if (plan) plan.textContent = sub.planName;
  if (expiry) {
    expiry.className = sub.status === 'frozen'
      ? 'text-xs font-semibold text-sky-300'
      : sub.status === 'expired'
        ? 'text-xs font-semibold text-rose-400'
        : sub.status === 'expiring_soon'
          ? 'text-xs font-semibold text-amber-400'
          : 'text-xs font-semibold text-emerald-400';
    expiry.textContent = sub.status === 'frozen'
      ? `Frozen until ${sub.frozenUntil || 'Resume'}`
      : sub.status === 'expired'
        ? `Expired (Valid till ${sub.endDate})`
        : `${sub.daysRemaining} Days Remaining (Valid till ${sub.endDate})`;
  }

  if (sub.status === 'frozen') {
    if (badge) {
      badge.className = 'px-2 py-0.5 rounded-md text-[11px] font-semibold bg-sky-500/15 text-sky-300 border border-sky-500/30';
      badge.textContent = 'FROZEN';
    }
    if (banner) {
      banner.className = 'p-4 rounded-xl bg-sky-950/40 border border-sky-500/30 flex items-center gap-3 mb-6';
      banner.innerHTML = `
        <span class="material-symbols-outlined text-sky-400 text-2xl">ac_unit</span>
        <div>
          <div class="text-sm font-semibold text-sky-300">Membership Paused (Frozen)</div>
          <div class="text-xs text-slate-300 mt-0.5">Check-in blocked until ${escapeHtml(sub.frozenUntil || 'manual resume')}. Resume in Members Directory if returning early.</div>
        </div>
      `;
    }
    setConfirmBtnState(btnConfirm, accent, { disabled: true, label: 'FROZEN — RESUME IN MEMBERS', icon: 'ac_unit', variant: 'blocked' });
  } else if (sub.status === 'expired' || sub.status === 'cancelled') {
    const isCancel = sub.status === 'cancelled';
    if (badge) {
      badge.className = 'px-2 py-0.5 rounded-md text-[11px] font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30';
      badge.textContent = isCancel ? 'CANCELLED' : 'EXPIRED';
    }
    if (banner) {
      banner.className = 'p-4 rounded-xl bg-rose-950/40 border border-rose-500/30 flex items-center gap-3 mb-6';
      banner.innerHTML = `
        <span class="material-symbols-outlined text-rose-400 text-2xl">error</span>
        <div>
          <div class="text-sm font-semibold text-rose-300">${isCancel ? 'Membership Was Cancelled' : 'Membership Has Expired'}</div>
          <div class="text-xs text-slate-300 mt-0.5">Check-in blocked. Renew plan in POS Billing or authorize 1-day override on the right.</div>
        </div>
      `;
    }
    setConfirmBtnState(btnConfirm, accent, { disabled: true, label: isCancel ? 'CANCELLED — RENEW PLAN' : 'EXPIRED — RENEW OR OVERRIDE', icon: 'block', variant: 'blocked' });
  } else if (activeOpenSession) {
    const timer = getAttendanceTimerState(activeOpenSession, gym, Date.now());
    if (badge) {
      badge.className = 'px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30';
      badge.textContent = 'ON FLOOR';
    }
    if (banner) {
      banner.className = 'p-4 rounded-xl bg-cyan-950/40 border border-cyan-500/30 flex items-center gap-3 mb-6';
      banner.innerHTML = `
        <span class="material-symbols-outlined text-cyan-400 text-2xl">timer</span>
        <div>
          <div class="text-sm font-semibold text-cyan-300">Currently Working Out Since ${escapeHtml(activeOpenSession.checkInTime)} (${escapeHtml(timer.elapsedCompact)} elapsed)</div>
          <div class="text-xs text-slate-300 mt-0.5">${timer.totalAllowedMinutes > 0 ? `Slot limit: ${timer.totalAllowedMinutes}m • Status: ${escapeHtml(timer.badgeText)}.` : 'Click "CHECK OUT NOW" when member leaves the facility.'}</div>
        </div>
      `;
    }
    setConfirmBtnState(btnConfirm, accent, { disabled: true, label: `ON FLOOR SINCE ${activeOpenSession.checkInTime}`, icon: 'timer', variant: 'checked_in' });
  } else if (alreadyToday && !allowMulti) {
    const durBadge = alreadyToday.durationMinutes > 0 ? ` · ${formatDurationCompact(alreadyToday.durationMinutes)}` : '';
    if (badge) {
      badge.className = 'px-2 py-0.5 rounded-md text-[11px] font-semibold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30';
      badge.textContent = 'DONE TODAY';
    }
    if (banner) {
      banner.className = 'p-4 rounded-xl bg-cyan-950/40 border border-cyan-500/30 flex items-center gap-3 mb-6';
      banner.innerHTML = `
        <span class="material-symbols-outlined text-cyan-400 text-2xl">check_circle</span>
        <div>
          <div class="text-sm font-semibold text-cyan-300">Workout Completed Today (${escapeHtml(alreadyToday.checkInTime)}${alreadyToday.checkOutTime ? ` → ${escapeHtml(alreadyToday.checkOutTime)}` : ''}${escapeHtml(durBadge)})</div>
          <div class="text-xs text-slate-300 mt-0.5">Daily check-in limit is 1 visit/day (enable Multi Daily Check-Ins in Gym Settings for morning + evening splits).</div>
        </div>
      `;
    }
    setConfirmBtnState(btnConfirm, accent, { disabled: true, label: `COMPLETED TODAY (${alreadyToday.checkInTime})`, icon: 'check_circle', variant: 'checked_in' });
  } else {
    if (badge) {
      badge.className = 'px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30';
      badge.textContent = alreadyToday ? 'ACTIVE • MULTI' : 'ACTIVE';
    }
    if (banner) {
      banner.className = 'p-4 rounded-xl bg-emerald-950/40 border border-emerald-500/30 flex items-center gap-3 mb-6';
      banner.innerHTML = `
        <span class="material-symbols-outlined text-emerald-400 text-2xl">verified</span>
        <div>
          <div class="text-sm font-semibold text-emerald-300">${alreadyToday ? `Checked in earlier (${escapeHtml(alreadyToday.checkInTime)}) — Multi-Visit Allowed` : 'Member Eligible For Check-In'}</div>
          <div class="text-xs text-slate-300 mt-0.5">Membership is active and clear for floor entry.</div>
        </div>
      `;
    }
    setConfirmBtnState(btnConfirm, accent, {
      disabled: false,
      label: alreadyToday ? 'RECORD ANOTHER CHECK-IN' : 'CONFIRM CHECK-IN',
      icon: 'bolt',
      variant: 'ready'
    });
  }
}

async function triggerCheckIn(memberId, overrideReason = '', method = '') {
  const btnConfirm = document.getElementById('btn-confirm-checkin');
  const btnOverride = document.getElementById('btn-override-checkin');
  if (btnConfirm) btnConfirm.disabled = true;
  if (btnOverride) btnOverride.disabled = true;
  try {
    const record = await store.checkInMember(memberId, overrideReason, { method });
    playSuccessChime();
    const limitNote = record.plannedDurationMinutes > 0 ? ` (${record.plannedDurationMinutes}m timer started)` : '';
    showToast(`Check-In recorded for ${record.memberName} at ${record.checkInTime}${limitNote}`, 'success');
    const searchInput = document.getElementById('input-member-search');
    if (searchInput) searchInput.value = '';
    setTimeout(() => { window.fitpulseRefreshView?.(); }, 350);
  } catch (err) {
    playAlertChime();
    showToast(err.message, 'error');
    const found = store.getMembers().find(m => m.memberId === memberId);
    if (found) selectMember(found);
    if (btnOverride) btnOverride.disabled = false;
  }
}

async function triggerCheckOut(attOrMemberId) {
  try {
    const att = await store.checkOutMember(attOrMemberId);
    playSuccessChime();
    showToast(`${att.memberName} checked out (${formatDurationCompact(att.durationMinutes || 1)} workout logged)`, 'success');
    setTimeout(() => { window.fitpulseRefreshView?.(); }, 250);
  } catch (err) {
    playAlertChime();
    showToast(err.message, 'error');
  }
}
