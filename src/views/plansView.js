import { store } from '../services/store.js';
import { escapeHtml } from '../utils/media.js';

function formatPlanDuration(val, unit = 'months') {
  const n = Math.max(1, parseInt(val, 10) || 1);
  const base = unit === 'days' ? 'day' : unit === 'years' ? 'year' : 'month';
  return `${n} ${n === 1 ? base : `${base}s`}`;
}

function getPromoStatusMeta(promo, todayStr) {
  if (!promo.active) {
    return { label: 'PAUSED', cls: 'bg-slate-800 text-slate-400 border border-white/10' };
  }
  if (promo.validUntil && promo.validUntil < todayStr) {
    return { label: 'EXPIRED', cls: 'bg-rose-500/15 text-rose-400 border border-rose-500/30' };
  }
  if (promo.validFrom && promo.validFrom > todayStr) {
    return { label: 'SCHEDULED', cls: 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/30' };
  }
  if (promo.maxUses > 0 && (promo.usedCount || 0) >= promo.maxUses) {
    return { label: 'LIMIT REACHED', cls: 'bg-amber-500/15 text-amber-400 border border-amber-500/30' };
  }
  return { label: 'ACTIVE', cls: 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30' };
}

export function renderPlans() {
  const gym = store.getActiveGym();
  const plans = store.getPlans();
  const promos = store.getPromos({ includeInactive: true });
  const todayStr = new Date().toISOString().split('T')[0];
  const activePromosCount = promos.filter((p) => getPromoStatusMeta(p, todayStr).label === 'ACTIVE').length;

  return `
    <div class="flex flex-col w-full gap-6 pb-12 animate-fadeIn">
      <!-- Plans Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 rounded-2xl bg-slate-900 border border-white/5">
        <div>
          <h1 class="text-lg sm:text-xl font-bold text-white tracking-tight">Membership Plans &amp; Offers</h1>
          <p class="text-xs text-slate-400">
            Configure subscription pricing, promotional offers, and discount codes for <strong class="text-white">${escapeHtml(gym.gymName)}</strong>
          </p>
        </div>

        <div class="flex items-center gap-2 flex-wrap w-full sm:w-auto">
          <button type="button" id="btn-open-add-promo" class="flex-1 sm:flex-none justify-center flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-amber-400 border border-amber-500/30 active:scale-95 transition-all">
            <span class="material-symbols-outlined text-base">confirmation_number</span>
            <span>Create Promo Code</span>
          </button>
          <button type="button" id="btn-open-add-plan" class="flex-1 sm:flex-none justify-center flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold text-slate-950 bg-emerald-500 hover:bg-emerald-400 shadow-md shadow-emerald-500/20 active:scale-95 transition-all">
            <span class="material-symbols-outlined text-base">add_circle</span>
            <span>Create New Plan</span>
          </button>
        </div>
      </div>

      <!-- Plan Cards Grid -->
      ${plans.length === 0 ? `
        <div class="p-8 rounded-2xl bg-slate-900 border border-white/10 text-center">
          <span class="material-symbols-outlined text-slate-600 text-5xl mb-2">card_membership</span>
          <h3 class="text-base font-bold text-white mb-1">No Membership Plans Configured</h3>
          <p class="text-xs text-slate-400 mb-4">Create your first membership tier so members can enroll and renew at the desk.</p>
        </div>
      ` : `
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          ${plans.map(p => {
            const hasMrpOffer = p.compareAtPrice && p.compareAtPrice > p.price;
            const pctSaved = hasMrpOffer ? Math.round(((p.compareAtPrice - p.price) / p.compareAtPrice) * 100) : 0;
            return `
            <div class="bg-slate-900 border ${p.active ? 'border-white/10' : 'border-rose-500/30 opacity-60'} rounded-2xl p-5 flex flex-col justify-between hover:border-emerald-500/40 transition-all relative overflow-hidden group shadow-lg">
              <div>
                <div class="flex items-center justify-between gap-2 mb-2 flex-wrap">
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold ${p.active ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-800 text-slate-500'} uppercase">
                      ${p.active ? 'ACTIVE' : 'ARCHIVED'}
                    </span>
                    ${p.offerBadge ? `
                      <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                        ${escapeHtml(p.offerBadge)}
                      </span>
                    ` : ''}
                  </div>
                  <span class="text-xs text-slate-400 font-mono">${formatPlanDuration(p.durationValue, p.durationUnit)}</span>
                </div>

                <h3 class="text-lg font-black text-white group-hover:text-emerald-400 transition-colors">${escapeHtml(p.name)}</h3>
                <p class="text-xs text-slate-400 mt-1 min-h-[36px]">${escapeHtml(p.description || 'Full gym facility access')}</p>
                ${(p.sessionLimitMinutes === 0 || (p.sessionLimitMinutes > 0)) ? `
                  <div class="mt-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${p.sessionLimitMinutes === 0 ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30' : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'}">
                    <span class="material-symbols-outlined text-xs">timer</span>
                    <span>${p.sessionLimitMinutes === 0 ? 'Unlimited Workout Time' : `${p.sessionLimitMinutes}m Batch Slot Limit`}</span>
                  </div>
                ` : ''}
              </div>

              <div class="pt-4 border-t border-white/5 mt-4">
                <div class="flex items-baseline justify-between gap-2 mb-4">
                  <span class="text-xs text-slate-400">Price</span>
                  <div class="text-right">
                    ${hasMrpOffer ? `
                      <div class="flex items-center justify-end gap-1.5 text-[11px]">
                        <span class="text-slate-500 line-through font-mono">₹${Math.round(p.compareAtPrice / 100).toLocaleString('en-IN')}</span>
                        ${pctSaved > 0 ? `<span class="px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-400 font-bold text-[10px]">${pctSaved}% OFF</span>` : ''}
                      </div>
                    ` : ''}
                    <span class="text-2xl font-black text-white font-mono">
                      ₹${Math.round((p.price || 0) / 100).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    class="btn-edit-plan px-3 py-2 rounded-lg text-xs font-semibold bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 transition-colors"
                    data-id="${escapeHtml(p.planId)}"
                  >
                    Edit
                  </button>
                  ${p.active ? `
                    <button 
                      type="button"
                      class="btn-archive-plan flex-1 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-rose-950/40 text-slate-300 hover:text-rose-400 border border-white/5 transition-colors"
                      data-id="${escapeHtml(p.planId)}"
                    >
                      Archive Plan
                    </button>
                  ` : `
                    <button 
                      type="button"
                      class="btn-reactivate-plan flex-1 py-2 rounded-lg text-xs font-semibold bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 transition-colors"
                      data-id="${escapeHtml(p.planId)}"
                    >
                      Reactivate Plan
                    </button>
                  `}
                </div>
              </div>
            </div>
          `; }).join('')}
        </div>
      `}

      <!-- Promo Codes & Discount Campaigns Section -->
      <div class="bg-slate-900 border border-white/10 rounded-2xl p-4 sm:p-6 shadow-xl">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/5 mb-5">
          <div>
            <h2 class="text-base font-bold text-white flex items-center gap-2 flex-wrap">
              <span class="material-symbols-outlined text-amber-400">local_offer</span>
              <span>Promo Codes &amp; Discount Campaigns</span>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                ${activePromosCount} Active
              </span>
            </h2>
            <p class="text-xs text-slate-400 mt-0.5">
              Apply codes at POS Billing or New Member Enrollment. Codes marked <strong>Portal Visible</strong> also appear inside members' renewal view.
            </p>
          </div>
          <button type="button" id="btn-open-add-promo-inline" class="w-full sm:w-auto justify-center px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-500/15 hover:bg-amber-500/25 text-amber-400 border border-amber-500/30 flex items-center gap-1.5 self-start sm:self-auto transition-colors">
            <span class="material-symbols-outlined text-sm">add</span>
            <span>Add Promo Code</span>
          </button>
        </div>

        ${promos.length === 0 ? `
          <div class="py-10 text-center text-xs text-slate-500">
            <span class="material-symbols-outlined text-4xl text-slate-600 block mb-2">confirmation_number</span>
            No promo codes created yet. Create codes like <strong class="text-slate-300 font-mono">NEWYEAR20</strong> or <strong class="text-slate-300 font-mono">WELCOME500</strong> for seasonal offers &amp; referrals.
          </div>
        ` : `
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            ${promos.map(pr => {
              const status = getPromoStatusMeta(pr, todayStr);
              const linkedPlan = pr.planId ? plans.find(pl => pl.planId === pr.planId) : null;
              const valueLabel = pr.discountType === 'percent'
                ? `${pr.discountValue}% OFF${pr.maxDiscount > 0 ? ` (Max ₹${Math.round(pr.maxDiscount / 100).toLocaleString('en-IN')})` : ''}`
                : `Flat ₹${Math.round(pr.discountValue / 100).toLocaleString('en-IN')} OFF`;
              return `
                <div class="p-4 rounded-xl bg-slate-950/70 border border-white/10 flex flex-col justify-between gap-3 hover:border-amber-500/30 transition-all">
                  <div>
                    <div class="flex items-center justify-between gap-2 mb-2 flex-wrap">
                      <span class="px-2.5 py-1 rounded-lg font-mono text-xs font-black tracking-wider bg-amber-500/15 text-amber-400 border border-amber-500/30">
                        ${escapeHtml(pr.code)}
                      </span>
                      <div class="flex items-center gap-1.5">
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${pr.showOnPortal ? 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/30' : 'bg-slate-800 text-slate-400'}">
                          ${pr.showOnPortal ? 'Portal Visible' : 'Desk Private'}
                        </span>
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${status.cls}">
                          ${status.label}
                        </span>
                      </div>
                    </div>

                    <div class="text-sm font-extrabold text-white">${escapeHtml(valueLabel)}</div>
                    ${pr.title ? `<div class="text-xs text-slate-400 mt-0.5">${escapeHtml(pr.title)}</div>` : ''}

                    <div class="mt-3 space-y-1 text-[11px] text-slate-400">
                      <div>
                        Applies to: <strong class="text-slate-200">${linkedPlan ? escapeHtml(linkedPlan.name) : 'All Membership Plans'}</strong>
                        ${pr.minOrderAmount > 0 ? ` • Min ₹${Math.round(pr.minOrderAmount / 100).toLocaleString('en-IN')}` : ''}
                      </div>
                      <div class="flex items-center justify-between">
                        <span>${pr.validFrom || pr.validUntil ? `${escapeHtml(pr.validFrom || 'Now')} → ${escapeHtml(pr.validUntil || 'No expiry')}` : 'No expiry date'}</span>
                        <span class="font-mono text-slate-300 font-semibold">${pr.usedCount || 0}${pr.maxUses > 0 ? ` / ${pr.maxUses}` : ' uses'}</span>
                      </div>
                    </div>
                  </div>

                  <div class="pt-3 border-t border-white/5 flex items-center gap-2">
                    <button type="button" class="btn-edit-promo px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 border border-cyan-500/30" data-id="${escapeHtml(pr.promoId)}">
                      Edit
                    </button>
                    <button type="button" class="btn-toggle-promo flex-1 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10" data-id="${escapeHtml(pr.promoId)}">
                      ${pr.active ? 'Pause' : 'Activate'}
                    </button>
                    <button type="button" class="btn-delete-promo px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20" data-id="${escapeHtml(pr.promoId)}" data-code="${escapeHtml(pr.code)}">
                      Delete
                    </button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>

      <!-- Add / Edit Plan Modal -->
      <div id="modal-add-plan" class="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 hidden flex items-center justify-center p-3 sm:p-4">
        <div class="bg-slate-900 border border-white/10 rounded-2xl p-4 sm:p-6 max-w-md w-full shadow-2xl max-h-[92vh] overflow-y-auto">
          <div class="flex items-center justify-between pb-3 border-b border-white/5 mb-4">
            <h3 class="text-base font-bold text-white flex items-center gap-2">
              <span class="material-symbols-outlined text-emerald-400">card_membership</span>
              <span id="plan-modal-title">Create Membership Plan</span>
            </h3>
            <button type="button" id="btn-close-plan-modal" class="text-slate-400 hover:text-white p-1">
              <span class="material-symbols-outlined">close</span>
            </button>
          </div>

          <form id="form-new-plan" class="flex flex-col gap-3.5 text-xs">
            <input type="hidden" id="edit-plan-id" value="" />
            <div>
              <label class="block text-slate-300 font-semibold mb-1">Plan Name *</label>
              <input type="text" id="new-plan-name" required maxlength="100" placeholder="e.g. 3 Months Student Special" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500"/>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Duration *</label>
                <input type="number" id="new-plan-duration" required value="3" min="1" max="3650" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-emerald-500"/>
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Unit</label>
                <select id="new-plan-unit" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500">
                  <option value="months">Months</option>
                  <option value="days">Days</option>
                  <option value="years">Years</option>
                </select>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Selling Price (₹) *</label>
                <input type="number" id="new-plan-price" required value="5000" min="0" step="50" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-emerald-500"/>
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Original MRP (₹, optional)</label>
                <input type="number" id="new-plan-mrp" value="" min="0" step="50" placeholder="e.g. 6000 for strikethrough" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-emerald-500"/>
              </div>
            </div>

            <div>
              <label class="block text-slate-300 font-semibold mb-1">Offer Badge (optional)</label>
              <input type="text" id="new-plan-badge" maxlength="40" placeholder="e.g. Best Value, Early Bird, Save ₹2,000" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500"/>
            </div>

            <div>
              <label class="block text-slate-300 font-semibold mb-1">Workout Session Limit (Per Visit)</label>
              <select id="new-plan-session-limit" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500">
                <option value="-1">Use Gym Default Setting</option>
                <option value="0">Unlimited Open Access (VIP — No Slot Alert)</option>
                <option value="45">45 Minutes Express Batch</option>
                <option value="60">60 Minutes Standard Batch</option>
                <option value="90">90 Minutes Extended Slot</option>
                <option value="120">120 Minutes Max Slot</option>
              </select>
            </div>

            <div>
              <label class="block text-slate-300 font-semibold mb-1">Description</label>
              <input type="text" id="new-plan-desc" maxlength="300" placeholder="e.g. Access to gym floor and morning sauna" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500"/>
            </div>

            <div class="pt-3 border-t border-white/5 flex flex-wrap items-center justify-end gap-2 mt-2">
              <button type="button" id="btn-cancel-plan-modal" class="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 font-semibold">
                Cancel
              </button>
              <button type="submit" id="btn-submit-plan" class="px-5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold shadow-md shadow-emerald-500/20">
                Create Plan
              </button>
            </div>
          </form>
        </div>
      </div>

      <!-- Create / Edit Promo Code Modal -->
      <div id="modal-promo-code" class="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 hidden flex items-center justify-center p-3 sm:p-4">
        <div class="bg-slate-900 border border-white/10 rounded-2xl p-4 sm:p-6 max-w-md w-full shadow-2xl max-h-[92vh] overflow-y-auto">
          <div class="flex items-center justify-between pb-3 border-b border-white/5 mb-4">
            <h3 class="text-base font-bold text-white flex items-center gap-2">
              <span class="material-symbols-outlined text-amber-400">confirmation_number</span>
              <span id="promo-modal-title">Create Promo Code</span>
            </h3>
            <button type="button" id="btn-close-promo-modal" class="text-slate-400 hover:text-white p-1">
              <span class="material-symbols-outlined">close</span>
            </button>
          </div>

          <form id="form-promo-code" class="flex flex-col gap-3.5 text-xs">
            <input type="hidden" id="edit-promo-id" value="" />
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Promo Code *</label>
                <input type="text" id="promo-input-code" required maxlength="24" placeholder="e.g. NEWYEAR20" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white font-mono uppercase focus:outline-none focus:border-emerald-500" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Campaign Label</label>
                <input type="text" id="promo-input-title" maxlength="80" placeholder="e.g. New Year Offer" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500" />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Type *</label>
                <select id="promo-input-type" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500">
                  <option value="percent">% Percent</option>
                  <option value="flat">Flat ₹ Off</option>
                </select>
              </div>
              <div>
                <label id="promo-value-label" class="block text-slate-300 font-semibold mb-1">Discount (%)</label>
                <input type="number" id="promo-input-value" required min="1" max="100" value="10" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-emerald-500" />
              </div>
              <div id="promo-max-cap-wrap">
                <label class="block text-slate-300 font-semibold mb-1">Max Cap (₹)</label>
                <input type="number" id="promo-input-max-cap" min="0" step="50" value="1500" placeholder="0 = None" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-emerald-500" />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Applicable Plan</label>
                <select id="promo-input-plan" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500">
                  <option value="">All Membership Plans</option>
                  ${plans.filter(pl => pl.active).map(pl => `
                    <option value="${escapeHtml(pl.planId)}">${escapeHtml(pl.name)} (₹${Math.round((pl.price || 0) / 100).toLocaleString('en-IN')})</option>
                  `).join('')}
                </select>
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Min Plan Fee (₹)</label>
                <input type="number" id="promo-input-min-order" min="0" step="100" value="0" placeholder="0 = Any fee" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-emerald-500" />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Valid From</label>
                <input type="date" id="promo-input-from" class="w-full px-2.5 py-2 bg-slate-950 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-emerald-500" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Valid Until</label>
                <input type="date" id="promo-input-until" class="w-full px-2.5 py-2 bg-slate-950 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-emerald-500" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Max Uses</label>
                <input type="number" id="promo-input-max-uses" min="0" value="0" placeholder="0 = ∞" class="w-full px-2.5 py-2 bg-slate-950 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-emerald-500" />
              </div>
            </div>

            <label class="flex items-start gap-2.5 p-3 rounded-xl bg-slate-950/70 border border-white/5 cursor-pointer">
              <input type="checkbox" id="promo-input-portal" checked class="mt-0.5 rounded border-white/20 bg-slate-900 text-emerald-500" />
              <div>
                <div class="font-bold text-white">Show in Member Portal (Renew Plans)</div>
                <div class="text-[11px] text-slate-400">Members see this promo badge in their app. Uncheck for private reception / VIP codes.</div>
              </div>
            </label>

            <div class="pt-3 border-t border-white/5 flex flex-wrap items-center justify-end gap-2 mt-1">
              <button type="button" id="btn-cancel-promo-modal" class="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 font-semibold">
                Cancel
              </button>
              <button type="submit" id="btn-submit-promo" class="px-5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold shadow-md shadow-emerald-500/20">
                Save Promo Code
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `;
}

export function initPlansEvents() {
  const modal = document.getElementById('modal-add-plan');
  const btnOpen = document.getElementById('btn-open-add-plan');
  const btnClose = document.getElementById('btn-close-plan-modal');
  const btnCancel = document.getElementById('btn-cancel-plan-modal');
  const form = document.getElementById('form-new-plan');

  const openM = () => modal?.classList.remove('hidden');
  const closeM = () => modal?.classList.add('hidden');

  btnOpen?.addEventListener('click', () => {
    form?.reset();
    const editEl = document.getElementById('edit-plan-id');
    const titleEl = document.getElementById('plan-modal-title');
    const submitEl = document.getElementById('btn-submit-plan');
    if (editEl) editEl.value = '';
    if (titleEl) titleEl.textContent = 'Create Membership Plan';
    if (submitEl) submitEl.textContent = 'Create Plan';
    openM();
  });
  btnClose?.addEventListener('click', closeM);
  btnCancel?.addEventListener('click', closeM);
  modal?.addEventListener('click', (e) => { if (e.target === modal) closeM(); });

  document.querySelectorAll('.btn-edit-plan').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-id');
      const plan = store.getPlans().find(p => p.planId === id);
      if (!plan) return;
      document.getElementById('edit-plan-id').value = plan.planId;
      document.getElementById('new-plan-name').value = plan.name;
      document.getElementById('new-plan-duration').value = plan.durationValue;
      document.getElementById('new-plan-unit').value = plan.durationUnit || 'months';
      document.getElementById('new-plan-price').value = Math.round((plan.price || 0) / 100);
      document.getElementById('new-plan-mrp').value = plan.compareAtPrice > 0 ? Math.round(plan.compareAtPrice / 100) : '';
      document.getElementById('new-plan-badge').value = plan.offerBadge || '';
      const limitSel = document.getElementById('new-plan-session-limit');
      if (limitSel) {
        const curLimit = (plan.sessionLimitMinutes !== undefined && plan.sessionLimitMinutes !== null) ? String(plan.sessionLimitMinutes) : '-1';
        if (!Array.from(limitSel.options).some(o => o.value === curLimit)) {
          const opt = document.createElement('option');
          opt.value = curLimit;
          opt.textContent = `${curLimit} Minutes Custom Slot`;
          limitSel.appendChild(opt);
        }
        limitSel.value = curLimit;
      }
      document.getElementById('new-plan-desc').value = plan.description || '';
      const titleEl = document.getElementById('plan-modal-title');
      const submitEl = document.getElementById('btn-submit-plan');
      if (titleEl) titleEl.textContent = `Edit Plan — ${plan.name}`;
      if (submitEl) submitEl.textContent = 'Save Plan Changes';
      openM();
    });
  });

  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = document.getElementById('btn-submit-plan');
      const editId = document.getElementById('edit-plan-id')?.value;
      const name = document.getElementById('new-plan-name')?.value?.trim();
      const duration = parseInt(document.getElementById('new-plan-duration')?.value, 10);
      const unit = document.getElementById('new-plan-unit')?.value;
      const priceRupees = parseFloat(document.getElementById('new-plan-price')?.value) || 0;
      const mrpRupees = parseFloat(document.getElementById('new-plan-mrp')?.value) || 0;
      const offerBadge = document.getElementById('new-plan-badge')?.value?.trim() || '';
      const rawLimit = parseInt(document.getElementById('new-plan-session-limit')?.value ?? '-1', 10);
      const sessionLimitMinutes = Number.isFinite(rawLimit) ? rawLimit : -1;
      const desc = document.getElementById('new-plan-desc')?.value?.trim() || '';

      if (mrpRupees > 0 && mrpRupees <= priceRupees) {
        showToast('Original MRP must be higher than Selling Price (or leave MRP blank).', 'warning');
        return;
      }

      const payload = {
        name,
        durationValue: duration,
        durationUnit: unit,
        price: Math.round(priceRupees * 100),
        compareAtPrice: mrpRupees > priceRupees ? Math.round(mrpRupees * 100) : 0,
        offerBadge,
        sessionLimitMinutes,
        description: desc
      };

      const origText = submitBtn?.textContent;
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Saving...';
      }

      try {
        if (editId) {
          await store.updatePlan(editId, payload);
          showToast(`Plan Updated: ${name} (₹${priceRupees.toLocaleString('en-IN')})`, 'success');
        } else {
          await store.addPlan(payload);
          showToast(`Plan Created: ${name} (₹${priceRupees.toLocaleString('en-IN')})`, 'success');
        }
        closeM();
        window.fitpulseRefreshView?.();
      } catch (err) {
        showToast(err.message || 'Could not save membership plan.', 'error');
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = origText;
        }
      }
    });
  }

  document.querySelectorAll('.btn-archive-plan').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-id');
      const ok = await window.showConfirmModal?.({
        title: 'Archive Membership Plan',
        message: 'Archive this plan? Existing members remain unaffected, and you can reactivate it anytime.',
        confirmLabel: 'Archive Plan',
        dangerous: true
      });
      if (!ok) return;
      try {
        await store.archivePlan(id);
        showToast('Plan archived successfully', 'info');
        window.fitpulseRefreshView?.();
      } catch (err) {
        showToast(err.message || 'Could not archive plan.', 'error');
      }
    });
  });

  document.querySelectorAll('.btn-reactivate-plan').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-id');
      try {
        await store.updatePlan(id, { active: true });
        showToast('Plan reactivated!', 'success');
        window.fitpulseRefreshView?.();
      } catch (err) {
        showToast(err.message || 'Could not reactivate plan.', 'error');
      }
    });
  });

  // ── Promo Code Modal & Handlers ────────────────────────────────────────
  const promoModal = document.getElementById('modal-promo-code');
  const promoForm = document.getElementById('form-promo-code');
  const promoTypeEl = document.getElementById('promo-input-type');
  const promoValEl = document.getElementById('promo-input-value');
  const promoValLabel = document.getElementById('promo-value-label');
  const promoCapWrap = document.getElementById('promo-max-cap-wrap');

  const syncPromoTypeFields = () => {
    const isPercent = (promoTypeEl?.value || 'percent') === 'percent';
    if (promoValLabel) promoValLabel.textContent = isPercent ? 'Discount (%)' : 'Flat Off (₹)';
    if (promoValEl) promoValEl.max = isPercent ? '100' : '1000000';
    promoCapWrap?.classList.toggle('hidden', !isPercent);
  };

  promoTypeEl?.addEventListener('change', syncPromoTypeFields);
  document.getElementById('promo-input-code')?.addEventListener('input', (e) => {
    e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  });

  const openPromoModal = () => { syncPromoTypeFields(); promoModal?.classList.remove('hidden'); };
  const closePromoModal = () => promoModal?.classList.add('hidden');

  const handleNewPromo = () => {
    promoForm?.reset();
    document.getElementById('edit-promo-id').value = '';
    document.getElementById('promo-input-code').disabled = false;
    document.getElementById('promo-modal-title').textContent = 'Create Promo Code';
    document.getElementById('btn-submit-promo').textContent = 'Create Promo Code';
    document.getElementById('promo-input-portal').checked = true;
    openPromoModal();
  };

  document.getElementById('btn-open-add-promo')?.addEventListener('click', handleNewPromo);
  document.getElementById('btn-open-add-promo-inline')?.addEventListener('click', handleNewPromo);
  document.getElementById('btn-close-promo-modal')?.addEventListener('click', closePromoModal);
  document.getElementById('btn-cancel-promo-modal')?.addEventListener('click', closePromoModal);
  promoModal?.addEventListener('click', (e) => { if (e.target === promoModal) closePromoModal(); });

  document.querySelectorAll('.btn-edit-promo').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-id');
      const promo = store.getPromos({ includeInactive: true }).find(p => p.promoId === id);
      if (!promo) return;
      document.getElementById('edit-promo-id').value = promo.promoId;
      const codeInput = document.getElementById('promo-input-code');
      if (codeInput) codeInput.value = promo.code;
      document.getElementById('promo-input-title').value = promo.title || '';
      document.getElementById('promo-input-type').value = promo.discountType || 'percent';
      document.getElementById('promo-input-value').value = promo.discountType === 'percent'
        ? promo.discountValue
        : Math.round((promo.discountValue || 0) / 100);
      document.getElementById('promo-input-max-cap').value = promo.maxDiscount > 0 ? Math.round(promo.maxDiscount / 100) : 0;
      document.getElementById('promo-input-plan').value = promo.planId || '';
      document.getElementById('promo-input-min-order').value = promo.minOrderAmount > 0 ? Math.round(promo.minOrderAmount / 100) : 0;
      document.getElementById('promo-input-from').value = promo.validFrom || '';
      document.getElementById('promo-input-until').value = promo.validUntil || '';
      document.getElementById('promo-input-max-uses').value = promo.maxUses || 0;
      document.getElementById('promo-input-portal').checked = Boolean(promo.showOnPortal);
      document.getElementById('promo-modal-title').textContent = `Edit Promo — ${promo.code}`;
      document.getElementById('btn-submit-promo').textContent = 'Save Promo Changes';
      openPromoModal();
    });
  });

  promoForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = document.getElementById('edit-promo-id')?.value || '';
    const code = document.getElementById('promo-input-code')?.value?.trim().toUpperCase();
    const title = document.getElementById('promo-input-title')?.value?.trim() || '';
    const discountType = document.getElementById('promo-input-type')?.value || 'percent';
    const rawVal = parseFloat(document.getElementById('promo-input-value')?.value) || 0;
    const maxCapRupees = parseFloat(document.getElementById('promo-input-max-cap')?.value) || 0;
    const minOrderRupees = parseFloat(document.getElementById('promo-input-min-order')?.value) || 0;
    const planId = document.getElementById('promo-input-plan')?.value || '';
    const validFrom = document.getElementById('promo-input-from')?.value || '';
    const validUntil = document.getElementById('promo-input-until')?.value || '';
    const maxUses = Math.max(0, parseInt(document.getElementById('promo-input-max-uses')?.value, 10) || 0);
    const showOnPortal = Boolean(document.getElementById('promo-input-portal')?.checked);

    if (!code || !/^[A-Z0-9_-]{2,24}$/.test(code)) {
      showToast('Promo code must be 2-24 characters (A-Z, 0-9, -, _).', 'warning');
      return;
    }
    if (discountType === 'percent' && (rawVal < 1 || rawVal > 100)) {
      showToast('Percentage discount must be between 1% and 100%.', 'warning');
      return;
    }
    if (discountType === 'flat' && rawVal < 1) {
      showToast('Flat discount amount must be at least ₹1.', 'warning');
      return;
    }
    if (validFrom && validUntil && validUntil < validFrom) {
      showToast('Valid Until date cannot be earlier than Valid From date.', 'warning');
      return;
    }

    const submitBtn = document.getElementById('btn-submit-promo');
    const origText = submitBtn?.textContent;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Saving...';
    }

    const payload = {
      code,
      title,
      discountType,
      discountValue: discountType === 'percent' ? Math.round(rawVal) : Math.round(rawVal * 100),
      maxDiscount: discountType === 'percent' ? Math.max(0, Math.round(maxCapRupees * 100)) : 0,
      minOrderAmount: Math.max(0, Math.round(minOrderRupees * 100)),
      planId,
      validFrom,
      validUntil,
      maxUses,
      showOnPortal
    };

    try {
      if (editId) {
        await store.updatePromo(editId, payload);
        showToast(`Promo "${code}" updated!`, 'success');
      } else {
        await store.addPromo(payload);
        showToast(`Promo code "${code}" created!`, 'success');
      }
      closePromoModal();
      window.fitpulseRefreshView?.();
    } catch (err) {
      showToast(err.message || 'Could not save promo code.', 'error');
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = origText;
      }
    }
  });

  document.querySelectorAll('.btn-toggle-promo').forEach(btn => {
    btn.addEventListener('click', async () => {
      try {
        const promo = await store.togglePromoActive(btn.getAttribute('data-id'));
        if (promo) {
          showToast(`Promo ${promo.code} ${promo.active ? 'activated' : 'paused'}.`, 'info');
          window.fitpulseRefreshView?.();
        }
      } catch (err) {
        showToast(err.message || 'Could not update promo status.', 'error');
      }
    });
  });

  document.querySelectorAll('.btn-delete-promo').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-id');
      const code = btn.getAttribute('data-code');
      const ok = await window.showConfirmModal?.({
        title: `Delete Promo "${code}"?`,
        message: 'Members and front desk will no longer be able to apply this code. Past receipts remain intact.',
        confirmLabel: 'Delete Promo',
        dangerous: true
      });
      if (!ok) return;
      try {
        await store.deletePromo(id);
        showToast(`Promo ${code} deleted.`, 'info');
        window.fitpulseRefreshView?.();
      } catch (err) {
        showToast(err.message || 'Could not delete promo code.', 'error');
      }
    });
  });
}
