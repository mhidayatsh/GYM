import { isLiveFirebaseConfigured } from '../config/firebase.js';
import { store } from '../services/store.js';
import { SUBSCRIPTION_TIERS, getTierLabel, getTierBadge, isAtMemberLimit } from '../config/features.js';
import { auth, ROLES } from '../services/auth.js';
import { escapeHtml, buildWhatsAppLink, sanitizeHexColor } from '../utils/media.js';

export function renderDashboard() {
  const gym = store.getActiveGym();
  const kpis = store.getDashboardKPIs();
  const todayAttendance = store.getTodayAttendance();
  const primaryColor = sanitizeHexColor(gym.branding?.primaryColor, '#10b981');
  const sub = gym.subscriptionTier || {};
  const tierInfo = SUBSCRIPTION_TIERS[sub.tier] || SUBSCRIPTION_TIERS['standard'];
  const atLimit = isAtMemberLimit(gym, kpis.totalMembers);
  const daysToExpiry = sub.expiresAt ? Math.ceil((new Date(sub.expiresAt) - new Date()) / (1000*60*60*24)) : null;
  const isTrialMode = sub.status === 'trial';
  const isSuspended = sub.status === 'suspended';
  const isLive = isLiveFirebaseConfigured();
  const isOwner = auth.isOwner();
  const isTrainer = auth.isTrainer();
  const membersList = store.getMembers();
  const ptActiveMembersCount = membersList.filter(m => Number(m.ptSessionsRemaining || 0) > 0).length;
  const ptSessionsLeftTotal = membersList.reduce((sum, m) => sum + Math.max(0, Number(m.ptSessionsRemaining || 0)), 0);
  const atRiskMembers = store.getAtRiskMembers(14);
  const showFloorOccupancy = gym.settings?.sessionTrackingMode !== 'off';
  const maxFloorCap = Math.max(0, Math.round(Number(gym.settings?.gymMaxCapacity ?? 60)));
  const staffList = store.getGymStaff();
  const pendingInvites = store.getGymInvites();
  const maxStaff = tierInfo.maxStaff ?? -1;
  const activeStaffCount = staffList.filter(s => s.status !== 'disabled').length;
  const staffLimitReached = maxStaff > 0 && (activeStaffCount + pendingInvites.length) >= maxStaff;

  return `
    <div class="flex flex-col w-full gap-6 pb-12 animate-fadeIn">
      <!-- Operational Header & Facility Status -->
      <div class="dashboard-hero-banner flex flex-col xl:flex-row xl:items-center justify-between gap-4 p-4 sm:p-6 rounded-2xl relative overflow-hidden shadow-lg border border-white/5">
        <div class="flex flex-col gap-1 z-10 min-w-0">
          <div class="flex items-center gap-2 sm:gap-3 flex-wrap">
            <h1 class="text-xl sm:text-2xl xl:text-3xl font-extrabold text-white tracking-tight">Good Day, ${escapeHtml(store.data.currentUser?.fullName || 'Team')} 👋</h1>
            <span class="flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full text-[11px] sm:text-xs font-bold uppercase tracking-wider" style="background: rgba(16, 185, 129, 0.15); color: ${primaryColor};">
              <span class="w-2 h-2 rounded-full animate-pulse" style="background: ${primaryColor};"></span>
              <span>Terminal #01 Active</span>
            </span>
            <span class="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md border ${getTierBadge(sub.tier)}">${escapeHtml(tierInfo.label)}</span>
          </div>
          <p class="text-xs sm:text-sm text-slate-400">Managing <strong class="text-white">${escapeHtml(gym.gymName)}</strong> (${escapeHtml(gym.address?.city || 'Cloud')}).</p>
        </div>

        ${!isSuspended ? `
          <div class="flex items-center gap-2 sm:gap-2.5 z-10 flex-wrap">
            <a href="#/checkin" class="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-bold text-slate-950 transition-all transform active:scale-95 shadow-md shadow-emerald-500/20" style="background: ${primaryColor};">
              <span class="material-symbols-outlined text-base sm:text-lg">bolt</span>
              <span>Fast Check-In Desk</span>
            </a>
            <a href="#/leads" class="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-slate-800 hover:bg-slate-700 text-amber-300 border border-white/10 transition-colors">
              <span class="material-symbols-outlined text-base sm:text-lg">person_search</span>
              <span>Enquiries (${kpis.openLeadsCount || 0})</span>
            </a>
            ${!isTrainer ? `
              <a href="#/billing" class="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-slate-800 hover:bg-slate-700 text-white border border-white/10 transition-colors">
                <span class="material-symbols-outlined text-base sm:text-lg">point_of_sale</span>
                <span>Record Payment</span>
              </a>
            ` : ''}
            <a href="#/communications" class="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-white/10 transition-colors">
              <span class="material-symbols-outlined text-base sm:text-lg">forum</span>
              <span>Notices &amp; Chat</span>
            </a>
            ${isOwner ? `
              <a href="#/members" class="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-slate-800 hover:bg-slate-700 text-white border border-white/10 transition-colors">
                <span class="material-symbols-outlined text-base sm:text-lg">person_add</span>
                <span>New Member</span>
              </a>
            ` : ''}
            ${isLive && isOwner && gym.gymId ? `
              <button id="btn-open-staff-modal" class="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-violet-500/15 hover:bg-violet-500/25 text-violet-300 border border-violet-500/30 transition-colors">
                <span class="material-symbols-outlined text-base sm:text-lg">manage_accounts</span>
                <span>Team Logins</span>
              </button>
            ` : ''}
          </div>
        ` : ''}
      </div>

      <!-- Top KPI Stat Cards -->
      <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div class="bg-slate-900/90 border border-white/5 p-5 rounded-2xl flex flex-col justify-between hover:border-emerald-500/30 transition-all group cursor-pointer" data-nav-hash="#/members">
          <div class="flex items-start justify-between">
            <div>
              <span class="text-xs uppercase tracking-wider text-slate-400 font-bold">Total Active Members</span>
              <h2 class="text-3xl font-extrabold text-white mt-1">${kpis.activeMembersCount}</h2>
            </div>
            <div class="p-3 rounded-xl bg-emerald-500/10 text-emerald-400 group-hover:scale-110 transition-transform">
              <span class="material-symbols-outlined">group</span>
            </div>
          </div>
          <div class="flex items-center gap-1.5 mt-4 text-xs text-emerald-400 font-semibold">
            <span class="material-symbols-outlined text-sm">trending_up</span>
            <span>${kpis.totalMembers} total registered records</span>
          </div>
        </div>

        <div class="bg-slate-900/90 border border-white/5 p-5 rounded-2xl flex flex-col justify-between hover:border-cyan-500/30 transition-all group cursor-pointer" data-nav-hash="#/checkin">
          <div class="flex items-start justify-between">
            <div>
              <span class="text-xs uppercase tracking-wider text-slate-400 font-bold">Today's Check-ins</span>
              <h2 class="text-3xl font-extrabold text-white mt-1">${kpis.todayAttendanceCount}</h2>
            </div>
            <div class="p-3 rounded-xl bg-cyan-500/10 text-cyan-400 group-hover:scale-110 transition-transform">
              <span class="material-symbols-outlined">badge</span>
            </div>
          </div>
          <div class="flex items-center gap-1.5 mt-4 text-xs text-cyan-400 font-semibold">
            <span class="material-symbols-outlined text-sm">${showFloorOccupancy ? 'sensors' : 'schedule'}</span>
            <span>${showFloorOccupancy ? `${kpis.activeFloorCount || 0}${maxFloorCap > 0 ? ` / ${maxFloorCap}` : ''} On Gym Floor Now` : 'Peak front desk hours active'}</span>
          </div>
        </div>

        ${isTrainer ? `
          <div class="bg-slate-900/90 border border-white/5 p-5 rounded-2xl flex flex-col justify-between hover:border-amber-500/30 transition-all group cursor-pointer" data-nav-hash="#/members">
            <div class="flex items-start justify-between">
              <div>
                <span class="text-xs uppercase tracking-wider text-slate-400 font-bold">Active PT Credits</span>
                <h2 class="text-3xl font-extrabold text-amber-400 mt-1">${ptSessionsLeftTotal}</h2>
              </div>
              <div class="p-3 rounded-xl bg-amber-500/10 text-amber-400 group-hover:scale-110 transition-transform">
                <span class="material-symbols-outlined">fitness_center</span>
              </div>
            </div>
            <div class="flex items-center gap-1.5 mt-4 text-xs text-slate-400"><span>${ptActiveMembersCount} member${ptActiveMembersCount !== 1 ? 's' : ''} with PT packs</span></div>
          </div>

          <div class="bg-slate-900/90 border border-white/5 p-5 rounded-2xl flex flex-col justify-between hover:border-rose-500/30 transition-all group cursor-pointer" data-nav-hash="#/communications">
            <div class="flex items-start justify-between">
              <div>
                <span class="text-xs uppercase tracking-wider text-slate-400 font-bold">14-Day Absent Radar</span>
                <h2 class="text-3xl font-extrabold text-rose-400 mt-1">${atRiskMembers.length}</h2>
              </div>
              <div class="p-3 rounded-xl bg-rose-500/10 text-rose-400 group-hover:scale-110 transition-transform">
                <span class="material-symbols-outlined">person_alert</span>
              </div>
            </div>
            <div class="flex items-center gap-1.5 mt-4 text-xs text-rose-300 font-semibold"><span>Athletes due for check-in nudge</span></div>
          </div>
        ` : `
          <div class="bg-slate-900/90 border border-white/5 p-5 rounded-2xl flex flex-col justify-between hover:border-emerald-500/30 transition-all group cursor-pointer" data-nav-hash="${isOwner ? '#/reports' : '#/billing'}">
            <div class="flex items-start justify-between">
              <div>
                <span class="text-xs uppercase tracking-wider text-slate-400 font-bold">Confirmed Collections</span>
                <h2 class="text-3xl font-extrabold text-white mt-1">₹${kpis.monthlyCollectionsRupees.toLocaleString('en-IN')}</h2>
              </div>
              <div class="p-3 rounded-xl bg-emerald-500/10 text-emerald-400 group-hover:scale-110 transition-transform">
                <span class="material-symbols-outlined">payments</span>
              </div>
            </div>
            <div class="flex items-center gap-1.5 mt-4 text-xs text-slate-400"><span>${isOwner ? 'Reconciled source receipts' : 'Open POS Billing Desk'}</span></div>
          </div>

          <div class="bg-slate-900/90 border border-white/5 p-5 rounded-2xl flex flex-col justify-between hover:border-amber-500/30 transition-all group cursor-pointer" data-nav-hash="#/billing">
            <div class="flex items-start justify-between">
              <div>
                <span class="text-xs uppercase tracking-wider text-slate-400 font-bold">Pending Dues Balance</span>
                <h2 class="text-3xl font-extrabold text-amber-400 mt-1">₹${kpis.pendingDuesRupees.toLocaleString('en-IN')}</h2>
              </div>
              <div class="p-3 rounded-xl bg-amber-500/10 text-amber-400 group-hover:scale-110 transition-transform">
                <span class="material-symbols-outlined">pending_actions</span>
              </div>
            </div>
            <div class="flex items-center gap-1.5 mt-4 text-xs text-amber-300 font-semibold"><span>Members with fee balance</span></div>
          </div>
        `}
      </div>

      <!-- Main Operational Split Section -->
      <!-- Subscription Alert Banners -->
      ${isSuspended ? `
      <div class="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center gap-3">
        <span class="material-symbols-outlined text-rose-400 text-2xl">block</span>
        <div>
          <div class="font-bold text-rose-400 text-sm">Account Suspended</div>
          <div class="text-xs text-rose-300/70 mt-0.5">${escapeHtml(sub.suspendedReason || 'Contact FitPulse support.')} — <a href="mailto:support@fitpulse.app" class="underline">support@fitpulse.app</a></div>
        </div>
      </div>` : ''}

      ${isTrialMode && sub.trialEndsAt ? `
      <div class="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-3 flex-wrap">
        <div class="flex items-center gap-3">
          <span class="material-symbols-outlined text-amber-400 text-2xl">schedule</span>
          <div>
            <div class="font-bold text-amber-400 text-sm">Free Trial Active — ${Math.max(0, Math.ceil((new Date(sub.trialEndsAt) - new Date()) / (1000*60*60*24)))} days remaining</div>
            <div class="text-xs text-amber-300/70 mt-0.5">Trial ends on ${escapeHtml(sub.trialEndsAt)}. Upgrade to keep your data and unlock all features.</div>
          </div>
        </div>
        <a href="mailto:sales@fitpulse.app?subject=Upgrade from Trial" class="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors shrink-0">Upgrade Now</a>
      </div>` : ''}

      ${!isTrialMode && !isSuspended && atLimit ? `
      <div class="p-4 rounded-2xl bg-orange-500/10 border border-orange-500/30 flex items-center justify-between gap-3 flex-wrap">
        <div class="flex items-center gap-3">
          <span class="material-symbols-outlined text-orange-400 text-2xl">group_off</span>
          <div>
            <div class="font-bold text-orange-400 text-sm">Member Limit Reached (${kpis.totalMembers}/${tierInfo.maxMembers})</div>
            <div class="text-xs text-orange-300/70 mt-0.5">Your ${tierInfo.label} plan allows up to ${tierInfo.maxMembers} members. Upgrade to add more.</div>
          </div>
        </div>
        <a href="mailto:sales@fitpulse.app?subject=Upgrade Plan - Member Limit" class="px-4 py-2 rounded-xl text-xs font-bold bg-orange-500 hover:bg-orange-400 text-slate-950 transition-colors shrink-0">Upgrade Plan</a>
      </div>` : ''}

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        <div class="lg:col-span-7 bg-slate-900/80 border border-white/5 rounded-2xl p-4 sm:p-6 shadow-md flex flex-col">
          <div class="flex items-center justify-between gap-2 flex-wrap pb-4 border-b border-white/5 mb-4">
            <div class="flex items-center gap-2">
              <span class="w-2.5 h-2.5 rounded-full animate-ping bg-emerald-400 shrink-0"></span>
              <h3 class="text-base sm:text-lg font-bold text-white">Today's Check-In Log</h3>
              <span class="px-2 py-0.5 rounded-full text-xs font-bold bg-slate-800 text-slate-300">${todayAttendance.length} visits</span>
            </div>
            <a href="#/checkin" class="text-xs font-semibold text-emerald-400 hover:underline flex items-center gap-1">
              Open Terminal <span class="material-symbols-outlined text-sm">arrow_forward</span>
            </a>
          </div>

          <div class="flex-1">
            ${todayAttendance.length === 0 ? `
              <div class="flex flex-col items-center justify-center py-10 sm:py-12 text-center">
                <span class="material-symbols-outlined text-slate-700 text-5xl mb-3">how_to_reg</span>
                <div class="text-sm font-semibold text-slate-500">No check-ins recorded yet today</div>
                <div class="text-xs text-slate-600 mt-1">Members will appear here once they check in.</div>
                <a href="#/checkin" class="mt-4 px-4 py-2 rounded-lg text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20 transition-colors">Open Check-In Desk</a>
              </div>
            ` : `
              <!-- Mobile Check-In Cards -->
              <div class="md:hidden space-y-2">
                ${todayAttendance.map(att => `
                  <div class="p-3 rounded-xl bg-slate-800/60 border border-white/5 flex items-center justify-between gap-2 text-xs">
                    <div class="flex items-center gap-2.5 min-w-0">
                      <div class="w-8 h-8 rounded-full bg-slate-900 flex items-center justify-center text-xs text-emerald-400 font-bold border border-white/10 shrink-0">${escapeHtml(att.memberName.charAt(0))}</div>
                      <div class="min-w-0">
                        <div class="font-bold text-white truncate">${escapeHtml(att.memberName)}</div>
                        <div class="font-mono text-[11px] text-slate-400">${escapeHtml(att.memberId)}</div>
                      </div>
                    </div>
                    <div class="text-right shrink-0">
                      <div class="text-slate-200 font-mono font-semibold">${escapeHtml(att.checkInTime)}</div>
                      ${att.status === 'active'
                        ? '<span class="inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">ON FLOOR ⏱</span>'
                        : att.overrideUsed
                          ? '<span class="inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/30">OVERRIDE</span>'
                          : `<span class="inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">${att.durationMinutes > 0 ? `${att.durationMinutes}m OUT` : 'VERIFIED'}</span>`}
                    </div>
                  </div>
                `).join('')}
              </div>

              <!-- Desktop Check-In Table -->
              <div class="hidden md:block overflow-x-auto">
                <table class="w-full text-left text-sm">
                  <thead>
                    <tr class="text-xs text-slate-400 uppercase tracking-wider border-b border-white/5">
                      <th class="py-3 px-3">Athlete</th>
                      <th class="py-3 px-3">Member ID</th>
                      <th class="py-3 px-3">Time</th>
                      <th class="py-3 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-white/5">
                    ${todayAttendance.map(att => `
                      <tr class="hover:bg-slate-800/40 transition-colors">
                        <td class="py-3 px-3 font-semibold text-white flex items-center gap-2">
                          <div class="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center text-xs text-emerald-400 font-bold border border-white/10">${escapeHtml(att.memberName.charAt(0))}</div>
                          ${escapeHtml(att.memberName)}
                        </td>
                        <td class="py-3 px-3 font-mono text-xs text-slate-400">${escapeHtml(att.memberId)}</td>
                        <td class="py-3 px-3 text-slate-300 font-medium">${escapeHtml(att.checkInTime)}${att.checkOutTime && att.status !== 'active' ? ` → ${escapeHtml(att.checkOutTime)}` : ''}</td>
                        <td class="py-3 px-3">
                          ${att.status === 'active'
                            ? '<span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">ON FLOOR ⏱</span>'
                            : att.overrideUsed
                              ? '<span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/10 text-amber-400 border border-amber-500/30">OVERRIDE</span>'
                              : `<span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">${att.durationMinutes > 0 ? `${att.durationMinutes}m WORKOUT ✓` : 'VERIFIED 🟢'}</span>`}
                        </td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            `}
          </div>
        </div>

        <div class="lg:col-span-5 flex flex-col gap-4 sm:gap-6">
          <div class="bg-slate-900/80 border border-white/5 rounded-2xl p-4 sm:p-6 shadow-md">
            <div class="flex items-center justify-between gap-2 flex-wrap pb-4 border-b border-white/5 mb-4">
              <div class="flex items-center gap-2">
                <span class="material-symbols-outlined text-amber-400 text-xl">warning</span>
                <h3 class="text-base sm:text-lg font-bold text-white">Expiring Within 7 Days</h3>
              </div>
              <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300 shrink-0">${kpis.expiringSoonMembers.length} Members</span>
            </div>
            <div class="flex flex-col gap-3">
              ${kpis.expiringSoonMembers.length === 0 ? `
                <div class="flex flex-col items-center py-6 text-center">
                  <span class="material-symbols-outlined text-slate-700 text-4xl mb-2">celebration</span>
                  <div class="text-sm text-slate-500">No subscriptions expiring soon.</div>
                </div>
              ` : kpis.expiringSoonMembers.map(m => {
                const waRemind = buildWhatsAppLink(m.phone, `Hi ${m.fullName}, your ${m.currentSubscription?.planName || 'gym membership'} at ${gym.gymName} expires in ${m.currentSubscription?.daysRemaining ?? 0} days (${m.currentSubscription?.endDate || ''}). Renew at reception or via your Member Portal.`);
                return `
                <div class="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-800/60 border border-white/5 hover:border-amber-500/30 transition-all">
                  <div class="flex items-center gap-2.5 sm:gap-3 min-w-0">
                    <img src="${escapeHtml(m.photoUrl || '')}" data-hide-on-error="true" class="w-9 h-9 sm:w-10 sm:h-10 rounded-full object-cover border border-white/10 shrink-0" alt="${escapeHtml(m.fullName)}"/>
                    <div class="min-w-0">
                      <div class="text-xs sm:text-sm font-bold text-white truncate">${escapeHtml(m.fullName)}</div>
                      <div class="text-[11px] sm:text-xs text-amber-400 font-semibold truncate">${escapeHtml(m.currentSubscription.planName)} • ${m.currentSubscription.daysRemaining}d left</div>
                    </div>
                  </div>
                  <div class="flex items-center gap-1.5 shrink-0">
                    ${waRemind ? `<a href="${waRemind}" target="_blank" rel="noopener noreferrer" class="px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30" title="Send WhatsApp Renewal Reminder">WA</a>` : ''}
                    ${isTrainer
                      ? `<a href="#/members?member=${encodeURIComponent(m.memberId)}" class="px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-white/10 transition-colors">Profile</a>`
                      : `<a href="#/billing?member=${encodeURIComponent(m.memberId)}" class="px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-colors">Renew</a>`}
                  </div>
                </div>
              `; }).join('')}
            </div>
          </div>

          <!-- 14-Day Absent Retention Radar -->
          <div class="bg-slate-900/80 border border-white/5 rounded-2xl p-4 sm:p-6 shadow-md">
            <div class="flex items-center justify-between gap-2 flex-wrap pb-3 border-b border-white/5 mb-3">
              <div class="flex items-center gap-2">
                <span class="material-symbols-outlined text-rose-400 text-xl">person_alert</span>
                <div>
                  <h3 class="text-base font-bold text-white">14-Day Absent Retention Radar</h3>
                  <p class="text-[11px] text-slate-400">Active members not checked in recently — send 1-tap check-in</p>
                </div>
              </div>
              <span class="px-2.5 py-0.5 rounded-full text-xs font-bold ${atRiskMembers.length > 0 ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/15 text-emerald-400'} shrink-0">
                ${atRiskMembers.length} At Risk
              </span>
            </div>
            <div class="space-y-2.5">
              ${atRiskMembers.length === 0 ? `
                <div class="py-4 text-center text-xs text-slate-500">All active members checked in within the last 14 days 🎉</div>
              ` : atRiskMembers.slice(0, 5).map(({ member: m, daysAbsent, lastVisitDate }) => {
                const waMissYou = buildWhatsAppLink(m.phone, `Hi ${m.fullName}! We noticed you haven't trained at ${gym.gymName} in ${daysAbsent} days. Everything okay? Drop in for a workout today or ping us if you need a fresh routine!`);
                return `
                  <div class="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-800/60 border border-white/5 hover:border-rose-500/30 transition-all">
                    <div class="min-w-0">
                      <div class="text-xs sm:text-sm font-bold text-white truncate">${escapeHtml(m.fullName)}</div>
                      <div class="text-[11px] text-rose-300 font-semibold truncate">
                        ${daysAbsent}d absent • ${lastVisitDate ? `Last: ${escapeHtml(lastVisitDate)}` : 'No visits yet'}
                      </div>
                    </div>
                    <div class="flex items-center gap-1.5 shrink-0">
                      ${waMissYou ? `<a href="${waMissYou}" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30" title="Send WhatsApp Check-In">Nudge WA</a>` : ''}
                      <a href="#/communications?member=${encodeURIComponent(m.memberId)}" class="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-slate-700 hover:bg-slate-600 text-white">Chat</a>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>

          ${isOwner ? `
            <div class="p-4 sm:p-6 rounded-2xl border border-white/10 relative overflow-hidden" style="background: radial-gradient(circle at top right, rgba(6,182,212,0.15), transparent 70%), #0f172a;">
              <div class="flex items-center gap-3 mb-2">
                <span class="material-symbols-outlined text-cyan-400 text-2xl">verified_user</span>
                <h4 class="text-base font-bold text-white">White-Label Brand Edition</h4>
              </div>
              <p class="text-xs text-slate-300 leading-relaxed mb-4">
                ${gym.branding.isWhiteLabelActive
                  ? 'Your gym custom logo, brand colors, custom subdomain, and branded member app icon are fully active.'
                  : 'Upgrade to White-Label Pro to display your own custom logo, custom colors, and provide members with a branded mobile app.'}
              </p>
              <div class="flex items-center gap-4 flex-wrap">
                <a href="#/whitelabel" class="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-400 hover:text-cyan-300 hover:underline">
                  <span>White-Label Studio</span>
                  <span class="material-symbols-outlined text-sm">arrow_forward</span>
                </a>
                <a href="#/settings?tab=gym" class="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400 hover:text-emerald-300 hover:underline">
                  <span>Gym Hours, Address &amp; UPI Settings</span>
                  <span class="material-symbols-outlined text-sm">settings</span>
                </a>
              </div>
            </div>
          ` : ''}
        </div>
      </div>

      ${isLive && isOwner && gym.gymId ? `
        <!-- Staff / Receptionist Access Provisioning Modal -->
        <div id="modal-manage-staff" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div class="bg-slate-900 border border-violet-500/30 rounded-2xl w-full max-w-lg shadow-2xl animate-scaleUp max-h-[90vh] overflow-y-auto">
            <div class="p-5 border-b border-white/5 flex items-center justify-between">
              <div>
                <h3 class="text-base font-extrabold text-white flex items-center gap-2">
                  <span class="material-symbols-outlined text-violet-400">badge</span>
                  <span>Team &amp; Front-Desk Staff Logins</span>
                </h3>
                <p class="text-xs text-slate-400 mt-0.5">
                  Staff seats: ${activeStaffCount}${maxStaff > 0 ? ` / ${maxStaff}` : ' (Unlimited)'} on ${tierInfo.label}
                </p>
              </div>
              <button type="button" class="btn-close-staff-modal p-1.5 rounded-lg text-slate-400 hover:text-white">
                <span class="material-symbols-outlined">close</span>
              </button>
            </div>

            <div class="p-5 space-y-5 text-xs">
              ${staffLimitReached ? `
                <div class="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300">
                  Staff seat limit (${maxStaff}) reached for your ${tierInfo.label} plan. Upgrade plan or disable an existing staff seat below.
                </div>
              ` : `
              <form id="form-add-staff" class="space-y-3 p-4 rounded-xl bg-slate-950/70 border border-white/5">
                <div class="font-bold text-white text-xs">Add Team Login (Receptionist or Coach)</div>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label class="block text-slate-400 mb-1">Staff Role *</label>
                    <select id="staff-role" class="w-full px-3 py-2 bg-slate-900 border border-white/10 rounded-lg text-white focus:outline-none focus:border-violet-500">
                      <option value="receptionist">Receptionist (Desk &amp; POS)</option>
                      <option value="trainer">Coach / Trainer (Routines &amp; PT)</option>
                    </select>
                  </div>
                  <div>
                    <label class="block text-slate-400 mb-1">Full Name *</label>
                    <input type="text" id="staff-full-name" required placeholder="Pooja / Coach Arjun" class="w-full px-3 py-2 bg-slate-900 border border-white/10 rounded-lg text-white focus:outline-none focus:border-violet-500" />
                  </div>
                  <div>
                    <label class="block text-slate-400 mb-1">Phone</label>
                    <input type="tel" id="staff-phone" placeholder="9876500002" class="w-full px-3 py-2 bg-slate-900 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-violet-500" />
                  </div>
                </div>
                <div>
                  <label class="block text-slate-400 mb-1">Work Email *</label>
                  <input type="email" id="staff-email" required placeholder="staff@yourgym.com" class="w-full px-3 py-2 bg-slate-900 border border-white/10 rounded-lg text-white focus:outline-none focus:border-violet-500" />
                </div>
                <div>
                  <label class="block text-slate-400 mb-1">Initial Login Password <span class="text-slate-500">(optional, min 6 chars)</span></label>
                  <input type="password" id="staff-password" minlength="6" autocomplete="new-password" placeholder="Leave blank for Google Sign-In invite" class="w-full px-3 py-2 bg-slate-900 border border-white/10 rounded-lg text-white focus:outline-none focus:border-violet-500" />
                </div>
                <button type="submit" id="btn-submit-staff" class="w-full py-2.5 rounded-xl font-bold bg-violet-500 hover:bg-violet-400 text-white transition-all">
                  Create Team Account
                </button>
              </form>
              `}

              <div>
                <div class="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Staff Accounts (${staffList.length}) &amp; Pending Invites (${pendingInvites.length})
                </div>
                <div class="space-y-2 max-h-48 overflow-y-auto">
                  ${staffList.map(u => `
                    <div class="p-2.5 rounded-xl bg-slate-950/60 border border-white/5 flex items-center justify-between gap-2">
                      <div class="min-w-0">
                        <div class="font-bold text-white truncate">${escapeHtml(u.fullName)}</div>
                        <div class="text-[11px] text-slate-400 truncate">${escapeHtml(u.email)}</div>
                      </div>
                      <div class="flex items-center gap-1.5 shrink-0">
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${u.status === 'disabled' ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30' : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'}">${u.status === 'disabled' ? 'DISABLED' : escapeHtml(u.role)}</span>
                        ${(u.role === 'receptionist' || u.role === 'trainer') ? `
                          <button type="button" class="btn-toggle-staff-status px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-white/10" data-uid="${escapeHtml(u.uid)}" data-status="${escapeHtml(u.status || 'active')}">
                            ${u.status === 'disabled' ? 'Enable' : 'Disable'}
                          </button>
                        ` : ''}
                      </div>
                    </div>
                  `).join('')}
                  ${pendingInvites.map(inv => `
                    <div class="p-2.5 rounded-xl bg-slate-950/60 border border-amber-500/20 flex items-center justify-between">
                      <div>
                        <div class="font-bold text-white">${escapeHtml(inv.fullName)}</div>
                        <div class="text-[11px] text-slate-400">${escapeHtml(inv.email)}</div>
                      </div>
                      <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">INVITED (${escapeHtml(inv.role)})</span>
                    </div>
                  `).join('')}
                  ${staffList.length === 0 && pendingInvites.length === 0 ? '<div class="text-slate-500 py-2 text-center">No additional staff logins yet.</div>' : ''}
                </div>
              </div>
            </div>
          </div>
        </div>
      ` : ''}
    </div>
  `;
}

export function initDashboardEvents() {
  const modal = document.getElementById('modal-manage-staff');
  const btnOpen = document.getElementById('btn-open-staff-modal');
  const form = document.getElementById('form-add-staff');

  btnOpen?.addEventListener('click', () => modal?.classList.remove('hidden'));
  document.querySelectorAll('.btn-close-staff-modal').forEach(b => {
    b.addEventListener('click', () => modal?.classList.add('hidden'));
  });
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) modal.classList.add('hidden');
  });

  document.querySelectorAll('.btn-toggle-staff-status').forEach(btn => {
    btn.addEventListener('click', async () => {
      const uid = btn.getAttribute('data-uid');
      const curStatus = btn.getAttribute('data-status');
      const nextStatus = curStatus === 'disabled' ? 'active' : 'disabled';
      try {
        await auth.toggleStaffStatus(uid, nextStatus);
        showToast(`Staff account ${nextStatus === 'disabled' ? 'disabled' : 'enabled'}.`, 'info');
        window.fitpulseRefreshView?.();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const gym = store.getActiveGym();
    const staffRole = document.getElementById('staff-role')?.value === ROLES.TRAINER ? ROLES.TRAINER : ROLES.RECEPTIONIST;
    const fullName = document.getElementById('staff-full-name')?.value?.trim() || '';
    const phone = document.getElementById('staff-phone')?.value?.trim() || '';
    const email = document.getElementById('staff-email')?.value?.trim() || '';
    const password = document.getElementById('staff-password')?.value || '';
    const submitBtn = document.getElementById('btn-submit-staff');

    if (password && password.length < 6) {
      showToast('Password must be at least 6 characters.', 'warning');
      return;
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Creating...';
    }

    try {
      const res = await auth.provisionAccount({
        fullName,
        email,
        password,
        phone,
        role: staffRole,
        gymId: gym.gymId
      });
      const roleTitle = staffRole === ROLES.TRAINER ? 'Trainer / Coach' : 'Receptionist';
      showToast(
        res.mode === 'created'
          ? `${roleTitle} login created for ${res.email}!`
          : `Google Sign-In invite sent for ${res.email} (${roleTitle})!`,
        'success'
      );
      modal?.classList.add('hidden');
      window.fitpulseRefreshView?.();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Create Team Account';
      }
    }
  });
}
