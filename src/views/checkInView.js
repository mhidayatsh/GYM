import { store } from '../services/store.js';
import { playSuccessChime, playAlertChime } from '../utils/audio.js';
import { escapeHtml, getAvatarFallbackDataUrl } from '../utils/media.js';

export function renderCheckIn() {
  const gym = store.getActiveGym();
  const members = store.getMembers();
  const todayAttendance = store.getTodayAttendance();
  const primaryColor = gym.branding.primaryColor || '#10b981';

  const hashParts = window.location.hash.split('?');
  const requestedMemberId = hashParts[1] ? new URLSearchParams(hashParts[1]).get('member') : null;
  const firstMember = (requestedMemberId && members.find(m => m.memberId === requestedMemberId)) || members[0] || null;
  const expiredSample = members.find(m => m.currentSubscription?.status === 'expired') || null;
  const todayMap = new Map(todayAttendance.map(a => [a.memberId, a]));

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
              Terminal #01 (Operator: <strong class="text-white">${escapeHtml(store.data.currentUser?.fullName || 'Operator')}</strong>) • Turnstile Sync Active
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2 flex-wrap">
          <button type="button" id="btn-open-qr-scanner" class="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-400 border border-cyan-500/30 transition-colors">
            <span class="material-symbols-outlined text-base">qr_code_scanner</span>
            <span>Scan Member QR</span>
          </button>
          <span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <span>Live Gate Active</span>
          </span>
          <span class="text-xs text-slate-400 px-3 py-1.5 rounded-lg bg-slate-800">
            Today: <strong class="text-white">${todayAttendance.length}</strong> Visits
          </span>
        </div>
      </div>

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
            const isIn = todayMap.has(m.memberId);
            return `
            <button 
              type="button" 
              class="btn-select-member px-3 py-1 rounded-lg text-xs font-semibold ${isIn ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30' : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-white/5 hover:border-emerald-500/40'} border transition-all inline-flex items-center gap-1.5"
              data-id="${escapeHtml(m.memberId)}"
            >
              <span>${escapeHtml(m.fullName)} (${escapeHtml(m.memberId)})</span>
              ${isIn ? '<span class="text-[10px] font-black text-emerald-400">✓ In</span>' : ''}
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
        <div class="lg:col-span-7 bg-slate-900 border border-white/10 rounded-2xl p-4 sm:p-6 shadow-xl flex flex-col justify-between relative overflow-hidden">
          <div class="absolute top-0 right-0 w-48 h-48 bg-emerald-500/5 rounded-full blur-2xl pointer-events-none"></div>

          <div>
            <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4 mb-5 sm:mb-6">
              <div class="flex items-center gap-3 sm:gap-4 min-w-0">
                <img 
                  id="target-member-photo"
                  src="${escapeHtml(firstMember.photoUrl || getAvatarFallbackDataUrl(firstMember.fullName, primaryColor))}" 
                  class="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover ring-2 ring-emerald-500/30 shrink-0"
                  alt="${escapeHtml(firstMember.fullName)}"
                />
                <div class="min-w-0">
                  <div class="flex items-center gap-2 flex-wrap">
                    <h2 id="target-member-name" class="text-xl sm:text-2xl font-bold text-white tracking-tight">${escapeHtml(firstMember.fullName)}</h2>
                    <span id="target-member-badge" class="px-2.5 py-0.5 rounded-full text-xs font-bold ${firstMember.currentSubscription?.status === 'frozen' ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30' : firstMember.currentSubscription?.status === 'expired' ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30' : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'}">
                      ${firstMember.currentSubscription?.status === 'frozen' ? 'FROZEN ❄' : firstMember.currentSubscription?.status === 'expired' ? 'EXPIRED 🔴' : 'ACTIVE 🟢'}
                    </span>
                  </div>
                  <div class="text-xs sm:text-sm font-mono text-slate-400 mt-0.5 break-all">
                    ID: <span id="target-member-id" class="text-slate-200 font-bold">${escapeHtml(firstMember.memberId)}</span> • Phone: <span id="target-member-phone">${escapeHtml(firstMember.phone)}</span>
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
                <div class="text-xs text-emerald-400/80">Click below or press Enter to verify check-in at ${escapeHtml(gym.gymName)}.</div>
              </div>
            </div>
          </div>

          <!-- Giant Check-In Action Button -->
          <div class="flex flex-col sm:flex-row items-center gap-2.5 sm:gap-3">
            <button 
              id="btn-confirm-checkin"
              data-id="${escapeHtml(firstMember.memberId)}"
              class="w-full sm:flex-1 py-3.5 sm:py-4 px-4 sm:px-6 rounded-xl text-sm sm:text-base font-extrabold text-slate-950 flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 active:scale-98 transition-all hover:brightness-110"
              style="background: ${primaryColor};"
            >
              <span class="material-symbols-outlined text-xl">bolt</span>
              <span>CONFIRM CHECK-IN</span>
            </button>
            <a id="btn-checkin-billing-link" href="#/billing?member=${encodeURIComponent(firstMember.memberId)}" class="w-full sm:w-auto px-5 py-3.5 sm:py-4 rounded-xl text-sm font-bold bg-slate-800 hover:bg-slate-700 text-white border border-white/10 transition-colors text-center">
              Renew / Pay Fee
            </a>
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
          ` : todayAttendance.map(att => `
            <div class="p-3.5 rounded-xl bg-slate-950/70 border border-white/10 flex items-center justify-between gap-3 text-xs">
              <div class="min-w-0">
                <div class="font-bold text-white truncate">${escapeHtml(att.memberName)}</div>
                <div class="font-mono text-[11px] text-slate-400 mt-0.5">${escapeHtml(att.memberId)} · ${escapeHtml(att.method)}</div>
                <div class="text-[10px] text-slate-500 mt-0.5">By: ${escapeHtml(att.recordedBy)}</div>
              </div>
              <div class="text-right shrink-0 space-y-1">
                <div class="font-mono font-bold text-emerald-400">${escapeHtml(att.checkInTime)}</div>
                ${att.overrideUsed ? `
                  <span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">OVERRIDE</span>
                ` : `
                  <span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">VERIFIED</span>
                `}
              </div>
            </div>
          `).join('')}
        </div>

        <!-- Desktop Table -->
        <div class="hidden md:block overflow-x-auto">
          <table class="w-full text-left text-sm">
            <thead>
              <tr class="text-xs text-slate-400 uppercase tracking-wider border-b border-white/5">
                <th class="py-3 px-3">Time</th>
                <th class="py-3 px-3">Athlete</th>
                <th class="py-3 px-3">ID</th>
                <th class="py-3 px-3">Method</th>
                <th class="py-3 px-3">Operator</th>
                <th class="py-3 px-3">Verification</th>
              </tr>
            </thead>
            <tbody id="attendance-tbody" class="divide-y divide-white/5">
              ${todayAttendance.map(att => `
                <tr class="hover:bg-slate-800/40 transition-colors">
                  <td class="py-3 px-3 text-emerald-400 font-mono font-bold">${escapeHtml(att.checkInTime)}</td>
                  <td class="py-3 px-3 font-semibold text-white">${escapeHtml(att.memberName)}</td>
                  <td class="py-3 px-3 font-mono text-xs text-slate-400">${escapeHtml(att.memberId)}</td>
                  <td class="py-3 px-3 text-xs text-slate-300">${escapeHtml(att.method)}</td>
                  <td class="py-3 px-3 text-xs text-slate-400">${escapeHtml(att.recordedBy)}</td>
                  <td class="py-3 px-3">
                    ${att.overrideUsed ? `
                      <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        OVERRIDE ⚠️
                      </span>
                    ` : `
                      <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                        VERIFIED 🟢
                      </span>
                    `}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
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
          <div id="qr-scanner-status" class="absolute inset-x-0 bottom-0 p-2.5 bg-slate-950/80 text-center text-[11px] text-cyan-300">
            Initializing camera...
          </div>
        </div>
        <form id="form-qr-manual-token" class="flex items-center gap-2 text-xs">
          <input type="text" id="input-qr-manual-token" placeholder="MEM-ID token (e.g. MEM-IFF-00214)" class="flex-1 min-w-0 px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white font-mono" />
          <button type="submit" class="px-4 py-2.5 rounded-xl font-bold bg-emerald-500 text-slate-950 shrink-0">Check In</button>
        </form>
      </div>
    </div>
  `;
}

export function initCheckInEvents() {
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
    const todayAttMap = new Map(store.getTodayAttendance().map(a => [a.memberId, a]));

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
      const st = m.status === 'inactive' ? 'inactive' : (m.currentSubscription?.status || 'none');
      const canFastCheckIn = m.status !== 'inactive' && m.currentSubscription && st !== 'expired' && st !== 'frozen' && st !== 'cancelled' && (!att || allowMulti);
      const pillHtml = att
        ? `<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">IN @ ${escapeHtml(att.checkInTime)}</span>`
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
          ${canFastCheckIn ? `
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
  let _qrStream = null;
  let _qrRaf = null;

  const stopQrScanner = () => {
    if (_qrRaf) { cancelAnimationFrame(_qrRaf); _qrRaf = null; }
    if (_qrStream) {
      _qrStream.getTracks().forEach(t => t.stop());
      _qrStream = null;
    }
    if (qrVideo) qrVideo.srcObject = null;
    qrModal?.classList.add('hidden');
  };

  document.getElementById('btn-close-qr-scanner')?.addEventListener('click', stopQrScanner);
  qrModal?.addEventListener('click', (e) => { if (e.target === qrModal) stopQrScanner(); });

  const processQrToken = (rawToken) => {
    const cleanId = String(rawToken || '').trim().replace(/^MEM-/i, '').trim().toLowerCase();
    const found = store.getMembers().find(m =>
      m.memberId.toLowerCase() === cleanId ||
      (cleanId.length >= 6 && m.phone.includes(cleanId))
    );
    if (!found) {
      showToast(`No member matches scanned token "${rawToken}"`, 'error');
      return false;
    }
    stopQrScanner();
    selectMember(found);
    triggerCheckIn(found.memberId);
    return true;
  };

  document.getElementById('form-qr-manual-token')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = document.getElementById('input-qr-manual-token')?.value;
    if (val) processQrToken(val);
  });

  document.getElementById('btn-open-qr-scanner')?.addEventListener('click', async () => {
    qrModal?.classList.remove('hidden');
    const manualInput = document.getElementById('input-qr-manual-token');
    if (!navigator.mediaDevices?.getUserMedia) {
      if (qrStatus) qrStatus.textContent = 'Camera unavailable — enter/paste MEM-ID token below.';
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
        if (qrStatus) qrStatus.textContent = 'Camera preview active (auto-QR requires Chrome/Android — type MEM-ID below).';
        manualInput?.focus();
        return;
      }
      if (qrStatus) qrStatus.textContent = 'Point Member Portal QR code at camera...';
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      const tick = async () => {
        if (!_qrStream || !qrVideo || qrVideo.readyState < 2) {
          _qrRaf = requestAnimationFrame(tick);
          return;
        }
        try {
          const codes = await detector.detect(qrVideo);
          if (codes && codes.length > 0 && codes[0].rawValue) {
            if (processQrToken(codes[0].rawValue)) return;
          }
        } catch (_) {}
        _qrRaf = requestAnimationFrame(tick);
      };
      _qrRaf = requestAnimationFrame(tick);
    } catch (err) {
      if (qrStatus) qrStatus.textContent = `Camera permission blocked (${err.message}). Type MEM-ID below.`;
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

  // Override Check In
  if (btnOverride) {
    btnOverride.addEventListener('click', () => {
      const id = btnOverride.getAttribute('data-id');
      const reason = document.getElementById('input-override-reason')?.value || 'Supervisor 1-day grace override';
      triggerCheckIn(id, reason);
    });
  }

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
    btnConfirm.className = 'w-full sm:flex-1 py-3.5 sm:py-4 px-4 sm:px-6 rounded-xl text-sm sm:text-base font-extrabold text-slate-950 flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 active:scale-98 transition-all hover:brightness-110';
    btnConfirm.style.background = accent;
  } else if (variant === 'checked_in') {
    btnConfirm.className = 'w-full sm:flex-1 py-3.5 sm:py-4 px-4 sm:px-6 rounded-xl text-sm sm:text-base font-extrabold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 flex items-center justify-center gap-2 cursor-not-allowed';
    btnConfirm.style.background = '';
  } else {
    btnConfirm.className = 'w-full sm:flex-1 py-3.5 sm:py-4 px-4 sm:px-6 rounded-xl text-sm sm:text-base font-bold bg-slate-800 text-slate-400 border border-white/10 flex items-center justify-center gap-2 cursor-not-allowed';
    btnConfirm.style.background = '';
  }
  btnConfirm.innerHTML = `<span class="material-symbols-outlined text-xl">${icon}</span><span>${escapeHtml(label)}</span>`;
}

function selectMember(member) {
  const gym = store.getActiveGym();
  const accent = gym.branding?.primaryColor || '#10b981';
  const allowMulti = Boolean(gym.settings?.allowMultipleDailyCheckIns);
  const alreadyToday = store.getTodayAttendance().find(a => a.memberId === member.memberId) || null;
  const photo = document.getElementById('target-member-photo');
  const name = document.getElementById('target-member-name');
  const idEl = document.getElementById('target-member-id');
  const phone = document.getElementById('target-member-phone');
  const plan = document.getElementById('target-member-plan');
  const expiry = document.getElementById('target-member-expiry');
  const badge = document.getElementById('target-member-badge');
  const btnConfirm = document.getElementById('btn-confirm-checkin');
  const btnOverride = document.getElementById('btn-override-checkin');
  const banner = document.getElementById('access-rule-banner');

  if (photo) photo.src = member.photoUrl || getAvatarFallbackDataUrl(member.fullName, accent);
  if (name) name.textContent = member.fullName;
  if (idEl) idEl.textContent = member.memberId;
  if (phone) phone.textContent = member.phone;
  if (btnConfirm) btnConfirm.setAttribute('data-id', member.memberId);
  if (btnOverride) btnOverride.setAttribute('data-id', member.memberId);
  const btnBilling = document.getElementById('btn-checkin-billing-link');
  if (btnBilling) {
    btnBilling.href = `#/billing?member=${encodeURIComponent(member.memberId)}`;
    const isExpOrNone = !member.currentSubscription || member.currentSubscription?.status === 'expired';
    btnBilling.textContent = isExpOrNone ? 'Renew Plan / Pay Fee' : 'Billing / Upgrade Plan';
  }

  const overrideBox = document.getElementById('override-status-box');
  const overrideLabel = document.getElementById('override-target-label');
  const overrideId = document.getElementById('override-target-id');
  const overrideDesc = document.getElementById('override-target-desc');
  const isExp = member.currentSubscription?.status === 'expired';
  if (overrideBox) {
    overrideBox.className = `p-4 rounded-xl ${isExp ? 'bg-rose-950/30 border border-rose-500/30' : 'bg-emerald-950/20 border border-emerald-500/20'} mb-4`;
  }
  if (overrideLabel) {
    overrideLabel.className = `text-xs font-bold ${isExp ? 'text-rose-300' : 'text-emerald-300'}`;
    overrideLabel.textContent = isExp ? `SELECTED EXPIRED: ${member.fullName}` : `SELECTED CLEAR: ${member.fullName}`;
  }
  if (overrideId) overrideId.textContent = member.memberId;
  if (overrideDesc) {
    overrideDesc.textContent = isExp
      ? `Pending Dues: ₹${((member.totalOutstandingBalance || 0) / 100).toLocaleString('en-IN')} — Authorize 1-day override below or renew.`
      : 'Membership is valid — standard gate check-in works without override.';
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
          <div class="text-sm font-bold text-rose-300">Member Profile Inactive</div>
          <div class="text-xs text-rose-400/80">Reactivate member in Members Directory before checking in.</div>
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
      badge.className = 'px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-800 text-slate-400 border border-white/10';
      badge.textContent = 'NO PLAN';
    }
    if (banner) {
      banner.className = 'p-4 rounded-xl bg-amber-950/40 border border-amber-500/30 flex items-center gap-3 mb-6';
      banner.innerHTML = `
        <span class="material-symbols-outlined text-amber-400 text-2xl">warning</span>
        <div>
          <div class="text-sm font-bold text-amber-300">No Active Plan Attached</div>
          <div class="text-xs text-amber-400/80">Assign a plan in POS Billing before gate check-in.</div>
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
      badge.className = 'px-2.5 py-0.5 rounded-full text-xs font-bold bg-sky-500/20 text-sky-300 border border-sky-500/30';
      badge.textContent = 'FROZEN ❄';
    }
    if (banner) {
      banner.className = 'p-4 rounded-xl bg-sky-950/40 border border-sky-500/30 flex items-center gap-3 mb-6';
      banner.innerHTML = `
        <span class="material-symbols-outlined text-sky-400 text-2xl">ac_unit</span>
        <div>
          <div class="text-sm font-bold text-sky-300">Membership Paused (Frozen)</div>
          <div class="text-xs text-sky-300/80">Check-in blocked until ${escapeHtml(sub.frozenUntil || 'manual resume')}. Resume in Members Directory if returning early.</div>
        </div>
      `;
    }
    setConfirmBtnState(btnConfirm, accent, { disabled: true, label: 'FROZEN — RESUME IN MEMBERS', icon: 'ac_unit', variant: 'blocked' });
  } else if (sub.status === 'expired' || sub.status === 'cancelled') {
    const isCancel = sub.status === 'cancelled';
    if (badge) {
      badge.className = 'px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30';
      badge.textContent = isCancel ? 'CANCELLED 🔴' : 'EXPIRED 🔴';
    }
    if (banner) {
      banner.className = 'p-4 rounded-xl bg-rose-950/40 border border-rose-500/30 flex items-center gap-3 mb-6';
      banner.innerHTML = `
        <span class="material-symbols-outlined text-rose-400 text-2xl">error</span>
        <div>
          <div class="text-sm font-bold text-rose-300">${isCancel ? 'Membership Was Cancelled' : 'Membership Has Expired'}</div>
          <div class="text-xs text-rose-400/80">Check-in blocked. Renew plan in POS Billing or authorize 1-day override on the right.</div>
        </div>
      `;
    }
    setConfirmBtnState(btnConfirm, accent, { disabled: true, label: isCancel ? 'CANCELLED — RENEW PLAN' : 'EXPIRED — RENEW OR OVERRIDE', icon: 'block', variant: 'blocked' });
  } else if (alreadyToday && !allowMulti) {
    if (badge) {
      badge.className = 'px-2.5 py-0.5 rounded-full text-xs font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30';
      badge.textContent = 'IN TODAY ✓';
    }
    if (banner) {
      banner.className = 'p-4 rounded-xl bg-cyan-950/40 border border-cyan-500/30 flex items-center gap-3 mb-6';
      banner.innerHTML = `
        <span class="material-symbols-outlined text-cyan-400 text-2xl">check_circle</span>
        <div>
          <div class="text-sm font-bold text-cyan-300">Already Checked In Today at ${escapeHtml(alreadyToday.checkInTime)}</div>
          <div class="text-xs text-cyan-400/80">Daily check-in limit is 1 visit/day (adjust in Gym Settings if multi-entry is allowed).</div>
        </div>
      `;
    }
    setConfirmBtnState(btnConfirm, accent, { disabled: true, label: `CHECKED IN TODAY (${alreadyToday.checkInTime})`, icon: 'check_circle', variant: 'checked_in' });
  } else {
    if (badge) {
      badge.className = 'px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30';
      badge.textContent = alreadyToday ? 'ACTIVE • MULTI' : 'ACTIVE 🟢';
    }
    if (banner) {
      banner.className = 'p-4 rounded-xl bg-emerald-950/40 border border-emerald-500/30 flex items-center gap-3 mb-6';
      banner.innerHTML = `
        <span class="material-symbols-outlined text-emerald-400 text-2xl">verified</span>
        <div>
          <div class="text-sm font-bold text-emerald-300">${alreadyToday ? `Checked in earlier (${escapeHtml(alreadyToday.checkInTime)}) — Multi-Visit Allowed` : 'Member Eligible For Check-In'}</div>
          <div class="text-xs text-emerald-400/80">Membership is active and clear for floor entry.</div>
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

async function triggerCheckIn(memberId, overrideReason = '') {
  const btnConfirm = document.getElementById('btn-confirm-checkin');
  const btnOverride = document.getElementById('btn-override-checkin');
  if (btnConfirm) btnConfirm.disabled = true;
  if (btnOverride) btnOverride.disabled = true;
  try {
    const record = await store.checkInMember(memberId, overrideReason);
    playSuccessChime();
    showToast(`✅ Check-In recorded for ${record.memberName} at ${record.checkInTime}`, 'success');
    const searchInput = document.getElementById('input-member-search');
    if (searchInput) searchInput.value = '';
    setTimeout(() => { window.fitpulseRefreshView?.(); }, 350);
  } catch (err) {
    playAlertChime();
    showToast(`⚠️ ${err.message}`, 'error');
    const found = store.getMembers().find(m => m.memberId === memberId);
    if (found) selectMember(found);
    if (btnOverride) btnOverride.disabled = false;
  }
}
