// Super Admin / Platform Developer Control Center
// Full SaaS management: gym provisioning, subscription control, feature overrides, platform analytics

import { isLiveFirebaseConfigured } from '../config/firebase.js';
import { store } from '../services/store.js';
import { auth, ROLES } from '../services/auth.js';
import { SUBSCRIPTION_TIERS, FEATURE_MATRIX, getTierLabel, getTierBadge } from '../config/features.js';
import { escapeHtml, sanitizeHexColor, validatePasswordStrength } from '../utils/media.js';

const ACTIVE_OVERRIDE_FEATURES = [
  { key: 'whiteLabel', label: 'White-Label Branding (Custom Logo, Colors, Topbar & Branded Portal)' },
  { key: 'csvExport', label: 'CSV Data Exports (Members, Attendance & Payments)' },
  { key: 'basicReports', label: 'Reports & Analytics Module' },
  { key: 'expenses', label: 'Facility Expenses & Net Profit Tracking' },
  { key: 'memberPlans', label: 'Membership Plans Management' },
  { key: 'memberPortal', label: 'Member Self-Service Portal Access' },
  { key: 'multiStaff', label: 'Multi-Staff Accounts Limit Override' },
  { key: 'billing', label: 'POS Billing & Receipt Terminal' },
  { key: 'checkIn', label: 'Fast Check-In Desk Terminal' },
  { key: 'memberDirectory', label: 'Members Directory Access' }
];

