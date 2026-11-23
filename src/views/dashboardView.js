import { store } from '../services/store.js';
import { SUBSCRIPTION_TIERS, getTierLabel, getTierBadge, isAtMemberLimit } from '../config/features.js';
import { auth } from '../services/auth.js';

export function renderDashboard() {
  const gym = store.getActiveGym();
  const kpis = store.getDashboardKPIs();
  const todayAttendance = store.getTodayAttendance();
  const primaryColor = gym.branding.primaryColor || '#10b981';
  const sub = gym.subscriptionTier || {};
  const tierInfo = SUBSCRIPTION_TIERS[sub.tier] || SUBSCRIPTION_TIERS['standard'];
  const atLimit = isAtMemberLimit(gym, kpis.totalMembers);
  const daysToExpiry = sub.expiresAt ? Math.ceil((new Date(sub.expiresAt) - new Date()) / (1000*60*60*24)) : null;
  const isTrialMode = sub.status === 'trial';
  const isSuspended = sub.status === 'suspended';

  return `
    <div class="flex flex-col w-full gap-6 pb-12 animate-fadeIn">
      <!-- Operational Header & Facility Status -->
      <div class="flex flex-col xl:flex-row xl:items-center justify-between gap-4 p-6 rounded-2xl relative overflow-hidden shadow-lg border border-white/5" style="background: linear-gradient(135deg, #0f172a 0%, #171f33 100%);">
        <div class="flex flex-col gap-1 z-10">
          <div class="flex items-center gap-3 flex-wrap">
            <h1 class="text-2xl xl:text-3xl font-extrabold text-white tracking-tight">Good Day, ${store.data.currentUser.fullName} 👋</h1>
            <span class="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider" style="background: rgba(16, 185, 129, 0.15); color: ${primaryColor};">
              <span class="w-2 h-2 rounded-full animate-pulse" style="background: ${primaryColor};"></span>
              <span>Terminal #01 Active</span>
            </span>
            <span class="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md border ${getTierBadge(sub.tier)}">${tierInfo.label}</span>
          </div>
          <p class="text-sm text-slate-400">Managing <strong class="text-white">${gym.gymName}</strong> (${gym.address.city}).</p>
        </div>

        <div class="flex items-center gap-3 z-10 flex-wrap">
          <a href="#/checkin" class="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-slate-950 transition-all transform active:scale-95 shadow-md shadow-emerald-500/20" style="background: ${primaryColor};">
            <span class="material-symbols-outlined text-lg">bolt</span>
            <span>Fast Check-In Desk</span>
          </a>
          <a href="#/billing" class="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-slate-800 hover:bg-slate-700 text-white border border-white/10 transition-colors">
            <span class="material-symbols-outlined text-lg">point_of_sale</span>
            <span>Record Payment</span>
          </a>
          <a href="#/members" class="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-slate-800 hover:bg-slate-700 text-white border border-white/10 transition-colors">
            <span class="material-symbols-outlined text-lg">person_add</span>
            <span>New Member</span>
          </a>
        </div>
      </div>

      <!-- Top KPI Stat Cards -->
      <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div class="bg-slate-900/90 border border-white/5 p-5 rounded-2xl flex flex-col justify-between hover:border-emerald-500/30 transition-all group cursor-pointer" onclick="window.location.hash='#/members'">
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

        <div class="bg-slate-900/90 border border-white/5 p-5 rounded-2xl flex flex-col justify-between hover:border-cyan-500/30 transition-all group cursor-pointer" onclick="window.location.hash='#/checkin'">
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
            <span class="material-symbols-outlined text-sm">schedule</span>
            <span>Peak front desk hours active</span>
          </div>
        </div>

        <div class="bg-slate-900/90 border border-white/5 p-5 rounded-2xl flex flex-col justify-between hover:border-emerald-500/30 transition-all group cursor-pointer" onclick="window.location.hash='#/reports'">
          <div class="flex items-start justify-between">
            <div>
              <span class="text-xs uppercase tracking-wider text-slate-400 font-bold">Confirmed Collections</span>
              <h2 class="text-3xl font-extrabold text-white mt-1">₹${kpis.monthlyCollectionsRupees.toLocaleString('en-IN')}</h2>
            </div>
            <div class="p-3 rounded-xl bg-emerald-500/10 text-emerald-400 group-hover:scale-110 transition-transform">
              <span class="material-symbols-outlined">payments</span>
            </div>
          </div>
          <div class="flex items-center gap-1.5 mt-4 text-xs text-slate-400"><span>Reconciled source receipts</span></div>
        </div>

        <div class="bg-slate-900/90 border border-white/5 p-5 rounded-2xl flex flex-col justify-between hover:border-amber-500/30 transition-all group cursor-pointer" onclick="window.location.hash='#/billing'">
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
      </div>

      <!-- Main Operational Split Section -->
      <!-- Subscription Alert Banners -->
      ${isSuspended ? `
      <div class="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center gap-3">
        <span class="material-symbols-outlined text-rose-400 text-2xl">block</span>
        <div>
          <div class="font-bold text-rose-400 text-sm">Account Suspended</div>
          <div class="text-xs text-rose-300/70 mt-0.5">${sub.suspendedReason || 'Contact FitPulse support.'} — <a href="mailto:support@fitpulse.app" class="underline">support@fitpulse.app</a></div>
        </div>
      </div>` : ''}

      ${isTrialMode && sub.trialEndsAt ? `
      <div class="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-3 flex-wrap">
        <div class="flex items-center gap-3">
          <span class="material-symbols-outlined text-amber-400 text-2xl">schedule</span>
          <div>
            <div class="font-bold text-amber-400 text-sm">Free Trial Active — ${Math.max(0, Math.ceil((new Date(sub.trialEndsAt) - new Date()) / (1000*60*60*24)))} days remaining</div>
            <div class="text-xs text-amber-300/70 mt-0.5">Trial ends on ${sub.trialEndsAt}. Upgrade to keep your data and unlock all features.</div>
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

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div class="lg:col-span-7 bg-slate-900/80 border border-white/5 rounded-2xl p-6 shadow-md flex flex-col">
          <div class="flex items-center justify-between pb-4 border-b border-white/5 mb-4">
            <div class="flex items-center gap-2.5">
              <span class="w-2.5 h-2.5 rounded-full animate-ping bg-emerald-400"></span>
              <h3 class="text-lg font-bold text-white">Today's Check-In Log</h3>
              <span class="px-2 py-0.5 rounded-full text-xs font-bold bg-slate-800 text-slate-300">${todayAttendance.length} visits</span>
            </div>
            <a href="#/checkin" class="text-xs font-semibold text-emerald-400 hover:underline flex items-center gap-1">
              Open Check-in Terminal <span class="material-symbols-outlined text-sm">arrow_forward</span>
            </a>
          </div>

          <div class="overflow-x-auto flex-1">
            ${todayAttendance.length === 0 ? `
              <div class="flex flex-col items-center justify-center py-12 text-center">
                <span class="material-symbols-outlined text-slate-700 text-5xl mb-3">how_to_reg</span>
                <div class="text-sm font-semibold text-slate-500">No check-ins recorded yet today</div>
                <div class="text-xs text-slate-600 mt-1">Members will appear here once they check in.</div>
                <a href="#/checkin" class="mt-4 px-4 py-2 rounded-lg text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20 transition-colors">Open Check-In Desk</a>
              </div>
            ` : `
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
                        <div class="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center text-xs text-emerald-400 font-bold border border-white/10">${att.memberName.charAt(0)}</div>
                        ${att.memberName}
                      </td>
                      <td class="py-3 px-3 font-mono text-xs text-slate-400">${att.memberId}</td>
                      <td class="py-3 px-3 text-slate-300 font-medium">${att.checkInTime}</td>
                      <td class="py-3 px-3">
                        ${att.overrideUsed
                          ? '<span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/10 text-amber-400 border border-amber-500/30">OVERRIDE</span>'
                          : '<span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">VERIFIED 🟢</span>'}
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            `}
          </div>
        </div>

        <div class="lg:col-span-5 flex flex-col gap-6">
          <div class="bg-slate-900/80 border border-white/5 rounded-2xl p-6 shadow-md">
            <div class="flex items-center justify-between pb-4 border-b border-white/5 mb-4">
              <div class="flex items-center gap-2">
                <span class="material-symbols-outlined text-amber-400 text-xl">warning</span>
                <h3 class="text-lg font-bold text-white">Expiring Within 7 Days</h3>
              </div>
              <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300">${kpis.expiringSoonMembers.length} Members</span>
            </div>
            <div class="flex flex-col gap-3">
              ${kpis.expiringSoonMembers.length === 0 ? `
                <div class="flex flex-col items-center py-6 text-center">
                  <span class="material-symbols-outlined text-slate-700 text-4xl mb-2">celebration</span>
                  <div class="text-sm text-slate-500">No subscriptions expiring soon.</div>
                </div>
              ` : kpis.expiringSoonMembers.map(m => `
                <div class="flex items-center justify-between p-3 rounded-xl bg-slate-800/60 border border-white/5 hover:border-amber-500/30 transition-all">
                  <div class="flex items-center gap-3">
                    <img src="${m.photoUrl || ''}" class="w-10 h-10 rounded-full object-cover border border-white/10" alt="${m.fullName}" onerror="this.style.display='none'"/>
                    <div>
                      <div class="text-sm font-bold text-white">${m.fullName}</div>
                      <div class="text-xs text-amber-400 font-semibold">${m.currentSubscription.planName} • Expires in ${m.currentSubscription.daysRemaining} days</div>
                    </div>
                  </div>
                  <a href="#/billing" class="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-colors shrink-0">Renew</a>
                </div>
              `).join('')}
            </div>
          </div>

          <div class="p-6 rounded-2xl border border-white/10 relative overflow-hidden" style="background: radial-gradient(circle at top right, rgba(6,182,212,0.15), transparent 70%), #0f172a;">
            <div class="flex items-center gap-3 mb-2">
              <span class="material-symbols-outlined text-cyan-400 text-2xl">verified_user</span>
              <h4 class="text-base font-bold text-white">White-Label Brand Edition</h4>
            </div>
            <p class="text-xs text-slate-300 leading-relaxed mb-4">
              ${gym.branding.isWhiteLabelActive
                ? 'Your gym custom logo, brand colors, custom subdomain, and branded member app icon are fully active.'
                : 'Upgrade to White-Label Pro to display your own custom logo, custom colors, and provide members with a branded mobile app.'}
            </p>
            <a href="#/whitelabel" class="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-400 hover:text-cyan-300 hover:underline">
              <span>Customize Branding & Settings</span>
              <span class="material-symbols-outlined text-sm">arrow_forward</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  `;
}

export function initDashboardEvents() {
  // KPI cards use onclick attributes for navigation - no additional binding needed
}
