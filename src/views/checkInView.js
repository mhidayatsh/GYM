import { store } from '../services/store.js';
import { playSuccessChime, playAlertChime } from '../utils/audio.js';

export function renderCheckIn() {
  const gym = store.getActiveGym();
  const members = store.getMembers();
  const todayAttendance = store.getTodayAttendance();
  const primaryColor = gym.branding.primaryColor || '#10b981';

  return `
    <div class="flex flex-col w-full gap-6 pb-12 animate-fadeIn">
      <!-- Desk Terminal Context Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-slate-900 border border-white/5">
        <div class="flex items-center gap-3">
          <div class="p-3 rounded-xl bg-emerald-500/10 text-emerald-400">
            <span class="material-symbols-outlined text-2xl">sensors</span>
          </div>
          <div>
            <h1 class="text-xl font-bold text-white tracking-tight">Front-Desk Check-In Terminal</h1>
            <p class="text-xs text-slate-400">
              Terminal #01 (Operator: <strong class="text-white">${store.data.currentUser.fullName}</strong>) • Turnstile Sync Active
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2">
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
      <div class="bg-slate-900/90 border border-white/10 rounded-2xl p-6 shadow-xl relative">
        <label class="block text-xs uppercase tracking-wider text-slate-400 font-bold mb-2">
          Instant Member Lookup (Name, Phone, or Member ID)
        </label>
        <div class="relative">
          <span class="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 text-2xl pointer-events-none select-none">
            search
          </span>
          <input 
            type="text" 
            id="input-member-search" 
            autofocus
            placeholder="Type 'Vikram', '9876543210', or 'IFF-00214'... (Press Enter to Check In)"
            style="padding-left: 3.5rem;"
            class="w-full pr-32 py-4 bg-slate-950 border border-white/10 rounded-xl text-lg text-white font-medium placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all shadow-inner"
          />
          <div class="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1">
            <span class="px-2 py-1 rounded bg-slate-800 text-slate-400 font-mono text-xs border border-white/5">
              Enter ↵
            </span>
          </div>
        </div>

        <!-- Quick Member Suggestion Chips -->
        <div class="flex items-center gap-2 mt-4 flex-wrap">
          <span class="text-xs text-slate-500 font-semibold">Quick Select:</span>
          ${members.slice(0, 4).map(m => `
            <button 
              type="button" 
              class="btn-select-member px-3 py-1 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-white/5 hover:border-emerald-500/40 transition-all"
              data-id="${m.memberId}"
            >
              ${m.fullName} (${m.memberId})
            </button>
          `).join('')}
        </div>
      </div>

      <!-- Member Verification & Access Card (Dynamic Focus) -->
      <div id="member-verification-card" class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <!-- Default Active Preview: Vikram Malhotra -->
        <div class="lg:col-span-7 bg-slate-900 border border-white/10 rounded-2xl p-6 shadow-xl flex flex-col justify-between relative overflow-hidden">
          <div class="absolute top-0 right-0 w-48 h-48 bg-emerald-500/5 rounded-full blur-2xl pointer-events-none"></div>

          <div>
            <div class="flex items-start justify-between gap-4 mb-6">
              <div class="flex items-center gap-4">
                <img 
                  id="target-member-photo"
                  src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80" 
                  class="w-16 h-16 rounded-2xl object-cover ring-2 ring-emerald-500/30"
                  alt="Member"
                />
                <div>
                  <div class="flex items-center gap-2">
                    <h2 id="target-member-name" class="text-2xl font-bold text-white tracking-tight">Vikram Malhotra</h2>
                    <span id="target-member-badge" class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                      ACTIVE 🟢
                    </span>
                  </div>
                  <div class="text-sm font-mono text-slate-400 mt-0.5">
                    ID: <span id="target-member-id" class="text-slate-200 font-bold">IFF-00214</span> • Phone: <span id="target-member-phone">+91 98765 43210</span>
                  </div>
                </div>
              </div>

              <div class="text-right">
                <span class="text-xs uppercase tracking-wider text-slate-400 font-bold">Enrolled Plan</span>
                <div id="target-member-plan" class="text-base font-bold text-white">Annual VIP Athlete</div>
                <div id="target-member-expiry" class="text-xs font-semibold text-emerald-400">40 Days Remaining</div>
              </div>
            </div>

            <!-- Access Rule & Status Banner -->
            <div id="access-rule-banner" class="p-4 rounded-xl bg-emerald-950/40 border border-emerald-500/30 flex items-center gap-3 mb-6">
              <span class="material-symbols-outlined text-emerald-400 text-2xl">verified</span>
              <div>
                <div class="text-sm font-bold text-emerald-300">Member Eligible For Check-In</div>
                <div class="text-xs text-emerald-400/80">Membership is valid and no check-in recorded yet for today.</div>
              </div>
            </div>
          </div>

          <!-- Giant Check-In Action Button -->
          <div class="flex flex-col sm:flex-row items-center gap-3">
            <button 
              id="btn-confirm-checkin"
              data-id="IFF-00214"
              class="w-full sm:flex-1 py-4 px-6 rounded-xl text-base font-extrabold text-slate-950 flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 active:scale-98 transition-all hover:brightness-110"
              style="background: ${primaryColor};"
            >
              <span class="material-symbols-outlined text-xl">bolt</span>
              <span>CONFIRM CHECK-IN (PRESS ENTER)</span>
            </button>
            <a href="#/billing" class="w-full sm:w-auto px-5 py-4 rounded-xl text-sm font-bold bg-slate-800 hover:bg-slate-700 text-white border border-white/10 transition-colors text-center">
              Renew / Pay Fee
            </a>
          </div>
        </div>

        <!-- Right Side: Exception / Expired Member Simulator Card -->
        <div class="lg:col-span-5 bg-slate-900 border border-white/10 rounded-2xl p-6 shadow-xl flex flex-col justify-between">
          <div>
            <div class="flex items-center gap-2 pb-3 border-b border-white/5 mb-4">
              <span class="material-symbols-outlined text-amber-400 text-xl">security</span>
              <h3 class="text-base font-bold text-white">Exception & Override Protocol</h3>
            </div>
            
            <p class="text-xs text-slate-400 leading-relaxed mb-4">
              If an athlete's membership has expired or fees are pending, the gate halts automatically. Staff can apply an authorized 1-day pass override or trigger renewal.
            </p>

            <div class="p-4 rounded-xl bg-rose-950/30 border border-rose-500/30 mb-4">
              <div class="flex items-center justify-between mb-1">
                <span class="text-xs font-bold text-rose-300">EXPIRED SAMPLE: Rohan Verma</span>
                <span class="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/20 text-rose-400">EXPIRED 4d AGO</span>
              </div>
              <div class="text-xs text-slate-300">Pending Dues: <strong class="text-amber-400">₹1,500</strong></div>
            </div>

            <!-- Override Input -->
            <div class="mb-4">
              <label class="block text-xs text-slate-400 mb-1">Supervisor Override Reason:</label>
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
            data-id="IFF-00217"
            class="w-full py-3 px-4 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors flex items-center justify-center gap-2"
          >
            <span class="material-symbols-outlined text-base">emergency</span>
            <span>AUTHORIZE 1-DAY OVERRIDE CHECK-IN</span>
          </button>
        </div>
      </div>

      <!-- Today's Check-in Log Table -->
      <div class="bg-slate-900 border border-white/5 rounded-2xl p-6 shadow-md">
        <div class="flex items-center justify-between pb-4 border-b border-white/5 mb-4">
          <h3 class="text-base font-bold text-white flex items-center gap-2">
            <span class="material-symbols-outlined text-emerald-400">history</span>
            <span>Today's Real-Time Attendance Stream</span>
          </h3>
          <span class="text-xs text-slate-400 font-mono">${todayAttendance.length} records verified today</span>
        </div>

        <div class="overflow-x-auto">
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
                  <td class="py-3 px-3 text-emerald-400 font-mono font-bold">${att.checkInTime}</td>
                  <td class="py-3 px-3 font-semibold text-white">${att.memberName}</td>
                  <td class="py-3 px-3 font-mono text-xs text-slate-400">${att.memberId}</td>
                  <td class="py-3 px-3 text-xs text-slate-300">${att.method}</td>
                  <td class="py-3 px-3 text-xs text-slate-400">${att.recordedBy}</td>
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
  `;
}