export function renderSuperAdmin() {
  if (!auth.isSuperAdmin()) {
    return `
      <div class="flex flex-col items-center justify-center min-h-[460px] text-center p-8 animate-fadeIn">
        <div class="w-20 h-20 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center mb-6">
          <span class="material-symbols-outlined text-rose-400 text-4xl">gpp_bad</span>
        </div>
        <h2 class="text-xl font-extrabold text-white mb-2">Platform Access Denied</h2>
        <p class="text-sm text-slate-400 max-w-sm mb-4">This area is restricted to FitPulse Platform Developers only. Your session does not have super-admin privileges.</p>
        <a href="#/dashboard" class="px-5 py-2.5 rounded-xl text-sm font-bold bg-slate-800 hover:bg-slate-700 text-white border border-white/10">Return to Dashboard</a>
      </div>
    `;
  }

  const allGyms = store.getAllGyms();
  const { totalMRR, breakdown } = store.getPlatformMRR();
  const tierPrices = { trial: 0, standard: 999, professional: 1999, white_label_pro: 2499 };

  // Platform Stats
  const totalGyms = allGyms.length;
  const activeGyms = allGyms.filter(g => g.subscriptionTier?.status === 'active').length;
  const trialGyms = allGyms.filter(g => g.subscriptionTier?.status === 'trial').length;
  const suspendedGyms = allGyms.filter(g => g.subscriptionTier?.status === 'suspended').length;
  const totalMembers = store.data.members.length;

  const tierOrder = ['trial', 'standard', 'professional', 'white_label_pro'];
  const tierCounts = {};
  tierOrder.forEach(t => { tierCounts[t] = allGyms.filter(g => g.subscriptionTier?.tier === t).length; });

  return `
    <div class="animate-fadeIn space-y-6 pb-10">
      <!-- Header -->
      <div class="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div class="flex items-center gap-2 mb-1">
            <span class="material-symbols-outlined text-violet-400 text-lg">admin_panel_settings</span>
            <span class="text-xs font-bold text-violet-400 tracking-wider uppercase">Platform Developer Console</span>
          </div>
          <h1 class="text-2xl font-extrabold text-white">FitPulse SaaS Control Center</h1>
          <p class="text-sm text-slate-400 mt-1">Manage gym workspaces, subscriptions, features &amp; platform analytics</p>
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          <button id="btn-open-bulk-logins" class="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 transition-all">
            <span class="material-symbols-outlined text-base">key</span>
            <span>Issue Temp Logins</span>
          </button>
          ${isLiveFirebaseConfigured() ? `
            <button id="btn-add-super-admin" class="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/30 transition-all">
              <span class="material-symbols-outlined text-base">group_add</span>
              <span>+ Add Super Admin (Team)</span>
            </button>
          ` : ''}
          <button id="btn-provision-gym" class="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold brand-accent-btn transition-all shadow-sm">
            <span class="material-symbols-outlined text-base">add_business</span>
            Provision New Gym
          </button>
        </div>
      </div>

      ${isLiveFirebaseConfigured() && totalGyms === 0 ? `
        <div class="p-5 rounded-2xl bg-gradient-to-r from-violet-500/10 via-emerald-500/10 to-cyan-500/10 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 class="text-sm font-extrabold text-white flex items-center gap-2">
              <span class="material-symbols-outlined text-emerald-400 text-lg">cloud_upload</span>
              Cloud Firestore is Ready &amp; Empty
            </h3>
            <p class="text-xs text-slate-300 mt-1">
              Load the 3 starter gyms (Iron Forge, Metro Fitness, Apex) into Firestore to test immediately, or click <strong>Provision New Gym</strong> above.
            </p>
          </div>
          <button id="btn-seed-firestore-gyms" class="px-4 py-2.5 rounded-xl text-xs font-bold brand-accent-btn transition-all shrink-0">
            Load Starter Gyms to Firestore
          </button>
        </div>
      ` : ''}

      <!-- Platform KPIs -->
      <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
        ${[
          { label: 'Total Gyms', value: totalGyms, icon: 'store', hoverCls: 'hover:border-violet-500/30', bgCls: 'bg-violet-500/10', textCls: 'text-violet-400', showAction: false, sub: `${activeGyms} active • ${suspendedGyms} suspended` },
          { label: 'Platform MRR', value: `₹${totalMRR.toLocaleString('en-IN')}`, icon: 'payments', hoverCls: 'hover:border-emerald-500/30', bgCls: 'bg-emerald-500/10', textCls: 'text-emerald-400', showAction: false, sub: 'Monthly Recurring Revenue' },
          { label: 'Trial Gyms', value: trialGyms, icon: 'schedule', hoverCls: 'hover:border-amber-500/30', bgCls: 'bg-amber-500/10', textCls: 'text-amber-400', showAction: trialGyms > 0, sub: 'Need conversion' },
          { label: 'Active Gym Members', value: store.getMembers().length, icon: 'group', hoverCls: 'hover:border-cyan-500/30', bgCls: 'bg-cyan-500/10', textCls: 'text-cyan-400', showAction: false, sub: `In ${escapeHtml(store.getActiveGym().gymName)}` }
        ].map(kpi => `
          <div class="bg-slate-900 border border-white/5 rounded-2xl p-4 ${kpi.hoverCls} transition-colors">
            <div class="flex items-start justify-between mb-3">
              <span class="p-2 rounded-xl ${kpi.bgCls}">
                <span class="material-symbols-outlined ${kpi.textCls} text-xl">${kpi.icon}</span>
              </span>
              ${kpi.showAction ? `<span class="text-[10px] font-bold text-amber-400 bg-amber-500/10 border border-amber-500/30 px-1.5 py-0.5 rounded-full">Action Needed</span>` : ''}
            </div>
            <div class="text-2xl font-extrabold text-white">${kpi.value}</div>
            <div class="text-xs text-slate-500 mt-1">${kpi.label}</div>
            <div class="text-[11px] text-slate-600 mt-0.5">${kpi.sub}</div>
          </div>
        `).join('')}
      </div>

      <!-- MRR Breakdown by Tier -->
      <div class="bg-slate-900 border border-white/5 rounded-2xl p-5">
        <h3 class="text-sm font-bold text-white mb-4 flex items-center gap-2">
          <span class="material-symbols-outlined text-emerald-400 text-base">bar_chart</span>
          Revenue Breakdown by Plan Tier
        </h3>
        <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
          ${tierOrder.map(tierId => {
            const info = SUBSCRIPTION_TIERS[tierId];
            const count = tierCounts[tierId] || 0;
            const rev = breakdown[tierId] || 0;
            return `
              <div class="p-3 rounded-xl bg-slate-950/50 border border-white/5">
                <div class="flex items-center gap-2 mb-2">
                  <span class="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full border ${info.badgeClass}">${info.shortLabel}</span>
                </div>
                <div class="text-xl font-extrabold text-white">${count}</div>
                <div class="text-xs text-slate-500">gym${count !== 1 ? 's' : ''}</div>
                <div class="text-xs text-emerald-400 mt-1 font-bold">₹${rev.toLocaleString('en-IN')}/mo</div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <!-- Gym Management Table -->
      <div class="bg-slate-900 border border-white/5 rounded-2xl overflow-hidden">
        <div class="p-5 border-b border-white/5 flex items-center justify-between gap-3 flex-wrap">
          <h3 class="text-sm font-bold text-white flex items-center gap-2">
            <span class="material-symbols-outlined text-violet-400 text-base">manage_accounts</span>
            All Gym Workspaces
          </h3>
          <!-- Filter -->
          <div class="flex items-center gap-2">
            <select id="sa-filter-status" class="bg-slate-800 border border-white/10 text-slate-300 text-xs rounded-xl px-3 py-1.5 focus:outline-none focus:border-violet-500/50">
              <option value="">All Status</option>
              <option value="active">Active</option>
              <option value="trial">Trial</option>
              <option value="suspended">Suspended</option>
            </select>
            <select id="sa-filter-tier" class="bg-slate-800 border border-white/10 text-slate-300 text-xs rounded-xl px-3 py-1.5 focus:outline-none focus:border-violet-500/50">
              <option value="">All Tiers</option>
              ${tierOrder.map(t => `<option value="${t}">${SUBSCRIPTION_TIERS[t].label}</option>`).join('')}
            </select>
          </div>
        </div>

        <div id="sa-gym-table" class="divide-y divide-white/5">
          ${renderGymRows(allGyms)}
        </div>
      </div>

      <!-- Feature Override Panel -->
      <div class="bg-slate-900 border border-violet-500/20 rounded-2xl p-5">
        <div class="flex items-center gap-2 mb-4">
          <span class="material-symbols-outlined text-violet-400 text-base">tune</span>
          <h3 class="text-sm font-bold text-white">Per-Gym Feature Override</h3>
          <span class="text-[10px] text-slate-500 ml-auto">Override individual features regardless of subscription tier</span>
        </div>

        <div class="grid md:grid-cols-2 gap-4">
          <div>
            <label class="text-xs text-slate-400 mb-1 block">Select Gym</label>
            <select id="sa-override-gym" class="w-full bg-slate-800 border border-white/10 text-slate-200 text-sm rounded-xl px-3 py-2 focus:outline-none focus:border-violet-500/50">
              ${allGyms.map(g => `<option value="${escapeHtml(g.gymId)}">${escapeHtml(g.gymName)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="text-xs text-slate-400 mb-1 block">Feature to Override (Active Platform Modules)</label>
            <select id="sa-override-feature" class="w-full bg-slate-800 border border-white/10 text-slate-200 text-sm rounded-xl px-3 py-2 focus:outline-none focus:border-violet-500/50">
              ${ACTIVE_OVERRIDE_FEATURES.filter(f => f.key in FEATURE_MATRIX).map(f => `<option value="${f.key}">${f.label}</option>`).join('')}
            </select>
          </div>
        </div>

        <div id="sa-override-current" class="mt-3 text-xs text-slate-500">Select a gym to see current feature overrides</div>

        <div class="flex gap-2 mt-3">
          <button id="btn-override-enable" class="flex-1 py-2 rounded-xl text-xs font-bold bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 transition-colors flex items-center justify-center gap-1.5">
            <span class="material-symbols-outlined text-sm">check_circle</span> Enable Feature
          </button>
          <button id="btn-override-disable" class="flex-1 py-2 rounded-xl text-xs font-bold bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 transition-colors flex items-center justify-center gap-1.5">
            <span class="material-symbols-outlined text-sm">block</span> Disable Feature
          </button>
          <button id="btn-override-remove" class="py-2 px-4 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-400 border border-white/10 transition-colors">
            Reset
          </button>
        </div>
      </div>

      <!-- Platform Developer Team (Multiple Super Admins) -->
      ${isLiveFirebaseConfigured() ? `
        <div class="bg-slate-900 border border-cyan-500/20 rounded-2xl p-5">
          <div class="flex items-center justify-between gap-3 flex-wrap mb-4">
            <div class="flex items-center gap-2">
              <span class="material-symbols-outlined text-cyan-400 text-base">shield_person</span>
              <h3 class="text-sm font-bold text-white">Platform Developer Team (Super Admins)</h3>
            </div>
            <button type="button" id="btn-add-super-admin-inline" class="px-3 py-1.5 rounded-xl text-xs font-bold bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30">
              + Add Co-Developer / Super Admin
            </button>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            ${store.getPlatformAdmins().map(admin => {
              const isSelf = admin.uid === auth.getCurrentUser()?.uid;
              return `
                <div class="p-3.5 rounded-xl bg-slate-950/70 border border-white/5 flex items-center justify-between gap-2">
                  <div class="min-w-0">
                    <div class="font-bold text-white truncate">${escapeHtml(admin.fullName)} ${isSelf ? '<span class="text-[10px] text-emerald-400">(You)</span>' : ''}</div>
                    <div class="text-[11px] text-slate-400 truncate">${escapeHtml(admin.email)}</div>
                  </div>
                  <div class="flex items-center gap-1.5 shrink-0">
                    <span class="px-2 py-0.5 rounded-full text-[9px] font-bold ${admin.status === 'disabled' ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30' : 'bg-violet-500/15 text-violet-300 border border-violet-500/30'}">
                      ${admin.status === 'disabled' ? 'DISABLED' : 'SUPER ADMIN'}
                    </span>
                    ${!isSelf ? `
                      <button type="button" class="btn-toggle-superadmin-status px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-white/10" data-uid="${escapeHtml(admin.uid)}" data-status="${admin.status || 'active'}">
                        ${admin.status === 'disabled' ? 'Enable' : 'Disable'}
                      </button>
                    ` : ''}
                  </div>
                </div>
              `;
            }).join('')}
            ${store.getPlatformInvites().map(inv => `
              <div class="p-3.5 rounded-xl bg-slate-950/70 border border-amber-500/20 flex items-center justify-between gap-2">
                <div class="min-w-0">
                  <div class="font-bold text-white truncate">${escapeHtml(inv.fullName)}</div>
                  <div class="text-[11px] text-slate-400 truncate">${escapeHtml(inv.email)}</div>
                </div>
                <span class="px-2 py-0.5 rounded-full text-[9px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 shrink-0">INVITED (GOOGLE)</span>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}

      <!-- Audit Log -->
      <div class="bg-slate-900 border border-white/5 rounded-2xl p-5">
        <h3 class="text-sm font-bold text-white mb-4 flex items-center gap-2">
          <span class="material-symbols-outlined text-slate-400 text-base">policy</span>
          Platform Audit Log
          <span class="text-[10px] text-slate-500 ml-auto">${store.data.auditLogs?.length || 0} entries</span>
        </h3>
        <div class="space-y-2 max-h-80 overflow-y-auto pr-1 scrollbar-thin">
          ${(store.data.auditLogs || []).slice(0, 25).map(log => `
            <div class="flex items-start gap-3 text-xs py-2 border-b border-white/5 last:border-0">
              <span class="text-slate-600 shrink-0 mt-0.5">${escapeHtml(log.timestamp)}</span>
              <div class="flex-1">
                <span class="font-bold text-white">${escapeHtml(log.actorName)}</span>
                <span class="text-slate-500 mx-1">·</span>
                <span class="text-violet-400 font-mono">${escapeHtml(log.action)}</span>
                ${log.details ? `<div class="text-slate-500 text-[11px] mt-0.5 break-words">${escapeHtml(log.details)}</div>` : ''}
              </div>
            </div>
          `).join('') || '<div class="text-slate-500 text-xs">No audit logs yet.</div>'}
        </div>
      </div>
    </div>

    <!-- Provision Gym Modal -->
    <div id="modal-provision-gym" class="hidden fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm">
      <div class="bg-slate-900 border border-violet-500/30 rounded-2xl w-full max-w-lg shadow-2xl animate-fadeIn max-h-[90vh] overflow-y-auto">
        <div class="p-4 sm:p-6 border-b border-white/5 flex items-center justify-between">
          <div>
            <h3 class="text-base font-extrabold text-white">Provision New Gym Workspace</h3>
            <p class="text-xs text-slate-400 mt-0.5">Creates a new tenant with 14-day free trial</p>
          </div>
          <button class="btn-close-modal p-2 hover:bg-slate-800 rounded-xl text-slate-400 hover:text-white transition-colors">
            <span class="material-symbols-outlined text-xl">close</span>
          </button>
        </div>
        <form data-prevent-submit="true" class="p-4 sm:p-6 space-y-4">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
            <div class="sm:col-span-2">
              <label class="text-xs text-slate-400 block mb-1">Gym / Business Name *</label>
              <input id="provision-gym-name" type="text" placeholder="e.g. FitZone Wellness Center" class="w-full bg-slate-800 border border-white/10 text-white text-sm rounded-xl px-3 py-2.5 placeholder-slate-600 focus:outline-none focus:border-violet-500/50">
            </div>
            <div>
              <label class="text-xs text-slate-400 block mb-1">Owner Name *</label>
              <input id="provision-owner-name" type="text" placeholder="e.g. Ravi Kapoor" class="w-full bg-slate-800 border border-white/10 text-white text-sm rounded-xl px-3 py-2.5 placeholder-slate-600 focus:outline-none focus:border-violet-500/50">
            </div>
            <div>
              <label class="text-xs text-slate-400 block mb-1">Owner Phone</label>
              <input id="provision-owner-phone" type="tel" placeholder="+91 98xxx xxxxx" class="w-full bg-slate-800 border border-white/10 text-white text-sm rounded-xl px-3 py-2.5 placeholder-slate-600 focus:outline-none focus:border-violet-500/50">
            </div>
            <div class="sm:col-span-2">
              <label class="text-xs text-slate-400 block mb-1">Owner Email *</label>
              <input id="provision-owner-email" type="email" autocomplete="email" placeholder="owner@gymname.com" class="w-full bg-slate-800 border border-white/10 text-white text-sm rounded-xl px-3 py-2.5 placeholder-slate-600 focus:outline-none focus:border-violet-500/50">
            </div>
            ${isLiveFirebaseConfigured() ? `
              <div class="sm:col-span-2">
                <label class="text-xs text-slate-400 block mb-1">Owner Initial Password <span class="text-slate-500">(optional, min 8 chars)</span></label>
                <input id="provision-owner-password" type="password" minlength="8" autocomplete="new-password" placeholder="Leave blank if owner will sign in via Google invite" class="w-full bg-slate-800 border border-white/10 text-white text-sm rounded-xl px-3 py-2.5 placeholder-slate-600 focus:outline-none focus:border-violet-500/50">
              </div>
            ` : ''}
            <div>
              <label class="text-xs text-slate-400 block mb-1">City</label>
              <input id="provision-city" type="text" placeholder="e.g. Pune" class="w-full bg-slate-800 border border-white/10 text-white text-sm rounded-xl px-3 py-2.5 placeholder-slate-600 focus:outline-none focus:border-violet-500/50">
            </div>
            <div>
              <label class="text-xs text-slate-400 block mb-1">Starting Plan</label>
              <select id="provision-tier" class="w-full bg-slate-800 border border-white/10 text-slate-200 text-sm rounded-xl px-3 py-2.5 focus:outline-none focus:border-violet-500/50">
                <option value="trial">Free Trial (14 days)</option>
                <option value="standard">Standard (₹999/mo)</option>
                <option value="professional">Professional (₹1,999/mo)</option>
                <option value="white_label_pro">White-Label Pro (₹2,499/mo)</option>
              </select>
            </div>
          </div>
        </form>
        <div class="p-4 sm:p-5 border-t border-white/5 flex flex-wrap gap-3">
          <button type="button" class="btn-close-modal flex-1 py-2.5 rounded-xl text-sm font-semibold text-slate-400 bg-slate-800 hover:bg-slate-700 border border-white/10">Cancel</button>
          <button type="button" id="btn-submit-provision" class="flex-1 py-2.5 rounded-xl text-sm font-bold brand-accent-btn transition-all">
            Create Workspace
          </button>
        </div>
      </div>
    </div>

    <!-- Subscription Edit Modal -->
    <div id="modal-edit-subscription" class="hidden fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm">
      <div class="bg-slate-900 border border-emerald-500/30 rounded-2xl w-full max-w-md shadow-2xl animate-fadeIn max-h-[90vh] overflow-y-auto">
        <div class="p-4 sm:p-6 border-b border-white/5 flex items-center justify-between">
          <div>
            <h3 class="text-base font-extrabold text-white">Edit Subscription</h3>
            <p id="sub-modal-gym-name" class="text-xs text-slate-400 mt-0.5"></p>
          </div>
          <button class="btn-close-modal p-2 hover:bg-slate-800 rounded-xl text-slate-400 hover:text-white">
            <span class="material-symbols-outlined text-xl">close</span>
          </button>
        </div>
        <div class="p-4 sm:p-6 space-y-4">
          <input type="hidden" id="sub-modal-gym-id">
          <div>
            <label class="text-xs text-slate-400 block mb-1">Subscription Tier</label>
            <select id="sub-modal-tier" class="w-full bg-slate-800 border border-white/10 text-slate-200 text-sm rounded-xl px-3 py-2.5 focus:outline-none focus:border-emerald-500/50">
              ${Object.entries(SUBSCRIPTION_TIERS).map(([id, info]) =>
                `<option value="${id}">${info.label} — ₹${info.priceMonthly}/mo</option>`
              ).join('')}
            </select>
          </div>
          <div>
            <label class="text-xs text-slate-400 block mb-1">Status</label>
            <select id="sub-modal-status" class="w-full bg-slate-800 border border-white/10 text-slate-200 text-sm rounded-xl px-3 py-2.5 focus:outline-none focus:border-emerald-500/50">
              <option value="active">Active</option>
              <option value="trial">Trial</option>
              <option value="suspended">Suspended</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
          <div>
            <label class="text-xs text-slate-400 block mb-1">Billing Cycle</label>
            <select id="sub-modal-billing" class="w-full bg-slate-800 border border-white/10 text-slate-200 text-sm rounded-xl px-3 py-2.5 focus:outline-none focus:border-emerald-500/50">
              <option value="monthly">Monthly</option>
              <option value="annual">Annual (10% discount)</option>
            </select>
          </div>
          <div>
            <label class="text-xs text-slate-400 block mb-1">Subscription Expires On</label>
            <input id="sub-modal-expiry" type="date" class="w-full bg-slate-800 border border-white/10 text-slate-200 text-sm rounded-xl px-3 py-2.5 focus:outline-none focus:border-emerald-500/50">
          </div>
          <div id="sub-modal-suspend-reason-wrap" class="hidden">
            <label class="text-xs text-slate-400 block mb-1">Suspension Reason</label>
            <input id="sub-modal-suspend-reason" type="text" placeholder="e.g. Payment overdue since Nov 2026" class="w-full bg-slate-800 border border-white/10 text-white text-sm rounded-xl px-3 py-2.5 placeholder-slate-600 focus:outline-none focus:border-rose-500/50">
          </div>
        </div>
        <div class="p-5 border-t border-white/5 flex gap-3">
          <button class="btn-close-modal flex-1 py-2.5 rounded-xl text-sm font-semibold text-slate-400 bg-slate-800 hover:bg-slate-700 border border-white/10">Cancel</button>
          <button id="btn-save-subscription" class="flex-1 py-2.5 rounded-xl text-sm font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-all">
            Save Changes
          </button>
        </div>
      </div>
    </div>

    <!-- Add Owner / Co-Owner Modal -->
    <div id="modal-add-owner" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
      <div class="bg-slate-900 border border-cyan-500/30 rounded-2xl w-full max-w-md shadow-2xl animate-fadeIn">
        <div class="p-6 border-b border-white/5 flex items-center justify-between">
          <div>
            <h3 class="text-base font-extrabold text-white">Add Gym Owner / Co-Owner</h3>
            <p id="owner-modal-gym-name" class="text-xs text-slate-400 mt-0.5"></p>
          </div>
          <button class="btn-close-modal p-2 hover:bg-slate-800 rounded-xl text-slate-400 hover:text-white">
            <span class="material-symbols-outlined text-xl">close</span>
          </button>
        </div>
        <form id="form-add-co-owner" class="p-6 space-y-3.5 text-xs">
          <input type="hidden" id="owner-modal-gym-id" />
          <div>
            <label class="text-slate-300 font-semibold block mb-1">Owner Full Name *</label>
            <input id="co-owner-name" type="text" required placeholder="e.g. Amit Verma" class="w-full bg-slate-800 border border-white/10 text-white rounded-xl px-3 py-2.5" />
          </div>
          <div>
            <label class="text-slate-300 font-semibold block mb-1">Owner Email *</label>
            <input id="co-owner-email" type="email" required placeholder="partner@gym.com" class="w-full bg-slate-800 border border-white/10 text-white rounded-xl px-3 py-2.5" />
          </div>
          <div>
            <label class="text-slate-300 font-semibold block mb-1">Owner Phone</label>
            <input id="co-owner-phone" type="tel" placeholder="+91 98765 00000" class="w-full bg-slate-800 border border-white/10 text-white font-mono rounded-xl px-3 py-2.5" />
          </div>
          ${isLiveFirebaseConfigured() ? `
            <div>
              <label class="text-slate-300 font-semibold block mb-1">Initial Login Password <span class="text-slate-500">(optional, min 8 chars)</span></label>
              <input id="co-owner-password" type="password" minlength="8" autocomplete="new-password" placeholder="Leave blank for Google Sign-In invite" class="w-full bg-slate-800 border border-white/10 text-white rounded-xl px-3 py-2.5" />
            </div>
          ` : ''}
          <div class="pt-3 border-t border-white/5 flex gap-3">
            <button type="button" class="btn-close-modal flex-1 py-2.5 rounded-xl font-semibold text-slate-400 bg-slate-800 hover:bg-slate-700 border border-white/10">Cancel</button>
            <button type="submit" id="btn-submit-co-owner" class="flex-1 py-2.5 rounded-xl font-bold bg-cyan-500 hover:bg-cyan-400 text-slate-950 transition-all">
              Add Gym Owner
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Add Platform Developer / Super Admin Modal -->
    <div id="modal-add-super-admin" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
      <div class="bg-slate-900 border border-cyan-500/30 rounded-2xl w-full max-w-md shadow-2xl animate-fadeIn">
        <div class="p-6 border-b border-white/5 flex items-center justify-between">
          <div>
            <h3 class="text-base font-extrabold text-white">Add Platform Super Admin</h3>
            <p class="text-xs text-slate-400 mt-0.5">Grants full Developer Console access across all gyms</p>
          </div>
          <button class="btn-close-modal p-2 hover:bg-slate-800 rounded-xl text-slate-400 hover:text-white">
            <span class="material-symbols-outlined text-xl">close</span>
          </button>
        </div>
        <form id="form-add-super-admin" class="p-6 space-y-3.5 text-xs">
          <div>
            <label class="text-slate-300 font-semibold block mb-1">Developer Full Name *</label>
            <input id="sa-team-name" type="text" required placeholder="e.g. Aman Ansari" class="w-full bg-slate-800 border border-white/10 text-white rounded-xl px-3 py-2.5" />
          </div>
          <div>
            <label class="text-slate-300 font-semibold block mb-1">Work / Google Email *</label>
            <input id="sa-team-email" type="email" required placeholder="teammate@gmail.com" class="w-full bg-slate-800 border border-white/10 text-white rounded-xl px-3 py-2.5" />
          </div>
          <div>
            <label class="text-slate-300 font-semibold block mb-1">Phone Number</label>
            <input id="sa-team-phone" type="tel" placeholder="+91 98765 00000" class="w-full bg-slate-800 border border-white/10 text-white font-mono rounded-xl px-3 py-2.5" />
          </div>
          <div>
            <label class="text-slate-300 font-semibold block mb-1">Initial Password <span class="text-slate-500">(optional, min 8 chars)</span></label>
            <input id="sa-team-password" type="password" minlength="8" autocomplete="new-password" placeholder="Leave blank so teammate can Sign in with Google" class="w-full bg-slate-800 border border-white/10 text-white rounded-xl px-3 py-2.5" />
          </div>
          <div class="pt-3 border-t border-white/5 flex gap-3">
            <button type="button" class="btn-close-modal flex-1 py-2.5 rounded-xl font-semibold text-slate-400 bg-slate-800 hover:bg-slate-700 border border-white/10">Cancel</button>
            <button type="submit" id="btn-submit-super-admin" class="flex-1 py-2.5 rounded-xl font-bold bg-cyan-500 hover:bg-cyan-400 text-slate-950 transition-all">
              Add Super Admin
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Bulk Issue Temporary Logins Modal (Owners + Existing Members) -->
    <div id="modal-bulk-temp-logins" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
      <div class="bg-slate-900 border border-emerald-500/30 rounded-2xl w-full max-w-2xl shadow-2xl animate-fadeIn max-h-[90vh] overflow-y-auto">
        <div class="p-6 border-b border-white/5 flex items-center justify-between">
          <div>
            <h3 class="text-base font-extrabold text-white flex items-center gap-2">
              <span class="material-symbols-outlined text-emerald-400">key</span>
              <span>Issue Temporary Passwords for Existing Owners &amp; Members</span>
            </h3>
            <p class="text-xs text-slate-400 mt-0.5">Creates real Firebase Auth logins for existing gyms and members without active logins yet</p>
          </div>
          <button class="btn-close-modal p-2 hover:bg-slate-800 rounded-xl text-slate-400 hover:text-white">
            <span class="material-symbols-outlined text-xl">close</span>
          </button>
        </div>
        <form id="form-bulk-temp-logins" class="p-6 space-y-4 text-xs">
          <label class="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 cursor-pointer text-slate-200">
            <input type="checkbox" id="cb-bulk-sa-random" checked class="mt-0.5 rounded bg-slate-950 border-emerald-500/40 text-emerald-500" />
            <span>
              <strong class="text-emerald-300 block">Generate unique cryptographically random 12-char password per user (Recommended)</strong>
              <span class="text-[11px] text-slate-400">Eliminates shared temporary passwords and enforces password change on first login.</span>
            </span>
          </label>
          <div id="bulk-sa-custom-pwds" class="hidden grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="text-slate-300 font-semibold block mb-1">Custom Owner Temp Password (min 8 chars)</label>
              <input id="bulk-temp-owner-pwd" type="text" minlength="8" placeholder=">= 8 char temporary password" class="w-full bg-slate-950 border border-white/10 text-emerald-300 font-mono rounded-xl px-3 py-2.5" />
            </div>
            <div>
              <label class="text-slate-300 font-semibold block mb-1">Custom Member Temp Password (min 8 chars)</label>
              <input id="bulk-temp-member-pwd" type="text" minlength="8" placeholder=">= 8 char temporary password" class="w-full bg-slate-950 border border-white/10 text-cyan-300 font-mono rounded-xl px-3 py-2.5" />
            </div>
          </div>

          <div class="flex items-center gap-6 flex-wrap text-slate-300">
            <label class="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" id="bulk-include-owners" checked class="rounded bg-slate-950 border-white/20" />
              <span>Provision Existing Gym Owners (${allGyms.length} gyms)</span>
            </label>
            <label class="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" id="bulk-include-members" checked class="rounded bg-slate-950 border-white/20" />
              <span>Provision All Existing Members (across all gyms)</span>
            </label>
          </div>

          <div class="flex items-center gap-3">
            <button type="submit" id="btn-run-bulk-logins" class="px-5 py-2.5 rounded-xl font-bold brand-accent-btn transition-all">
              Generate Temporary Logins Now
            </button>
            <button type="button" id="btn-copy-bulk-results" class="hidden px-4 py-2.5 rounded-xl font-bold bg-slate-800 hover:bg-slate-700 text-white border border-white/10">
              Copy All Credentials
            </button>
          </div>

          <div id="bulk-temp-results-wrap" class="hidden border-t border-white/5 pt-4 space-y-2">
            <div class="text-[11px] font-bold uppercase tracking-wider text-slate-400">Generated Credentials Report</div>
            <div class="overflow-x-auto max-h-64 overflow-y-auto rounded-xl border border-white/10">
              <table class="w-full text-left text-[11px]">
                <thead class="bg-slate-950 text-slate-400 uppercase">
                  <tr>
                    <th class="py-2 px-3">Role</th>
                    <th class="py-2 px-3">Name &amp; Gym</th>
                    <th class="py-2 px-3">Email (User ID)</th>
                    <th class="py-2 px-3">Temp Password</th>
                    <th class="py-2 px-3">Status</th>
                  </tr>
                </thead>
                <tbody id="bulk-temp-results-body" class="divide-y divide-white/5 bg-slate-950/40"></tbody>
              </table>
            </div>
          </div>
        </form>
      </div>
    </div>
  `;
}

function renderGymRows(gyms) {
  if (!gyms.length) return `<div class="p-6 text-center text-slate-500 text-sm">No gym workspaces found.</div>`;

  return gyms.map(gym => {
    const sub = gym.subscriptionTier || {};
    const tierInfo = SUBSCRIPTION_TIERS[sub.tier] || SUBSCRIPTION_TIERS['standard'];
    const isCurrentActive = gym.gymId === store.data.activeGymId;
    const memberCount = store.data.members.filter(m => m.gymId === gym.gymId).length;
    const daysToExpiry = sub.expiresAt
      ? Math.ceil((new Date(sub.expiresAt) - new Date()) / (1000 * 60 * 60 * 24))
      : null;

    const statusBadge = {
      active: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
      trial: 'bg-amber-500/10 text-amber-400 border-amber-500/30',
      suspended: 'bg-rose-500/10 text-rose-400 border-rose-500/30',
      cancelled: 'bg-slate-700 text-slate-400 border-slate-600'
    }[sub.status] || 'bg-slate-700 text-slate-400 border-slate-600';

    const overrideCount = Object.keys(sub.featureOverrides || {}).length;

    const safeGymId = escapeHtml(gym.gymId);
    const safeGymName = escapeHtml(gym.gymName);
    const safePrimary = sanitizeHexColor(gym.branding?.primaryColor, '#10b981');
    return `
      <div class="p-4 hover:bg-slate-800/40 transition-colors" data-gym-id="${safeGymId}">
        <div class="flex items-start justify-between gap-3 flex-wrap">
          <div class="flex items-start gap-3">
            <div class="w-10 h-10 rounded-xl flex items-center justify-center font-extrabold text-sm text-white shrink-0"
              style="background-color: ${safePrimary};">
              ${escapeHtml((gym.gymName || 'FP').substring(0, 2).toUpperCase())}
            </div>
            <div>
              <div class="font-bold text-white text-sm flex items-center gap-2">
                ${safeGymName}
                ${overrideCount > 0 ? `<span class="text-[9px] px-1.5 py-0.5 rounded-full bg-violet-500/15 text-violet-400 border border-violet-500/30 font-bold">${overrideCount} Override${overrideCount > 1 ? 's' : ''}</span>` : ''}
              </div>
              <div class="text-xs text-slate-500 mt-0.5">${escapeHtml(gym.email)} · ${escapeHtml(gym.address?.city || 'N/A')}, ${escapeHtml(gym.address?.state || '')}</div>
              <div class="flex items-center gap-2 mt-1.5 flex-wrap">
                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full border ${tierInfo.badgeClass}">${escapeHtml(tierInfo.label)}</span>
                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusBadge}">${escapeHtml(sub.status?.toUpperCase())}</span>
                <span class="text-[10px] text-slate-500">${isCurrentActive || !isLiveFirebaseConfigured() ? `${memberCount} member${memberCount !== 1 ? 's' : ''}` : 'Switch workspace to inspect'}</span>
                ${daysToExpiry !== null ? `<span class="text-[10px] text-slate-500">expires ${daysToExpiry < 0 ? Math.abs(daysToExpiry) + 'd ago' : 'in ' + daysToExpiry + 'd'}</span>` : ''}
              </div>
            </div>
          </div>
          <div class="flex items-center gap-2 shrink-0 flex-wrap">
            ${!isCurrentActive ? `<button class="btn-switch-sa-gym text-[11px] px-3 py-1.5 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 font-bold transition-colors" data-gym-id="${safeGymId}">Inspect</button>` : `<span class="text-[10px] px-2 py-1 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-bold">Active</span>`}
            ${isLiveFirebaseConfigured() ? `<button class="btn-add-gym-owner text-[11px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-white/10 font-bold transition-colors" data-gym-id="${safeGymId}" data-gym-name="${safeGymName}">+ Add Owner</button>` : ''}
            ${sub.status === 'suspended'
              ? `<button class="btn-reactivate-gym text-[11px] px-3 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-bold transition-colors" data-gym-id="${safeGymId}">Reactivate</button>`
              : `<button class="btn-suspend-gym text-[11px] px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 font-bold transition-colors" data-gym-id="${safeGymId}" data-gym-name="${safeGymName}">Suspend</button>`
            }
            <button class="btn-edit-subscription text-[11px] px-3 py-1.5 rounded-lg bg-violet-500/10 hover:bg-violet-500/20 text-violet-400 border border-violet-500/30 font-bold transition-colors"
              data-gym-id="${safeGymId}"
              data-gym-name="${safeGymName}"
              data-tier="${escapeHtml(sub.tier)}"
              data-status="${escapeHtml(sub.status)}"
              data-billing="${escapeHtml(sub.billingCycle || 'monthly')}"
              data-expiry="${escapeHtml(sub.expiresAt || '')}"
              data-suspend-reason="${escapeHtml(sub.suspendedReason || '')}">
              Edit Plan
            </button>
            <button class="btn-delete-sa-gym text-[11px] px-2.5 py-1.5 rounded-lg bg-rose-950/40 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 font-bold transition-colors" data-gym-id="${safeGymId}" data-gym-name="${safeGymName}" title="Delete Gym Workspace">
              Delete
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

export function initSuperAdminEvents() {
  if (!auth.isSuperAdmin()) return;

  const provisionModal = document.getElementById('modal-provision-gym');
  const subModal = document.getElementById('modal-edit-subscription');
  const ownerModal = document.getElementById('modal-add-owner');
  const superAdminModal = document.getElementById('modal-add-super-admin');
  const bulkLoginsModal = document.getElementById('modal-bulk-temp-logins');

  // Open/close modals
  document.getElementById('btn-provision-gym')?.addEventListener('click', () => {
    provisionModal?.classList.remove('hidden');
  });
  document.getElementById('btn-open-bulk-logins')?.addEventListener('click', () => {
    bulkLoginsModal?.classList.remove('hidden');
  });
  [document.getElementById('btn-add-super-admin'), document.getElementById('btn-add-super-admin-inline')].forEach(b => {
    b?.addEventListener('click', () => superAdminModal?.classList.remove('hidden'));
  });

  const clearBulkSecrets = () => {
    _lastBulkCopyText = '';
    const tbody = document.getElementById('bulk-temp-results-body');
    if (tbody) tbody.innerHTML = '';
    document.getElementById('bulk-temp-results-wrap')?.classList.add('hidden');
    document.getElementById('btn-copy-bulk-results')?.classList.add('hidden');
  };

  document.querySelectorAll('.btn-close-modal').forEach(btn => {
    btn.addEventListener('click', () => {
      provisionModal?.classList.add('hidden');
      subModal?.classList.add('hidden');
      ownerModal?.classList.add('hidden');
      superAdminModal?.classList.add('hidden');
      bulkLoginsModal?.classList.add('hidden');
      clearBulkSecrets();
    });
  });

  // Backdrop close
  [provisionModal, subModal, ownerModal, superAdminModal, bulkLoginsModal].forEach(modal => {
    modal?.addEventListener('click', (e) => {
      if (e.target === modal) {
        modal.classList.add('hidden');
        if (modal === bulkLoginsModal) clearBulkSecrets();
      }
    });
  });

  let _lastBulkCopyText = '';
  const cbRandomBulkSa = document.getElementById('cb-bulk-sa-random');
  const bulkSaCustomWrap = document.getElementById('bulk-sa-custom-pwds');
  const bulkOwnerPwdEl = document.getElementById('bulk-temp-owner-pwd');
  const bulkMemberPwdEl = document.getElementById('bulk-temp-member-pwd');
  cbRandomBulkSa?.addEventListener('change', () => {
    const useRandom = Boolean(cbRandomBulkSa.checked);
    bulkSaCustomWrap?.classList.toggle('hidden', useRandom);
    if (bulkOwnerPwdEl) bulkOwnerPwdEl.value = useRandom ? '' : bulkOwnerPwdEl.value;
    if (bulkMemberPwdEl) bulkMemberPwdEl.value = useRandom ? '' : bulkMemberPwdEl.value;
  });
  document.getElementById('form-bulk-temp-logins')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const randomPerUser = cbRandomBulkSa ? Boolean(cbRandomBulkSa.checked) : true;
    const ownerPwd = randomPerUser ? '' : (bulkOwnerPwdEl?.value?.trim() || '');
    const memberPwd = randomPerUser ? '' : (bulkMemberPwdEl?.value?.trim() || '');
    const incOwners = Boolean(document.getElementById('bulk-include-owners')?.checked);
    const incMembers = Boolean(document.getElementById('bulk-include-members')?.checked);
    const runBtn = document.getElementById('btn-run-bulk-logins');
    const copyBtn = document.getElementById('btn-copy-bulk-results');
    const wrap = document.getElementById('bulk-temp-results-wrap');
    const tbody = document.getElementById('bulk-temp-results-body');

    if (!incOwners && !incMembers) {
      showToast('Select at least Owners or Members.', 'warning');
      return;
    }
    if (!randomPerUser) {
      if (incOwners) {
        const ownerCheck = validatePasswordStrength(ownerPwd);
        if (!ownerCheck.valid) { showToast(`Owner password: ${ownerCheck.error}`, 'warning'); return; }
      }
      if (incMembers) {
        const memberCheck = validatePasswordStrength(memberPwd);
        if (!memberCheck.valid) { showToast(`Member password: ${memberCheck.error}`, 'warning'); return; }
      }
    }

    if (runBtn) {
      runBtn.disabled = true;
      runBtn.textContent = 'Provisioning Accounts...';
    }
    try {
      const results = await auth.provisionBulkTempAccounts({
        gyms: incOwners ? store.getAllGyms() : [],
        members: incMembers ? store.getMembers() : [],
        ownerPassword: ownerPwd,
        memberPassword: memberPwd,
        randomPerUser,
        fetchAllMembers: incMembers
      });
      if (tbody) {
        tbody.innerHTML = results.map(r => `
          <tr>
            <td class="py-2 px-3 font-bold ${r.role === 'gym_owner' ? 'text-emerald-400' : 'text-cyan-400'} uppercase">${escapeHtml(r.role.replace('_', ' '))}</td>
            <td class="py-2 px-3 text-white font-semibold">${escapeHtml(r.name)} <span class="text-slate-500 block text-[10px]">${escapeHtml(r.gymName)} ${r.memberId ? `(${escapeHtml(r.memberId)})` : ''}</span></td>
            <td class="py-2 px-3 font-mono text-slate-200">${escapeHtml(r.email)}</td>
            <td class="py-2 px-3 font-mono text-amber-300 font-bold">
              ${r.tempPassword && !['Existing Login', 'Skipped'].includes(r.tempPassword)
                ? `<span class="bulk-pwd-masked">••••••••</span><span class="bulk-pwd-plain hidden">${escapeHtml(r.tempPassword)}</span> <button type="button" class="btn-toggle-bulk-pwd text-[10px] underline text-slate-400 ml-1">Show</button>`
                : escapeHtml(r.tempPassword || '—')}
            </td>
            <td class="py-2 px-3 font-semibold ${r.status === 'Created' || r.status === 'Demo Ready' ? 'text-emerald-400' : 'text-slate-400'}">${escapeHtml(r.status)}</td>
          </tr>
        `).join('');
        tbody.querySelectorAll('.btn-toggle-bulk-pwd').forEach(btn => {
          btn.addEventListener('click', () => {
            const cell = btn.closest('td');
            const masked = cell?.querySelector('.bulk-pwd-masked');
            const plain = cell?.querySelector('.bulk-pwd-plain');
            const isHidden = plain?.classList.contains('hidden');
            plain?.classList.toggle('hidden', !isHidden);
            masked?.classList.toggle('hidden', isHidden);
            btn.textContent = isHidden ? 'Hide' : 'Show';
          });
        });
      }
      _lastBulkCopyText = results
        .map(r => `[${r.role.toUpperCase()}] ${r.name} (${r.gymName}) | Email: ${r.email} | Password: ${r.tempPassword} | Status: ${r.status}`)
        .join('\n');
      wrap?.classList.remove('hidden');
      copyBtn?.classList.remove('hidden');
      const createdCount = results.filter(r => r.status === 'Created' || r.status === 'Demo Ready').length;
      showToast(`Processed ${results.length} accounts (${createdCount} newly created)!`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      if (runBtn) {
        runBtn.disabled = false;
        runBtn.textContent = 'Generate Temporary Logins Now';
      }
    }
  });

  document.getElementById('btn-copy-bulk-results')?.addEventListener('click', async () => {
    if (!_lastBulkCopyText) return;
    try {
      await navigator.clipboard.writeText(_lastBulkCopyText);
      showToast('All temporary credentials copied to clipboard!', 'success');
    } catch (_) {
      showToast('Please select and copy from the table above.', 'info');
    }
  });

  document.getElementById('form-add-super-admin')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fullName = document.getElementById('sa-team-name')?.value?.trim();
    const email = document.getElementById('sa-team-email')?.value?.trim();
    const phone = document.getElementById('sa-team-phone')?.value?.trim() || '';
    const password = document.getElementById('sa-team-password')?.value || '';
    const submitBtn = document.getElementById('btn-submit-super-admin');

    if (!fullName || !email) return;
    if (password) {
      const pwdCheck = validatePasswordStrength(password);
      if (!pwdCheck.valid) {
        showToast(pwdCheck.error, 'warning');
        return;
      }
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Adding...';
    }
    try {
      const res = await auth.provisionAccount({
        fullName,
        email,
        password,
        phone,
        role: ROLES.SUPER_ADMIN,
        gymId: 'platform'
      });
      showToast(
        res.mode === 'created'
          ? `Super Admin created for ${res.email}! They can sign in now.`
          : `Google Sign-In Super Admin invite sent to ${res.email}!`,
        'success'
      );
      superAdminModal?.classList.add('hidden');
      window.fitpulseRefreshView?.();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Add Super Admin';
      }
    }
  });

  document.querySelectorAll('.btn-toggle-superadmin-status').forEach(btn => {
    btn.addEventListener('click', async () => {
      const uid = btn.dataset.uid;
      const curStatus = btn.dataset.status;
      const nextStatus = curStatus === 'disabled' ? 'active' : 'disabled';
      try {
        await auth.toggleStaffStatus(uid, nextStatus);
        showToast(`Developer account ${nextStatus === 'disabled' ? 'disabled' : 'enabled'}.`, 'info');
        window.fitpulseRefreshView?.();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  // Seed Starter Gyms to Firestore (first boot helper)
  document.getElementById('btn-seed-firestore-gyms')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = 'Seeding Firestore...';
    try {
      const count = await store.seedSampleGymsToFirestore();
      showToast(`Seeded ${count} starter gyms to Cloud Firestore!`, 'success');
      window.fitpulseRefreshView?.();
    } catch (err) {
      showToast(`Seed failed: ${err.message}`, 'error');
      btn.disabled = false;
      btn.textContent = 'Load Starter Gyms to Firestore';
    }
  });

  document.getElementById('form-add-co-owner')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const gymId = document.getElementById('owner-modal-gym-id')?.value;
    const fullName = document.getElementById('co-owner-name')?.value?.trim();
    const email = document.getElementById('co-owner-email')?.value?.trim();
    const phone = document.getElementById('co-owner-phone')?.value?.trim() || '';
    const password = document.getElementById('co-owner-password')?.value || '';
    const submitBtn = document.getElementById('btn-submit-co-owner');

    if (!gymId || !fullName || !email) return;
    if (password) {
      const pwdCheck = validatePasswordStrength(password);
      if (!pwdCheck.valid) {
        showToast(pwdCheck.error, 'warning');
        return;
      }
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
        role: ROLES.GYM_OWNER,
        gymId
      });
      showToast(
        res.mode === 'created'
          ? `Gym Owner login created for ${res.email}!`
          : `Google Sign-In owner invite sent to ${res.email}!`,
        'success'
      );
      ownerModal?.classList.add('hidden');
      window.fitpulseRefreshView?.();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Add Gym Owner';
      }
    }
  });

  // Provision gym submit
  document.getElementById('btn-submit-provision')?.addEventListener('click', async () => {
    const gymName = document.getElementById('provision-gym-name')?.value?.trim();
    const ownerName = document.getElementById('provision-owner-name')?.value?.trim();
    const ownerEmail = document.getElementById('provision-owner-email')?.value?.trim();
    const ownerPassword = document.getElementById('provision-owner-password')?.value || '';
    const ownerPhone = document.getElementById('provision-owner-phone')?.value?.trim();
    const city = document.getElementById('provision-city')?.value?.trim();
    const tier = document.getElementById('provision-tier')?.value;

    if (!gymName || !ownerName || !ownerEmail) {
      showToast('Please fill in all required fields (Gym Name, Owner Name, Email).', 'warning');
      return;
    }
    if (!ownerEmail.includes('@')) {
      showToast('Please enter a valid owner email address.', 'error');
      return;
    }
    if (ownerPassword) {
      const pwdCheck = validatePasswordStrength(ownerPassword);
      if (!pwdCheck.valid) {
        showToast(`Owner password: ${pwdCheck.error}`, 'warning');
        return;
      }
    }

    const submitBtn = document.getElementById('btn-submit-provision');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Provisioning...';
    }

    try {
      const newGym = await store.provisionGym({ gymName, ownerName, ownerEmail, ownerPhone, city, tier });
      let authNote = '';
      if (isLiveFirebaseConfigured()) {
        try {
          const res = await auth.provisionAccount({
            fullName: ownerName,
            email: ownerEmail,
            password: ownerPassword,
            phone: ownerPhone,
            role: ROLES.GYM_OWNER,
            gymId: newGym.gymId
          });
          if (res.uid) {
            newGym.ownerUid = res.uid;
            await store._fsSet('gyms', newGym.gymId, newGym, true, true);
          }
          authNote = res.mode === 'created'
            ? ' Owner login account created in Firebase Auth.'
            : ' Google invite created for owner email.';
        } catch (authErr) {
          try { await store.deleteGym(newGym.gymId); } catch (_) {}
          throw authErr;
        }
      }
      provisionModal?.classList.add('hidden');
      showToast(`Gym workspace "${newGym.gymName}" provisioned!${authNote}`, 'success');
      window.fitpulseRefreshView?.();
    } catch (err) {
      showToast(`Error: ${err.message}`, 'error');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Create Workspace';
      }
    }
  });

  // Filter gym rows
  ['sa-filter-status', 'sa-filter-tier'].forEach(id => {
    document.getElementById(id)?.addEventListener('change', filterGymRows);
  });

  // Feature override panel
  document.getElementById('sa-override-gym')?.addEventListener('change', (e) => {
    updateOverridePanel(e.target.value);
  });
  updateOverridePanel(document.getElementById('sa-override-gym')?.value);

  document.getElementById('btn-override-enable')?.addEventListener('click', () => {
    applyOverride(true);
  });
  document.getElementById('btn-override-disable')?.addEventListener('click', () => {
    applyOverride(false);
  });
  document.getElementById('btn-override-remove')?.addEventListener('click', async () => {
    const gymId = document.getElementById('sa-override-gym')?.value;
    const feature = document.getElementById('sa-override-feature')?.value;
    if (!gymId || !feature) return;
    try {
      await store.removeFeatureOverride(gymId, feature);
      showToast(`Override for "${feature}" removed — reverted to tier default.`, 'info');
      updateOverridePanel(gymId);
    } catch (err) {
      showToast(`Error: ${err.message}`, 'error');
    }
  });

  // Status modal toggle
  document.getElementById('sub-modal-status')?.addEventListener('change', (e) => {
    const suspendWrap = document.getElementById('sub-modal-suspend-reason-wrap');
    if (suspendWrap) {
      suspendWrap.classList.toggle('hidden', e.target.value !== 'suspended');
    }
  });

  // Save subscription changes
  document.getElementById('btn-save-subscription')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const gymId = document.getElementById('sub-modal-gym-id')?.value;
    const tier = document.getElementById('sub-modal-tier')?.value;
    const status = document.getElementById('sub-modal-status')?.value;
    const billing = document.getElementById('sub-modal-billing')?.value;
    const expiry = document.getElementById('sub-modal-expiry')?.value;
    const reason = document.getElementById('sub-modal-suspend-reason')?.value?.trim();

    if (!gymId) return;

    const tierPrices = { trial: 0, standard: 999, professional: 1999, white_label_pro: 2499 };
    const origText = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Saving...';

    try {
      await store.updateGymSubscription(gymId, {
        tier,
        status,
        billingCycle: billing,
        expiresAt: expiry ? expiry : null,
        pricePaid: tierPrices[tier] || 0,
        suspendedReason: status === 'suspended' ? (reason || 'Suspended by Platform Admin') : null
      });
      subModal?.classList.add('hidden');
      showToast(`Subscription updated for ${store.getGymById(gymId)?.gymName}`, 'success');
      window.fitpulseRefreshView?.();
    } catch (err) {
      showToast(`Error: ${err.message}`, 'error');
      btn.disabled = false;
      btn.textContent = origText;
    }
  });

  bindGymRowEvents();
}

function bindGymRowEvents() {
  document.querySelectorAll('.btn-switch-sa-gym').forEach(btn => {
    btn.addEventListener('click', async () => {
      const { gymId } = btn.dataset;
      if (!gymId) return;
      await store.switchGym(gymId);
      showToast(`Switched active workspace to ${store.getActiveGym().gymName}`, 'info');
      window.fitpulseRefreshView?.();
    });
  });

  // Edit subscription buttons
  document.querySelectorAll('.btn-edit-subscription').forEach(btn => {
    btn.addEventListener('click', () => {
      const { gymId, gymName, tier, status, billing, expiry, suspendReason } = btn.dataset;
      document.getElementById('sub-modal-gym-id').value = gymId;
      document.getElementById('sub-modal-gym-name').textContent = gymName;
      document.getElementById('sub-modal-tier').value = tier || 'standard';
      document.getElementById('sub-modal-status').value = status || 'active';
      document.getElementById('sub-modal-billing').value = billing || 'monthly';
      document.getElementById('sub-modal-expiry').value = expiry || '';

      const suspendWrap = document.getElementById('sub-modal-suspend-reason-wrap');
      if (suspendWrap) {
        suspendWrap.classList.toggle('hidden', status !== 'suspended');
      }
      const reasonInput = document.getElementById('sub-modal-suspend-reason');
      if (reasonInput) reasonInput.value = suspendReason || '';

      document.getElementById('modal-edit-subscription')?.classList.remove('hidden');
    });
  });

  document.querySelectorAll('.btn-add-gym-owner').forEach(btn => {
    btn.addEventListener('click', () => {
      document.getElementById('owner-modal-gym-id').value = btn.dataset.gymId || '';
      document.getElementById('owner-modal-gym-name').textContent = `Workspace: ${btn.dataset.gymName || ''}`;
      document.getElementById('form-add-co-owner')?.reset();
      document.getElementById('modal-add-owner')?.classList.remove('hidden');
    });
  });

  // Suspend buttons
  document.querySelectorAll('.btn-suspend-gym').forEach(btn => {
    btn.addEventListener('click', async () => {
      const { gymId, gymName } = btn.dataset;
      const ok = await window.showConfirmModal?.({
        title: `Suspend "${gymName}"?`,
        message: 'Staff will be locked out of all gym modules until reactivated.',
        confirmLabel: 'Suspend Gym',
        dangerous: true
      });
      if (!ok) return;

      try {
        await store.suspendGym(gymId, 'Suspended by Platform Administrator');
        showToast(`Gym "${gymName}" has been suspended.`, 'warning');
        window.fitpulseRefreshView?.();
      } catch (err) {
        showToast(`Error: ${err.message}`, 'error');
      }
    });
  });

  // Reactivate buttons
  document.querySelectorAll('.btn-reactivate-gym').forEach(btn => {
    btn.addEventListener('click', async () => {
      const { gymId } = btn.dataset;
      try {
        const gym = await store.reactivateGym(gymId);
        showToast(`Gym "${gym.gymName}" reactivated successfully!`, 'success');
        window.fitpulseRefreshView?.();
      } catch (err) {
        showToast(`Error: ${err.message}`, 'error');
      }
    });
  });

  // Delete Gym workspace
  document.querySelectorAll('.btn-delete-sa-gym').forEach(btn => {
    btn.addEventListener('click', async () => {
      const { gymId, gymName } = btn.dataset;
      const ok = await window.showConfirmModal?.({
        title: `Delete "${gymName}"?`,
        message: 'This deletes the gym workspace configuration from the platform.',
        confirmLabel: 'Delete Workspace',
        dangerous: true
      });
      if (!ok) return;
      try {
        await store.deleteGym(gymId);
        showToast(`Deleted workspace "${gymName}".`, 'info');
        window.fitpulseRefreshView?.();
      } catch (err) {
        showToast(`Error: ${err.message}`, 'error');
      }
    });
  });
}

function filterGymRows() {
  const statusFilter = document.getElementById('sa-filter-status')?.value;
  const tierFilter = document.getElementById('sa-filter-tier')?.value;
  let gyms = store.getAllGyms();
  if (statusFilter) gyms = gyms.filter(g => g.subscriptionTier?.status === statusFilter);
  if (tierFilter) gyms = gyms.filter(g => g.subscriptionTier?.tier === tierFilter);
  document.getElementById('sa-gym-table').innerHTML = renderGymRows(gyms);
  bindGymRowEvents();
}

function updateOverridePanel(gymId) {
  if (!gymId) return;
  const gym = store.getGymById(gymId);
  if (!gym) return;

  const overrides = gym.subscriptionTier?.featureOverrides || {};
  const overrideEl = document.getElementById('sa-override-current');
  if (!overrideEl) return;

  const overrideCount = Object.keys(overrides).length;
  if (overrideCount === 0) {
    overrideEl.textContent = `No feature overrides for ${gym.gymName}. Using tier defaults (${getTierLabel(gym.subscriptionTier?.tier)}).`;
    return;
  }

  overrideEl.innerHTML = `<strong class="text-white">${escapeHtml(gym.gymName)}</strong> overrides: ` +
    Object.entries(overrides).map(([f, v]) =>
      `<span class="${v ? 'text-emerald-400' : 'text-rose-400'}">${escapeHtml(f)}=${v ? '✓' : '✗'}</span>`
    ).join(', ');
}

async function applyOverride(enabled) {
  const gymId = document.getElementById('sa-override-gym')?.value;
  const feature = document.getElementById('sa-override-feature')?.value;
  if (!gymId || !feature) return;

  try {
    await store.setFeatureOverride(gymId, feature, enabled);
    const gym = store.getGymById(gymId);
    showToast(`Feature "${feature}" ${enabled ? 'ENABLED' : 'DISABLED'} for ${gym.gymName}`, enabled ? 'success' : 'warning');
    updateOverridePanel(gymId);
  } catch (err) {
    showToast(`Error: ${err.message}`, 'error');
  }
}
