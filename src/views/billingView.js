import { store } from '../services/store.js';
import { auth } from '../services/auth.js';
import { hasFeature } from '../config/features.js';
import { playCashChime } from '../utils/audio.js';
import { escapeHtml } from '../utils/media.js';
import { generateQrDataUrl } from '../utils/qr.js';
import { formatMemberAddress } from '../utils/kyc.js';
import { computeGstBreakdown } from '../utils/sessionTimer.js';
import { POS_ADDON_PRESETS } from '../utils/workoutPresets.js';

export function renderBilling() {
  const gym = store.getActiveGym();
  const branding = gym.branding || {};
  const isWL = hasFeature('whiteLabel', gym) || Boolean(branding.isWhiteLabelActive);
  const isOwner = auth.isOwner();
  const members = store.getMembers();
  const plans = store.getPlans().filter((p) => p.active !== false);
  const activePromos = store.getPromos({ includeInactive: false });
  const maxManualPct = store.getMaxManualDiscountPercent();
  const payments = store.getPayments(null, null, { includeVoided: true });
  const primaryColor = isWL ? (branding.primaryColor || '#10b981') : '#10b981';

  if (members.length === 0) {
    return `
      <div class="flex flex-col w-full gap-6 pb-12 animate-fadeIn">
        <div class="p-8 rounded-2xl bg-slate-900 border border-white/10 text-center">
          <span class="material-symbols-outlined text-slate-600 text-5xl mb-2">point_of_sale</span>
          <h3 class="text-base font-bold text-white mb-1">No Members Enrolled in ${escapeHtml(gym.gymName)} Yet</h3>
          <p class="text-xs text-slate-400 mb-4">Enroll a member first to collect payments, renew plans, and issue GST invoices.</p>
          <a href="#/members" class="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-500 text-slate-950">Go to Members Directory</a>
        </div>
      </div>
    `;
  }

  const hashParts = window.location.hash.split('?');
  const queryParams = hashParts[1] ? new URLSearchParams(hashParts[1]) : null;
  const requestedMemberId = queryParams?.get('member') || '';
  const requestedMode = queryParams?.get('mode') || '';
  const requestedPlanId = queryParams?.get('plan') || '';
  const requestedPromo = (queryParams?.get('promo') || '').trim().toUpperCase();
  const requestedRef = (queryParams?.get('ref') || '').trim();
  const preselectedMember = requestedMemberId ? members.find((m) => m.memberId === requestedMemberId) : null;
  const initialMember = preselectedMember || members[0];
  const matchedPlan = (requestedPlanId && plans.find((p) => p.planId === requestedPlanId)) || plans.find((p) => p.planId === initialMember.currentSubscription?.planId) || plans[0] || null;
  const hasPrefillRequest = Boolean(preselectedMember && (requestedPlanId || requestedPromo || requestedRef));
  const isAddonDefault = requestedMode === 'addon' || (!requestedPlanId && plans.length === 0 && (initialMember.totalOutstandingBalance || 0) <= 0);
  const isDuesDefault = !isAddonDefault && ((requestedMode === 'dues' && (initialMember.totalOutstandingBalance || 0) > 0) || plans.length === 0);
  const initialDuesRupees = Math.round((initialMember.totalOutstandingBalance || 0) / 100);
  const firstFeeRupees = isAddonDefault
    ? POS_ADDON_PRESETS[0].priceRupees
    : isDuesDefault
      ? (initialDuesRupees > 0 ? initialDuesRupees : 2500)
      : matchedPlan
        ? Math.round(matchedPlan.price / 100)
        : initialMember.currentSubscription?.fee
          ? Math.round(initialMember.currentSubscription.fee / 100)
          : 2500;
  const firstPlanTitle = isAddonDefault
    ? POS_ADDON_PRESETS[0].name
    : isDuesDefault
      ? 'Pending Dues Settlement'
      : matchedPlan
        ? `${matchedPlan.name} Renewal`
        : 'Membership Pass Renewal';
  const maxSeq = payments.reduce((max, p) => {
    const m = String(p.receiptNo || '').match(/(\d+)$/);
    const seq = m ? parseInt(m[1], 10) : 0;
    return seq > max ? seq : max;
  }, 0);
  const nextReceiptNo = `${branding.receiptPrefix || 'FP-REC-'}${String(maxSeq + 1).padStart(5, '0')}`;
  const gymUpiId = (gym.settings?.upiId || '').trim() || `${(gym.slug || 'fitpulse').replace(/[^a-z0-9]/gi, '').toLowerCase()}@upi`;

  return `
    <div class="flex flex-col w-full gap-6 pb-12 animate-fadeIn">
      <!-- POS Top Bar -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 rounded-2xl bg-slate-900 border border-white/5">
        <div class="flex items-center gap-3 min-w-0">
          <div class="p-2.5 sm:p-3 rounded-xl bg-emerald-500/10 text-emerald-400 shrink-0">
            <span class="material-symbols-outlined text-xl sm:text-2xl">point_of_sale</span>
          </div>
          <div class="min-w-0">
            <h1 class="text-lg sm:text-xl font-bold text-white tracking-tight">POS Billing &amp; Payment Terminal</h1>
            <p class="text-xs text-slate-400 truncate">
              Terminal #01 (Operator: <strong class="text-white">${escapeHtml(store.data.currentUser?.fullName || 'Operator')}</strong>) • Fast Payment Ledger
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2 flex-wrap w-full sm:w-auto">
          ${isOwner && payments.length > 0 ? `
            <button type="button" id="btn-pos-export-csv" class="flex-1 sm:flex-none justify-center flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-white/10 transition-colors">
              <span class="material-symbols-outlined text-base text-emerald-400">download</span>
              <span>Export CSV</span>
            </button>
          ` : ''}
          <button type="button" data-action="print" class="flex-1 sm:flex-none justify-center flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-white/10 transition-colors">
            <span class="material-symbols-outlined text-base">print</span>
            <span>Print Invoice</span>
          </button>
        </div>
      </div>

      <!-- Two-Column POS Split -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        <!-- Left: Payment Entry Form (7 cols) -->
        <div class="lg:col-span-7 bg-slate-900 border border-white/10 rounded-2xl p-4 sm:p-6 shadow-xl flex flex-col gap-4 sm:gap-5">
          <div class="flex items-center justify-between pb-3 border-b border-white/5 gap-2">
            <h3 class="text-base font-bold text-white flex items-center gap-2">
              <span class="material-symbols-outlined text-emerald-400">receipt_long</span>
              <span>1. Enter Payment Details</span>
            </h3>
            <span class="text-xs text-slate-400 shrink-0">Step 1 of 2</span>
          </div>

          <!-- Select Member -->
          <div>
            <div class="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
              <label for="billing-member-select" class="block text-xs uppercase tracking-wider text-slate-400 font-bold">
                Select Member / Athlete
              </label>
              <div class="flex items-center gap-2">
                ${preselectedMember ? `
                  <span id="billing-direct-link-badge" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                    ${hasPrefillRequest ? `Portal Request: ${escapeHtml(preselectedMember.fullName)}` : `Preselected: ${escapeHtml(preselectedMember.fullName)}`}
                  </span>
                ` : ''}
                <span id="billing-member-match-count" class="hidden text-[11px] font-mono text-slate-400"></span>
              </div>
            </div>
            <div class="relative mb-2">
              <span class="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-base pointer-events-none select-none">search</span>
              <input
                type="search"
                id="billing-member-search"
                placeholder="Quick filter by name, ID (e.g. IFF-00216), or phone..."
                class="w-full pl-9 pr-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
            <select 
              id="billing-member-select" 
              class="w-full px-3 sm:px-4 py-2.5 sm:py-3 bg-slate-950 border border-white/10 rounded-xl text-xs sm:text-sm text-white focus:outline-none focus:border-emerald-500 font-medium"
            >
              ${members.map((m) => `
                <option value="${escapeHtml(m.memberId)}" ${m.memberId === initialMember.memberId ? 'selected' : ''}>
                  ${escapeHtml(m.fullName)} (${escapeHtml(m.memberId)}) — ${escapeHtml(m.currentSubscription ? m.currentSubscription.planName : 'No Plan')} [Dues: ₹${Math.round((m.totalOutstandingBalance || 0) / 100).toLocaleString('en-IN')}]
                </option>
              `).join('')}
            </select>
          </div>

          <!-- Transaction Type & Plan / Add-On Selection -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs uppercase tracking-wider text-slate-400 font-bold mb-1.5">Transaction Purpose</label>
              <select id="billing-tx-type" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500 font-semibold">
                <option value="renew" ${!isDuesDefault && !isAddonDefault && plans.length > 0 ? 'selected' : ''} ${plans.length === 0 ? 'disabled' : ''}>Renew / Assign Membership Plan${plans.length === 0 ? ' (No Plans Yet)' : ''}</option>
                <option value="addon" ${isAddonDefault ? 'selected' : ''}>PT Pack / Day Pass / Locker / Retail</option>
                <option value="dues" ${isDuesDefault ? 'selected' : ''}>Settle Pending Dues Only</option>
              </select>
            </div>

            <div id="billing-plan-wrap" class="${isDuesDefault || isAddonDefault || plans.length === 0 ? 'hidden' : ''}">
              <label class="block text-xs uppercase tracking-wider text-slate-400 font-bold mb-1.5">Plan to Renew / Assign</label>
              <select id="billing-plan-select" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500 font-semibold">
                ${plans.map((p) => `
                  <option value="${escapeHtml(p.planId)}" data-price="${p.price}" data-val="${p.durationValue}" data-unit="${escapeHtml(p.durationUnit || 'months')}" ${matchedPlan && p.planId === matchedPlan.planId ? 'selected' : ''}>
                    ${escapeHtml(p.name)} — ₹${(p.price / 100).toLocaleString('en-IN')} (${p.durationValue} ${escapeHtml(p.durationUnit)})
                  </option>
                `).join('')}
              </select>
            </div>

            <div id="billing-addon-wrap" class="hidden">
              <label class="block text-xs uppercase tracking-wider text-cyan-400 font-bold mb-1.5">Select Add-On / Retail Item</label>
              <select id="billing-addon-preset" class="w-full px-3 py-2.5 bg-slate-950 border border-cyan-500/30 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-500 font-semibold">
                ${POS_ADDON_PRESETS.map((item) => `
                  <option value="${escapeHtml(item.id)}" data-name="${escapeHtml(item.name)}" data-price="${item.priceRupees}" data-pt="${item.ptCredits}" data-locker="${item.lockerPrompt ? '1' : '0'}">
                    ${escapeHtml(item.name)} — ₹${item.priceRupees.toLocaleString('en-IN')}
                  </option>
                `).join('')}
              </select>
            </div>
          </div>

          <div id="billing-addon-details" class="hidden p-3 rounded-xl bg-cyan-500/5 border border-cyan-500/20 space-y-2.5">
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div class="sm:col-span-1">
                <label class="block text-[10px] uppercase tracking-wider text-slate-400 font-bold mb-1">Invoice Item Name *</label>
                <input type="text" id="input-pos-addon-name" maxlength="100" value="${escapeHtml(POS_ADDON_PRESETS[0].name)}" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500" />
              </div>
              <div>
                <label class="block text-[10px] uppercase tracking-wider text-slate-400 font-bold mb-1">PT Sessions to Credit</label>
                <input type="number" id="input-pos-addon-pt" min="0" max="200" step="1" value="${POS_ADDON_PRESETS[0].ptCredits}" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-xs text-white font-mono focus:outline-none focus:border-cyan-500" />
              </div>
              <div>
                <label class="block text-[10px] uppercase tracking-wider text-slate-400 font-bold mb-1">Assign Locker # (Optional)</label>
                <input type="text" id="input-pos-addon-locker" maxlength="16" placeholder="e.g. L-24" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-xs text-white font-mono focus:outline-none focus:border-cyan-500" />
              </div>
            </div>
            <p id="billing-addon-locker-warn" class="hidden text-[11px] font-semibold text-amber-400"></p>
            <p class="text-[11px] text-slate-400">Credits PT sessions or assigns the member's locker automatically upon payment verification.</p>
          </div>

          <!-- Early Renewal / Queue Guardrail -->
          <div id="pos-early-renewal-wrap" class="hidden p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2.5 text-xs">
            <div class="flex items-start gap-2 text-amber-300">
              <span class="material-symbols-outlined text-base shrink-0 mt-0.5">event_upcoming</span>
              <div class="min-w-0">
                <div class="font-bold text-amber-200">Active Plan Notice — Avoid Double Overlap</div>
                <div id="pos-early-sub-desc" class="text-[11px] text-amber-200/85 mt-0.5"></div>
              </div>
            </div>
            <div>
              <label for="pos-activation-mode" class="block text-[10px] font-bold uppercase tracking-wider text-amber-300 mb-1">How should this new plan apply?</label>
              <select id="pos-activation-mode" class="w-full px-3 py-2 bg-slate-950 border border-amber-500/30 rounded-lg text-xs text-white font-semibold focus:outline-none focus:border-emerald-500">
                <option value="queue">Queue After Current Plan Ends (Recommended — Zero Days Lost)</option>
                <option value="immediate">Switch / Upgrade Immediately Starting Today</option>
              </select>
              <div id="pos-activation-preview" class="text-[11px] text-emerald-300 font-semibold mt-1.5"></div>
            </div>
          </div>

          <!-- Promo Code & Discount Controls -->
          <div id="pos-discount-controls" class="${isDuesDefault || plans.length === 0 ? 'hidden' : ''} p-3.5 sm:p-4 rounded-xl bg-slate-950/70 border border-white/10 space-y-3">
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <span class="text-xs uppercase tracking-wider text-slate-400 font-bold flex items-center gap-1.5">
                <span class="material-symbols-outlined text-sm text-amber-400">local_offer</span>
                <span>Promo Code &amp; Discount</span>
              </span>
              <span class="text-[11px] text-slate-400 font-semibold">
                ${maxManualPct >= 100 ? 'Owner: Full discount control' : maxManualPct === 0 ? 'Desk: Promo codes only' : `Desk spot cap: up to ${maxManualPct}%`}
              </span>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div class="sm:col-span-7 flex items-center gap-1.5">
                <input type="text" id="pos-promo-input" maxlength="24" value="${escapeHtml(requestedPromo)}" placeholder="Enter promo code (e.g. WELCOME10)" class="flex-1 min-w-0 px-3 py-2 bg-slate-900 border border-white/10 rounded-lg text-xs text-white font-mono uppercase focus:outline-none focus:border-emerald-500" />
                <button type="button" id="btn-apply-pos-promo" class="px-3 py-2 rounded-lg text-xs font-bold bg-amber-500/15 hover:bg-amber-500/25 text-amber-400 border border-amber-500/30 shrink-0">
                  Apply
                </button>
                <button type="button" id="btn-clear-pos-promo" class="hidden px-2.5 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-white/10 shrink-0">
                  Clear
                </button>
              </div>
              <div class="sm:col-span-5 flex items-center gap-1.5">
                <select id="pos-manual-disc-type" ${maxManualPct === 0 ? 'disabled' : ''} class="px-2 py-2 bg-slate-900 border border-white/10 rounded-lg text-xs text-white focus:outline-none focus:border-emerald-500 disabled:opacity-50">
                  <option value="flat">₹ Disc</option>
                  <option value="percent">% Disc</option>
                </select>
                <input type="number" id="pos-manual-disc-value" min="0" value="0" ${maxManualPct === 0 ? 'disabled placeholder="Restricted"' : 'placeholder="Spot disc"'} class="w-full min-w-0 px-3 py-2 bg-slate-900 border border-white/10 rounded-lg text-xs text-white font-mono focus:outline-none focus:border-emerald-500 disabled:opacity-50" />
              </div>
            </div>

            ${activePromos.length > 0 ? `
              <div class="flex items-center gap-1.5 flex-wrap pt-0.5">
                <span class="text-[10px] font-bold uppercase tracking-wider text-slate-500">Quick Offers:</span>
                ${activePromos.slice(0, 6).map(pr => `
                  <button type="button" class="btn-pos-quick-promo px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/25 transition-colors" data-code="${escapeHtml(pr.code)}">
                    ${escapeHtml(pr.code)} (${pr.discountType === 'percent' ? `${pr.discountValue}%` : `₹${Math.round(pr.discountValue / 100)}`})
                  </button>
                `).join('')}
              </div>
            ` : ''}

            <div id="pos-promo-feedback" class="hidden text-[11px] font-semibold"></div>
          </div>

          <!-- Line Items & Fee Selection -->
          <div class="p-3.5 sm:p-4 rounded-xl bg-slate-950/70 border border-white/5 flex flex-col gap-3">
            <div class="flex items-center justify-between gap-2 text-xs sm:text-sm">
              <span class="text-slate-300 font-medium">Billing Item:</span>
              <span id="pos-plan-name" class="font-bold text-white text-right">${escapeHtml(firstPlanTitle)}</span>
            </div>
            <div class="flex items-center justify-between gap-2 text-xs sm:text-sm">
              <span class="text-slate-400">Item Fee / Pending Dues:</span>
              <span id="pos-base-price" class="font-mono text-slate-200 shrink-0">₹${firstFeeRupees.toLocaleString('en-IN')}</span>
            </div>
            <div id="pos-discount-line" class="hidden items-center justify-between gap-2 text-xs pt-1 border-t border-white/5 text-emerald-400 font-semibold">
              <span id="pos-discount-label">Offer / Discount Applied:</span>
              <span id="pos-discount-amt" class="font-mono font-bold shrink-0">-₹0</span>
            </div>
            <div id="pos-prior-dues-row" class="${!isDuesDefault && initialDuesRupees > 0 && plans.length > 0 ? '' : 'hidden'} flex items-center justify-between flex-wrap gap-2 text-xs pt-1 border-t border-white/5">
              <label class="flex items-center gap-2 text-amber-400 font-semibold cursor-pointer">
                <input type="checkbox" id="cb-include-prior-dues" class="rounded border-white/20 bg-slate-900 text-amber-500 focus:ring-amber-500" />
                <span>Also settle prior pending dues (+₹<span id="pos-prior-dues-amt">${initialDuesRupees.toLocaleString('en-IN')}</span>)</span>
              </label>
              <span class="font-mono text-amber-400 font-bold" id="pos-prior-dues-badge">₹${initialDuesRupees.toLocaleString('en-IN')}</span>
            </div>
            <div class="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
              <span class="text-sm sm:text-base font-bold text-white">Net Amount Payable:</span>
              <span id="pos-net-payable" class="text-xl sm:text-2xl font-extrabold text-emerald-400 font-mono">₹${firstFeeRupees.toLocaleString('en-IN')}</span>
            </div>
          </div>

          <!-- Payment Amount Input (Support Partial Payments) -->
          <div>
            <div class="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
              <label class="text-xs uppercase tracking-wider text-slate-400 font-bold">
                Amount Collecting Now (₹)
              </label>
              <span class="text-[11px] sm:text-xs text-slate-500">Partial payments supported</span>
            </div>
            <div class="relative">
              <span class="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 text-lg font-bold">₹</span>
              <input 
                type="number" 
                id="input-pos-amount" 
                value="${firstFeeRupees}" 
                min="0"
                step="50"
                class="w-full pl-9 pr-4 py-3 bg-slate-950 border border-white/10 rounded-xl text-lg font-bold text-white focus:outline-none focus:border-emerald-500 font-mono"
              />
            </div>
          </div>

          <!-- Payment Method Selector (Tactile Tiles) -->
          <div>
            <label class="block text-xs uppercase tracking-wider text-slate-400 font-bold mb-2">
              Payment Method
            </label>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <button type="button" class="btn-pos-mode px-3 py-3 rounded-xl border border-emerald-500 bg-emerald-500/10 text-emerald-400 flex flex-col items-center gap-1 font-bold text-xs" data-mode="UPI">
                <span class="material-symbols-outlined text-xl">qr_code_scanner</span>
                <span>UPI / QR</span>
              </button>
              <button type="button" class="btn-pos-mode px-3 py-3 rounded-xl border border-white/10 bg-slate-800 text-slate-300 flex flex-col items-center gap-1 font-semibold text-xs hover:border-white/20" data-mode="Cash">
                <span class="material-symbols-outlined text-xl">payments</span>
                <span>Cash</span>
              </button>
              <button type="button" class="btn-pos-mode px-3 py-3 rounded-xl border border-white/10 bg-slate-800 text-slate-300 flex flex-col items-center gap-1 font-semibold text-xs hover:border-white/20" data-mode="Card">
                <span class="material-symbols-outlined text-xl">credit_card</span>
                <span>Card POS</span>
              </button>
              <button type="button" class="btn-pos-mode px-3 py-3 rounded-xl border border-white/10 bg-slate-800 text-slate-300 flex flex-col items-center gap-1 font-semibold text-xs hover:border-white/20" data-mode="Bank Transfer">
                <span class="material-symbols-outlined text-xl">account_balance</span>
                <span>Bank NEFT</span>
              </button>
            </div>
          </div>

          <!-- Dynamic UPI Box Preview -->
          <div id="dynamic-upi-container" class="p-3.5 sm:p-4 rounded-xl bg-slate-950/80 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center gap-3.5 sm:gap-4">
            <div class="w-20 h-20 bg-white p-1 rounded-lg flex items-center justify-center shrink-0 self-start sm:self-center">
              <img id="pos-upi-qr-img" src="${generateQrDataUrl(`upi://pay?pa=${encodeURIComponent(gymUpiId)}&pn=${encodeURIComponent(gym.gymName || '')}&cu=INR&am=${Math.max(1, firstFeeRupees)}`, 120)}" alt="UPI QR" class="w-full h-full object-contain"/>
            </div>
            <div class="flex-1 min-w-0 w-full">
              <div class="text-xs font-bold text-emerald-400">Scan offline-generated QR via GPay / PhonePe / Paytm</div>
              <div class="text-xs text-slate-400 mt-1 break-all">UPI ID: <span class="text-white font-mono">${escapeHtml(gymUpiId)}</span></div>
              <input 
                type="text" 
                id="input-pos-reference" 
                value="${escapeHtml(requestedRef)}"
                maxlength="40"
                placeholder="UPI UTR / Reference ID (e.g. 984021482012)" 
                class="mt-2 px-3 py-1.5 bg-slate-900 border border-white/10 rounded-lg text-xs text-white font-mono w-full focus:outline-none focus:border-emerald-500"
              />
              <div class="text-[10px] text-amber-300/90 mt-1.5 flex items-center gap-1">
                <span class="material-symbols-outlined text-xs">verified_user</span>
                <span>Verify credit &amp; UTR in your bank/UPI app before issuing tax invoice. Duplicate UTRs are blocked automatically.</span>
              </div>
            </div>
          </div>

          <!-- Notes -->
          <div>
            <label class="block text-xs uppercase tracking-wider text-slate-400 font-bold mb-1">
              Internal Reception Note
            </label>
            <input 
              type="text" 
              id="input-pos-notes" 
              placeholder="e.g. Locker #42 renewed. Member paid full fee."
              class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-xs text-white focus:outline-none focus:border-white/20"
            />
          </div>

          <!-- Target Member Safeguard Strip -->
          <div id="pos-target-member-guard" class="p-3.5 rounded-xl bg-emerald-950/30 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="material-symbols-outlined text-emerald-400 text-xl shrink-0">verified_user</span>
              <div class="min-w-0">
                <div class="text-[11px] uppercase tracking-wider text-slate-400 font-bold">Applying Payment To</div>
                <div class="text-sm font-extrabold text-white truncate">
                  <span id="pos-guard-name">${escapeHtml(initialMember.fullName)}</span>
                  <span id="pos-guard-id" class="ml-1 font-mono text-xs text-emerald-400">(${escapeHtml(initialMember.memberId)})</span>
                </div>
              </div>
            </div>
            <div class="text-left sm:text-right shrink-0 text-xs pt-1.5 sm:pt-0 border-t sm:border-t-0 border-emerald-500/20">
              <div id="pos-guard-status" class="font-bold text-slate-200">${escapeHtml(initialMember.currentSubscription?.status === 'expired' ? 'EXPIRED' : initialMember.currentSubscription?.status === 'frozen' ? 'FROZEN' : (initialMember.currentSubscription?.planName || 'No Plan'))}</div>
              <div id="pos-guard-dues" class="text-[11px] font-mono ${initialDuesRupees > 0 ? 'text-amber-400 font-bold' : 'text-slate-400'}">Dues: ₹${initialDuesRupees.toLocaleString('en-IN')}</div>
            </div>
          </div>

          <!-- Confirm Payment Button -->
          <button 
            id="btn-submit-payment" 
            class="w-full py-3.5 sm:py-4 px-4 sm:px-6 rounded-xl text-xs sm:text-sm font-extrabold text-slate-950 flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 active:scale-98 transition-all hover:brightness-110"
            style="background: ${primaryColor};"
          >
            <span class="material-symbols-outlined text-lg">verified</span>
            <span>CONFIRM PAYMENT &amp; ISSUE TAX INVOICE</span>
          </button>
        </div>

        <!-- Right: Official GST Tax Receipt / Invoice Preview (5 cols) -->
        <div class="lg:col-span-5 flex flex-col gap-4">
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold uppercase tracking-wider text-slate-400">Official Document Preview</span>
            <div class="flex items-center gap-2">
              <button type="button" data-action="print" class="text-xs font-semibold text-emerald-400 hover:underline flex items-center gap-1">
                <span class="material-symbols-outlined text-sm">print</span> Print
              </button>
            </div>
          </div>

          <!-- Printable Area (Designed for A4 & Screen) -->
          <div id="printable-receipt-area" class="bg-white text-slate-900 p-4 sm:p-6 rounded-2xl shadow-2xl border border-slate-200 flex flex-col justify-between min-h-[380px] sm:min-h-[460px]">
            <div>
              <!-- Invoice Header -->
              <div class="flex flex-col sm:flex-row items-start justify-between border-b border-slate-200 pb-4 mb-4 gap-3">
                <div class="flex items-start gap-2.5 min-w-0">
                  ${isWL && branding.logoUrl ? `<img src="${escapeHtml(branding.logoUrl)}" class="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0" alt="" />` : ''}
                  <div class="min-w-0">
                    <h2 class="text-base sm:text-lg font-black text-slate-950 tracking-tight uppercase break-words">${escapeHtml(branding.receiptHeader || gym.gymName)}</h2>
                    <div class="text-[11px] text-slate-600 font-medium">${escapeHtml(gym.legalEntity || gym.gymName)}</div>
                    <div class="text-[10px] text-slate-500">${gym.address?.street ? `${escapeHtml(gym.address.street)}, ` : ''}${escapeHtml(gym.address?.city || '')}</div>
                    <div class="text-[10px] text-slate-500">GSTIN: <strong class="text-slate-800">${escapeHtml(branding.gstin || 'N/A')}</strong></div>
                  </div>
                </div>
                <div class="text-left sm:text-right shrink-0">
                  <span class="inline-block whitespace-nowrap px-2.5 py-0.5 rounded text-[10px] font-black bg-emerald-100 text-emerald-800 uppercase tracking-widest border border-emerald-300">
                    TAX INVOICE
                  </span>
                  <div class="text-[11px] font-mono font-bold text-slate-800 mt-1" id="live-receipt-no">
                    ${nextReceiptNo}
                  </div>
                  <div class="text-[10px] text-slate-500" id="live-receipt-date">
                    ${new Date().toLocaleDateString('en-GB')}
                  </div>
                </div>
              </div>

              <!-- Bill To Member -->
              <div class="p-3 rounded-lg bg-slate-50 border border-slate-200 mb-4 text-xs">
                <div class="font-bold text-slate-950" id="receipt-member-name">${escapeHtml(initialMember.fullName)}</div>
                <div class="text-slate-600">Member ID: <span class="font-mono font-bold text-slate-800" id="receipt-member-id">${escapeHtml(initialMember.memberId)}</span></div>
                <div class="text-slate-600">Contact: <span id="receipt-member-phone">${escapeHtml(initialMember.phone)}</span></div>
                <div id="receipt-member-address" class="text-[11px] text-slate-500 mt-0.5 ${formatMemberAddress(initialMember.address) ? '' : 'hidden'}">${escapeHtml(formatMemberAddress(initialMember.address))}</div>
              </div>

              <!-- Itemized Table -->
              <table class="w-full text-left text-xs mb-4">
                <thead>
                  <tr class="border-b border-slate-200 text-slate-500 font-semibold">
                    <th class="py-1">Description</th>
                    <th class="py-1 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  <tr>
                    <td class="py-2 pr-2">
                      <div class="font-bold text-slate-800" id="receipt-item-name">${escapeHtml(firstPlanTitle)}</div>
                      <div class="text-[10px] text-slate-500">Official Receipt</div>
                    </td>
                    <td class="py-2 text-right font-mono font-bold text-slate-900 whitespace-nowrap" id="receipt-item-price">
                      ₹${firstFeeRupees.toLocaleString('en-IN')}.00
                    </td>
                  </tr>
                  <tr id="receipt-discount-row" class="hidden">
                    <td class="py-1.5 pr-2">
                      <div class="font-semibold text-emerald-700" id="receipt-discount-label">Discount Applied</div>
                    </td>
                    <td class="py-1.5 text-right font-mono font-bold text-emerald-700 whitespace-nowrap" id="receipt-discount-amt">
                      -₹0.00
                    </td>
                  </tr>
                  <tr id="receipt-taxable-row" class="hidden text-[11px] text-slate-600">
                    <td class="py-1 pr-2">Taxable Value</td>
                    <td class="py-1 text-right font-mono whitespace-nowrap" id="receipt-taxable-amt">₹0.00</td>
                  </tr>
                  <tr id="receipt-cgst-row" class="hidden text-[11px] text-slate-600">
                    <td class="py-1 pr-2" id="receipt-cgst-label">CGST (0%)</td>
                    <td class="py-1 text-right font-mono whitespace-nowrap" id="receipt-cgst-amt">₹0.00</td>
                  </tr>
                  <tr id="receipt-sgst-row" class="hidden text-[11px] text-slate-600">
                    <td class="py-1 pr-2" id="receipt-sgst-label">SGST (0%)</td>
                    <td class="py-1 text-right font-mono whitespace-nowrap" id="receipt-sgst-amt">₹0.00</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <!-- Total Settlement Card -->
            <div class="pt-3 border-t-2 border-slate-900">
              <div class="flex items-center justify-between text-sm font-extrabold text-slate-950 mb-1">
                <span>Total Amount Paid:</span>
                <span class="font-mono text-base text-emerald-700" id="receipt-total-paid">₹${firstFeeRupees.toLocaleString('en-IN')}.00</span>
              </div>
              <div class="flex items-center justify-between text-xs text-slate-600 mb-3">
                <span>Payment Mode:</span>
                <span class="font-semibold text-slate-800" id="receipt-payment-mode">UPI</span>
              </div>

              <div class="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 text-[10px] text-slate-500 flex-wrap">
                <span>Verified by: ${escapeHtml(store.data.currentUser?.fullName || 'Operator')}</span>
                <span id="receipt-status-badge" class="font-bold text-emerald-800">● PAID &amp; VERIFIED</span>
              </div>
              ${gym.settings?.invoiceFooter ? `<div class="text-[10px] text-center text-slate-400 italic mt-2">${escapeHtml(gym.settings.invoiceFooter)}</div>` : ''}
            </div>
          </div>
        </div>
      </div>

      <!-- Recent Receipts Ledger -->
      <div class="bg-slate-900 border border-white/10 rounded-2xl p-4 sm:p-6 shadow-xl">
        <div class="flex items-center justify-between gap-2 pb-3 border-b border-white/5 mb-4">
          <h3 class="text-base font-bold text-white flex items-center gap-2">
            <span class="material-symbols-outlined text-emerald-400">receipt</span>
            <span>Recent POS Receipts</span>
          </h3>
          <span class="text-xs text-slate-400 font-mono shrink-0">${payments.length} receipts</span>
        </div>
        ${payments.length === 0 ? `
          <div class="py-8 text-center text-xs text-slate-500">No payments collected yet.</div>
        ` : `
          <!-- Mobile Receipts Cards -->
          <div class="md:hidden space-y-2.5">
            ${payments.slice(0, 15).map(p => {
              const isVoid = p.status === 'void';
              const isRefunded = p.status === 'refunded';
              const isPartial = p.status === 'partially_refunded';
              const refundedPaise = Math.max(0, Number(p.refundedAmount || 0));
              const refundablePaise = Math.max(0, Number(p.amount || 0) - refundedPaise);
              return `
              <div class="p-3.5 rounded-xl bg-slate-950/70 border border-white/10 space-y-2 text-xs ${isVoid || isRefunded ? 'opacity-70' : ''}">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <div class="font-bold text-white truncate">${escapeHtml(p.memberName)} <span class="text-slate-500 font-mono font-normal">(${escapeHtml(p.memberId)})</span></div>
                    <div class="font-mono font-bold mt-0.5 ${isVoid ? 'text-rose-400 line-through' : isRefunded ? 'text-cyan-400 line-through' : 'text-emerald-400'}">
                      ${escapeHtml(p.receiptNo)}
                      ${isVoid ? `<span class="ml-1 px-1.5 py-0.5 rounded text-[9px] bg-rose-500/20 text-rose-400 no-underline inline-block">VOID</span>` : ''}
                      ${isRefunded ? `<span class="ml-1 px-1.5 py-0.5 rounded text-[9px] bg-cyan-500/20 text-cyan-300 no-underline inline-block">REFUNDED</span>` : ''}
                      ${isPartial ? `<span class="ml-1 px-1.5 py-0.5 rounded text-[9px] bg-amber-500/20 text-amber-300 no-underline inline-block">REFUNDED ₹${Math.round(refundedPaise / 100).toLocaleString('en-IN')}</span>` : ''}
                    </div>
                  </div>
                  <div class="text-right shrink-0">
                    <div class="font-mono font-bold text-sm text-white">₹${((p.amount || 0) / 100).toLocaleString('en-IN')}</div>
                    ${(p.discountAmount > 0 || p.promoCode) ? `
                      <div class="text-[10px] text-amber-400">
                        ${p.promoCode ? `${escapeHtml(p.promoCode)} ` : ''}${p.discountAmount > 0 ? `(-₹${Math.round(p.discountAmount / 100).toLocaleString('en-IN')})` : ''}
                      </div>
                    ` : ''}
                  </div>
                </div>
                <div class="flex items-center justify-between gap-2 pt-2 border-t border-white/5 text-[11px] text-slate-400 flex-wrap">
                  <span>${escapeHtml(p.method)} · ${escapeHtml(p.paidAt)}</span>
                  <div class="flex items-center gap-1.5">
                    <button type="button" class="btn-pos-load-receipt px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold" data-id="${escapeHtml(p.paymentId)}">
                      Print Copy
                    </button>
                    ${isOwner && !isVoid && !isRefunded ? `
                      <button type="button" class="btn-pos-refund-receipt px-2.5 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/25 font-semibold" data-id="${escapeHtml(p.paymentId)}">
                        Refund
                      </button>
                      <button type="button" class="btn-pos-void-receipt px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 font-semibold" data-id="${escapeHtml(p.paymentId)}" data-rec="${escapeHtml(p.receiptNo)}">
                        Void
                      </button>
                    ` : ''}
                  </div>
                </div>
              </div>
            `; }).join('')}
          </div>

          <!-- Desktop Receipts Table -->
          <div class="hidden md:block overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead>
                <tr class="text-slate-400 uppercase tracking-wider border-b border-white/5">
                  <th class="py-2.5 px-3">Receipt No</th>
                  <th class="py-2.5 px-3">Member</th>
                  <th class="py-2.5 px-3">Amount</th>
                  <th class="py-2.5 px-3">Mode &amp; Ref</th>
                  <th class="py-2.5 px-3">Date</th>
                  <th class="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-white/5">
                ${payments.slice(0, 15).map(p => {
                  const isVoid = p.status === 'void';
                  const isRefunded = p.status === 'refunded';
                  const isPartial = p.status === 'partially_refunded';
                  const refundedPaise = Math.max(0, Number(p.refundedAmount || 0));
                  return `
                  <tr class="hover:bg-slate-800/40 ${isVoid || isRefunded ? 'opacity-70' : ''}">
                    <td class="py-2.5 px-3 font-mono font-bold ${isVoid ? 'text-rose-400 line-through' : isRefunded ? 'text-cyan-400 line-through' : 'text-emerald-400'}">
                      ${escapeHtml(p.receiptNo)}
                      ${isVoid ? `<span class="ml-1 px-1.5 py-0.5 rounded text-[9px] bg-rose-500/20 text-rose-400 no-underline inline-block">VOID</span>` : ''}
                      ${isRefunded ? `<span class="ml-1 px-1.5 py-0.5 rounded text-[9px] bg-cyan-500/20 text-cyan-300 no-underline inline-block">REFUNDED</span>` : ''}
                      ${isPartial ? `<span class="ml-1 px-1.5 py-0.5 rounded text-[9px] bg-amber-500/20 text-amber-300 no-underline inline-block">REFUNDED ₹${Math.round(refundedPaise / 100).toLocaleString('en-IN')}</span>` : ''}
                    </td>
                    <td class="py-2.5 px-3 font-semibold text-white">${escapeHtml(p.memberName)} <span class="text-slate-500 font-mono">(${escapeHtml(p.memberId)})</span></td>
                    <td class="py-2.5 px-3 font-mono font-bold text-white">
                      ₹${((p.amount || 0) / 100).toLocaleString('en-IN')}
                      ${(p.discountAmount > 0 || p.promoCode) ? `
                        <div class="text-[10px] font-normal text-amber-400">
                          ${p.promoCode ? `${escapeHtml(p.promoCode)} ` : ''}${p.discountAmount > 0 ? `(-₹${Math.round(p.discountAmount / 100).toLocaleString('en-IN')})` : ''}
                        </div>
                      ` : ''}
                    </td>
                    <td class="py-2.5 px-3 text-slate-300">${escapeHtml(p.method)} · <span class="text-slate-500 font-mono">${escapeHtml(p.reference || 'DIRECT')}</span></td>
                    <td class="py-2.5 px-3 text-slate-400 whitespace-nowrap">${escapeHtml(p.paidAt)}</td>
                    <td class="py-2.5 px-3 text-right">
                      <div class="flex items-center justify-end gap-1.5">
                        <button type="button" class="btn-pos-load-receipt px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold" data-id="${escapeHtml(p.paymentId)}">
                          Print Copy
                        </button>
                        ${isOwner && !isVoid && !isRefunded ? `
                          <button type="button" class="btn-pos-refund-receipt px-2.5 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/25 font-semibold" data-id="${escapeHtml(p.paymentId)}">
                            Refund
                          </button>
                          <button type="button" class="btn-pos-void-receipt px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 font-semibold" data-id="${escapeHtml(p.paymentId)}" data-rec="${escapeHtml(p.receiptNo)}">
                            Void
                          </button>
                        ` : ''}
                      </div>
                    </td>
                  </tr>
                `; }).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    </div>

    <!-- Refund Receipt Modal -->
    <div id="modal-pos-refund" class="hidden fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div class="bg-slate-900 border border-amber-500/30 rounded-2xl p-5 sm:p-6 max-w-md w-full shadow-2xl space-y-4 text-xs">
        <div class="flex items-center justify-between pb-3 border-b border-white/5">
          <div>
            <h3 class="text-base font-bold text-white flex items-center gap-2">
              <span class="material-symbols-outlined text-amber-400">currency_rupee</span>
              <span>Process Receipt Refund</span>
            </h3>
            <p class="text-[11px] text-slate-400" id="pos-refund-subtitle">—</p>
          </div>
          <button type="button" id="btn-close-pos-refund" class="text-slate-400 hover:text-white p-1">
            <span class="material-symbols-outlined">close</span>
          </button>
        </div>

        <form id="form-pos-refund" class="space-y-3">
          <input type="hidden" id="pos-refund-payment-id" />
          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label class="block text-slate-300 font-semibold mb-1">Refund Amount (₹)</label>
              <input type="number" id="pos-refund-amount" min="1" step="1" required class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-white font-mono font-bold focus:outline-none focus:border-amber-400" />
            </div>
            <div>
              <label class="block text-slate-300 font-semibold mb-1">Refund Mode</label>
              <select id="pos-refund-mode" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-white focus:outline-none focus:border-amber-400">
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
                <option value="Card">Card</option>
                <option value="Bank Transfer">Bank Transfer</option>
              </select>
            </div>
          </div>
          <div>
            <label class="block text-slate-300 font-semibold mb-1">Refund UTR / Reference</label>
            <input type="text" id="pos-refund-ref" maxlength="100" placeholder="e.g. UPI-REF-920184" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-white font-mono focus:outline-none focus:border-amber-400" />
          </div>
          <div>
            <label class="block text-slate-300 font-semibold mb-1">Refund Reason</label>
            <input type="text" id="pos-refund-reason" maxlength="250" required value="Accidental / duplicate renewal refunded" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-white focus:outline-none focus:border-amber-400" />
          </div>
          <label id="pos-refund-cancel-sub-wrap" class="hidden p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 flex items-start gap-2 cursor-pointer text-rose-200">
            <input type="checkbox" id="cb-pos-refund-cancel-sub" class="mt-0.5 rounded border-rose-400/50 bg-slate-950 text-rose-500" />
            <span id="pos-refund-cancel-sub-label">Also cancel linked membership subscription</span>
          </label>
          <div class="flex items-center gap-2 pt-2">
            <button type="button" id="btn-cancel-pos-refund" class="px-4 py-2.5 rounded-xl font-bold bg-slate-800 text-slate-300 border border-white/10">Cancel</button>
            <button type="submit" id="btn-submit-pos-refund" class="flex-1 py-2.5 px-4 rounded-xl font-extrabold bg-amber-500 hover:bg-amber-400 text-slate-950">Confirm &amp; Issue Refund</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

export function initBillingEvents() {
  const gym = store.getActiveGym();
  const selectMember = document.getElementById('billing-member-select');
  const selectTxType = document.getElementById('billing-tx-type');
  const selectPlan = document.getElementById('billing-plan-select');
  const planWrap = document.getElementById('billing-plan-wrap');
  const addonWrap = document.getElementById('billing-addon-wrap');
  const addonDetails = document.getElementById('billing-addon-details');
  const selectAddonPreset = document.getElementById('billing-addon-preset');
  const addonNameInput = document.getElementById('input-pos-addon-name');
  const addonPtInput = document.getElementById('input-pos-addon-pt');
  const addonLockerInput = document.getElementById('input-pos-addon-locker');
  const addonLockerWarn = document.getElementById('billing-addon-locker-warn');
  const inputAmount = document.getElementById('input-pos-amount');
  const btnSubmit = document.getElementById('btn-submit-payment');
  let selectedMode = 'UPI';

  if (!selectMember) return;

  const updateQrAmount = (rupees) => {
    const qrImg = document.getElementById('pos-upi-qr-img');
    if (!qrImg) return;
    const upiId = (gym.settings?.upiId || '').trim() || `${(gym.slug || 'fitpulse').replace(/[^a-z0-9]/gi, '').toLowerCase()}@upi`;
    const upiUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(gym.gymName || '')}&cu=INR&am=${Math.max(1, rupees)}`;
    qrImg.src = generateQrDataUrl(upiUri, 120);
  };

  const inputMemberSearch = document.getElementById('billing-member-search');
  const matchCountEl = document.getElementById('billing-member-match-count');
  const discountControlsWrap = document.getElementById('pos-discount-controls');
  const promoInput = document.getElementById('pos-promo-input');
  const btnApplyPromo = document.getElementById('btn-apply-pos-promo');
  const btnClearPromo = document.getElementById('btn-clear-pos-promo');
  const promoFeedback = document.getElementById('pos-promo-feedback');
  const manualDiscTypeEl = document.getElementById('pos-manual-disc-type');
  const manualDiscValEl = document.getElementById('pos-manual-disc-value');
  let appliedPromoCode = '';

  const matchMemberPlan = (member) => {
    if (member?.currentSubscription?.planId && selectPlan) {
      const hasOpt = Array.from(selectPlan.options).some((o) => o.value === member.currentSubscription.planId);
      if (hasOpt) selectPlan.value = member.currentSubscription.planId;
    }
  };

  const syncDirectBadge = (member) => {
    const directBadge = document.getElementById('billing-direct-link-badge');
    if (directBadge && member) {
      directBadge.textContent = `Selected: ${member.fullName}`;
    }
  };

  const computePosDiscounts = (basePaise) => {
    let promoDiscPaise = 0;
    let promoValidObj = null;
    let promoError = '';

    if (appliedPromoCode) {
      const res = store.evaluatePromoCode({
        code: appliedPromoCode,
        planId: selectPlan?.value || '',
        amountPaise: basePaise
      });
      if (res.valid) {
        promoDiscPaise = res.discountPaise;
        promoValidObj = res.promo;
      } else {
        promoError = res.reason;
      }
    }

    const rawMan = Math.max(0, parseFloat(manualDiscValEl?.value || '0') || 0);
    const manualRawPaise = manualDiscTypeEl?.value === 'percent'
      ? Math.round((basePaise * Math.min(100, rawMan)) / 100)
      : Math.round(rawMan * 100);
    const maxPct = store.getMaxManualDiscountPercent();
    const maxAllowedPaise = maxPct >= 100 ? basePaise : Math.floor((basePaise * maxPct) / 100);
    const overManualCap = manualRawPaise > maxAllowedPaise;
    const manualDiscPaise = Math.min(basePaise, manualRawPaise, maxAllowedPaise);
    const totalDiscPaise = Math.min(basePaise, promoDiscPaise + manualDiscPaise);

    return {
      promoDiscPaise,
      promoValidObj,
      promoError,
      manualDiscPaise,
      manualRawPaise,
      maxPct,
      maxAllowedPaise,
      overManualCap,
      totalDiscPaise
    };
  };

  const syncAddonFieldsFromPreset = () => {
    const opt = selectAddonPreset?.selectedOptions[0];
    if (!opt) return;
    const itemName = opt.getAttribute('data-name') || '';
    const priceRupees = parseInt(opt.getAttribute('data-price') || '0', 10) || 0;
    const ptCredits = parseInt(opt.getAttribute('data-pt') || '0', 10) || 0;
    const lockerPrompt = opt.getAttribute('data-locker') === '1';
    if (addonNameInput) addonNameInput.value = itemName;
    if (addonPtInput) addonPtInput.value = ptCredits;
    if (inputAmount && selectTxType?.value === 'addon') inputAmount.value = priceRupees;
    if (addonLockerInput && lockerPrompt && !addonLockerInput.value.trim()) {
      const selM = store.getMembers().find(m => m.memberId === selectMember.value);
      if (selM?.lockerNumber) addonLockerInput.value = selM.lockerNumber;
    }
  };

  const syncAddonLockerWarning = () => {
    if (!addonLockerWarn) return;
    const lockerVal = addonLockerInput?.value?.trim() || '';
    const conflicts = lockerVal ? store.findLockerConflicts(lockerVal, selectMember.value) : [];
    if (conflicts.length > 0) {
      addonLockerWarn.textContent = `⚠️ Locker "${lockerVal}" is currently assigned to ${conflicts.map(c => c.fullName).join(', ')}. Saving will reassign only this member unless cleared.`;
      addonLockerWarn.classList.remove('hidden');
    } else {
      addonLockerWarn.textContent = '';
      addonLockerWarn.classList.add('hidden');
    }
  };

  const syncPosSummary = (opts) => {
    const preserveAmount = Boolean(opts && typeof opts === 'object' && opts.preserveAmount === true);
    const member = store.getMembers().find((m) => m.memberId === selectMember.value);
    const guardNameEl = document.getElementById('pos-guard-name');
    const guardIdEl = document.getElementById('pos-guard-id');
    const guardStatusEl = document.getElementById('pos-guard-status');
    const guardDuesEl = document.getElementById('pos-guard-dues');

    if (!member) {
      if (guardNameEl) guardNameEl.textContent = 'No matching member selected';
      if (guardIdEl) guardIdEl.textContent = '';
      if (guardStatusEl) guardStatusEl.textContent = '—';
      if (guardDuesEl) {
        guardDuesEl.textContent = 'Dues: —';
        guardDuesEl.className = 'text-[11px] font-mono text-slate-400';
      }
      if (btnSubmit) btnSubmit.disabled = true;
      return;
    }

    const rName = document.getElementById('receipt-member-name');
    const rId = document.getElementById('receipt-member-id');
    const rPhone = document.getElementById('receipt-member-phone');
    const rAddr = document.getElementById('receipt-member-address');
    const planNameEl = document.getElementById('pos-plan-name');
    const basePriceEl = document.getElementById('pos-base-price');
    const netPayableEl = document.getElementById('pos-net-payable');
    const rItemName = document.getElementById('receipt-item-name');
    const rItemPrice = document.getElementById('receipt-item-price');
    const rTotal = document.getElementById('receipt-total-paid');
    const posDiscLine = document.getElementById('pos-discount-line');
    const posDiscLabel = document.getElementById('pos-discount-label');
    const posDiscAmt = document.getElementById('pos-discount-amt');
    const rDiscRow = document.getElementById('receipt-discount-row');
    const rDiscLabel = document.getElementById('receipt-discount-label');
    const rDiscAmt = document.getElementById('receipt-discount-amt');

    if (rName) rName.textContent = member.fullName;
    if (rId) rId.textContent = member.memberId;
    if (rPhone) rPhone.textContent = member.phone;
    if (rAddr) {
      const addrStr = formatMemberAddress(member.address);
      rAddr.textContent = addrStr;
      rAddr.classList.toggle('hidden', !addrStr);
    }

    const txType = selectTxType?.value || 'renew';
    const priorDuesRow = document.getElementById('pos-prior-dues-row');
    const priorDuesCb = document.getElementById('cb-include-prior-dues');
    const priorDuesAmtEl = document.getElementById('pos-prior-dues-amt');
    const priorDuesBadgeEl = document.getElementById('pos-prior-dues-badge');
    const priorDuesRupees = Math.round((member.totalOutstandingBalance || 0) / 100);

    const subStatus = member.currentSubscription?.status;
    const guardStatusText = subStatus === 'expired'
      ? 'EXPIRED'
      : subStatus === 'frozen'
        ? 'FROZEN'
        : (member.currentSubscription?.planName || 'No Plan');
    if (guardNameEl) guardNameEl.textContent = member.fullName;
    if (guardIdEl) guardIdEl.textContent = `(${member.memberId})`;
    if (guardStatusEl) guardStatusEl.textContent = guardStatusText;
    if (guardDuesEl) {
      guardDuesEl.textContent = `Dues: ₹${priorDuesRupees.toLocaleString('en-IN')}`;
      guardDuesEl.className = `text-[11px] font-mono ${priorDuesRupees > 0 ? 'text-amber-400 font-bold' : 'text-slate-400'}`;
    }

    let feeRupees = 0;
    let baseItemRupees = 0;
    let discRupees = 0;
    let discLabelText = 'Offer / Discount Applied';
    let title = 'Pending Dues Settlement';
    let blockSubmit = false;

    const earlyWrap = document.getElementById('pos-early-renewal-wrap');
    const earlyDesc = document.getElementById('pos-early-sub-desc');
    const actModeSel = document.getElementById('pos-activation-mode');
    const actPreview = document.getElementById('pos-activation-preview');
    const todayStr = store._getLocalTodayYMD();
    const curSub = member.currentSubscription;
    const hasUnexpiredActive = Boolean(
      txType === 'renew' &&
      selectPlan?.options.length &&
      curSub &&
      curSub.endDate &&
      curSub.status !== 'expired' &&
      curSub.status !== 'cancelled' &&
      curSub.endDate >= todayStr
    );
    if (earlyWrap) earlyWrap.classList.toggle('hidden', !hasUnexpiredActive);
    if (hasUnexpiredActive && selectPlan?.selectedOptions[0]) {
      const selOpt = selectPlan.selectedOptions[0];
      const durVal = parseInt(selOpt.getAttribute('data-val') || '1', 10) || 1;
      const durUnit = selOpt.getAttribute('data-unit') || 'months';
      const queuedList = Array.isArray(member.upcomingSubscriptions) ? member.upcomingSubscriptions : [];
      if (earlyDesc) {
        earlyDesc.textContent = `${curSub.planName} is active till ${curSub.endDate} (${curSub.daysRemaining}d left)${queuedList.length > 0 ? ` + ${queuedList.length} already queued` : ''}.`;
      }
      const modeVal = actModeSel?.value || 'queue';
      const latestAnchor = [curSub, ...queuedList].filter(s => s && s.endDate && s.endDate >= todayStr).reduce((m, s) => (s.endDate > m ? s.endDate : m), curSub.endDate);
      const previewStart = modeVal === 'queue' ? store.calculateEndDate(latestAnchor, 0, 1) : todayStr;
      const previewEnd = store.calculateEndDateByUnit(previewStart, durVal, durUnit);
      if (actPreview) {
        actPreview.textContent = modeVal === 'queue'
          ? `New plan queued for: ${previewStart} → ${previewEnd}`
          : `Current plan ends in history • New plan active today (${previewStart} → ${previewEnd})`;
      }
    }

    if (txType === 'renew' && selectPlan?.options.length) {
      planWrap?.classList.remove('hidden');
      addonWrap?.classList.add('hidden');
      addonDetails?.classList.add('hidden');
      discountControlsWrap?.classList.remove('hidden');
      const opt = selectPlan.selectedOptions[0];
      const pPaise = parseInt(opt?.getAttribute('data-price'), 10) || 250000;
      baseItemRupees = Math.round(pPaise / 100);

      const disc = computePosDiscounts(pPaise);
      discRupees = Math.round(disc.totalDiscPaise / 100);
      blockSubmit = disc.overManualCap;

      if (btnClearPromo) btnClearPromo.classList.toggle('hidden', !appliedPromoCode);
      if (promoFeedback) {
        if (disc.overManualCap) {
          promoFeedback.className = 'text-[11px] font-semibold text-rose-400';
          promoFeedback.textContent = `Manual discount exceeds your role cap of ${disc.maxPct}% (max ₹${Math.round(disc.maxAllowedPaise / 100).toLocaleString('en-IN')}). Use a promo code instead.`;
          promoFeedback.classList.remove('hidden');
        } else if (disc.promoError) {
          promoFeedback.className = 'text-[11px] font-semibold text-rose-400';
          promoFeedback.textContent = disc.promoError;
          promoFeedback.classList.remove('hidden');
        } else if (disc.promoValidObj) {
          promoFeedback.className = 'text-[11px] font-semibold text-emerald-400';
          promoFeedback.textContent = `✓ Promo ${disc.promoValidObj.code} applied (-₹${Math.round(disc.promoDiscPaise / 100).toLocaleString('en-IN')})`;
          promoFeedback.classList.remove('hidden');
        } else {
          promoFeedback.classList.add('hidden');
          promoFeedback.textContent = '';
        }
      }

      const discParts = [];
      if (disc.promoValidObj && disc.promoDiscPaise > 0) discParts.push(`Promo ${disc.promoValidObj.code}`);
      if (disc.manualDiscPaise > 0) discParts.push('Spot Discount');
      discLabelText = discParts.length ? discParts.join(' + ') : 'Offer / Discount';

      if (priorDuesRow) priorDuesRow.classList.toggle('hidden', priorDuesRupees <= 0);
      if (priorDuesAmtEl) priorDuesAmtEl.textContent = priorDuesRupees.toLocaleString('en-IN');
      if (priorDuesBadgeEl) priorDuesBadgeEl.textContent = `₹${priorDuesRupees.toLocaleString('en-IN')}`;
      const includeDues = priorDuesRupees > 0 && Boolean(priorDuesCb?.checked);
      feeRupees = Math.max(0, baseItemRupees - discRupees) + (includeDues ? priorDuesRupees : 0);
      title = `${opt.text.split('—')[0].trim()} Renewal${includeDues ? ' + Prior Dues' : ''}`;
      if (basePriceEl) basePriceEl.textContent = `₹${baseItemRupees.toLocaleString('en-IN')}`;
    } else if (txType === 'addon') {
      planWrap?.classList.add('hidden');
      addonWrap?.classList.remove('hidden');
      addonDetails?.classList.remove('hidden');
      discountControlsWrap?.classList.add('hidden');
      if (priorDuesRow) priorDuesRow.classList.add('hidden');
      if (priorDuesCb) priorDuesCb.checked = false;
      const presetOpt = selectAddonPreset?.selectedOptions[0];
      const presetRupees = parseInt(presetOpt?.getAttribute('data-price') || '500', 10) || 500;
      const enteredRupees = preserveAmount
        ? Math.max(0, parseFloat(inputAmount?.value || String(presetRupees)) || 0)
        : presetRupees;
      baseItemRupees = enteredRupees;
      feeRupees = enteredRupees;
      const itemLabel = addonNameInput?.value?.trim() || presetOpt?.getAttribute('data-name') || 'Add-On / Retail Item';
      const ptVal = Math.max(0, parseInt(addonPtInput?.value || '0', 10) || 0);
      const lockerVal = addonLockerInput?.value?.trim() || '';
      const metaTags = [ptVal > 0 ? `+${ptVal} PT` : '', lockerVal ? `Locker #${lockerVal}` : ''].filter(Boolean);
      title = metaTags.length > 0 ? `${itemLabel} (${metaTags.join(' • ')})` : itemLabel;
      if (basePriceEl) basePriceEl.textContent = `₹${feeRupees.toLocaleString('en-IN')}`;
      syncAddonLockerWarning();
    } else {
      planWrap?.classList.add('hidden');
      addonWrap?.classList.add('hidden');
      addonDetails?.classList.add('hidden');
      discountControlsWrap?.classList.add('hidden');
      if (priorDuesRow) priorDuesRow.classList.add('hidden');
      if (priorDuesCb) priorDuesCb.checked = false;
      baseItemRupees = member.totalOutstandingBalance > 0
        ? priorDuesRupees
        : 2500;
      feeRupees = baseItemRupees;
      title = 'Pending Dues Settlement';
      if (basePriceEl) basePriceEl.textContent = `₹${feeRupees.toLocaleString('en-IN')}`;
    }

    if (btnSubmit) btnSubmit.disabled = blockSubmit;

    const showDiscRow = discRupees > 0;
    if (posDiscLine) {
      posDiscLine.classList.toggle('hidden', !showDiscRow);
      posDiscLine.classList.toggle('flex', showDiscRow);
    }
    if (posDiscLabel) posDiscLabel.textContent = `${discLabelText}:`;
    if (posDiscAmt) posDiscAmt.textContent = `-₹${discRupees.toLocaleString('en-IN')}`;

    if (rDiscRow) rDiscRow.classList.toggle('hidden', !showDiscRow);
    if (rDiscLabel) rDiscLabel.textContent = discLabelText;
    if (rDiscAmt) rDiscAmt.textContent = `-₹${discRupees.toLocaleString('en-IN')}.00`;

    if (planNameEl) planNameEl.textContent = title;
    if (netPayableEl) netPayableEl.textContent = `₹${feeRupees.toLocaleString('en-IN')}`;
    if (inputAmount && !preserveAmount) inputAmount.value = feeRupees;
    if (rItemName) rItemName.textContent = title;
    if (rItemPrice) rItemPrice.textContent = `₹${baseItemRupees.toLocaleString('en-IN')}.00`;
    if (rTotal) rTotal.textContent = `₹${feeRupees.toLocaleString('en-IN')}.00`;
    updateGstReceiptRows(Math.round(feeRupees * 100), gym.settings?.taxRatePercent || 0);
    updateQrAmount(feeRupees);
  };

  function updateGstReceiptRows(totalPaise, taxRatePercent) {
    const gst = computeGstBreakdown(totalPaise, taxRatePercent);
    const fmt = (p) => `₹${(p / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const taxRow = document.getElementById('receipt-taxable-row');
    const taxAmt = document.getElementById('receipt-taxable-amt');
    const cgstRow = document.getElementById('receipt-cgst-row');
    const cgstLbl = document.getElementById('receipt-cgst-label');
    const cgstAmt = document.getElementById('receipt-cgst-amt');
    const sgstRow = document.getElementById('receipt-sgst-row');
    const sgstLbl = document.getElementById('receipt-sgst-label');
    const sgstAmt = document.getElementById('receipt-sgst-amt');
    [taxRow, cgstRow, sgstRow].forEach(r => r?.classList.toggle('hidden', !gst.enabled));
    if (gst.enabled) {
      if (taxAmt) taxAmt.textContent = fmt(gst.taxablePaise);
      if (cgstLbl) cgstLbl.textContent = `CGST (${gst.halfRatePercent}%)`;
      if (cgstAmt) cgstAmt.textContent = fmt(gst.cgstPaise);
      if (sgstLbl) sgstLbl.textContent = `SGST (${gst.halfRatePercent}%)`;
      if (sgstAmt) sgstAmt.textContent = fmt(gst.sgstPaise);
    }
  }

  // Mode Buttons
  document.querySelectorAll('.btn-pos-mode').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.btn-pos-mode').forEach((b) => {
        b.className = 'btn-pos-mode px-3 py-3 rounded-xl border border-white/10 bg-slate-800 text-slate-300 flex flex-col items-center gap-1 font-semibold text-xs hover:border-white/20';
      });
      btn.className = 'btn-pos-mode px-3 py-3 rounded-xl border border-emerald-500 bg-emerald-500/10 text-emerald-400 flex flex-col items-center gap-1 font-bold text-xs';
      selectedMode = btn.getAttribute('data-mode');

      const receiptMode = document.getElementById('receipt-payment-mode');
      if (receiptMode) receiptMode.textContent = selectedMode;

      const upiBox = document.getElementById('dynamic-upi-container');
      if (upiBox) {
        upiBox.style.display = selectedMode === 'UPI' ? 'flex' : 'none';
      }
    });
  });

  const applyPromoCodeInput = (rawCode, { silent = false } = {}) => {
    const cleaned = String(rawCode || '').trim().toUpperCase();
    if (!cleaned) {
      appliedPromoCode = '';
      syncPosSummary();
      return;
    }
    const opt = selectPlan?.selectedOptions[0];
    const pPaise = parseInt(opt?.getAttribute('data-price'), 10) || 0;
    const check = store.evaluatePromoCode({ code: cleaned, planId: selectPlan?.value || '', amountPaise: pPaise });
    if (!check.valid) {
      appliedPromoCode = '';
      if (promoFeedback) {
        promoFeedback.className = 'text-[11px] font-semibold text-rose-400';
        promoFeedback.textContent = check.reason;
        promoFeedback.classList.remove('hidden');
      }
      syncPosSummary();
      return;
    }
    appliedPromoCode = check.promo.code;
    if (promoInput) promoInput.value = check.promo.code;
    syncPosSummary();
    if (!silent) {
      showToast(`Promo "${check.promo.code}" applied (-₹${Math.round(check.discountPaise / 100).toLocaleString('en-IN')})!`, 'success');
    }
  };

  btnApplyPromo?.addEventListener('click', () => applyPromoCodeInput(promoInput?.value));
  btnClearPromo?.addEventListener('click', () => {
    appliedPromoCode = '';
    if (promoInput) promoInput.value = '';
    syncPosSummary();
  });
  promoInput?.addEventListener('input', () => {
    promoInput.value = promoInput.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!promoInput.value && appliedPromoCode) {
      appliedPromoCode = '';
      syncPosSummary();
    }
  });
  promoInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      applyPromoCodeInput(promoInput.value);
    }
  });
  document.querySelectorAll('.btn-pos-quick-promo').forEach((btn) => {
    btn.addEventListener('click', () => applyPromoCodeInput(btn.getAttribute('data-code')));
  });
  manualDiscTypeEl?.addEventListener('change', syncPosSummary);
  manualDiscValEl?.addEventListener('input', syncPosSummary);

  inputMemberSearch?.addEventListener('input', () => {
    const allMembers = store.getMembers();
    const raw = inputMemberSearch.value.trim();
    const q = raw.toLowerCase();
    const filtered = q
      ? allMembers.filter((m) =>
          (m.fullName || '').toLowerCase().includes(q) ||
          (m.memberId || '').toLowerCase().includes(q) ||
          (m.phone || '').toLowerCase().includes(q)
        )
      : allMembers;

    const prevId = selectMember.value;
    selectMember.innerHTML = '';

    if (filtered.length === 0) {
      const emptyOpt = document.createElement('option');
      emptyOpt.value = '';
      emptyOpt.disabled = true;
      emptyOpt.selected = true;
      emptyOpt.textContent = `No member matches "${raw}"`;
      selectMember.appendChild(emptyOpt);
    } else {
      filtered.forEach((m) => {
        const opt = document.createElement('option');
        opt.value = m.memberId;
        opt.textContent = `${m.fullName} (${m.memberId}) — ${m.currentSubscription ? m.currentSubscription.planName : 'No Plan'} [Dues: ₹${Math.round((m.totalOutstandingBalance || 0) / 100).toLocaleString('en-IN')}]`;
        selectMember.appendChild(opt);
      });
      const nextId = filtered.some((m) => m.memberId === prevId) ? prevId : filtered[0].memberId;
      selectMember.value = nextId;
      const selectedObj = filtered.find((m) => m.memberId === nextId);
      matchMemberPlan(selectedObj);
      syncDirectBadge(selectedObj);
      if (window.location.hash.includes('?')) {
        window.history.replaceState(null, '', `#/billing?member=${encodeURIComponent(nextId)}`);
      }
    }

    if (matchCountEl) {
      if (q) {
        matchCountEl.textContent = `${filtered.length} of ${allMembers.length} shown`;
        matchCountEl.classList.remove('hidden');
      } else {
        matchCountEl.classList.add('hidden');
      }
    }
    syncPosSummary({ preserveAmount: selectTxType?.value === 'addon' && inputAmount?.dataset.userEdited === '1' });
  });

  selectMember.addEventListener('change', () => {
    const member = store.getMembers().find((m) => m.memberId === selectMember.value);
    matchMemberPlan(member);
    syncDirectBadge(member);
    if (member && window.location.hash.includes('?')) {
      window.history.replaceState(null, '', `#/billing?member=${encodeURIComponent(member.memberId)}`);
    }
    syncPosSummary({ preserveAmount: selectTxType?.value === 'addon' && inputAmount?.dataset.userEdited === '1' });
  });

  selectTxType?.addEventListener('change', () => {
    if (inputAmount) delete inputAmount.dataset.userEdited;
    if (selectTxType.value === 'addon') syncAddonFieldsFromPreset();
    syncPosSummary();
  });
  selectAddonPreset?.addEventListener('change', () => {
    if (inputAmount) delete inputAmount.dataset.userEdited;
    syncAddonFieldsFromPreset();
    syncPosSummary();
  });
  addonNameInput?.addEventListener('input', () => syncPosSummary({ preserveAmount: true }));
  addonPtInput?.addEventListener('input', () => syncPosSummary({ preserveAmount: true }));
  addonLockerInput?.addEventListener('input', () => syncPosSummary({ preserveAmount: true }));
  selectPlan?.addEventListener('change', syncPosSummary);
  document.getElementById('pos-activation-mode')?.addEventListener('change', syncPosSummary);
  document.getElementById('cb-include-prior-dues')?.addEventListener('change', syncPosSummary);

  const initQueryStr = window.location.hash.split('?')[1];
  const initParams = initQueryStr ? new URLSearchParams(initQueryStr) : null;
  const initPlanParam = initParams?.get('plan') || '';
  const initPromoParam = (initParams?.get('promo') || '').trim().toUpperCase();
  const initRefParam = (initParams?.get('ref') || '').trim();
  const refInputEl = document.getElementById('input-pos-reference');

  if (initPlanParam && selectPlan && Array.from(selectPlan.options).some(o => o.value === initPlanParam)) {
    selectPlan.value = initPlanParam;
    if (selectTxType) selectTxType.value = 'renew';
  }
  if (initRefParam && refInputEl) {
    refInputEl.value = initRefParam;
  }
  if (initPromoParam && selectTxType?.value === 'renew') {
    applyPromoCodeInput(initPromoParam, { silent: true });
  } else {
    if (selectTxType?.value === 'addon') syncAddonFieldsFromPreset();
    syncPosSummary();
  }

  inputAmount?.addEventListener('input', (e) => {
    inputAmount.dataset.userEdited = '1';
    const val = parseFloat(e.target.value) || 0;
    const receiptTotal = document.getElementById('receipt-total-paid');
    const netPayableEl = document.getElementById('pos-net-payable');
    if (receiptTotal) {
      receiptTotal.textContent = `₹${val.toLocaleString('en-IN')}.00`;
    }
    if (netPayableEl && selectTxType?.value === 'addon') {
      netPayableEl.textContent = `₹${val.toLocaleString('en-IN')}`;
      const rItemPrice = document.getElementById('receipt-item-price');
      if (rItemPrice) rItemPrice.textContent = `₹${val.toLocaleString('en-IN')}.00`;
    }
    updateGstReceiptRows(Math.round(val * 100), gym.settings?.taxRatePercent || 0);
    updateQrAmount(val);
  });

  btnSubmit?.addEventListener('click', async () => {
    const memberId = selectMember.value;
    const targetMember = store.getMembers().find((m) => m.memberId === memberId);
    if (!targetMember) {
      showToast('Please select a valid member before collecting payment.', 'warning');
      return;
    }
    const txType = selectTxType?.value || 'renew';
    const planId = selectPlan?.value || '';
    const opt = selectPlan?.selectedOptions[0];
    const basePlanPaise = opt ? (parseInt(opt.getAttribute('data-price'), 10) || 0) : 0;

    let effectivePromo = appliedPromoCode;
    const rawTypedPromo = promoInput?.value?.trim().toUpperCase() || '';
    if (txType === 'renew' && rawTypedPromo && rawTypedPromo !== appliedPromoCode) {
      applyPromoCodeInput(rawTypedPromo);
      if (appliedPromoCode) {
        showToast(`Promo ${appliedPromoCode} applied — verify Net Amount Payable and click Confirm.`, 'info', 3500);
      }
      return;
    }

    const discCheck = txType === 'renew' && planId
      ? computePosDiscounts(basePlanPaise)
      : { overManualCap: false, manualDiscPaise: 0, totalDiscPaise: 0 };

    if (discCheck.overManualCap) {
      showToast(`Manual discount exceeds your ${discCheck.maxPct}% role limit.`, 'error');
      return;
    }

    const amountRupees = parseFloat(inputAmount?.value || '0');
    const isComplimentaryFullDiscount = txType === 'renew' && planId && basePlanPaise > 0 && discCheck.totalDiscPaise >= basePlanPaise;
    if (Number.isNaN(amountRupees) || amountRupees < 0 || (amountRupees === 0 && !isComplimentaryFullDiscount)) {
      showToast('Please enter a valid payment amount.', 'warning');
      return;
    }

    const addonItemName = addonNameInput?.value?.trim() || selectAddonPreset?.selectedOptions[0]?.getAttribute('data-name') || '';
    const addonPtCredits = Math.max(0, Math.min(200, parseInt(addonPtInput?.value || '0', 10) || 0));
    const addonLockerNumber = addonLockerInput?.value?.trim() || '';
    if (txType === 'addon') {
      if (addonItemName.length < 2) {
        showToast('Enter a valid item name (e.g. Whey Shake, PT Pack, Locker Rental).', 'warning');
        return;
      }
      if (amountRupees <= 0) {
        showToast('Add-on / Retail billing requires an amount greater than ₹0.', 'warning');
        return;
      }
    }

    const reference = document.getElementById('input-pos-reference')?.value?.trim() || 'COUNTER-REC';
    if ((selectedMode === 'UPI' || selectedMode === 'Bank Transfer') && amountRupees > 0) {
      const dupPay = store.findDuplicatePaymentByRef(reference);
      if (dupPay) {
        showToast(`Duplicate ${selectedMode} UTR/Ref "${reference}" was already used on ${dupPay.receiptNo} (${dupPay.memberName}). Please verify a fresh UTR.`, 'error', 5000);
        return;
      }
    }
    const notes = document.getElementById('input-pos-notes')?.value?.trim() || '';
    const addonMetaLabel = [addonPtCredits > 0 ? `+${addonPtCredits} PT sessions` : '', addonLockerNumber ? `Locker #${addonLockerNumber}` : ''].filter(Boolean).join(', ');
    const txPurposeLabel = (txType === 'renew' && planId)
      ? `${selectPlan?.selectedOptions[0]?.text.split('—')[0].trim() || 'Membership Plan'} Renewal`
      : txType === 'addon'
        ? `${addonItemName}${addonMetaLabel ? ` (${addonMetaLabel})` : ''}`
        : 'Pending Dues Settlement';
    const discConfirmSuffix = discCheck.totalDiscPaise > 0
      ? ` (after ₹${Math.round(discCheck.totalDiscPaise / 100).toLocaleString('en-IN')} discount${effectivePromo ? ` • ${effectivePromo}` : ''})`
      : '';

    const activationMode = document.getElementById('pos-activation-mode')?.value || 'queue';
    const activationSummary = (txType === 'renew' && planId && document.getElementById('pos-early-renewal-wrap')?.classList.contains('hidden') === false)
      ? ` [${document.getElementById('pos-activation-preview')?.textContent || activationMode}]`
      : '';

    if (window.showConfirmModal) {
      const confirmed = await window.showConfirmModal({
        title: 'Confirm Payment Collection',
        message: `Collect ₹${amountRupees.toLocaleString('en-IN')} via ${selectedMode} from ${targetMember.fullName} (${targetMember.memberId}) for "${txPurposeLabel}"${discConfirmSuffix}?${activationSummary}`,
        confirmLabel: `Collect ₹${amountRupees.toLocaleString('en-IN')}`
      });
      if (!confirmed) return;
    }

    const origLabel = btnSubmit.innerHTML;
    btnSubmit.disabled = true;
    btnSubmit.innerHTML = '<span>Saving Payment &amp; Updating Membership...</span>';

    try {
      let receipt;
      let wasQueued = false;
      if (txType === 'renew' && planId) {
        const res = await store.renewSubscription({
          memberId,
          planId,
          discountPaise: discCheck.manualDiscPaise,
          promoCode: effectivePromo,
          paidPaise: Math.round(amountRupees * 100),
          paymentMode: selectedMode,
          reference,
          notes,
          activationMode
        });
        receipt = res.receipt;
        wasQueued = Boolean(res.queued);
      } else if (txType === 'addon') {
        receipt = await store.recordAddOnSale({
          memberId,
          itemName: addonItemName,
          amountPaise: Math.round(amountRupees * 100),
          method: selectedMode,
          reference,
          notes,
          ptCredits: addonPtCredits,
          lockerNumber: addonLockerNumber
        });
      } else {
        receipt = await store.recordPayment({
          memberId,
          amount: Math.round(amountRupees * 100),
          method: selectedMode,
          reference,
          notes
        });
      }

      playCashChime();
      showToast(
        receipt
          ? `✅ ${txType === 'addon' ? 'Add-On Billed' : wasQueued ? 'Plan Queued' : 'Payment Verified'}! Receipt ${receipt.receiptNo} (₹${(receipt.amount / 100).toLocaleString('en-IN')})${txType === 'addon' && addonMetaLabel ? ` [${addonMetaLabel}]` : ''} — confirmation sent to member chat.`
          : `✅ ${wasQueued ? 'Plan queued' : 'Plan renewed'} & confirmation sent to member chat!`,
        'success',
        4500
      );
      window.fitpulseRefreshView?.();
    } catch (err) {
      showToast(`Error: ${err.message}`, 'error');
      btnSubmit.disabled = false;
      btnSubmit.innerHTML = origLabel;
    }
  });

  document.getElementById('btn-pos-export-csv')?.addEventListener('click', () => {
    store.exportPaymentsCSV();
    showToast('Payment ledger exported to CSV!', 'success');
  });

  document.querySelectorAll('.btn-pos-load-receipt').forEach(btn => {
    btn.addEventListener('click', () => {
      const p = store.getPayments(null, null, { includeVoided: true }).find(item => item.paymentId === btn.dataset.id);
      if (!p) return;
      const recMember = store.getMemberById(p.memberId);
      const discPaise = Number(p.discountAmount || 0);
      const grossPaise = (Number(p.amount || 0)) + discPaise;
      document.getElementById('live-receipt-no').textContent = p.receiptNo;
      document.getElementById('live-receipt-date').textContent = p.paidAt;
      document.getElementById('receipt-member-name').textContent = p.memberName;
      document.getElementById('receipt-member-id').textContent = p.memberId;
      const rPhone = document.getElementById('receipt-member-phone');
      const rAddr = document.getElementById('receipt-member-address');
      if (rPhone) rPhone.textContent = recMember?.phone || '—';
      if (rAddr) {
        const addrStr = formatMemberAddress(recMember?.address);
        rAddr.textContent = addrStr;
        rAddr.classList.toggle('hidden', !addrStr);
      }
      document.getElementById('receipt-item-name').textContent = p.notes || 'Membership Payment';
      document.getElementById('receipt-item-price').textContent = `₹${(grossPaise / 100).toLocaleString('en-IN')}.00`;

      const rDiscRow = document.getElementById('receipt-discount-row');
      const rDiscLabel = document.getElementById('receipt-discount-label');
      const rDiscAmt = document.getElementById('receipt-discount-amt');
      if (rDiscRow) rDiscRow.classList.toggle('hidden', discPaise <= 0);
      if (rDiscLabel) rDiscLabel.textContent = p.promoCode ? `Promo ${p.promoCode}` : 'Discount Applied';
      if (rDiscAmt) rDiscAmt.textContent = `-₹${(discPaise / 100).toLocaleString('en-IN')}.00`;

      const amtStr = `₹${((p.amount || 0) / 100).toLocaleString('en-IN')}.00`;
      document.getElementById('receipt-total-paid').textContent = amtStr;
      document.getElementById('receipt-payment-mode').textContent = p.method;
      const rStatusBadge = document.getElementById('receipt-status-badge');
      if (rStatusBadge) {
        if (p.status === 'void') {
          rStatusBadge.textContent = '● VOIDED RECEIPT';
          rStatusBadge.className = 'font-bold text-rose-700';
        } else if (p.status === 'refunded') {
          rStatusBadge.textContent = '● FULL REFUND ISSUED';
          rStatusBadge.className = 'font-bold text-cyan-700';
        } else if (p.status === 'partially_refunded') {
          rStatusBadge.textContent = `● REFUNDED ₹${Math.round((p.refundedAmount || 0) / 100).toLocaleString('en-IN')}`;
          rStatusBadge.className = 'font-bold text-amber-700';
        } else {
          rStatusBadge.textContent = '● PAID & VERIFIED';
          rStatusBadge.className = 'font-bold text-emerald-800';
        }
      }
      updateGstReceiptRows(Number(p.amount || 0), gym.settings?.taxRatePercent || 0);
      window.print();
    });
  });

  document.querySelectorAll('.btn-pos-void-receipt').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      const rec = btn.dataset.rec;
      const pObj = store.getPayments(null, null, { includeVoided: true }).find(item => item.paymentId === id);
      const isAddOnRec = Boolean(pObj && !pObj.subscriptionId && /\(Add-On\)/i.test(pObj.notes || ''));
      const ok = await window.showConfirmModal?.({
        title: `Void Receipt ${rec}?`,
        message: isAddOnRec
          ? 'Voiding reverses this add-on / retail receipt from your financial ledger without adding membership dues.'
          : 'Voiding reverses this collection from the financial ledger and restores pending dues to the member balance.',
        confirmLabel: 'Void & Reverse Receipt',
        dangerous: true
      });
      if (!ok) return;
      btn.disabled = true;
      try {
        await store.voidPayment(id, true);
        showToast(`Receipt ${rec} voided and ledger updated.`, 'warning');
        window.fitpulseRefreshView?.();
      } catch (err) {
        showToast(err.message || 'Could not void receipt.', 'error');
        btn.disabled = false;
      }
    });
  });

  // Refund Receipt Modal & Action
  const refundModal = document.getElementById('modal-pos-refund');
  const closeRefundModal = () => refundModal?.classList.add('hidden');
  document.getElementById('btn-close-pos-refund')?.addEventListener('click', closeRefundModal);
  document.getElementById('btn-cancel-pos-refund')?.addEventListener('click', closeRefundModal);
  refundModal?.addEventListener('click', (e) => { if (e.target === refundModal) closeRefundModal(); });

  document.querySelectorAll('.btn-pos-refund-receipt').forEach(btn => {
    btn.addEventListener('click', () => {
      const p = store.getPayments(null, null, { includeVoided: true }).find(item => item.paymentId === btn.dataset.id);
      if (!p) return;
      const maxRefundRupees = Math.max(1, Math.round(((p.amount || 0) - (p.refundedAmount || 0)) / 100));
      document.getElementById('pos-refund-payment-id').value = p.paymentId;
      document.getElementById('pos-refund-subtitle').textContent = `${p.receiptNo} • ${p.memberName} (Paid ₹${Math.round((p.amount || 0) / 100).toLocaleString('en-IN')})`;
      const amtInput = document.getElementById('pos-refund-amount');
      if (amtInput) {
        amtInput.max = String(maxRefundRupees);
        amtInput.value = String(maxRefundRupees);
      }
      const modeSel = document.getElementById('pos-refund-mode');
      if (modeSel) modeSel.value = ['UPI', 'Cash', 'Card', 'Bank Transfer'].includes(p.method) ? p.method : 'UPI';

      const m = store.getMemberById(p.memberId);
      const subWrap = document.getElementById('pos-refund-cancel-sub-wrap');
      const subCb = document.getElementById('cb-pos-refund-cancel-sub');
      const subLbl = document.getElementById('pos-refund-cancel-sub-label');
      const matchUpcoming = m?.upcomingSubscriptions?.find(u => u.subscriptionId === p.subscriptionId);
      const matchCurrent = m?.currentSubscription?.subscriptionId === p.subscriptionId ? m.currentSubscription : null;
      const linkedSub = matchUpcoming || matchCurrent;
      if (subWrap && subCb && subLbl) {
        subWrap.classList.toggle('hidden', !linkedSub);
        subCb.checked = Boolean(linkedSub);
        subLbl.textContent = linkedSub
          ? `Also cancel linked ${matchUpcoming ? 'scheduled upcoming' : 'active'} plan (${linkedSub.planName}: ${linkedSub.startDate} → ${linkedSub.endDate})`
          : '';
      }
      refundModal?.classList.remove('hidden');
    });
  });

  document.getElementById('form-pos-refund')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const paymentId = document.getElementById('pos-refund-payment-id')?.value;
    const amountRupees = parseFloat(document.getElementById('pos-refund-amount')?.value || '0') || 0;
    const refundMethod = document.getElementById('pos-refund-mode')?.value || 'UPI';
    const refundReference = document.getElementById('pos-refund-ref')?.value?.trim() || '';
    const refundReason = document.getElementById('pos-refund-reason')?.value?.trim() || 'Refunded by Gym Owner';
    const cancelLinkedSub = Boolean(document.getElementById('cb-pos-refund-cancel-sub')?.checked);
    const submitBtn = document.getElementById('btn-submit-pos-refund');
    if (!paymentId || amountRupees <= 0) return;

    if (submitBtn) submitBtn.disabled = true;
    try {
      await store.refundPayment({
        paymentId,
        refundAmountPaise: Math.round(amountRupees * 100),
        refundMethod,
        refundReference,
        refundReason,
        cancelLinkedSub
      });
      closeRefundModal();
      showToast(`💸 Refund of ₹${amountRupees.toLocaleString('en-IN')} recorded & member notified in chat!`, 'success', 4500);
      window.fitpulseRefreshView?.();
    } catch (err) {
      showToast(err.message || 'Could not process refund.', 'error');
      if (submitBtn) submitBtn.disabled = false;
    }
  });
}