export function initCheckInEvents() {
  const inputSearch = document.getElementById('input-member-search');
  const btnConfirm = document.getElementById('btn-confirm-checkin');
  const btnOverride = document.getElementById('btn-override-checkin');

  // Search by name, phone, or ID
  if (inputSearch) {
    inputSearch.addEventListener('input', (e) => {
      const q = e.target.value.toLowerCase().trim();
      if (!q) return;
      const found = store.getMembers().find(m => 
        m.fullName.toLowerCase().includes(q) || 
        m.phone.includes(q) || 
        m.memberId.toLowerCase().includes(q)
      );
      if (found) {
        selectMember(found);
      }
    });

    inputSearch.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const id = btnConfirm?.getAttribute('data-id');
        if (id) {
          triggerCheckIn(id);
        }
      }
    });
  }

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
}

function selectMember(member) {
  const photo = document.getElementById('target-member-photo');
  const name = document.getElementById('target-member-name');
  const idEl = document.getElementById('target-member-id');
  const phone = document.getElementById('target-member-phone');
  const plan = document.getElementById('target-member-plan');
  const expiry = document.getElementById('target-member-expiry');
  const badge = document.getElementById('target-member-badge');
  const btnConfirm = document.getElementById('btn-confirm-checkin');
  const banner = document.getElementById('access-rule-banner');

  if (photo) photo.src = member.photoUrl;
  if (name) name.textContent = member.fullName;
  if (idEl) idEl.textContent = member.memberId;
  if (phone) phone.textContent = member.phone;
  if (btnConfirm) btnConfirm.setAttribute('data-id', member.memberId);

  const sub = member.currentSubscription;
  if (sub) {
    if (plan) plan.textContent = sub.planName;
    if (expiry) expiry.textContent = `${sub.daysRemaining} Days Remaining (Valid till ${sub.endDate})`;
    
    if (sub.status === 'expired') {
      if (badge) {
        badge.className = 'px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30';
        badge.textContent = 'EXPIRED 🔴';
      }
      if (banner) {
        banner.className = 'p-4 rounded-xl bg-rose-950/40 border border-rose-500/30 flex items-center gap-3 mb-6';
        banner.innerHTML = `
          <span class="material-symbols-outlined text-rose-400 text-2xl">error</span>
          <div>
            <div class="text-sm font-bold text-rose-300">Membership Has Expired</div>
            <div class="text-xs text-rose-400/80">Check-in blocked. Renewal or supervisor override required.</div>
          </div>
        `;
      }
    } else {
      if (badge) {
        badge.className = 'px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30';
        badge.textContent = 'ACTIVE 🟢';
      }
      if (banner) {
        banner.className = 'p-4 rounded-xl bg-emerald-950/40 border border-emerald-500/30 flex items-center gap-3 mb-6';
        banner.innerHTML = `
          <span class="material-symbols-outlined text-emerald-400 text-2xl">verified</span>
          <div>
            <div class="text-sm font-bold text-emerald-300">Member Eligible For Check-In</div>
            <div class="text-xs text-emerald-400/80">Membership is active and clear.</div>
          </div>
        `;
      }
    }
  }
}

function triggerCheckIn(memberId, overrideReason = '') {
  try {
    const record = store.checkInMember(memberId, overrideReason);
    playSuccessChime();
    showToast(`✅ Check-In recorded for ${record.memberName} at ${record.checkInTime}`, 'success');
    setTimeout(() => { window.location.hash = '#/checkin'; }, 500);
  } catch (err) {
    playAlertChime();
    showToast(`⚠️ ${err.message}`, 'error');
  }
}
