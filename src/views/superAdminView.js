// Super Admin / Platform Developer Control Center
// Full SaaS management: gym provisioning, subscription control, feature overrides, platform analytics

import { store } from '../services/store.js';
import { auth, ROLES } from '../services/auth.js';
import { SUBSCRIPTION_TIERS, FEATURE_MATRIX, getTierLabel, getTierBadge } from '../config/features.js';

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
        <button id="btn-provision-gym" class="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-400 hover:to-purple-500 text-white transition-all shadow-lg shadow-violet-500/20">
          <span class="material-symbols-outlined text-base">add_business</span>
          Provision New Gym
        </button>
      </div>

      <!-- Platform KPIs -->
      <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
        ${[
          { label: 'Total Gyms', value: totalGyms, icon: 'store', color: 'violet', sub: `${activeGyms} active` },
          { label: 'Platform MRR', value: `₹${totalMRR.toLocaleString('en-IN')}`, icon: 'payments', color: 'emerald', sub: 'Monthly Recurring Revenue' },
          { label: 'Trial Gyms', value: trialGyms, icon: 'schedule', color: 'amber', sub: 'Need conversion' },
          { label: 'Total Members', value: totalMembers, icon: 'group', color: 'cyan', sub: 'Across all gyms' }
        ].map(kpi => `
          <div class="bg-slate-900 border border-white/5 rounded-2xl p-4 hover:border-${kpi.color}-500/30 transition-colors">
            <div class="flex items-start justify-between mb-3">
              <span class="p-2 rounded-xl bg-${kpi.color}-500/10">
                <span class="material-symbols-outlined text-${kpi.color}-400 text-xl">${kpi.icon}</span>
              </span>
              ${kpi.color === 'amber' && trialGyms > 0 ? `<span class="text-[10px] font-bold text-amber-400 bg-amber-500/10 border border-amber-500/30 px-1.5 py-0.5 rounded-full">Action Needed</span>` : ''}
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
              ${allGyms.map(g => `<option value="${g.gymId}">${g.gymName}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="text-xs text-slate-400 mb-1 block">Feature to Override</label>
            <select id="sa-override-feature" class="w-full bg-slate-800 border border-white/10 text-slate-200 text-sm rounded-xl px-3 py-2 focus:outline-none focus:border-violet-500/50">
              ${Object.keys(FEATURE_MATRIX).map(f => `<option value="${f}">${f.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase())}</option>`).join('')}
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
              <span class="text-slate-600 shrink-0 mt-0.5">${log.timestamp}</span>
              <div class="flex-1">
                <span class="font-bold text-white">${log.actorName}</span>
                <span class="text-slate-500 mx-1">·</span>
                <span class="text-violet-400 font-mono">${log.action}</span>
                ${log.details ? `<div class="text-slate-500 text-[11px] mt-0.5">${log.details}</div>` : ''}
              </div>
            </div>
          `).join('') || '<div class="text-slate-500 text-xs">No audit logs yet.</div>'}
        </div>
      </div>
    </div>

    <!-- Provision Gym Modal -->
    <div id="modal-provision-gym" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
      <div class="bg-slate-900 border border-violet-500/30 rounded-2xl w-full max-w-lg shadow-2xl animate-fadeIn">
        <div class="p-6 border-b border-white/5 flex items-center justify-between">
          <div>
            <h3 class="text-base font-extrabold text-white">Provision New Gym Workspace</h3>
            <p class="text-xs text-slate-400 mt-0.5">Creates a new tenant with 14-day free trial</p>
          </div>
          <button class="btn-close-modal p-2 hover:bg-slate-800 rounded-xl text-slate-400 hover:text-white transition-colors">
            <span class="material-symbols-outlined text-xl">close</span>
          </button>
        </div>
        <div class="p-6 space-y-4">
          <div class="grid grid-cols-2 gap-4">
            <div class="col-span-2">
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
            <div class="col-span-2">
              <label class="text-xs text-slate-400 block mb-1">Owner Email *</label>
              <input id="provision-owner-email" type="email" placeholder="owner@gymname.com" class="w-full bg-slate-800 border border-white/10 text-white text-sm rounded-xl px-3 py-2.5 placeholder-slate-600 focus:outline-none focus:border-violet-500/50">
            </div>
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
        </div>
        <div class="p-5 border-t border-white/5 flex gap-3">
          <button class="btn-close-modal flex-1 py-2.5 rounded-xl text-sm font-semibold text-slate-400 bg-slate-800 hover:bg-slate-700 border border-white/10">Cancel</button>
          <button id="btn-submit-provision" class="flex-1 py-2.5 rounded-xl text-sm font-bold bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-400 hover:to-purple-500 text-white transition-all">
            Create Workspace
          </button>
        </div>
      </div>
    </div>

    <!-- Subscription Edit Modal -->
    <div id="modal-edit-subscription" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
      <div class="bg-slate-900 border border-emerald-500/30 rounded-2xl w-full max-w-md shadow-2xl animate-fadeIn">
        <div class="p-6 border-b border-white/5 flex items-center justify-between">
          <div>
            <h3 class="text-base font-extrabold text-white">Edit Subscription</h3>
            <p id="sub-modal-gym-name" class="text-xs text-slate-400 mt-0.5"></p>
          </div>
          <button class="btn-close-modal p-2 hover:bg-slate-800 rounded-xl text-slate-400 hover:text-white">
            <span class="material-symbols-outlined text-xl">close</span>
          </button>
        </div>
        <div class="p-6 space-y-4">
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
  `;
}

function renderGymRows(gyms) {
  if (!gyms.length) return `<div class="p-6 text-center text-slate-500 text-sm">No gym workspaces found.</div>`;

  return gyms.map(gym => {
    const sub = gym.subscriptionTier || {};
    const tierInfo = SUBSCRIPTION_TIERS[sub.tier] || SUBSCRIPTION_TIERS['standard'];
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

    return `
      <div class="p-4 hover:bg-slate-800/40 transition-colors" data-gym-id="${gym.gymId}">
        <div class="flex items-start justify-between gap-3 flex-wrap">
          <div class="flex items-start gap-3">
            <div class="w-10 h-10 rounded-xl flex items-center justify-center font-extrabold text-sm text-white shrink-0"
              style="background-color: ${gym.branding?.primaryColor || '#10b981'};">
              ${gym.gymName.substring(0, 2).toUpperCase()}
            </div>
            <div>
              <div class="font-bold text-white text-sm flex items-center gap-2">
                ${gym.gymName}
                ${overrideCount > 0 ? `<span class="text-[9px] px-1.5 py-0.5 rounded-full bg-violet-500/15 text-violet-400 border border-violet-500/30 font-bold">${overrideCount} Override${overrideCount > 1 ? 's' : ''}</span>` : ''}
              </div>
              <div class="text-xs text-slate-500 mt-0.5">${gym.email} · ${gym.address?.city || 'N/A'}, ${gym.address?.state || ''}</div>
              <div class="flex items-center gap-2 mt-1.5 flex-wrap">
                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full border ${tierInfo.badgeClass}">${tierInfo.label}</span>
                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusBadge}">${sub.status?.toUpperCase()}</span>
                <span class="text-[10px] text-slate-500">${memberCount} member${memberCount !== 1 ? 's' : ''}</span>
                ${daysToExpiry !== null ? `<span class="text-[10px] text-slate-500">expires ${daysToExpiry < 0 ? Math.abs(daysToExpiry) + 'd ago' : 'in ' + daysToExpiry + 'd'}</span>` : ''}
              </div>
            </div>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            ${sub.status === 'suspended'
              ? `<button class="btn-reactivate-gym text-[11px] px-3 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-bold transition-colors" data-gym-id="${gym.gymId}">Reactivate</button>`
              : `<button class="btn-suspend-gym text-[11px] px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 font-bold transition-colors" data-gym-id="${gym.gymId}" data-gym-name="${gym.gymName}">Suspend</button>`
            }
            <button class="btn-edit-subscription text-[11px] px-3 py-1.5 rounded-lg bg-violet-500/10 hover:bg-violet-500/20 text-violet-400 border border-violet-500/30 font-bold transition-colors"
              data-gym-id="${gym.gymId}"
              data-gym-name="${gym.gymName}"
              data-tier="${sub.tier}"
              data-status="${sub.status}"
              data-billing="${sub.billingCycle || 'monthly'}"
              data-expiry="${sub.expiresAt || ''}"
              data-suspend-reason="${sub.suspendedReason || ''}">
              Edit Plan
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

  // Open/close modals
  document.getElementById('btn-provision-gym')?.addEventListener('click', () => {
    provisionModal?.classList.remove('hidden');
  });

  document.querySelectorAll('.btn-close-modal').forEach(btn => {
    btn.addEventListener('click', () => {
      provisionModal?.classList.add('hidden');
      subModal?.classList.add('hidden');
    });
  });

  // Backdrop close
  [provisionModal, subModal].forEach(modal => {
    modal?.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.add('hidden');
    });
  });

  // Provision gym submit
  document.getElementById('btn-submit-provision')?.addEventListener('click', () => {
    const gymName = document.getElementById('provision-gym-name')?.value?.trim();
    const ownerName = document.getElementById('provision-owner-name')?.value?.trim();
    const ownerEmail = document.getElementById('provision-owner-email')?.value?.trim();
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

    try {
      const newGym = store.provisionGym({ gymName, ownerName, ownerEmail, ownerPhone, city, tier });
      provisionModal?.classList.add('hidden');
      showToast(`✅ Gym workspace "${newGym.gymName}" provisioned successfully!`, 'success');
      // Refresh the view
      document.getElementById('sa-gym-table').innerHTML = renderGymRows(store.getAllGyms());
      bindGymRowEvents();
    } catch (err) {
      showToast(`Error: ${err.message}`, 'error');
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
  document.getElementById('btn-override-remove')?.addEventListener('click', () => {
    const gymId = document.getElementById('sa-override-gym')?.value;
    const feature = document.getElementById('sa-override-feature')?.value;
    if (!gymId || !feature) return;
    store.removeFeatureOverride(gymId, feature);
    showToast(`Override for "${feature}" removed — reverted to tier default.`, 'info');
    updateOverridePanel(gymId);
  });

  // Status modal toggle
  document.getElementById('sub-modal-status')?.addEventListener('change', (e) => {
    const suspendWrap = document.getElementById('sub-modal-suspend-reason-wrap');
    if (suspendWrap) {
      suspendWrap.classList.toggle('hidden', e.target.value !== 'suspended');
    }
  });

  // Save subscription changes
  document.getElementById('btn-save-subscription')?.addEventListener('click', () => {
    const gymId = document.getElementById('sub-modal-gym-id')?.value;
    const tier = document.getElementById('sub-modal-tier')?.value;
    const status = document.getElementById('sub-modal-status')?.value;
    const billing = document.getElementById('sub-modal-billing')?.value;
    const expiry = document.getElementById('sub-modal-expiry')?.value;
    const reason = document.getElementById('sub-modal-suspend-reason')?.value?.trim();

    if (!gymId) return;

    const tierPrices = { trial: 0, standard: 999, professional: 1999, white_label_pro: 2499 };

    try {
      store.updateGymSubscription(gymId, {
        tier,
        status,
        billingCycle: billing,
        expiresAt: expiry || undefined,
        pricePaid: tierPrices[tier] || 0,
        suspendedReason: status === 'suspended' ? (reason || 'Suspended by Platform Admin') : null
      });
      subModal?.classList.add('hidden');
      showToast(`Subscription updated for ${store.getGymById(gymId)?.gymName}`, 'success');
      document.getElementById('sa-gym-table').innerHTML = renderGymRows(store.getAllGyms());
      bindGymRowEvents();
    } catch (err) {
      showToast(`Error: ${err.message}`, 'error');
    }
  });

  bindGymRowEvents();
}

function bindGymRowEvents() {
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

  // Suspend buttons
  document.querySelectorAll('.btn-suspend-gym').forEach(btn => {
    btn.addEventListener('click', () => {
      const { gymId, gymName } = btn.dataset;
      const reason = window.confirm(`Suspend "${gymName}"? Click OK to confirm.`)
        ? 'Suspended by Platform Administrator'
        : null;
      if (!reason) return;

      try {
        store.suspendGym(gymId, reason);
        showToast(`Gym "${gymName}" has been suspended.`, 'warning');
        document.getElementById('sa-gym-table').innerHTML = renderGymRows(store.getAllGyms());
        bindGymRowEvents();
      } catch (err) {
        showToast(`Error: ${err.message}`, 'error');
      }
    });
  });

  // Reactivate buttons
  document.querySelectorAll('.btn-reactivate-gym').forEach(btn => {
    btn.addEventListener('click', () => {
      const { gymId } = btn.dataset;
      try {
        const gym = store.reactivateGym(gymId);
        showToast(`Gym "${gym.gymName}" reactivated successfully!`, 'success');
        document.getElementById('sa-gym-table').innerHTML = renderGymRows(store.getAllGyms());
        bindGymRowEvents();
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

  overrideEl.innerHTML = `<strong class="text-white">${gym.gymName}</strong> overrides: ` +
    Object.entries(overrides).map(([f, v]) =>
      `<span class="${v ? 'text-emerald-400' : 'text-rose-400'}">${f}=${v ? '✓' : '✗'}</span>`
    ).join(', ');
}

function applyOverride(enabled) {
  const gymId = document.getElementById('sa-override-gym')?.value;
  const feature = document.getElementById('sa-override-feature')?.value;
  if (!gymId || !feature) return;

  try {
    store.setFeatureOverride(gymId, feature, enabled);
    const gym = store.getGymById(gymId);
    showToast(`Feature "${feature}" ${enabled ? 'ENABLED' : 'DISABLED'} for ${gym.gymName}`, enabled ? 'success' : 'warning');
    updateOverridePanel(gymId);
  } catch (err) {
    showToast(`Error: ${err.message}`, 'error');
  }
}
