import { isLiveFirebaseConfigured } from '../config/firebase.js';
import { store } from '../services/store.js';
import { auth, ROLES } from '../services/auth.js';
import { WORKOUT_ROUTINE_PRESETS, DIET_GUIDANCE_PRESETS } from '../utils/workoutPresets.js';
import { isAtMemberLimit, SUBSCRIPTION_TIERS } from '../config/features.js';
import { escapeHtml, compressImageFileToDataUrl, isValidImageReference, buildWhatsAppLink, getAvatarFallbackDataUrl, validatePasswordStrength } from '../utils/media.js';
import {
  BLOOD_GROUPS,
  GOVT_ID_TYPES,
  normalizeAndMaskGovtId,
  validateMemberDob,
  calculateAgeYears,
  formatMemberAddress
} from '../utils/kyc.js';

export function renderMembers() {
  const gym = store.getActiveGym();
  const members = store.getMembers();
  const isReceptionist = auth.isReceptionist();
  const isTrainer = auth.isTrainer();
  const isOwner = auth.isOwner();
  const canEditCoaching = isOwner || isTrainer;
  const plans = store.data.plans.filter(p => p.gymId === gym.gymId && p.active !== false);
  const atLimit = isAtMemberLimit(gym, members.length);
  const tierInfo = SUBSCRIPTION_TIERS[gym.subscriptionTier?.tier || 'standard'] || {};
  const defaultPaidRupees = plans[0] ? Math.round(plans[0].price / 100) : 2500;

  const countActive = members.filter(m => m.currentSubscription && m.currentSubscription.status === 'active').length;
  const countExpiring = members.filter(m => m.currentSubscription && m.currentSubscription.status === 'expiring_soon').length;
  const countFrozen = members.filter(m => m.currentSubscription && m.currentSubscription.status === 'frozen').length;
  const countExpired = members.filter(m => !m.currentSubscription || m.currentSubscription.status === 'expired').length;

  return `
    <div class="flex flex-col w-full gap-6 pb-12 animate-fadeIn">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 rounded-2xl bg-slate-900 border border-white/5">
        <div>
          <h1 class="text-lg sm:text-xl font-bold text-white tracking-tight">Members Directory</h1>
          <p class="text-xs text-slate-400">
            Total <strong class="text-white">${members.length}</strong>${tierInfo.maxMembers > 0 ? ` / ${tierInfo.maxMembers}` : ''} registered members in ${escapeHtml(gym.gymName)}
          </p>
        </div>

        <div class="flex items-center gap-2 flex-wrap w-full sm:w-auto">
          ${isOwner && members.length > 0 ? `
            <button id="btn-export-members-dir-csv" type="button" class="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-white/10 transition-all">
              <span class="material-symbols-outlined text-base text-emerald-400">download</span>
              <span>CSV</span>
            </button>
          ` : ''}
          ${!isReceptionist && !isTrainer ? `
            ${isLiveFirebaseConfigured() ? `
              <button type="button" id="btn-copy-club-portal-link" class="flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-emerald-500/30 transition-all" title="Copy branded Member Portal link for your club">
                <span class="material-symbols-outlined text-base">link</span>
                <span>Club Portal Link</span>
              </button>
            ` : ''}
            ${isLiveFirebaseConfigured() && members.length > 0 ? `
              <button id="btn-bulk-member-logins" class="flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/30 transition-all">
                <span class="material-symbols-outlined text-base">key</span>
                <span>Temp Passwords</span>
              </button>
            ` : ''}
            <button id="btn-open-add-member-modal" class="flex-1 sm:flex-none justify-center flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold ${atLimit ? 'bg-amber-500 hover:bg-amber-400 text-slate-950' : 'brand-accent-btn'} shadow-sm active:scale-95 transition-all">
              <span class="material-symbols-outlined text-lg">${atLimit ? 'lock' : 'person_add'}</span>
              <span>${atLimit ? 'Member Limit Reached' : 'Enroll New Member'}</span>
            </button>
          ` : ''}
        </div>
      </div>

      <!-- Search & Filters -->
      <div class="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between bg-slate-900/80 p-3.5 sm:p-4 rounded-xl border border-white/5">
        <div class="relative w-full sm:w-80">
          <span class="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-lg">search</span>
          <input 
            type="text" 
            id="member-dir-search" 
            placeholder="Search by name, phone, ID..."
            class="w-full pl-9 pr-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-xs text-white focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div class="flex items-center gap-1.5 sm:gap-2 w-full sm:w-auto flex-wrap">
          <button class="btn-member-filter px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30" data-filter="all">
            All (${members.length})
          </button>
          <button class="btn-member-filter px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 text-slate-400 hover:text-white transition-colors" data-filter="active">
            Active (${countActive})
          </button>
          <button class="btn-member-filter px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 text-slate-400 hover:text-white transition-colors" data-filter="expiring_soon">
            Expiring (${countExpiring})
          </button>
          <button class="btn-member-filter px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 text-slate-400 hover:text-white transition-colors" data-filter="frozen">
            Frozen (${countFrozen})
          </button>
          <button class="btn-member-filter px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 text-slate-400 hover:text-white transition-colors" data-filter="expired">
            Expired (${countExpired})
          </button>
        </div>
      </div>

      <!-- Member Directory (Mobile Cards + Desktop Table) -->
      <div class="bg-slate-900 border border-white/5 rounded-2xl overflow-hidden shadow-md">
        <!-- Mobile Card List -->
        <div id="member-dir-mobile-cards" class="md:hidden divide-y divide-white/5">
          ${members.map(m => {
            const upcomingCount = Array.isArray(m.upcomingSubscriptions) ? m.upcomingSubscriptions.length : 0;
            const subStatus = m.currentSubscription ? m.currentSubscription.status : 'no_plan';
            const badgeHtml = !m.currentSubscription
              ? '<span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-800 text-slate-400 whitespace-nowrap">NO PLAN</span>'
              : m.currentSubscription.status === 'frozen'
                ? '<span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-sky-500/15 text-sky-300 border border-sky-500/30 whitespace-nowrap">FROZEN</span>'
                : (m.currentSubscription.status === 'expired' || m.currentSubscription.status === 'cancelled')
                  ? `<span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30 whitespace-nowrap">${m.currentSubscription.status === 'cancelled' ? 'CANCELLED' : 'EXPIRED'}</span>`
                  : m.currentSubscription.status === 'expiring_soon'
                    ? `<span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30 whitespace-nowrap">${m.currentSubscription.daysRemaining}d LEFT</span>`
                    : '<span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 whitespace-nowrap">ACTIVE</span>';
            return `
            <div class="p-3.5 space-y-2.5 member-row" data-name="${escapeHtml(m.fullName.toLowerCase())}" data-phone="${escapeHtml(m.phone)}" data-id="${escapeHtml(m.memberId.toLowerCase())}" data-status="${escapeHtml(subStatus)}">
              <div class="flex items-start justify-between gap-2.5">
                <div class="flex items-center gap-2.5 min-w-0">
                  <img src="${escapeHtml(m.photoUrl || getAvatarFallbackDataUrl(m.fullName, gym.branding?.primaryColor))}" class="w-10 h-10 rounded-full object-cover border border-white/10 shrink-0" alt="${escapeHtml(m.fullName)}"/>
                  <div class="min-w-0">
                    <div class="font-bold text-sm text-white truncate">${escapeHtml(m.fullName)}</div>
                    <div class="text-[11px] font-mono text-slate-400 truncate">
                      <span class="text-emerald-400 font-bold">${escapeHtml(m.memberId)}</span> · ${escapeHtml(m.phone)}
                    </div>
                    ${(m.lockerNumber || (m.ptSessionsRemaining || 0) > 0 || m.trainerName) ? `
                      <div class="flex items-center gap-1.5 flex-wrap mt-1">
                        ${m.lockerNumber ? `<span class="px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-400 text-[9px] font-mono font-bold">Locker #${escapeHtml(m.lockerNumber)}</span>` : ''}
                        ${(m.ptSessionsTotal || 0) > 0 ? `<span class="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-300 text-[9px] font-mono font-bold">PT ${m.ptSessionsRemaining || 0}/${m.ptSessionsTotal}</span>` : ''}
                        ${m.trainerName ? `<span class="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 text-[9px] font-medium">Coach: ${escapeHtml(m.trainerName)}</span>` : ''}
                      </div>
                    ` : ''}
                  </div>
                </div>
                <div class="shrink-0">${badgeHtml}</div>
              </div>

              <div class="flex items-center justify-between gap-2 text-xs bg-slate-950/60 px-3 py-2 rounded-xl border border-white/5">
                <span class="font-semibold text-slate-200 truncate">${m.currentSubscription ? escapeHtml(m.currentSubscription.planName) : 'No Active Plan'}${upcomingCount > 0 ? ` <span class="text-[10px] font-bold text-cyan-400">+${upcomingCount} queued</span>` : ''}</span>
                ${(isReceptionist || isTrainer) ? '' : `
                  <span class="font-mono font-bold shrink-0 ${m.totalOutstandingBalance > 0 ? 'text-amber-400' : 'text-slate-400'}">
                    ${m.totalOutstandingBalance > 0 ? `Dues: ₹${(m.totalOutstandingBalance / 100).toLocaleString('en-IN')}` : '₹0 due'}
                  </span>
                `}
              </div>

              <div class="grid ${isTrainer ? 'grid-cols-3' : 'grid-cols-4'} gap-1.5 text-[11px] font-semibold">
                <button type="button" class="btn-view-member-profile py-2 px-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-400 flex items-center justify-center gap-1 transition-colors" data-id="${escapeHtml(m.memberId)}">
                  <span class="material-symbols-outlined text-sm">badge</span>
                  <span>Profile</span>
                </button>
                <a href="#/communications?tab=messages&member=${encodeURIComponent(m.memberId)}" class="py-2 px-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-400 flex items-center justify-center gap-1 transition-colors">
                  <span class="material-symbols-outlined text-sm">forum</span>
                  <span>Chat</span>
                </a>
                ${isTrainer ? '' : `
                  <a href="#/billing?member=${encodeURIComponent(m.memberId)}" class="py-2 px-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center gap-1 transition-colors">
                    <span class="material-symbols-outlined text-sm">payment</span>
                    <span>Pay</span>
                  </a>
                `}
                <a href="#/checkin?member=${encodeURIComponent(m.memberId)}" class="py-2 px-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-400 flex items-center justify-center gap-1 transition-colors">
                  <span class="material-symbols-outlined text-sm">how_to_reg</span>
                  <span>Check</span>
                </a>
              </div>
            </div>
          `; }).join('')}
        </div>

        <!-- Desktop Member Table -->
        <div class="hidden md:block overflow-x-auto">
          <table class="w-full text-left text-sm">
            <thead>
              <tr class="text-xs text-slate-400 uppercase tracking-wider bg-slate-950/60 border-b border-white/5">
                <th class="py-3.5 px-4">Member</th>
                <th class="py-3.5 px-4">ID</th>
                <th class="py-3.5 px-4">Contact</th>
                <th class="py-3.5 px-4">Active Plan</th>
                <th class="py-3.5 px-4">Expiry Status</th>
                ${(isReceptionist || isTrainer) ? '' : '<th class="py-3.5 px-4">Dues</th>'}
                <th class="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody id="member-dir-tbody" class="divide-y divide-white/5">
              ${members.map(m => {
                const subStatus = m.currentSubscription ? m.currentSubscription.status : 'no_plan';
                return `
                <tr class="hover:bg-slate-800/40 transition-colors member-row" data-name="${escapeHtml(m.fullName.toLowerCase())}" data-phone="${escapeHtml(m.phone)}" data-id="${escapeHtml(m.memberId.toLowerCase())}" data-status="${escapeHtml(subStatus)}">
                  <td class="py-3.5 px-4">
                    <div class="flex items-center gap-3">
                      <img src="${escapeHtml(m.photoUrl || getAvatarFallbackDataUrl(m.fullName, gym.branding?.primaryColor))}" class="w-9 h-9 rounded-full object-cover border border-white/10" alt="${escapeHtml(m.fullName)}"/>
                      <div>
                        <div class="font-bold text-white">${escapeHtml(m.fullName)}</div>
                        <div class="text-[11px] text-slate-400 whitespace-nowrap">Joined ${escapeHtml(m.joiningDate)}</div>
                        ${(m.lockerNumber || (m.ptSessionsTotal || 0) > 0) ? `
                          <div class="flex items-center gap-1.5 flex-wrap mt-0.5">
                            ${m.lockerNumber ? `<span class="px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-400 text-[9px] font-mono font-bold">Locker #${escapeHtml(m.lockerNumber)}</span>` : ''}
                            ${(m.ptSessionsTotal || 0) > 0 ? `<span class="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-300 text-[9px] font-mono font-bold">PT ${m.ptSessionsRemaining || 0}/${m.ptSessionsTotal}</span>` : ''}
                          </div>
                        ` : ''}
                      </div>
                    </div>
                  </td>
                  <td class="py-3.5 px-4 font-mono text-xs text-emerald-400 font-bold whitespace-nowrap">${escapeHtml(m.memberId)}</td>
                  <td class="py-3.5 px-4 text-xs text-slate-300 font-mono whitespace-nowrap">${escapeHtml(m.phone)}</td>
                  <td class="py-3.5 px-4 text-xs font-semibold text-white">
                    ${m.currentSubscription ? escapeHtml(m.currentSubscription.planName) : 'No Active Plan'}
                    ${Array.isArray(m.upcomingSubscriptions) && m.upcomingSubscriptions.length > 0 ? `<div class="text-[10px] font-bold text-cyan-400 mt-0.5">+${m.upcomingSubscriptions.length} queued next</div>` : ''}
                  </td>
                  <td class="py-3.5 px-4">
                    ${!m.currentSubscription ? `
                      <span class="px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-800 text-slate-400 whitespace-nowrap">NO PLAN</span>
                    ` : m.currentSubscription.status === 'frozen' ? `
                      <span class="px-2 py-0.5 rounded text-[11px] font-semibold bg-sky-500/15 text-sky-300 border border-sky-500/30 whitespace-nowrap">FROZEN</span>
                    ` : (m.currentSubscription.status === 'expired' || m.currentSubscription.status === 'cancelled') ? `
                      <span class="px-2 py-0.5 rounded text-[11px] font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30 whitespace-nowrap">${m.currentSubscription.status === 'cancelled' ? 'CANCELLED' : 'EXPIRED'}</span>
                    ` : m.currentSubscription.status === 'expiring_soon' ? `
                      <span class="px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30 whitespace-nowrap">
                        ${m.currentSubscription.daysRemaining}d LEFT
                      </span>
                    ` : `
                      <span class="px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 whitespace-nowrap">
                        ACTIVE
                      </span>
                    `}
                  </td>
                  ${(isReceptionist || isTrainer) ? '' : `
                    <td class="py-3.5 px-4 font-mono text-xs font-bold ${m.totalOutstandingBalance > 0 ? 'text-amber-400' : 'text-slate-400'}">
                      ${'₹' + (m.totalOutstandingBalance / 100).toLocaleString('en-IN')}
                    </td>
                  `}
                  <td class="py-3.5 px-4 text-right">
                    <div class="flex items-center justify-end gap-1.5">
                      <button type="button" class="btn-view-member-profile p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-400 hover:text-white transition-colors" data-id="${escapeHtml(m.memberId)}" title="View Athlete Profile & History">
                        <span class="material-symbols-outlined text-sm">badge</span>
                      </button>
                      <a href="#/communications?tab=messages&member=${encodeURIComponent(m.memberId)}" class="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-400 hover:text-white transition-colors" title="Direct Message Member">
                        <span class="material-symbols-outlined text-sm">forum</span>
                      </a>
                      ${isTrainer ? '' : `
                        <a href="#/billing?member=${encodeURIComponent(m.memberId)}" class="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors" title="Collect Fee">
                          <span class="material-symbols-outlined text-sm">payment</span>
                        </a>
                      `}
                      <a href="#/checkin?member=${encodeURIComponent(m.memberId)}" class="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-400 transition-colors" title="Check In">
                        <span class="material-symbols-outlined text-sm">how_to_reg</span>
                      </a>
                    </div>
                  </td>
                </tr>
              `;}).join('')}
            </tbody>
          </table>
        </div>

        <!-- Empty search state -->
        <div id="member-empty-search" class="hidden flex flex-col items-center py-12 text-center">
          <span class="material-symbols-outlined text-slate-600 text-4xl mb-2">person_search</span>
          <p class="text-sm text-slate-400">No members found matching your search.</p>
        </div>
      </div>

      <!-- Member Detail Profile Modal -->
      <div id="modal-member-profile" class="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 hidden flex items-center justify-center p-3 sm:p-4">
        <div class="bg-slate-900 border border-white/10 rounded-2xl sm:rounded-3xl p-4 sm:p-6 max-w-2xl w-full shadow-2xl animate-scaleUp max-h-[90vh] overflow-y-auto">
          <div class="flex items-start justify-between gap-2 pb-4 border-b border-white/5 mb-4">
            <div class="flex items-center gap-3 min-w-0">
              <img id="profile-modal-photo" src="" class="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl object-cover ring-2 ring-emerald-500/30 shrink-0" alt="Athlete"/>
              <div class="min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <h3 id="profile-modal-name" class="text-base sm:text-lg font-black text-white tracking-tight"></h3>
                  <span id="profile-modal-badge" class="px-2.5 py-0.5 rounded-full text-[10px] font-bold"></span>
                </div>
                <div class="text-xs text-slate-400 font-mono mt-0.5 break-all">
                  ID: <span id="profile-modal-id" class="text-emerald-400 font-bold"></span> • Joined: <span id="profile-modal-joined"></span>
                </div>
              </div>
            </div>
            <button id="btn-close-profile-modal" class="text-slate-400 hover:text-white transition-colors p-1 shrink-0">
              <span class="material-symbols-outlined">close</span>
            </button>
          </div>

          <!-- Contact & Personal Details Card -->
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-2xl bg-slate-950/70 border border-white/5 mb-4 text-xs">
            <div class="min-w-0">
              <span class="text-[10px] uppercase font-bold text-slate-500 block">Phone</span>
              <span id="profile-modal-phone" class="font-mono text-white font-semibold break-all"></span>
            </div>
            <div class="min-w-0">
              <span class="text-[10px] uppercase font-bold text-slate-500 block">Email</span>
              <span id="profile-modal-email" class="text-white truncate block"></span>
            </div>
            <div class="min-w-0">
              <span class="text-[10px] uppercase font-bold text-slate-500 block">Date of Birth</span>
              <span id="profile-modal-dob" class="text-white block"></span>
            </div>
            <div class="min-w-0">
              <span class="text-[10px] uppercase font-bold text-slate-500 block">Blood Group</span>
              <span id="profile-modal-blood" class="font-mono font-bold text-rose-400 block"></span>
            </div>
            <div class="min-w-0">
              <span class="text-[10px] uppercase font-bold text-slate-500 block">KYC / Govt ID</span>
              <span id="profile-modal-kyc" class="font-mono text-emerald-400 block break-all"></span>
            </div>
            <div class="min-w-0 sm:col-span-2">
              <span class="text-[10px] uppercase font-bold text-slate-500 block">Emergency Contact</span>
              <span id="profile-modal-emergency" class="text-white block break-words"></span>
            </div>
            ${isTrainer ? '' : `
              <div>
                <span class="text-[10px] uppercase font-bold text-slate-500 block">Pending Balance</span>
                <span id="profile-modal-balance" class="font-mono font-bold text-amber-400 block"></span>
              </div>
            `}
            <div class="col-span-2 sm:col-span-4 pt-2 border-t border-white/5 min-w-0">
              <span class="text-[10px] uppercase font-bold text-slate-500 block">Residential Address</span>
              <span id="profile-modal-address" class="text-slate-200 block break-words mt-0.5"></span>
            </div>
          </div>

          <!-- Active Plan Details + Freeze Control -->
          <div class="p-3.5 sm:p-4 rounded-2xl bg-slate-950/80 border border-white/10 mb-5 space-y-3">
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <span class="text-xs uppercase tracking-wider font-bold text-slate-400">Current Subscription</span>
              <span id="profile-modal-plan-status" class="text-xs font-bold font-mono"></span>
            </div>
            <div class="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
              <div>
                <div id="profile-modal-plan-name" class="text-base font-extrabold text-white"></div>
                <div id="profile-modal-plan-dates" class="text-xs text-slate-400 mt-0.5"></div>
              </div>
              ${isTrainer ? '' : `
                <div class="text-left sm:text-right">
                  <span class="text-xs text-slate-500">Plan Value</span>
                  <div id="profile-modal-plan-fee" class="text-base font-mono font-black text-emerald-400"></div>
                </div>
              `}
            </div>

            ${isOwner ? `
              <div id="profile-modal-freeze-wrap" class="pt-3 border-t border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div id="profile-freeze-inputs" class="flex items-center gap-2 flex-wrap flex-1">
                  <input type="number" id="input-freeze-days" min="1" max="180" value="14" class="w-16 px-2 py-1.5 bg-slate-900 border border-white/10 rounded-lg text-white font-mono text-xs" title="Freeze days" />
                  <input type="text" id="input-freeze-reason" maxlength="150" placeholder="Reason (e.g. Travel / Medical)" class="flex-1 min-w-[140px] px-2.5 py-1.5 bg-slate-900 border border-white/10 rounded-lg text-white text-xs" />
                  <button type="button" id="btn-freeze-membership" class="px-3 py-1.5 rounded-lg font-bold bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/30 whitespace-nowrap">
                    Freeze Plan
                  </button>
                </div>
                <div class="flex items-center gap-2 flex-wrap">
                  <button type="button" id="btn-resume-membership" class="hidden px-3.5 py-1.5 rounded-lg font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 whitespace-nowrap">
                    Resume Membership
                  </button>
                  <button type="button" id="btn-profile-cancel-current" class="hidden px-3 py-1.5 rounded-lg font-bold bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 border border-rose-500/30 whitespace-nowrap">
                    Stop / Cancel Plan
                  </button>
                </div>
              </div>
            ` : ''}
          </div>

          <!-- Queued / Upcoming Subscriptions -->
          <div id="profile-upcoming-subs-wrap" class="hidden p-3.5 sm:p-4 rounded-2xl bg-slate-950/80 border border-cyan-500/25 mb-5 space-y-2.5 text-xs"></div>

          <!-- Past & Cancelled Subscriptions History -->
          <div id="profile-history-subs-wrap" class="hidden p-3.5 sm:p-4 rounded-2xl bg-slate-950/60 border border-white/5 mb-5 space-y-2 text-xs"></div>

          <!-- Coach Routine & Body Metrics (BMI) Tracker -->
          <div class="p-3.5 sm:p-4 rounded-2xl bg-slate-950/60 border border-white/10 mb-5 space-y-3 text-xs">
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <span class="font-bold text-white flex items-center gap-1.5">
                <span class="material-symbols-outlined text-sm text-cyan-400">monitor_weight</span>
                <span>Fitness, Trainer &amp; Body Metrics</span>
              </span>
              <span id="profile-modal-bmi-badge" class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-slate-400"></span>
            </div>
            <div id="profile-modal-coach-meta" class="text-[11px] text-slate-400"></div>
            <div id="profile-modal-pt-locker-bar" class="flex items-center justify-between gap-2 flex-wrap p-2.5 rounded-xl bg-slate-900/80 border border-white/5">
              <div class="flex items-center gap-2 flex-wrap">
                <span id="profile-modal-locker" class="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/25">No Locker</span>
                <span id="profile-modal-pt-balance" class="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/15 text-amber-300 border border-amber-500/25">PT: 0 / 0 left</span>
              </div>
              <button type="button" id="btn-consume-pt-session" class="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 transition-colors whitespace-nowrap">
                -1 Log PT Session
              </button>
            </div>

            <form id="form-staff-add-assessment" class="grid grid-cols-2 sm:grid-cols-5 gap-2 items-center pt-1">
              <input type="hidden" id="asm-member-id" />
              <input type="number" step="0.1" min="15" max="350" id="asm-weight" required placeholder="Weight kg" class="px-2.5 py-1.5 bg-slate-900 border border-white/10 rounded-lg text-white font-mono" />
              <input type="number" step="0.5" min="80" max="260" id="asm-height" required placeholder="Height cm" class="px-2.5 py-1.5 bg-slate-900 border border-white/10 rounded-lg text-white font-mono" />
              <input type="number" step="0.1" min="2" max="70" id="asm-fat" placeholder="Body Fat %" class="px-2.5 py-1.5 bg-slate-900 border border-white/10 rounded-lg text-white font-mono" />
              <input type="text" id="asm-notes" maxlength="200" placeholder="Note (e.g. Week 4)" class="px-2.5 py-1.5 bg-slate-900 border border-white/10 rounded-lg text-white" />
              <button type="submit" class="col-span-2 sm:col-span-1 px-3 py-1.5 rounded-lg font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 whitespace-nowrap">
                + Log BMI
              </button>
            </form>
            <div id="profile-modal-asm-list" class="space-y-1 max-h-28 overflow-y-auto pr-1 text-[11px]"></div>
          </div>

          <!-- Recent Attendance History & Payments Split -->
          <div class="grid grid-cols-1 ${isTrainer ? '' : 'sm:grid-cols-2'} gap-4 mb-5">
            <!-- Left: Recent Attendance -->
            <div class="p-3.5 rounded-2xl bg-slate-950/60 border border-white/5">
              <div class="flex items-center justify-between mb-2">
                <span class="text-xs font-bold text-white flex items-center gap-1.5">
                  <span class="material-symbols-outlined text-sm text-emerald-400">history</span>
                  <span>Recent Visits</span>
                </span>
                <span id="profile-modal-att-count" class="text-[10px] text-slate-400 font-mono"></span>
              </div>
              <div id="profile-modal-att-list" class="flex flex-col gap-1.5 text-xs max-h-36 overflow-y-auto pr-1">
                <!-- Dynamically populated -->
              </div>
            </div>

            ${isTrainer ? '' : `
              <!-- Right: Payment Receipts -->
              <div class="p-3.5 rounded-2xl bg-slate-950/60 border border-white/5">
                <div class="flex items-center justify-between mb-2">
                  <span class="text-xs font-bold text-white flex items-center gap-1.5">
                    <span class="material-symbols-outlined text-sm text-amber-400">receipt</span>
                    <span>Payment Receipts</span>
                  </span>
                  <span id="profile-modal-pay-count" class="text-[10px] text-slate-400 font-mono"></span>
                </div>
                <div id="profile-modal-pay-list" class="flex flex-col gap-1.5 text-xs max-h-36 overflow-y-auto pr-1">
                  <!-- Dynamically populated -->
                </div>
              </div>
            `}
          </div>

          ${isOwner && isLiveFirebaseConfigured() ? `
            <!-- Member Portal Login & Password Card -->
            <div class="p-3.5 sm:p-4 rounded-2xl bg-slate-950/70 border border-cyan-500/20 mb-4 space-y-2.5 text-xs">
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <div class="flex items-center gap-2">
                  <span class="material-symbols-outlined text-base text-cyan-400">vpn_key</span>
                  <span class="font-bold text-white">Member App Login &amp; Password Setup</span>
                </div>
                <span class="text-[10px] text-slate-400">User ID = Email / Mobile</span>
              </div>
              <form data-prevent-submit="true" class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input type="email" id="portal-setup-email" autocomplete="email" placeholder="Member email for portal login" class="px-3 py-2 bg-slate-900 border border-white/10 rounded-xl text-white focus:outline-none focus:border-cyan-400" />
                <input type="password" id="portal-setup-password" minlength="8" autocomplete="new-password" placeholder="Initial password (min 8, optional)" class="px-3 py-2 bg-slate-900 border border-white/10 rounded-xl text-white focus:outline-none focus:border-cyan-400" />
              </form>
              <div class="flex items-center gap-2 flex-wrap">
                <button type="button" id="btn-create-member-portal-login" class="px-3 py-1.5 rounded-xl font-bold bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 transition-colors">
                  Create / Invite Portal Login
                </button>
                <button type="button" id="btn-send-member-reset-email" class="px-3 py-1.5 rounded-xl font-bold bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 transition-colors">
                  Send Set/Reset Password Email
                </button>
                <button type="button" id="btn-copy-member-login-info" class="px-3 py-1.5 rounded-xl font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 transition-colors">
                  Copy Login Instructions
                </button>
              </div>
            </div>
          ` : ''}

          <!-- Footer Actions -->
          <div class="pt-3 border-t border-white/5 flex items-center justify-between gap-3 flex-wrap">
            <span id="profile-modal-notes" class="text-[11px] text-slate-500 italic truncate max-w-full sm:max-w-xs"></span>
            <div class="flex items-center gap-2 flex-wrap">
              ${canEditCoaching ? `
                <button type="button" id="btn-open-edit-member" class="px-3 py-2 rounded-xl text-xs font-bold bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 transition-colors">
                  ${isTrainer ? 'Edit Coaching & PT' : 'Edit Details'}
                </button>
              ` : ''}
              ${isOwner ? `
                <button type="button" id="btn-profile-toggle-status" class="px-3 py-2 rounded-xl text-xs font-bold bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 transition-colors">
                  Deactivate
                </button>
              ` : ''}
              <a id="btn-profile-message-link" href="#/communications?tab=messages" class="px-3 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-white/10 transition-colors flex items-center gap-1">
                <span class="material-symbols-outlined text-sm">forum</span> Message
              </a>
              <a id="btn-profile-whatsapp-link" href="#" target="_blank" rel="noopener noreferrer" class="hidden px-3 py-2 rounded-xl text-xs font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30 transition-colors flex items-center gap-1">
                <span class="material-symbols-outlined text-sm">chat</span> WhatsApp
              </a>
              ${isTrainer ? '' : `
                <a id="btn-profile-billing-link" href="#/billing" class="px-4 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-white/10 transition-colors">
                  Collect Fee / Renew
                </a>
              `}
              <a id="btn-profile-checkin-link" href="#/checkin" class="px-4 py-2 rounded-xl text-xs font-bold brand-accent-btn transition-colors">
                Check In Gate
              </a>
            </div>
          </div>
        </div>
      </div>

      <!-- Edit Member Modal -->
      <div id="modal-edit-member" class="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 hidden flex items-center justify-center p-3 sm:p-4">
        <div class="bg-slate-900 border border-white/10 rounded-2xl p-4 sm:p-6 max-w-lg w-full shadow-2xl animate-scaleUp max-h-[90vh] overflow-y-auto">
          <div class="flex items-center justify-between pb-3 border-b border-white/5 mb-4">
            <h3 class="text-base font-bold text-white flex items-center gap-2">
              <span class="material-symbols-outlined text-cyan-400">edit</span>
              <span>Edit Member Profile</span>
            </h3>
            <button type="button" id="btn-close-edit-member" class="text-slate-400 hover:text-white p-1">
              <span class="material-symbols-outlined">close</span>
            </button>
          </div>
          <form id="form-edit-member" class="flex flex-col gap-3.5 text-xs">
            <input type="hidden" id="edit-member-id" />
            ${isTrainer ? `
              <div class="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/25 text-[11px] text-cyan-300 font-semibold">
                Trainer Coaching Mode: Locker #, PT balance, goals, workout routine &amp; diet guidance are editable. Identity &amp; KYC fields are read-only.
              </div>
            ` : ''}
            <div class="flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-xl bg-slate-950/70 border border-white/5">
              <img id="edit-member-photo-preview" src="" class="w-12 h-12 rounded-xl object-cover border border-white/10 bg-slate-800 shrink-0" alt="" />
              <div class="flex-1 min-w-0 space-y-1.5">
                <div class="flex items-center gap-2 flex-wrap">
                  <label class="px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-bold cursor-pointer">
                    Upload Photo
                    <input type="file" id="edit-member-photo-file" accept="image/png,image/jpeg,image/webp" class="hidden" />
                  </label>
                  <button type="button" id="btn-clear-edit-member-photo" class="px-2.5 py-1.5 rounded-lg bg-slate-800 text-slate-300">Clear</button>
                </div>
                <input type="text" id="edit-member-photo-url" placeholder="Or paste https://... photo URL" class="w-full min-w-0 px-2.5 py-1.5 bg-slate-900 border border-white/10 rounded-lg text-[11px] text-white font-mono" />
              </div>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Full Name *</label>
                <input type="text" id="edit-member-name" required class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Phone *</label>
                <input type="tel" id="edit-member-phone" required class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white font-mono" />
              </div>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Email</label>
                <input type="email" id="edit-member-email" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Gender</label>
                <select id="edit-member-gender" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white">
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Date of Birth</label>
                <input type="date" id="edit-member-dob" max="${new Date().toISOString().split('T')[0]}" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white font-mono" />
              </div>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Blood Group</label>
                <select id="edit-member-blood" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white font-mono">
                  <option value="">Not specified</option>
                  ${BLOOD_GROUPS.filter(Boolean).map(bg => `<option value="${escapeHtml(bg)}">${escapeHtml(bg)}</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Govt ID Type</label>
                <select id="edit-member-id-type" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white">
                  <option value="">None</option>
                  ${GOVT_ID_TYPES.filter(Boolean).map(t => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">ID Number (Auto-Masked)</label>
                <input type="text" id="edit-member-id-number" maxlength="24" placeholder="12-digit Aadhaar / ID" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white font-mono" />
              </div>
            </div>
            <div class="p-3 rounded-xl bg-slate-950/70 border border-white/5 space-y-2.5">
              <div class="text-[10px] uppercase font-bold tracking-wider text-slate-400">Residential Address</div>
              <input type="text" id="edit-member-street" maxlength="200" placeholder="House / Flat No., Street, Locality" class="w-full px-3 py-2 bg-slate-900 border border-white/10 rounded-lg text-white" />
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input type="text" id="edit-member-city" maxlength="80" placeholder="City" class="w-full px-3 py-2 bg-slate-900 border border-white/10 rounded-lg text-white" />
                <input type="text" id="edit-member-state" maxlength="80" placeholder="State" class="w-full px-3 py-2 bg-slate-900 border border-white/10 rounded-lg text-white" />
                <input type="text" id="edit-member-pincode" maxlength="12" placeholder="PIN Code" class="w-full px-3 py-2 bg-slate-900 border border-white/10 rounded-lg text-white font-mono" />
              </div>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Emergency Contact Name</label>
                <input type="text" id="edit-member-em-name" maxlength="100" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Emergency Phone</label>
                <input type="tel" id="edit-member-em-phone" maxlength="25" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white font-mono" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Relation</label>
                <input type="text" id="edit-member-em-relation" maxlength="50" placeholder="Parent / Spouse" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white" />
              </div>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Assigned Trainer / Coach</label>
                <input type="text" id="edit-member-trainer" maxlength="100" placeholder="e.g. Coach Arjun" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Primary Fitness Goal</label>
                <input type="text" id="edit-member-goal" maxlength="150" placeholder="e.g. Fat Loss / Strength" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white" />
              </div>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Locker #</label>
                <input type="text" id="edit-member-locker" maxlength="16" placeholder="e.g. L-14" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white font-mono" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">PT Sessions Left</label>
                <input type="number" id="edit-member-pt-rem" min="0" max="500" step="1" value="0" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white font-mono" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Total PT Pack</label>
                <input type="number" id="edit-member-pt-total" min="0" max="500" step="1" value="0" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white font-mono" />
              </div>
            </div>
            <p id="edit-member-locker-warn" class="hidden text-[11px] font-semibold text-amber-400"></p>
            <div>
              <div class="flex items-center justify-between gap-2 flex-wrap mb-1">
                <label class="block text-slate-300 font-semibold">Assigned Workout Routine (Visible to Member)</label>
                <div class="flex items-center gap-1 flex-wrap">
                  ${Object.entries(WORKOUT_ROUTINE_PRESETS).map(([k, preset]) => `
                    <button type="button" class="btn-apply-workout-preset px-2 py-0.5 rounded bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/25 text-[10px] font-bold transition-colors" data-preset="${escapeHtml(k)}">+ ${escapeHtml(preset.label.split(' ')[0])}</button>
                  `).join('')}
                </div>
              </div>
              <textarea id="edit-member-workout" rows="3" maxlength="2000" placeholder="Mon: Push | Tue: Pull | Thu: Legs..." class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white"></textarea>
            </div>
            <div>
              <div class="flex items-center justify-between gap-2 flex-wrap mb-1">
                <label class="block text-slate-300 font-semibold">Nutrition &amp; Diet Guidance (Visible to Member)</label>
                <div class="flex items-center gap-1 flex-wrap">
                  ${Object.entries(DIET_GUIDANCE_PRESETS).map(([k, preset]) => `
                    <button type="button" class="btn-apply-diet-preset px-2 py-0.5 rounded bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/25 text-[10px] font-bold transition-colors" data-preset="${escapeHtml(k)}">+ ${escapeHtml(preset.label.split('(')[0].trim())}</button>
                  `).join('')}
                </div>
              </div>
              <textarea id="edit-member-diet" rows="3" maxlength="2000" placeholder="2,200 kcal • 150g protein..." class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white"></textarea>
            </div>
            <div>
              <label class="block text-slate-300 font-semibold mb-1">Internal Front-Desk Notes</label>
              <input type="text" id="edit-member-notes" maxlength="500" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white" />
            </div>
            <div class="pt-3 border-t border-white/5 flex flex-wrap justify-end gap-2">
              <button type="button" id="btn-cancel-edit-member" class="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 font-semibold">Cancel</button>
              <button type="submit" class="px-5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold">Save Changes</button>
            </div>
          </form>
        </div>
      </div>

      <!-- Add Member Modal -->
      <div id="modal-add-member" class="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 hidden flex items-center justify-center p-3 sm:p-4">
        <div class="bg-slate-900 border border-white/10 rounded-2xl p-4 sm:p-6 max-w-lg w-full shadow-2xl animate-scaleUp modal-content max-h-[90vh] overflow-y-auto">
          <div class="flex items-center justify-between pb-3 sm:pb-4 border-b border-white/5 mb-4">
            <h3 class="text-base sm:text-lg font-bold text-white flex items-center gap-2">
              <span class="material-symbols-outlined text-emerald-400">person_add</span>
              <span>Register New Member</span>
            </h3>
            <button id="btn-close-modal" class="text-slate-400 hover:text-white transition-colors p-1">
              <span class="material-symbols-outlined">close</span>
            </button>
          </div>

          <form id="form-new-member" class="flex flex-col gap-3.5 sm:gap-4 text-xs">
            <div>
              <label class="block text-slate-300 font-semibold mb-1">Full Name *</label>
              <input type="text" id="new-member-name" required maxlength="100" placeholder="e.g. Arjun Kapoor" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500"/>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Phone Number *</label>
                <input type="tel" id="new-member-phone" required maxlength="25" placeholder="+91 98765 00000" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500 font-mono"/>
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Gender</label>
                <select id="new-member-gender" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500">
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Date of Birth</label>
                <input type="date" id="new-member-dob" max="${new Date().toISOString().split('T')[0]}" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500 font-mono"/>
              </div>
            </div>

            <!-- KYC & Blood Group (DPDP/UIDAI Safe Auto-Masking) -->
            <div class="p-3 rounded-xl bg-slate-950/70 border border-white/10 space-y-2.5">
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <span class="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <span class="material-symbols-outlined text-sm text-cyan-400">verified_user</span>
                  <span>KYC Identity &amp; Medical Safety</span>
                </span>
                <span class="text-[10px] text-emerald-400 font-semibold">Auto-masked on save</span>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label class="block text-slate-300 font-semibold mb-1">ID Proof Type</label>
                  <select id="new-member-id-type" class="w-full px-2.5 py-2 bg-slate-900 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500">
                    <option value="Aadhaar" selected>Aadhaar Card</option>
                    <option value="PAN">PAN Card</option>
                    <option value="Driving License">Driving License</option>
                    <option value="Passport">Passport</option>
                    <option value="Voter ID">Voter ID</option>
                    <option value="Student ID">Student ID</option>
                    <option value="">Skip ID</option>
                  </select>
                </div>
                <div>
                  <label class="block text-slate-300 font-semibold mb-1">Aadhaar / ID Number</label>
                  <input type="text" id="new-member-id-number" maxlength="24" placeholder="e.g. 4123 5678 9012" class="w-full px-2.5 py-2 bg-slate-900 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-emerald-500"/>
                </div>
                <div>
                  <label class="block text-slate-300 font-semibold mb-1">Blood Group</label>
                  <select id="new-member-blood" class="w-full px-2.5 py-2 bg-slate-900 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-emerald-500">
                    <option value="">Not known</option>
                    ${BLOOD_GROUPS.filter(Boolean).map(bg => `<option value="${escapeHtml(bg)}">${escapeHtml(bg)}</option>`).join('')}
                  </select>
                </div>
              </div>
              <p class="text-[10px] text-slate-400 leading-relaxed">
                For UIDAI / privacy compliance, full 12-digit Aadhaar is validated and stored masked as <span class="font-mono text-emerald-400">XXXX-XXXX-1234</span>.
              </p>
            </div>

            <!-- Residential Address -->
            <div class="p-3 rounded-xl bg-slate-950/70 border border-white/10 space-y-2.5">
              <div class="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <span class="material-symbols-outlined text-sm text-amber-400">home_pin</span>
                <span>Residential Address</span>
              </div>
              <input type="text" id="new-member-street" maxlength="200" placeholder="House / Flat No., Building, Street, Locality" class="w-full px-3 py-2 bg-slate-900 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500"/>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input type="text" id="new-member-city" maxlength="80" placeholder="City (e.g. Bengaluru)" class="w-full px-3 py-2 bg-slate-900 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500"/>
                <input type="text" id="new-member-state" maxlength="80" placeholder="State" class="w-full px-3 py-2 bg-slate-900 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500"/>
                <input type="text" id="new-member-pincode" maxlength="12" placeholder="PIN Code (e.g. 560038)" class="w-full px-3 py-2 bg-slate-900 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-emerald-500"/>
              </div>
            </div>

            <!-- Emergency Contact (Split cleanly) -->
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Emergency Contact Name</label>
                <input type="text" id="new-member-em-name" maxlength="100" placeholder="e.g. Rajesh Kapoor" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500"/>
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Emergency Phone</label>
                <input type="tel" id="new-member-em-phone" maxlength="25" placeholder="+91 98765 11111" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-emerald-500"/>
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Relation</label>
                <select id="new-member-em-relation" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500">
                  <option value="Parent">Parent</option>
                  <option value="Spouse">Spouse</option>
                  <option value="Sibling">Sibling</option>
                  <option value="Friend">Friend</option>
                  <option value="Doctor">Doctor</option>
                  <option value="Contact" selected>Other Contact</option>
                </select>
              </div>
            </div>

            <div>
              <label class="block text-slate-300 font-semibold mb-1">Select Membership Plan *</label>
              <select id="new-member-plan" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500">
                ${plans.length > 0 ? plans.map(p => `
                  <option value="${escapeHtml(p.planId)}" data-price="${p.price}" data-months="${p.durationValue}" data-unit="${escapeHtml(p.durationUnit || 'months')}">
                    ${escapeHtml(p.name)} — ₹${(p.price/100).toLocaleString('en-IN')} (${p.durationValue} ${escapeHtml(p.durationUnit)})
                  </option>
                `).join('') : '<option value="" data-price="250000" data-months="1" data-unit="months">Monthly Standard — ₹2,500 (1 month)</option>'}
              </select>
            </div>

            <div class="p-3 rounded-xl bg-slate-950/70 border border-white/10 space-y-2.5">
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <span class="text-[11px] font-bold uppercase tracking-wider text-slate-400">Promo Code &amp; Discount (Optional)</span>
                <span id="new-member-net-badge" class="text-[11px] font-mono font-bold text-emerald-400">Net Payable: ₹${defaultPaidRupees.toLocaleString('en-IN')}</span>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <div class="sm:col-span-7 flex items-center gap-1.5">
                  <input type="text" id="new-member-promo" maxlength="24" placeholder="Promo code (optional)" class="flex-1 min-w-0 px-2.5 py-1.5 bg-slate-900 border border-white/10 rounded-lg text-white font-mono uppercase focus:outline-none focus:border-emerald-500" />
                  <button type="button" id="btn-apply-member-promo" class="px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-400 border border-amber-500/30 font-bold shrink-0">Apply</button>
                </div>
                <div class="sm:col-span-5">
                  <input type="number" id="new-member-discount" min="0" step="50" value="0" ${store.getMaxManualDiscountPercent() === 0 ? 'disabled title="Manual discount restricted by gym owner"' : ''} placeholder="Extra Disc ₹" class="w-full px-2.5 py-1.5 bg-slate-900 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-emerald-500 disabled:opacity-50" title="Extra manual discount (₹)" />
                </div>
              </div>
              <div id="new-member-promo-status" class="text-[10px] text-slate-400">
                ${store.getMaxManualDiscountPercent() < 100 ? `Desk manual discount cap: ${store.getMaxManualDiscountPercent()}%` : 'Enter a promo code or spot discount (₹)'}
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Initial Paid (₹)</label>
                <input type="number" id="new-member-paid" value="${defaultPaidRupees}" min="0" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-emerald-500"/>
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Payment Mode</label>
                <select id="new-member-pay-mode" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500">
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Card">Card</option>
                  <option value="Bank Transfer">Bank</option>
                </select>
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">UTR / Payment Ref</label>
                <input type="text" id="new-member-pay-ref" maxlength="40" placeholder="Optional UTR / Ref ID" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-emerald-500"/>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Fitness Goal <span class="text-slate-500">(optional)</span></label>
                <input type="text" id="new-member-goal" maxlength="150" placeholder="Fat Loss / Strength" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500"/>
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Assigned Trainer</label>
                <input type="text" id="new-member-trainer" maxlength="100" placeholder="Coach Arjun" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500"/>
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Medical / Desk Note</label>
                <input type="text" id="new-member-notes" maxlength="500" placeholder="Injuries / Preferences" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500"/>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Locker # <span class="text-slate-500">(optional)</span></label>
                <input type="text" id="new-member-locker" maxlength="16" placeholder="e.g. L-14" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-cyan-500"/>
                <p id="new-member-locker-warn" class="hidden text-[10px] font-semibold text-amber-400 mt-1"></p>
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Initial PT Sessions <span class="text-slate-500">(optional)</span></label>
                <input type="number" id="new-member-pt-total" min="0" max="500" step="1" value="0" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-amber-500"/>
              </div>
            </div>

            <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 p-3 rounded-xl bg-slate-950/70 border border-white/5">
              <label class="px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-bold cursor-pointer shrink-0 text-center">
                Upload Photo
                <input type="file" id="new-member-photo-file" accept="image/png,image/jpeg,image/webp" class="hidden" />
              </label>
              <input type="text" id="new-member-photo-url" placeholder="Optional member photo URL" class="flex-1 min-w-0 px-2.5 py-1.5 bg-slate-900 border border-white/10 rounded-lg text-[11px] text-white font-mono" />
            </div>

            ${isLiveFirebaseConfigured() ? `
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/5">
                <div>
                  <label class="block text-slate-300 font-semibold mb-1">Member Email <span class="text-slate-500">(optional login)</span></label>
                  <input type="email" id="new-member-email" placeholder="member@email.com" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500"/>
                </div>
                <div>
                  <label class="block text-slate-300 font-semibold mb-1">Portal Password <span class="text-slate-500">(optional, min 8)</span></label>
                  <input type="password" id="new-member-password" minlength="8" autocomplete="new-password" placeholder="For email portal login" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500"/>
                </div>
              </div>
            ` : ''}

            <div class="pt-3 border-t border-white/5 flex items-center justify-end gap-3 mt-2">
              <button type="button" id="btn-cancel-modal" class="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold transition-colors">
                Cancel
              </button>
              <button type="submit" class="px-5 py-2 rounded-lg brand-accent-btn font-bold transition-colors">
                Enroll & Save
              </button>
            </div>
          </form>
        </div>
      </div>

      <!-- Member Credentials Share Modal -->
      <div id="modal-member-credentials" class="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 hidden flex items-center justify-center p-4">
        <div class="bg-slate-900 border border-emerald-500/30 rounded-2xl p-6 max-w-md w-full shadow-2xl animate-scaleUp space-y-4 text-xs">
          <div class="flex items-center justify-between pb-3 border-b border-white/5">
            <div class="flex items-center gap-2">
              <span class="material-symbols-outlined text-emerald-400 text-xl">verified_user</span>
              <h3 class="text-base font-bold text-white">Member Login Ready</h3>
            </div>
            <button type="button" id="btn-close-cred-modal" class="text-slate-400 hover:text-white">
              <span class="material-symbols-outlined">close</span>
            </button>
          </div>
          <p class="text-slate-300 leading-relaxed">Share these login details with <strong id="cred-member-name" class="text-white"></strong> so they can sign in under <strong>Member Access &rarr; Email / Password / Google</strong>:</p>
          <pre id="cred-slip-text" class="p-3.5 rounded-xl bg-slate-950 border border-white/10 text-emerald-300 font-mono text-[11px] whitespace-pre-wrap leading-relaxed select-all"></pre>
          <div class="flex items-center gap-2 pt-2">
            <button type="button" id="btn-copy-cred-slip" class="flex-1 py-2.5 rounded-xl font-bold bg-slate-800 hover:bg-slate-700 text-white border border-white/10">Copy Details</button>
            <a id="btn-wa-cred-slip" href="#" target="_blank" rel="noopener noreferrer" class="flex-1 py-2.5 rounded-xl font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-center">Send on WhatsApp</a>
          </div>
          <button type="button" id="btn-done-cred-modal" class="w-full py-2 rounded-xl font-semibold bg-slate-950 text-slate-400 border border-white/5 hover:text-white">Done</button>
        </div>
      </div>

      <!-- Bulk Member Temp Logins Modal -->
      <div id="modal-bulk-member-temp" class="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 hidden flex items-center justify-center p-4">
        <div class="bg-slate-900 border border-cyan-500/30 rounded-2xl p-6 max-w-xl w-full shadow-2xl animate-scaleUp space-y-4 text-xs max-h-[90vh] overflow-y-auto">
          <div class="flex items-center justify-between pb-3 border-b border-white/5">
            <div>
              <h3 class="text-base font-bold text-white flex items-center gap-2">
                <span class="material-symbols-outlined text-cyan-400">key</span>
                <span>Issue Temporary Member Passwords</span>
              </h3>
              <p class="text-[11px] text-slate-400 mt-0.5">Creates Firebase portal logins for existing members in ${escapeHtml(gym.gymName)} with valid emails</p>
            </div>
            <button type="button" id="btn-close-bulk-mem-modal" class="text-slate-400 hover:text-white">
              <span class="material-symbols-outlined">close</span>
            </button>
          </div>
          <form id="form-bulk-mem-temp" class="space-y-3">
            <label class="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 cursor-pointer text-slate-200">
              <input type="checkbox" id="cb-bulk-mem-random" checked class="mt-0.5 rounded bg-slate-950 border-emerald-500/40 text-emerald-500" />
              <span>
                <strong class="text-emerald-300 block">Auto-generate unique 12-char password per member (Recommended)</strong>
                <span class="text-[11px] text-slate-400">Prevents members from guessing each other&apos;s passwords. Users are prompted to set their own password on first login.</span>
              </span>
            </label>
            <div id="bulk-mem-custom-pwd-wrap" class="hidden">
              <label class="block text-slate-300 font-semibold mb-1">Custom Shared Temporary Password (min 8 chars)</label>
              <input type="text" id="input-bulk-mem-pwd" minlength="8" placeholder="Enter >= 8 character temporary password" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-cyan-300 font-mono" />
            </div>
            <div class="flex items-center gap-2">
              <button type="submit" id="btn-run-bulk-mem-temp" class="px-5 py-2.5 rounded-xl font-bold bg-cyan-400 hover:bg-cyan-300 text-slate-950">Create Logins</button>
              <button type="button" id="btn-copy-bulk-mem-temp" class="hidden px-4 py-2.5 rounded-xl font-bold bg-slate-800 text-white border border-white/10">Copy All</button>
            </div>
          </form>
          <div id="bulk-mem-results-wrap" class="hidden overflow-x-auto max-h-56 overflow-y-auto rounded-xl border border-white/10">
            <table class="w-full text-left text-[11px]">
              <thead class="bg-slate-950 text-slate-400 uppercase">
                <tr>
                  <th class="py-2 px-3">Member</th>
                  <th class="py-2 px-3">Email (User ID)</th>
                  <th class="py-2 px-3">Password</th>
                  <th class="py-2 px-3">Status</th>
                </tr>
              </thead>
              <tbody id="bulk-mem-results-body" class="divide-y divide-white/5 bg-slate-950/40"></tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- Cancel Subscription & Refund Modal -->
      <div id="modal-member-sub-cancel" class="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 hidden flex items-center justify-center p-4">
        <div class="bg-slate-900 border border-rose-500/30 rounded-2xl p-5 sm:p-6 max-w-md w-full shadow-2xl space-y-4 text-xs">
          <div class="flex items-center justify-between pb-3 border-b border-white/5">
            <div>
              <h3 class="text-base font-bold text-white flex items-center gap-2">
                <span class="material-symbols-outlined text-rose-400">cancel</span>
                <span>Cancel Plan &amp; Refund</span>
              </h3>
              <p class="text-[11px] text-slate-400" id="cancel-sub-title">—</p>
            </div>
            <button type="button" id="btn-close-sub-cancel" class="text-slate-400 hover:text-white p-1">
              <span class="material-symbols-outlined">close</span>
            </button>
          </div>

          <div class="p-3 rounded-xl bg-slate-950 border border-white/10 space-y-1">
            <div class="font-semibold text-white" id="cancel-sub-dates">—</div>
            <div class="text-[11px] text-slate-400" id="cancel-sub-linked-pay">No linked payment found</div>
          </div>

          <form id="form-member-sub-cancel" class="space-y-3">
            <input type="hidden" id="cancel-sub-member-id" />
            <input type="hidden" id="cancel-sub-id" />
            <input type="hidden" id="cancel-sub-is-upcoming" value="1" />

            <div class="grid grid-cols-2 gap-2.5">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Refund Amount (₹)</label>
                <input type="number" id="cancel-sub-refund-amt" min="0" step="1" value="0" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-white font-mono font-bold focus:outline-none focus:border-rose-400" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Refund Mode</label>
                <select id="cancel-sub-refund-mode" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-white focus:outline-none focus:border-rose-400">
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Card">Card</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                </select>
              </div>
            </div>
            <div>
              <label class="block text-slate-300 font-semibold mb-1">Refund UTR / Reference <span class="text-slate-500 font-normal">(if refunding &gt; ₹0)</span></label>
              <input type="text" id="cancel-sub-refund-ref" maxlength="100" placeholder="e.g. UPI-REF-920184" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-white font-mono focus:outline-none focus:border-rose-400" />
            </div>
            <div>
              <label class="block text-slate-300 font-semibold mb-1">Cancellation Reason</label>
              <input type="text" id="cancel-sub-reason" maxlength="250" required value="Cancelled as requested by member" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-white focus:outline-none focus:border-rose-400" />
            </div>
            <label id="cancel-sub-restore-wrap" class="hidden p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-start gap-2 cursor-pointer text-emerald-200">
              <input type="checkbox" id="cb-cancel-sub-restore" checked class="mt-0.5 rounded border-emerald-400/50 bg-slate-950 text-emerald-500" />
              <span id="cancel-sub-restore-label">Restore previous unexpired plan from history</span>
            </label>
            <div class="flex items-center gap-2 pt-2">
              <button type="button" id="btn-cancel-sub-cancel" class="px-4 py-2.5 rounded-xl font-bold bg-slate-800 text-slate-300 border border-white/10">Keep Plan</button>
              <button type="submit" id="btn-submit-sub-cancel" class="flex-1 py-2.5 px-4 rounded-xl font-extrabold bg-rose-500 hover:bg-rose-400 text-white shadow">Confirm Cancel &amp; Notify Member</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `;
}

export function initMembersEvents() {
  const isReceptionist = auth.isReceptionist();
  const btnOpen = document.getElementById('btn-open-add-member-modal');
  const btnClose = document.getElementById('btn-close-modal');
  const btnCancel = document.getElementById('btn-cancel-modal');
  const modal = document.getElementById('modal-add-member');
  const form = document.getElementById('form-new-member');
  const searchInput = document.getElementById('member-dir-search');
  const emptyState = document.getElementById('member-empty-search');

  // Profile Modal Elements
  const profileModal = document.getElementById('modal-member-profile');
  const btnCloseProfile = document.getElementById('btn-close-profile-modal');

  let _enrollAppliedPromo = '';
  let _syncEnrollFn = null;

  const openModal = () => {
    if (!auth.isOwner()) {
      showToast('Only Gym Owners can register new members.', 'warning');
      return;
    }
    const gym = store.getActiveGym();
    if (isAtMemberLimit(gym, store.getMembers().length)) {
      showToast('Member limit reached for your subscription tier. Upgrade your plan to enroll more members.', 'warning');
      return;
    }
    _enrollAppliedPromo = '';
    form?.reset();
    if (_syncEnrollFn) _syncEnrollFn(true);
    modal?.classList.remove('hidden');
  };
  const closeModal = () => modal?.classList.add('hidden');
  const closeProfile = () => profileModal?.classList.add('hidden');

  btnOpen?.addEventListener('click', openModal);
  btnClose?.addEventListener('click', closeModal);
  btnCancel?.addEventListener('click', closeModal);
  btnCloseProfile?.addEventListener('click', closeProfile);

  // Backdrop click to close modals
  modal?.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
  profileModal?.addEventListener('click', (e) => { if (e.target === profileModal) closeProfile(); });

  // ─── View Member Profile Modal Helper & Triggers ───────────────
  const openProfileForMember = (member, { focusSubs = false } = {}) => {
      if (!member) return;

      const photo = document.getElementById('profile-modal-photo');
      const name = document.getElementById('profile-modal-name');
      const badge = document.getElementById('profile-modal-badge');
      const idEl = document.getElementById('profile-modal-id');
      const joined = document.getElementById('profile-modal-joined');
      const phone = document.getElementById('profile-modal-phone');
      const email = document.getElementById('profile-modal-email');
      const dobEl = document.getElementById('profile-modal-dob');
      const bloodEl = document.getElementById('profile-modal-blood');
      const kycEl = document.getElementById('profile-modal-kyc');
      const emergency = document.getElementById('profile-modal-emergency');
      const balance = document.getElementById('profile-modal-balance');
      const addrEl = document.getElementById('profile-modal-address');
      const planName = document.getElementById('profile-modal-plan-name');
      const planStatus = document.getElementById('profile-modal-plan-status');
      const planDates = document.getElementById('profile-modal-plan-dates');
      const planFee = document.getElementById('profile-modal-plan-fee');
      const notes = document.getElementById('profile-modal-notes');

      if (photo) photo.src = member.photoUrl || getAvatarFallbackDataUrl(member.fullName, store.getActiveGym()?.branding?.primaryColor);
      if (name) name.textContent = member.fullName;
      if (idEl) idEl.textContent = member.memberId;
      if (joined) joined.textContent = member.joiningDate;
      if (phone) phone.textContent = member.phone;
      if (email) email.textContent = member.email || 'None on file';
      if (dobEl) {
        const age = calculateAgeYears(member.dateOfBirth);
        dobEl.textContent = member.dateOfBirth ? `${member.dateOfBirth}${age !== null ? ` (${age}y)` : ''}` : 'Not provided';
      }
      if (bloodEl) bloodEl.textContent = member.bloodGroup || '—';
      if (kycEl) kycEl.textContent = member.idProofMasked ? `${member.idProofType || 'ID'} • ${member.idProofMasked}` : 'Not verified';
      if (emergency) {
        const ecParts = [
          member.emergencyContact?.name,
          member.emergencyContact?.relation ? `(${member.emergencyContact.relation})` : '',
          member.emergencyContact?.phone ? `• ${member.emergencyContact.phone}` : ''
        ].filter(Boolean);
        emergency.textContent = ecParts.length ? ecParts.join(' ') : 'None';
      }
      if (balance) balance.textContent = `₹${(member.totalOutstandingBalance / 100).toLocaleString('en-IN')}`;
      if (addrEl) addrEl.textContent = formatMemberAddress(member.address) || 'No address on file';
      if (notes) notes.textContent = member.notes ? `Note: ${member.notes}` : '';

      const sub = member.currentSubscription;
      if (sub) {
        if (planName) planName.textContent = sub.planName;
        if (planDates) planDates.textContent = `Valid from ${sub.startDate} to ${sub.endDate} (${sub.daysRemaining} days left)`;
        if (planFee) planFee.textContent = `₹${((sub.fee || 250000) / 100).toLocaleString('en-IN')}`;

        if (sub.status === 'frozen') {
          if (badge) {
            badge.className = 'px-2.5 py-0.5 rounded-md text-[10px] font-semibold bg-sky-500/15 text-sky-300 border border-sky-500/30';
            badge.textContent = 'FROZEN';
          }
          if (planStatus) {
            planStatus.className = 'text-xs font-semibold text-sky-300';
            planStatus.textContent = `FROZEN until ${sub.frozenUntil || 'Resume'}`;
          }
        } else if (sub.status === 'expired') {
          if (badge) {
            badge.className = 'px-2.5 py-0.5 rounded-md text-[10px] font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30';
            badge.textContent = 'EXPIRED';
          }
          if (planStatus) {
            planStatus.className = 'text-xs font-semibold text-rose-400';
            planStatus.textContent = 'EXPIRED';
          }
        } else if (sub.status === 'expiring_soon') {
          if (badge) {
            badge.className = 'px-2.5 py-0.5 rounded-md text-[10px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30';
            badge.textContent = `${sub.daysRemaining}d LEFT`;
          }
          if (planStatus) {
            planStatus.className = 'text-xs font-semibold text-amber-400';
            planStatus.textContent = 'EXPIRING SOON';
          }
        } else {
          if (badge) {
            badge.className = 'px-2.5 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30';
            badge.textContent = 'ACTIVE';
          }
          if (planStatus) {
            planStatus.className = 'text-xs font-semibold text-emerald-400';
            planStatus.textContent = 'ACTIVE';
          }
        }
      } else {
        if (planName) planName.textContent = 'No Active Subscription';
        if (planDates) planDates.textContent = 'Member has not enrolled in a plan yet';
        if (planFee) planFee.textContent = '₹0';
        if (badge) {
          badge.className = 'px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-slate-400';
          badge.textContent = 'NO PLAN';
        }
      }

      // Freeze / Resume visibility
      const freezeInputs = document.getElementById('profile-freeze-inputs');
      const freezeBtn = document.getElementById('btn-freeze-membership');
      const resumeBtn = document.getElementById('btn-resume-membership');
      if (freezeBtn) freezeBtn.dataset.memberId = member.memberId;
      if (resumeBtn) resumeBtn.dataset.memberId = member.memberId;
      const btnCancelCurrent = document.getElementById('btn-profile-cancel-current');
      if (btnCancelCurrent) {
        btnCancelCurrent.dataset.memberId = member.memberId;
        btnCancelCurrent.dataset.subId = sub?.subscriptionId || '';
        btnCancelCurrent.classList.toggle('hidden', !(sub && sub.status !== 'cancelled'));
      }
      if (sub && sub.status === 'frozen') {
        freezeInputs?.classList.add('hidden');
        resumeBtn?.classList.remove('hidden');
      } else if (sub && sub.status !== 'expired' && sub.status !== 'cancelled') {
        freezeInputs?.classList.remove('hidden');
        resumeBtn?.classList.add('hidden');
      } else {
        freezeInputs?.classList.add('hidden');
        resumeBtn?.classList.add('hidden');
      }

      // Upcoming / Queued Subscriptions Manager
      const upcomingWrap = document.getElementById('profile-upcoming-subs-wrap');
      const upcomingList = Array.isArray(member.upcomingSubscriptions) ? member.upcomingSubscriptions : [];
      if (upcomingWrap) {
        upcomingWrap.classList.toggle('hidden', upcomingList.length === 0);
        if (upcomingList.length > 0) {
          upcomingWrap.innerHTML = `
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11px] font-black uppercase tracking-wider text-cyan-400 flex items-center gap-1">
                <span class="material-symbols-outlined text-sm">event_upcoming</span>
                <span>Scheduled / Queued Next Plans (${upcomingList.length})</span>
              </span>
              <span class="text-[10px] text-slate-400">Auto-activates sequentially</span>
            </div>
            <div class="space-y-2">
              ${upcomingList.map(u => `
                <div class="p-2.5 rounded-xl bg-slate-900 border border-white/10 flex items-center justify-between gap-2 flex-wrap">
                  <div class="min-w-0">
                    <div class="font-bold text-white">${escapeHtml(u.planName)} <span class="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-mono ml-1">SCHEDULED</span></div>
                    <div class="text-[11px] text-slate-400 mt-0.5">${escapeHtml(u.startDate)} → ${escapeHtml(u.endDate)} • Fee ₹${Math.round((u.fee || 0) / 100).toLocaleString('en-IN')}${u.promoCode ? ` (${escapeHtml(u.promoCode)})` : ''}</div>
                  </div>
                  ${auth.isOwner() ? `
                    <button type="button" class="btn-profile-cancel-sub px-3 py-1.5 rounded-lg font-bold bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 border border-rose-500/30 shrink-0"
                      data-member-id="${escapeHtml(member.memberId)}"
                      data-sub-id="${escapeHtml(u.subscriptionId)}"
                      data-upcoming="1">
                      Cancel &amp; Refund
                    </button>
                  ` : ''}
                </div>
              `).join('')}
            </div>
          `;
        } else {
          upcomingWrap.innerHTML = '';
        }
      }

      // Past / Cancelled History
      const historyWrap = document.getElementById('profile-history-subs-wrap');
      const historyList = Array.isArray(member.subscriptionHistory) ? member.subscriptionHistory.slice(0, 5) : [];
      if (historyWrap) {
        historyWrap.classList.toggle('hidden', historyList.length === 0);
        if (historyList.length > 0) {
          historyWrap.innerHTML = `
            <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Recent Subscription History</div>
            <div class="space-y-1.5">
              ${historyList.map(h => `
                <div class="p-2 rounded-lg bg-slate-900 border border-white/5 flex items-center justify-between gap-2 text-[11px]">
                  <div class="min-w-0 truncate">
                    <span class="font-semibold text-slate-200">${escapeHtml(h.planName || 'Plan')}</span>
                    <span class="text-slate-500 ml-1">${escapeHtml(h.startDate)} → ${escapeHtml(h.endDate)}</span>
                  </div>
                  <span class="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase shrink-0 ${h.status === 'cancelled' ? 'bg-rose-500/20 text-rose-400' : 'bg-slate-800 text-slate-400'}">${escapeHtml(h.status || 'past')}</span>
                </div>
              `).join('')}
            </div>
          `;
        } else {
          historyWrap.innerHTML = '';
        }
      }

      // Coach & Body Metrics / BMI assessments
      const asmMemberInput = document.getElementById('asm-member-id');
      const bmiBadge = document.getElementById('profile-modal-bmi-badge');
      const coachMeta = document.getElementById('profile-modal-coach-meta');
      const asmList = document.getElementById('profile-modal-asm-list');
      const assessments = store.getAssessments(member.memberId);
      const latestAsm = assessments[0] || null;
      if (asmMemberInput) asmMemberInput.value = member.memberId;
      if (bmiBadge) {
        bmiBadge.textContent = latestAsm ? `Latest BMI: ${latestAsm.bmi} (${latestAsm.weightKg} kg)` : 'No BMI logs yet';
      }
      if (coachMeta) {
        coachMeta.textContent = [
          member.trainerName ? `Trainer: ${member.trainerName}` : 'No trainer assigned',
          member.goal ? `Goal: ${member.goal}` : '',
          member.workoutPlan ? 'Workout Plan Set' : '',
          member.dietPlan ? 'Diet Plan Set' : ''
        ].filter(Boolean).join(' • ');
      }
      const lockerBadgeEl = document.getElementById('profile-modal-locker');
      const ptBalanceEl = document.getElementById('profile-modal-pt-balance');
      const btnConsumePt = document.getElementById('btn-consume-pt-session');
      const ptTotalVal = Math.max(0, Number(member.ptSessionsTotal || 0));
      const ptRemVal = Math.max(0, Number(member.ptSessionsRemaining || 0));
      if (lockerBadgeEl) lockerBadgeEl.textContent = member.lockerNumber ? `Locker #${member.lockerNumber}` : 'No Locker';
      if (ptBalanceEl) ptBalanceEl.textContent = `PT: ${ptRemVal} / ${ptTotalVal} left`;
      if (btnConsumePt) {
        btnConsumePt.dataset.memberId = member.memberId;
        btnConsumePt.disabled = ptRemVal <= 0;
      }
      if (document.getElementById('asm-weight')) document.getElementById('asm-weight').value = latestAsm?.weightKg || '';
      if (document.getElementById('asm-height')) document.getElementById('asm-height').value = latestAsm?.heightCm || '';
      if (asmList) {
        asmList.innerHTML = assessments.length === 0
          ? `<div class="text-slate-500 py-1">Log first body assessment above to track weight &amp; BMI trends.</div>`
          : assessments.slice(0, 5).map(a => `
            <div class="flex items-center justify-between gap-2 p-1.5 rounded-lg bg-slate-900 border border-white/5">
              <span class="font-mono text-white font-semibold">${escapeHtml(a.recordedDate)}</span>
              <span class="font-mono text-emerald-400">${a.weightKg} kg / ${a.heightCm} cm</span>
              <span class="font-mono text-cyan-400 font-bold">BMI ${a.bmi}</span>
              <span class="text-slate-400 truncate max-w-[110px]">${escapeHtml(a.notes || '')}</span>
            </div>
          `).join('');
      }

      // Recent Attendance
      const attendance = store.getAttendanceHistory(member.memberId).slice(0, 5);
      const attList = document.getElementById('profile-modal-att-list');
      const attCount = document.getElementById('profile-modal-att-count');
      if (attCount) attCount.textContent = `${attendance.length} logged visits`;
      if (attList) {
        if (attendance.length === 0) {
          attList.innerHTML = `<div class="text-slate-500 text-[11px] py-2">No check-ins recorded yet.</div>`;
        } else {
          attList.innerHTML = attendance.map(a => `
            <div class="flex items-center justify-between p-1.5 rounded-lg bg-slate-900 border border-white/5">
              <span class="font-mono text-emerald-400 font-semibold">${escapeHtml(a.checkInTime)}</span>
              <span class="text-slate-400 text-[11px]">${escapeHtml(a.dateString)}</span>
              <span class="text-[10px] text-slate-500">${escapeHtml(a.method)}</span>
            </div>
          `).join('');
        }
      }

      // Recent Payments
      const payments = store.getPayments(member.memberId, null, { includeVoided: true }).slice(0, 5);
      const payList = document.getElementById('profile-modal-pay-list');
      const payCount = document.getElementById('profile-modal-pay-count');
      if (payCount) payCount.textContent = `${payments.length} receipts`;
      if (payList) {
        if (payments.length === 0) {
          payList.innerHTML = `<div class="text-slate-500 text-[11px] py-2">No payment transactions on record.</div>`;
        } else {
          payList.innerHTML = payments.map(p => `
            <div class="flex items-center justify-between p-1.5 rounded-lg bg-slate-900 border border-white/5">
              <span class="font-mono text-xs font-bold ${p.status === 'void' || p.status === 'refunded' ? 'text-rose-400 line-through' : 'text-white'}">₹${(p.amount / 100).toLocaleString('en-IN')}</span>
              <span class="text-slate-400 text-[11px]">${escapeHtml(p.method)}${p.status === 'void' ? ' (Void)' : p.status === 'refunded' ? ' (Refunded)' : p.status === 'partially_refunded' ? ` (-₹${Math.round((p.refundedAmount || 0) / 100)})` : ''}</span>
              <span class="text-[10px] text-emerald-400 font-mono">${escapeHtml(p.receiptNo)}</span>
            </div>
          `).join('');
        }
      }

      // Toggle Deactivate / Reactivate button state in modal footer
      const encodedMemberId = encodeURIComponent(member.memberId);
      const btnMsgLink = document.getElementById('btn-profile-message-link');
      if (btnMsgLink) btnMsgLink.href = `#/communications?tab=messages&member=${encodedMemberId}`;
      const btnBillingLink = document.getElementById('btn-profile-billing-link');
      if (btnBillingLink) btnBillingLink.href = `#/billing?member=${encodedMemberId}`;
      const btnCheckinLink = document.getElementById('btn-profile-checkin-link');
      if (btnCheckinLink) btnCheckinLink.href = `#/checkin?member=${encodedMemberId}`;
      const btnWaLink = document.getElementById('btn-profile-whatsapp-link');
      if (btnWaLink) {
        const wa = buildWhatsAppLink(member.phone, `Hi ${member.fullName}, message from ${store.getActiveGym().gymName}:`);
        btnWaLink.href = wa || '#';
        btnWaLink.classList.toggle('hidden', !wa);
      }
      const btnOpenEdit = document.getElementById('btn-open-edit-member');
      if (btnOpenEdit) btnOpenEdit.dataset.memberId = member.memberId;

      const btnToggleStatus = document.getElementById('btn-profile-toggle-status');
      if (btnToggleStatus) {
        btnToggleStatus.dataset.memberId = member.memberId;
        btnToggleStatus.dataset.status = member.status || 'active';
        if (member.status === 'inactive') {
          btnToggleStatus.textContent = 'Reactivate Member';
          btnToggleStatus.className = 'px-3 py-2 rounded-xl text-xs font-bold bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 transition-colors';
        } else {
          btnToggleStatus.textContent = 'Deactivate Member';
          btnToggleStatus.className = 'px-3 py-2 rounded-xl text-xs font-bold bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 transition-colors';
        }
      }

      const setupEmailEl = document.getElementById('portal-setup-email');
      const setupPwdEl = document.getElementById('portal-setup-password');
      const btnCreateLogin = document.getElementById('btn-create-member-portal-login');
      const btnResetLogin = document.getElementById('btn-send-member-reset-email');
      const btnCopyInfo = document.getElementById('btn-copy-member-login-info');
      if (setupEmailEl) setupEmailEl.value = member.email || '';
      if (setupPwdEl) setupPwdEl.value = '';
      if (btnCreateLogin) btnCreateLogin.dataset.memberId = member.memberId;
      if (btnResetLogin) btnResetLogin.dataset.memberId = member.memberId;
      if (btnCopyInfo) btnCopyInfo.dataset.memberId = member.memberId;

      profileModal?.classList.remove('hidden');
      if (focusSubs && upcomingWrap && !upcomingWrap.classList.contains('hidden')) {
        upcomingWrap.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
  };

  document.querySelectorAll('.btn-view-member-profile').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-id');
      const member = store.getMembers().find(m => m.memberId === id);
      openProfileForMember(member);
    });
  });

  // Auto-open Member Profile when deep-linked (?member=...&manageSubs=1)
  const memHashQuery = window.location.hash.split('?')[1];
  if (memHashQuery) {
    const params = new URLSearchParams(memHashQuery);
    const reqMemId = params.get('member');
    const manageSubs = params.get('manageSubs') === '1';
    if (reqMemId) {
      const matched = store.getMembers().find(m => m.memberId === reqMemId);
      if (matched) openProfileForMember(matched, { focusSubs: manageSubs });
    }
  }

  // Copy Club Member Portal Link & Credentials Share Modal
  document.getElementById('btn-copy-club-portal-link')?.addEventListener('click', async () => {
    const gym = store.getActiveGym();
    const baseHref = window.location.href.split('#')[0];
    const url = `${baseHref}#/login?tab=member&clubId=${encodeURIComponent(gym.gymId)}&clubName=${encodeURIComponent(gym.gymName || 'Gym')}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast(`${gym.gymName} Member Portal link copied! Share on WhatsApp / Reception.`, 'success', 4000);
    } catch (_) {
      showToast('Could not copy automatically.', 'info');
    }
  });

  const credModal = document.getElementById('modal-member-credentials');
  const openCredentialsModal = ({ member, email, password, mode }) => {
    const gym = store.getActiveGym();
    const baseHref = window.location.href.split('#')[0];
    const loginUrl = `${baseHref}#/login?tab=member&clubId=${encodeURIComponent(gym.gymId)}&clubName=${encodeURIComponent(gym.gymName || 'Gym')}`;
    const slip = [
      `${gym.gymName} — Member Portal Login`,
      `Member Name: ${member.fullName}`,
      `Member ID: ${member.memberId}`,
      `Portal Link: ${loginUrl}`,
      `Login Email: ${email}`,
      password
        ? `Temporary Password: ${password} (You will be prompted to set a private password on first login)`
        : mode === 'invited'
        ? `How to Sign In: Tap "Member Access → Continue with Google" using ${email}`
        : `Password: Set via password-reset link sent to your email`,
      member.phone ? `Registered Phone: ${member.phone}` : ''
    ].filter(Boolean).join('\n');

    // Never include plaintext passwords inside third-party URL query strings (wa.me)
    const waSlip = [
      `${gym.gymName} — Member Portal Login`,
      `Member Name: ${member.fullName}`,
      `Member ID: ${member.memberId}`,
      `Portal Link: ${loginUrl}`,
      `Login Email: ${email}`,
      password
        ? `Password: Ask front desk / your coach directly for your one-time temporary password (or tap Forgot Password on the login page), then set a private password.`
        : mode === 'invited'
        ? `How to Sign In: Tap "Member Access → Continue with Google" using ${email}`
        : `Password: Set via password-reset link sent to your email`
    ].filter(Boolean).join('\n');

    document.getElementById('cred-member-name').textContent = member.fullName;
    document.getElementById('cred-slip-text').textContent = slip;
    const waLink = document.getElementById('btn-wa-cred-slip');
    if (waLink) {
      const wa = buildWhatsAppLink(member.phone, waSlip);
      waLink.href = wa || '#';
      waLink.classList.toggle('hidden', !wa);
    }
    credModal?.classList.remove('hidden');
  };

  document.getElementById('btn-copy-cred-slip')?.addEventListener('click', async () => {
    const txt = document.getElementById('cred-slip-text')?.textContent || '';
    try {
      await navigator.clipboard.writeText(txt);
      showToast('Member login slip copied to clipboard!', 'success');
    } catch (_) {
      showToast('Copy the highlighted text manually.', 'info');
    }
  });

  const closeCredAndRefresh = () => {
    const slipEl = document.getElementById('cred-slip-text');
    if (slipEl) slipEl.textContent = '';
    const waLink = document.getElementById('btn-wa-cred-slip');
    if (waLink) waLink.href = '#';
    credModal?.classList.add('hidden');
    window.fitpulseRefreshView?.();
  };
  document.getElementById('btn-close-cred-modal')?.addEventListener('click', closeCredAndRefresh);
  document.getElementById('btn-done-cred-modal')?.addEventListener('click', closeCredAndRefresh);

  // Bulk Member Temporary Passwords Modal
  const bulkMemModal = document.getElementById('modal-bulk-member-temp');
  let _lastBulkMemCopy = '';
  const clearBulkMemSecrets = () => {
    _lastBulkMemCopy = '';
    const tbody = document.getElementById('bulk-mem-results-body');
    if (tbody) tbody.innerHTML = '';
    document.getElementById('bulk-mem-results-wrap')?.classList.add('hidden');
    document.getElementById('btn-copy-bulk-mem-temp')?.classList.add('hidden');
  };
  document.getElementById('btn-bulk-member-logins')?.addEventListener('click', () => {
    bulkMemModal?.classList.remove('hidden');
  });
  document.getElementById('btn-close-bulk-mem-modal')?.addEventListener('click', () => {
    bulkMemModal?.classList.add('hidden');
    clearBulkMemSecrets();
  });
  bulkMemModal?.addEventListener('click', (e) => {
    if (e.target === bulkMemModal) {
      bulkMemModal.classList.add('hidden');
      clearBulkMemSecrets();
    }
  });
  const cbRandomBulkMem = document.getElementById('cb-bulk-mem-random');
  const bulkMemCustomWrap = document.getElementById('bulk-mem-custom-pwd-wrap');
  const bulkMemPwdInput = document.getElementById('input-bulk-mem-pwd');
  cbRandomBulkMem?.addEventListener('change', () => {
    const useRandom = Boolean(cbRandomBulkMem.checked);
    bulkMemCustomWrap?.classList.toggle('hidden', useRandom);
    if (bulkMemPwdInput) {
      bulkMemPwdInput.required = !useRandom;
      if (useRandom) bulkMemPwdInput.value = '';
    }
  });
  document.getElementById('form-bulk-mem-temp')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const randomPerUser = cbRandomBulkMem ? Boolean(cbRandomBulkMem.checked) : true;
    const pwd = randomPerUser ? '' : (bulkMemPwdInput?.value?.trim() || '');
    if (!randomPerUser) {
      const pwdCheck = validatePasswordStrength(pwd);
      if (!pwdCheck.valid) {
        showToast(pwdCheck.error, 'warning');
        return;
      }
    }
    const btn = document.getElementById('btn-run-bulk-mem-temp');
    const copyBtn = document.getElementById('btn-copy-bulk-mem-temp');
    const wrap = document.getElementById('bulk-mem-results-wrap');
    const tbody = document.getElementById('bulk-mem-results-body');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Creating...';
    }
    try {
      const results = await auth.provisionBulkTempAccounts({
        gyms: [],
        members: store.getMembers(),
        memberPassword: pwd,
        randomPerUser,
        fetchAllMembers: false
      });
      if (tbody) {
        tbody.innerHTML = results.map(r => `
          <tr>
            <td class="py-2 px-3 text-white font-semibold">${escapeHtml(r.name)} <span class="text-slate-500 font-mono text-[10px]">(${escapeHtml(r.memberId)})</span></td>
            <td class="py-2 px-3 font-mono text-slate-200">${escapeHtml(r.email)}</td>
            <td class="py-2 px-3 font-mono text-amber-300 font-bold">
              ${r.tempPassword && !['Existing Login', 'Skipped'].includes(r.tempPassword)
                ? `<span class="bulk-pwd-masked">••••••••</span><span class="bulk-pwd-plain hidden">${escapeHtml(r.tempPassword)}</span> <button type="button" class="btn-toggle-bulk-pwd text-[10px] underline text-slate-400 ml-1">Show</button>`
                : escapeHtml(r.tempPassword || '—')}
            </td>
            <td class="py-2 px-3 font-semibold ${r.status === 'Created' || r.status === 'Demo Ready' ? 'text-emerald-400' : 'text-slate-400'}">${escapeHtml(r.status)}</td>
          </tr>
        `).join('');
        tbody.querySelectorAll('.btn-toggle-bulk-pwd').forEach(toggleBtn => {
          toggleBtn.addEventListener('click', () => {
            const cell = toggleBtn.closest('td');
            const masked = cell?.querySelector('.bulk-pwd-masked');
            const plain = cell?.querySelector('.bulk-pwd-plain');
            const isHidden = plain?.classList.contains('hidden');
            plain?.classList.toggle('hidden', !isHidden);
            masked?.classList.toggle('hidden', isHidden);
            toggleBtn.textContent = isHidden ? 'Hide' : 'Show';
          });
        });
      }
      _lastBulkMemCopy = results.map(r => `${r.name} (${r.memberId}) | Email: ${r.email} | Password: ${r.tempPassword} | ${r.status}`).join('\n');
      wrap?.classList.remove('hidden');
      copyBtn?.classList.remove('hidden');
      const created = results.filter(r => r.status === 'Created' || r.status === 'Demo Ready').length;
      showToast(`Processed ${results.length} members (${created} created)!`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Create Logins';
      }
    }
  });
  document.getElementById('btn-copy-bulk-mem-temp')?.addEventListener('click', async () => {
    if (!_lastBulkMemCopy) return;
    try {
      await navigator.clipboard.writeText(_lastBulkMemCopy);
      showToast('Member temporary logins copied!', 'success');
    } catch (_) {}
  });

  document.getElementById('btn-create-member-portal-login')?.addEventListener('click', async (e) => {
    const mId = e.currentTarget.dataset.memberId;
    const member = store.getMembers().find(m => m.memberId === mId);
    if (!member) return;
    const email = document.getElementById('portal-setup-email')?.value?.trim() || member.email || '';
    const password = document.getElementById('portal-setup-password')?.value || '';
    if (!email || !email.includes('@')) {
      showToast('Enter a valid email address for the member first.', 'warning');
      return;
    }
    if (password) {
      const pwdCheck = validatePasswordStrength(password);
      if (!pwdCheck.valid) {
        showToast(pwdCheck.error, 'warning');
        return;
      }
    }
    try {
      if (email !== member.email) {
        await store.updateMember(member.memberId, { email });
      }
      const res = await auth.provisionAccount({
        fullName: member.fullName,
        email,
        password,
        phone: member.phone,
        role: ROLES.MEMBER,
        gymId: member.gymId,
        memberId: member.memberId
      });
      closeProfile();
      openCredentialsModal({ member: { ...member, email }, email, password, mode: res.mode });
      showToast(res.mode === 'created' ? 'Member password login created!' : 'Google login invite created!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('btn-send-member-reset-email')?.addEventListener('click', async (e) => {
    const mId = e.currentTarget.dataset.memberId;
    const member = store.getMembers().find(m => m.memberId === mId);
    const email = document.getElementById('portal-setup-email')?.value?.trim() || member?.email || '';
    if (!email || !email.includes('@')) {
      showToast('Member needs a valid email address before sending a password setup/reset link.', 'warning');
      return;
    }
    try {
      await auth.sendPasswordReset(email);
      showToast(`Password setup/reset email sent to ${email}!`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('btn-copy-member-login-info')?.addEventListener('click', (e) => {
    const mId = e.currentTarget.dataset.memberId;
    const member = store.getMembers().find(m => m.memberId === mId);
    if (!member) return;
    const email = document.getElementById('portal-setup-email')?.value?.trim() || member.email || '(Ask front desk to add email)';
    closeProfile();
    openCredentialsModal({ member, email, password: '', mode: 'existing' });
  });

  // Enroll Photo Upload helper
  document.getElementById('new-member-photo-file')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file, { maxSize: 180, quality: 0.78 });
      const urlInput = document.getElementById('new-member-photo-url');
      if (urlInput) urlInput.value = dataUrl;
      showToast('Member photo compressed & attached!', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      e.target.value = '';
    }
  });

  // Edit Member Modal wiring
  const editModal = document.getElementById('modal-edit-member');
  const closeEditModal = () => editModal?.classList.add('hidden');
  document.getElementById('btn-close-edit-member')?.addEventListener('click', closeEditModal);
  document.getElementById('btn-cancel-edit-member')?.addEventListener('click', closeEditModal);
  editModal?.addEventListener('click', (e) => { if (e.target === editModal) closeEditModal(); });

  document.getElementById('btn-open-edit-member')?.addEventListener('click', (e) => {
    const mId = e.currentTarget.dataset.memberId;
    const member = store.getMembers().find(m => m.memberId === mId);
    if (!member) return;
    document.getElementById('edit-member-id').value = member.memberId;
    document.getElementById('edit-member-name').value = member.fullName || '';
    document.getElementById('edit-member-phone').value = member.phone || '';
    document.getElementById('edit-member-email').value = member.email || '';
    document.getElementById('edit-member-gender').value = member.gender || 'male';
    document.getElementById('edit-member-dob').value = member.dateOfBirth || '';
    document.getElementById('edit-member-blood').value = member.bloodGroup || '';
    document.getElementById('edit-member-id-type').value = member.idProofType || '';
    document.getElementById('edit-member-id-number').value = member.idProofMasked || '';
    document.getElementById('edit-member-street').value = member.address?.street || '';
    document.getElementById('edit-member-city').value = member.address?.city || '';
    document.getElementById('edit-member-state').value = member.address?.state || '';
    document.getElementById('edit-member-pincode').value = member.address?.pincode || '';
    document.getElementById('edit-member-photo-url').value = member.photoUrl || '';
    document.getElementById('edit-member-photo-preview').src = member.photoUrl || getAvatarFallbackDataUrl(member.fullName, store.getActiveGym()?.branding?.primaryColor);
    document.getElementById('edit-member-em-name').value = member.emergencyContact?.name || '';
    document.getElementById('edit-member-em-phone').value = member.emergencyContact?.phone || '';
    document.getElementById('edit-member-em-relation').value = member.emergencyContact?.relation || 'Contact';
    document.getElementById('edit-member-trainer').value = member.trainerName || '';
    document.getElementById('edit-member-goal').value = member.goal || '';
    document.getElementById('edit-member-locker').value = member.lockerNumber || '';
    document.getElementById('edit-member-pt-rem').value = Math.max(0, Number(member.ptSessionsRemaining || 0));
    document.getElementById('edit-member-pt-total').value = Math.max(0, Number(member.ptSessionsTotal || 0));
    document.getElementById('edit-member-workout').value = member.workoutPlan || '';
    document.getElementById('edit-member-diet').value = member.dietPlan || '';
    document.getElementById('edit-member-notes').value = member.notes || '';
    const isTrainerUser = auth.isTrainer();
    [
      'edit-member-name', 'edit-member-phone', 'edit-member-email',
      'edit-member-gender', 'edit-member-dob', 'edit-member-blood',
      'edit-member-id-type', 'edit-member-id-number',
      'edit-member-photo-url', 'edit-member-photo-file', 'btn-clear-edit-member-photo',
      'edit-member-pt-total'
    ].forEach((fieldId) => {
      const el = document.getElementById(fieldId);
      if (el) {
        el.disabled = isTrainerUser;
        el.classList.toggle('opacity-60', isTrainerUser);
      }
    });
    const editWarn = document.getElementById('edit-member-locker-warn');
    if (editWarn) {
      const conflicts = member.lockerNumber ? store.findLockerConflicts(member.lockerNumber, member.memberId) : [];
      editWarn.textContent = conflicts.length ? `Conflict: Locker "${member.lockerNumber}" also assigned to ${conflicts.map(c => c.fullName).join(', ')}` : '';
      editWarn.classList.toggle('hidden', conflicts.length === 0);
    }
    closeProfile();
    editModal?.classList.remove('hidden');
  });

  document.getElementById('btn-consume-pt-session')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const mId = btn.dataset.memberId;
    if (!mId) return;
    btn.disabled = true;
    try {
      const res = await store.consumePtSession(mId);
      const ptBalanceEl = document.getElementById('profile-modal-pt-balance');
      if (ptBalanceEl) ptBalanceEl.textContent = `PT: ${res.ptSessionsRemaining} / ${res.ptSessionsTotal} left`;
      btn.disabled = res.ptSessionsRemaining <= 0;
      showToast(`PT session logged! ${res.ptSessionsRemaining} of ${res.ptSessionsTotal} sessions remaining.`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
      btn.disabled = false;
    }
  });

  document.querySelectorAll('.btn-apply-workout-preset').forEach((btn) => {
    btn.addEventListener('click', () => {
      const preset = WORKOUT_ROUTINE_PRESETS[btn.getAttribute('data-preset')];
      const targetEl = document.getElementById('edit-member-workout');
      if (preset && targetEl) {
        targetEl.value = preset.text;
        showToast(`Applied ${preset.label} routine template!`, 'info');
      }
    });
  });

  document.querySelectorAll('.btn-apply-diet-preset').forEach((btn) => {
    btn.addEventListener('click', () => {
      const preset = DIET_GUIDANCE_PRESETS[btn.getAttribute('data-preset')];
      const targetEl = document.getElementById('edit-member-diet');
      if (preset && targetEl) {
        targetEl.value = preset.text;
        showToast(`Applied ${preset.label} diet template!`, 'info');
      }
    });
  });

  document.getElementById('edit-member-locker')?.addEventListener('input', (e) => {
    const warn = document.getElementById('edit-member-locker-warn');
    if (!warn) return;
    const val = e.target.value.trim();
    const excludeId = document.getElementById('edit-member-id')?.value || '';
    const conflicts = val ? store.findLockerConflicts(val, excludeId) : [];
    warn.textContent = conflicts.length ? `Conflict: Locker "${val}" currently assigned to ${conflicts.map(c => c.fullName).join(', ')}` : '';
    warn.classList.toggle('hidden', conflicts.length === 0);
  });

  document.getElementById('new-member-locker')?.addEventListener('input', (e) => {
    const warn = document.getElementById('new-member-locker-warn');
    if (!warn) return;
    const val = e.target.value.trim();
    const conflicts = val ? store.findLockerConflicts(val) : [];
    warn.textContent = conflicts.length ? `In use by ${conflicts.map(c => c.fullName).join(', ')}` : '';
    warn.classList.toggle('hidden', conflicts.length === 0);
  });

  document.getElementById('btn-export-members-dir-csv')?.addEventListener('click', () => {
    store.exportMembersCSV();
    showToast('Members Directory exported to CSV!', 'success');
  });

  document.getElementById('btn-freeze-membership')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const mId = btn.dataset.memberId;
    if (!mId) return;
    const days = parseInt(document.getElementById('input-freeze-days')?.value || '14', 10) || 14;
    const reason = document.getElementById('input-freeze-reason')?.value?.trim() || 'Requested pause';
    btn.disabled = true;
    try {
      await store.freezeSubscription(mId, { days, reason });
      showToast(`Membership frozen for ${days} days! Expiry extended fairly.`, 'info');
      closeProfile();
      window.fitpulseRefreshView?.();
    } catch (err) {
      showToast(err.message, 'error');
      btn.disabled = false;
    }
  });

  document.getElementById('btn-resume-membership')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const mId = btn.dataset.memberId;
    if (!mId) return;
    btn.disabled = true;
    try {
      await store.resumeSubscription(mId);
      showToast('Membership resumed & active!', 'success');
      closeProfile();
      window.fitpulseRefreshView?.();
    } catch (err) {
      showToast(err.message, 'error');
      btn.disabled = false;
    }
  });

  // Cancel / Refund Subscription Modal Wiring (Upcoming or Current)
  const cancelSubModal = document.getElementById('modal-member-sub-cancel');
  const closeCancelSubModal = () => cancelSubModal?.classList.add('hidden');
  document.getElementById('btn-close-sub-cancel')?.addEventListener('click', closeCancelSubModal);
  document.getElementById('btn-cancel-sub-cancel')?.addEventListener('click', closeCancelSubModal);
  cancelSubModal?.addEventListener('click', (e) => { if (e.target === cancelSubModal) closeCancelSubModal(); });

  const openCancelSubModal = (memberId, subId, isUpcoming) => {
    const m = store.getMembers().find(x => x.memberId === memberId);
    if (!m) return;
    const sub = isUpcoming
      ? (m.upcomingSubscriptions || []).find(u => u.subscriptionId === subId)
      : m.currentSubscription;
    if (!sub) return;

    const linkedPay = store.getPayments(m.memberId, null, { includeVoided: true })
      .find(p => p.subscriptionId === sub.subscriptionId && p.status !== 'void' && p.status !== 'refunded');
    const netPaidRupees = linkedPay ? Math.round(store.getNetCollectedAmount(linkedPay) / 100) : 0;

    document.getElementById('cancel-sub-member-id').value = m.memberId;
    document.getElementById('cancel-sub-id').value = sub.subscriptionId;
    document.getElementById('cancel-sub-is-upcoming').value = isUpcoming ? '1' : '0';
    document.getElementById('cancel-sub-title').textContent = `${m.fullName} — ${sub.planName} (${isUpcoming ? 'Scheduled Plan' : 'Current Active Plan'})`;
    document.getElementById('cancel-sub-dates').textContent = `Validity Window: ${sub.startDate} → ${sub.endDate} • Plan Value: ₹${Math.round((sub.fee || 0) / 100).toLocaleString('en-IN')}`;
    document.getElementById('cancel-sub-linked-pay').textContent = linkedPay
      ? `Linked Receipt ${linkedPay.receiptNo}: Collected ₹${netPaidRupees.toLocaleString('en-IN')} (${linkedPay.method})`
      : 'No monetary receipt collected for this plan (unpaid dues will be reversed).';

    const refAmtEl = document.getElementById('cancel-sub-refund-amt');
    if (refAmtEl) {
      refAmtEl.value = String(netPaidRupees);
      refAmtEl.max = String(netPaidRupees);
    }
    const modeEl = document.getElementById('cancel-sub-refund-mode');
    if (modeEl && linkedPay) {
      modeEl.value = ['UPI', 'Cash', 'Card', 'Bank Transfer'].includes(linkedPay.method) ? linkedPay.method : 'UPI';
    }

    const todayStr = store._getLocalTodayYMD();
    const priorValid = !isUpcoming
      ? (m.subscriptionHistory || []).find(h => h && h.status !== 'cancelled' && h.endDate && h.endDate >= todayStr)
      : null;
    const restoreWrap = document.getElementById('cancel-sub-restore-wrap');
    const restoreLbl = document.getElementById('cancel-sub-restore-label');
    if (restoreWrap && restoreLbl) {
      restoreWrap.classList.toggle('hidden', !priorValid);
      if (priorValid) {
        restoreLbl.textContent = `Restore prior plan (${priorValid.planName} valid till ${priorValid.endDate})`;
      }
    }
    cancelSubModal?.classList.remove('hidden');
  };

  document.getElementById('btn-profile-cancel-current')?.addEventListener('click', (e) => {
    const mId = e.currentTarget.dataset.memberId;
    const sId = e.currentTarget.dataset.subId;
    if (mId && sId) openCancelSubModal(mId, sId, false);
  });

  document.getElementById('profile-upcoming-subs-wrap')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.btn-profile-cancel-sub');
    if (!btn) return;
    openCancelSubModal(btn.dataset.memberId, btn.dataset.subId, true);
  });

  document.getElementById('form-member-sub-cancel')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const memberId = document.getElementById('cancel-sub-member-id')?.value;
    const subscriptionId = document.getElementById('cancel-sub-id')?.value;
    const isUpcoming = document.getElementById('cancel-sub-is-upcoming')?.value === '1';
    const refundRupees = Math.max(0, parseFloat(document.getElementById('cancel-sub-refund-amt')?.value || '0') || 0);
    const refundMethod = document.getElementById('cancel-sub-refund-mode')?.value || 'UPI';
    const refundReference = document.getElementById('cancel-sub-refund-ref')?.value?.trim() || '';
    const reason = document.getElementById('cancel-sub-reason')?.value?.trim() || 'Cancelled by Gym Owner';
    const restorePrevious = Boolean(document.getElementById('cb-cancel-sub-restore')?.checked);
    const submitBtn = document.getElementById('btn-submit-sub-cancel');
    if (!memberId || !subscriptionId) return;

    if (submitBtn) submitBtn.disabled = true;
    try {
      await store.cancelOrRefundSubscription({
        memberId,
        subscriptionId,
        isUpcoming,
        restorePrevious,
        refundAmountPaise: Math.round(refundRupees * 100),
        refundMethod,
        refundReference,
        reason
      });
      closeCancelSubModal();
      closeProfile();
      showToast(`Plan cancelled${refundRupees > 0 ? ` & ₹${refundRupees.toLocaleString('en-IN')} refunded` : ''} — confirmation sent to member chat!`, 'success', 4500);
      window.fitpulseRefreshView?.();
    } catch (err) {
      showToast(err.message || 'Could not cancel plan.', 'error');
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  document.getElementById('form-staff-add-assessment')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = e.currentTarget?.querySelector('button[type="submit"]');
    const mId = document.getElementById('asm-member-id')?.value;
    if (!mId) return;
    const origText = submitBtn?.textContent;
    if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Saving...'; }
    try {
      const rec = await store.addAssessment({
        memberId: mId,
        weightKg: document.getElementById('asm-weight').value,
        heightCm: document.getElementById('asm-height').value,
        bodyFatPct: document.getElementById('asm-fat').value,
        notes: document.getElementById('asm-notes').value.trim()
      });
      showToast(`Body check-in saved (BMI ${rec.bmi})!`, 'success');
      closeProfile();
      window.fitpulseRefreshView?.();
    } catch (err) {
      showToast(err.message, 'error');
      if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = origText; }
    }
  });

  document.getElementById('edit-member-photo-file')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file, { maxSize: 180, quality: 0.78 });
      document.getElementById('edit-member-photo-url').value = dataUrl;
      document.getElementById('edit-member-photo-preview').src = dataUrl;
      showToast('Updated photo ready to save!', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      e.target.value = '';
    }
  });

  document.getElementById('edit-member-photo-url')?.addEventListener('input', (e) => {
    const v = e.target.value.trim();
    const n = document.getElementById('edit-member-name')?.value || 'FP';
    document.getElementById('edit-member-photo-preview').src = v || getAvatarFallbackDataUrl(n, store.getActiveGym()?.branding?.primaryColor);
  });

  document.getElementById('btn-clear-edit-member-photo')?.addEventListener('click', () => {
    const n = document.getElementById('edit-member-name')?.value || 'FP';
    document.getElementById('edit-member-photo-url').value = '';
    document.getElementById('edit-member-photo-preview').src = getAvatarFallbackDataUrl(n, store.getActiveGym()?.branding?.primaryColor);
  });

  document.getElementById('form-edit-member')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = e.currentTarget?.querySelector('button[type="submit"]');
    const memberId = document.getElementById('edit-member-id')?.value;
    const fullName = document.getElementById('edit-member-name')?.value?.trim();
    const phone = document.getElementById('edit-member-phone')?.value?.trim();
    const email = document.getElementById('edit-member-email')?.value?.trim() || '';
    const gender = document.getElementById('edit-member-gender')?.value || 'male';
    const dateOfBirth = document.getElementById('edit-member-dob')?.value?.trim() || '';
    const bloodGroup = document.getElementById('edit-member-blood')?.value || '';
    const idProofType = document.getElementById('edit-member-id-type')?.value || '';
    const idProofNumber = document.getElementById('edit-member-id-number')?.value?.trim() || '';
    const street = document.getElementById('edit-member-street')?.value?.trim() || '';
    const city = document.getElementById('edit-member-city')?.value?.trim() || '';
    const state = document.getElementById('edit-member-state')?.value?.trim() || '';
    const pincode = document.getElementById('edit-member-pincode')?.value?.trim() || '';
    const photoUrl = document.getElementById('edit-member-photo-url')?.value?.trim() || '';
    const emName = document.getElementById('edit-member-em-name')?.value?.trim() || '';
    const emPhone = document.getElementById('edit-member-em-phone')?.value?.trim() || '';
    const emRelation = document.getElementById('edit-member-em-relation')?.value?.trim() || 'Contact';
    const trainerName = document.getElementById('edit-member-trainer')?.value?.trim() || '';
    const goal = document.getElementById('edit-member-goal')?.value?.trim() || '';
    const lockerNumber = document.getElementById('edit-member-locker')?.value?.trim() || '';
    const ptTotalRaw = Math.max(0, Math.min(500, parseInt(document.getElementById('edit-member-pt-total')?.value || '0', 10) || 0));
    const ptRemRaw = Math.max(0, Math.min(500, parseInt(document.getElementById('edit-member-pt-rem')?.value || '0', 10) || 0));
    const ptSessionsTotal = Math.max(ptTotalRaw, ptRemRaw);
    const ptSessionsRemaining = ptRemRaw;
    const workoutPlan = document.getElementById('edit-member-workout')?.value?.trim() || '';
    const dietPlan = document.getElementById('edit-member-diet')?.value?.trim() || '';
    const notes = document.getElementById('edit-member-notes')?.value?.trim() || '';

    const isTrainerUser = auth.isTrainer();
    let dobCheck = { valid: true, dob: '' };
    let kycCheck = { valid: true, idProofType: '', idProofMasked: '' };
    if (!isTrainerUser) {
      if (!isValidImageReference(photoUrl)) {
        showToast('Member photo must be an uploaded JPG/PNG/WebP image or https:// URL.', 'warning');
        return;
      }
      dobCheck = validateMemberDob(dateOfBirth);
      if (!dobCheck.valid) {
        showToast(dobCheck.error, 'warning');
        return;
      }
      kycCheck = normalizeAndMaskGovtId(idProofType, idProofNumber);
      if (!kycCheck.valid) {
        showToast(kycCheck.error, 'warning');
        return;
      }
    }

    const origText = submitBtn?.textContent;
    if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Saving...'; }

    const patchPayload = isTrainerUser
      ? {
          lockerNumber,
          ptSessionsRemaining,
          trainerName,
          goal,
          workoutPlan,
          dietPlan,
          notes,
          address: { street, city, state, pincode },
          emergencyContact: { name: emName, phone: emPhone, relation: emRelation || 'Contact' }
        }
      : {
          fullName,
          phone,
          email,
          gender,
          dateOfBirth: dobCheck.dob,
          bloodGroup,
          idProofType: kycCheck.idProofType,
          idProofMasked: kycCheck.idProofMasked,
          address: { street, city, state, pincode },
          photoUrl,
          lockerNumber,
          ptSessionsTotal,
          ptSessionsRemaining,
          trainerName,
          goal,
          workoutPlan,
          dietPlan,
          notes,
          emergencyContact: { name: emName, phone: emPhone, relation: emRelation || 'Contact' }
        };

    try {
      await store.updateMember(memberId, patchPayload);
      showToast(`Member profile updated for ${fullName}!`, 'success');
      closeEditModal();
      window.fitpulseRefreshView?.();
    } catch (err) {
      showToast(err.message || 'Could not update member profile.', 'error');
      if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = origText; }
    }
  });

  document.getElementById('btn-profile-toggle-status')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const mId = btn.dataset.memberId;
    const curStatus = btn.dataset.status;
    if (!mId) return;
    try {
      if (curStatus === 'inactive') {
        await store.reactivateMember(mId);
        showToast(`Member ${mId} reactivated.`, 'success');
      } else {
        const ok = await window.showConfirmModal?.({
          title: 'Deactivate Member',
          message: `Deactivate ${mId}? Their gate check-in will be blocked until reactivated.`,
          confirmLabel: 'Deactivate',
          dangerous: true
        });
        if (!ok) return;
        await store.deactivateMember(mId, 'Deactivated by Gym Owner');
        showToast(`Member ${mId} deactivated.`, 'warning');
      }
      closeProfile();
      window.fitpulseRefreshView?.();
    } catch (err) {
      showToast(err.message || 'Could not change member status.', 'error');
    }
  });

  // Sync Initial Fee Paid & Discount/Promo summary on New Member Enrollment modal
  const newMemberPlanEl = document.getElementById('new-member-plan');
  const newMemberPromoInput = document.getElementById('new-member-promo');
  const newMemberDiscInput = document.getElementById('new-member-discount');
  const newMemberPaidEl = document.getElementById('new-member-paid');
  const newMemberNetBadge = document.getElementById('new-member-net-badge');
  const newMemberPromoStatus = document.getElementById('new-member-promo-status');

  const syncEnrollFeePreview = (updatePaidInput = true) => {
    const opt = newMemberPlanEl?.selectedOptions?.[0];
    const planId = newMemberPlanEl?.value || '';
    const planPricePaise = opt ? (parseInt(opt.getAttribute('data-price'), 10) || 0) : 0;
    let promoDiscPaise = 0;

    if (_enrollAppliedPromo) {
      const check = store.evaluatePromoCode({ code: _enrollAppliedPromo, planId, amountPaise: planPricePaise });
      if (check.valid) {
        promoDiscPaise = check.discountPaise;
        if (newMemberPromoStatus) {
          newMemberPromoStatus.className = 'text-[10px] text-emerald-400 font-semibold';
          newMemberPromoStatus.textContent = `✓ ${check.promo.code} applied (-₹${Math.round(promoDiscPaise / 100).toLocaleString('en-IN')})`;
        }
      } else {
        if (newMemberPromoStatus) {
          newMemberPromoStatus.className = 'text-[10px] text-rose-400 font-semibold';
          newMemberPromoStatus.textContent = check.reason;
        }
      }
    }

    const manualDiscRupees = Math.max(0, parseFloat(newMemberDiscInput?.value || '0') || 0);
    const maxPct = store.getMaxManualDiscountPercent();
    const maxManualRupees = maxPct >= 100 ? Math.round(planPricePaise / 100) : Math.floor((planPricePaise * maxPct) / 10000);
    const manualDiscPaise = Math.round(manualDiscRupees * 100);
    const effectiveManualPaise = Math.min(planPricePaise, manualDiscPaise);
    const totalDiscPaise = Math.min(planPricePaise, promoDiscPaise + effectiveManualPaise);
    const netPaise = Math.max(0, planPricePaise - totalDiscPaise);

    if (!_enrollAppliedPromo && newMemberPromoStatus) {
      if (maxPct < 100 && manualDiscRupees > maxManualRupees) {
        newMemberPromoStatus.className = 'text-[10px] text-rose-400 font-semibold';
        newMemberPromoStatus.textContent = `Manual cap is ${maxPct}% (₹${maxManualRupees.toLocaleString('en-IN')}). Use a promo code for higher offers.`;
      } else {
        newMemberPromoStatus.className = 'text-[10px] text-slate-400';
        newMemberPromoStatus.textContent = maxPct < 100 ? `Desk manual discount cap: ${maxPct}% (₹${maxManualRupees.toLocaleString('en-IN')})` : 'Enter a promo code or spot discount (₹)';
      }
    }

    if (newMemberNetBadge) {
      newMemberNetBadge.textContent = `Net Payable: ₹${Math.round(netPaise / 100).toLocaleString('en-IN')}${totalDiscPaise > 0 ? ` (Saved ₹${Math.round(totalDiscPaise / 100).toLocaleString('en-IN')})` : ''}`;
    }
    if (updatePaidInput && newMemberPaidEl) {
      newMemberPaidEl.value = Math.round(netPaise / 100);
    }
  };

  _syncEnrollFn = syncEnrollFeePreview;
  newMemberPlanEl?.addEventListener('change', () => syncEnrollFeePreview(true));
  newMemberDiscInput?.addEventListener('input', () => syncEnrollFeePreview(true));
  document.getElementById('btn-apply-member-promo')?.addEventListener('click', () => {
    const code = (newMemberPromoInput?.value || '').trim().toUpperCase();
    if (!code) {
      _enrollAppliedPromo = '';
      syncEnrollFeePreview(true);
      return;
    }
    const opt = newMemberPlanEl?.selectedOptions?.[0];
    const planPricePaise = opt ? (parseInt(opt.getAttribute('data-price'), 10) || 0) : 0;
    const check = store.evaluatePromoCode({ code, planId: newMemberPlanEl?.value || '', amountPaise: planPricePaise });
    if (!check.valid) {
      _enrollAppliedPromo = '';
      if (newMemberPromoStatus) {
        newMemberPromoStatus.className = 'text-[10px] text-rose-400 font-semibold';
        newMemberPromoStatus.textContent = check.reason;
      }
      syncEnrollFeePreview(false);
      return;
    }
    _enrollAppliedPromo = check.promo.code;
    if (newMemberPromoInput) newMemberPromoInput.value = check.promo.code;
    syncEnrollFeePreview(true);
    showToast(`Promo ${check.promo.code} applied (-₹${Math.round(check.discountPaise / 100).toLocaleString('en-IN')})!`, 'success');
  });
  newMemberPromoInput?.addEventListener('input', () => {
    if (!newMemberPromoInput.value.trim() && _enrollAppliedPromo) {
      _enrollAppliedPromo = '';
      syncEnrollFeePreview(true);
    }
  });

  // ─── Live Search ───────────────────────────────────────────────
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      const query = e.target.value.toLowerCase().trim();
      const rows = document.querySelectorAll('.member-row');
      let visibleCount = 0;

      rows.forEach(row => {
        const name = row.getAttribute('data-name') || '';
        const phone = row.getAttribute('data-phone') || '';
        const id = row.getAttribute('data-id') || '';

        const matches = !query || name.includes(query) || phone.includes(query) || id.includes(query);
        row.style.display = matches ? '' : 'none';
        if (matches) visibleCount++;
      });

      if (emptyState) {
        emptyState.classList.toggle('hidden', visibleCount > 0);
      }
    });
  }

  // ─── Filter Buttons (All / Active / Expiring / Expired) ────────
  document.querySelectorAll('.btn-member-filter').forEach(btn => {
    btn.addEventListener('click', () => {
      const filter = btn.getAttribute('data-filter');

      // Update active button styles
      document.querySelectorAll('.btn-member-filter').forEach(b => {
        b.className = 'btn-member-filter px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 text-slate-400 hover:text-white transition-colors';
      });
      btn.className = 'btn-member-filter px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30';

      // Filter rows
      const rows = document.querySelectorAll('.member-row');
      let visibleCount = 0;

      rows.forEach(row => {
        const status = row.getAttribute('data-status') || '';
        let show = false;

        if (filter === 'all') {
          show = true;
        } else if (filter === 'expired') {
          show = (status === 'expired' || status === 'no_plan');
        } else {
          show = (status === filter);
        }

        row.style.display = show ? '' : 'none';
        if (show) visibleCount++;
      });

      if (emptyState) {
        emptyState.classList.toggle('hidden', visibleCount > 0);
      }

      // Clear search input when switching filters
      if (searchInput) searchInput.value = '';
    });
  });

  // ─── Form Submit ───────────────────────────────────────────────
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fullName = document.getElementById('new-member-name')?.value?.trim();
      const phone = document.getElementById('new-member-phone')?.value?.trim();
      const gender = document.getElementById('new-member-gender')?.value;
      const dateOfBirth = document.getElementById('new-member-dob')?.value?.trim() || '';
      const bloodGroup = document.getElementById('new-member-blood')?.value || '';
      const idProofType = document.getElementById('new-member-id-type')?.value || '';
      const idProofNumber = document.getElementById('new-member-id-number')?.value?.trim() || '';
      const street = document.getElementById('new-member-street')?.value?.trim() || '';
      const city = document.getElementById('new-member-city')?.value?.trim() || '';
      const state = document.getElementById('new-member-state')?.value?.trim() || '';
      const pincode = document.getElementById('new-member-pincode')?.value?.trim() || '';
      const goal = document.getElementById('new-member-goal')?.value?.trim() || '';
      const trainerName = document.getElementById('new-member-trainer')?.value?.trim() || '';
      const notes = document.getElementById('new-member-notes')?.value?.trim() || '';
      const lockerNumber = document.getElementById('new-member-locker')?.value?.trim() || '';
      const ptTotal = Math.max(0, Math.min(500, parseInt(document.getElementById('new-member-pt-total')?.value || '0', 10) || 0));
      const photoUrl = document.getElementById('new-member-photo-url')?.value?.trim() || '';
      const email = document.getElementById('new-member-email')?.value?.trim() || '';
      if (!isValidImageReference(photoUrl)) {
        showToast('Member photo must be an uploaded JPG/PNG/WebP image or https:// URL.', 'warning');
        return;
      }
      const dobCheck = validateMemberDob(dateOfBirth);
      if (!dobCheck.valid) {
        showToast(dobCheck.error, 'warning');
        return;
      }
      const kycCheck = normalizeAndMaskGovtId(idProofType, idProofNumber);
      if (!kycCheck.valid) {
        showToast(kycCheck.error, 'warning');
        return;
      }
      const portalPassword = document.getElementById('new-member-password')?.value || '';
      const planSelect = document.getElementById('new-member-plan');
      const paidAmountRupees = parseFloat(document.getElementById('new-member-paid')?.value) || 0;
      const emName = document.getElementById('new-member-em-name')?.value?.trim() || '';
      const emPhone = document.getElementById('new-member-em-phone')?.value?.trim() || '';
      const emRelation = document.getElementById('new-member-em-relation')?.value || 'Contact';

      if (portalPassword) {
        const pwdCheck = validatePasswordStrength(portalPassword);
        if (!pwdCheck.valid) {
          showToast(`Portal password: ${pwdCheck.error}`, 'warning');
          return;
        }
      }

      const planOpt = planSelect?.selectedOptions[0];
      const planId = planSelect?.value || null;
      const planName = planOpt ? planOpt.text.split('—')[0].trim() : 'Monthly Standard';
      const planVal = planOpt ? parseInt(planOpt.getAttribute('data-months'), 10) : 1;
      const planUnit = planOpt?.getAttribute('data-unit') || 'months';
      const planPricePaise = planOpt ? parseInt(planOpt.getAttribute('data-price'), 10) : 250000;
      const promoCodeInput = (_enrollAppliedPromo || newMemberPromoInput?.value?.trim() || '').toUpperCase();
      const manualDiscRupees = Math.max(0, parseFloat(newMemberDiscInput?.value || '0') || 0);
      const manualDiscountPaise = Math.round(manualDiscRupees * 100);
      const paymentMethod = document.getElementById('new-member-pay-mode')?.value || 'UPI';
      const paymentRef = document.getElementById('new-member-pay-ref')?.value?.trim() || 'ENROLLMENT';

      const gym = store.getActiveGym();
      if (isAtMemberLimit(gym, store.getMembers().length)) {
        showToast('Member limit reached for your plan. Cannot enroll additional members.', 'error');
        return;
      }

      const startStr = new Date().toISOString().split('T')[0];
      const endDateStr = store.calculateEndDateByUnit(startStr, planVal, planUnit);
      const daysRemaining = Math.max(0, Math.ceil((new Date(endDateStr) - new Date(startStr)) / (1000 * 60 * 60 * 24)));
      const paidPaise = Math.max(0, Math.round(paidAmountRupees * 100));

      const submitBtn = form?.querySelector('button[type="submit"]');
      const origText = submitBtn?.textContent;
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Enrolling...'; }

      let newMember;
      try {
        newMember = await store.addMember({
          fullName,
          phone,
          email,
          gender,
          dateOfBirth: dobCheck.dob,
          bloodGroup,
          idProofType: kycCheck.idProofType,
          idProofMasked: kycCheck.idProofMasked,
          address: { street, city, state, pincode },
          goal,
          trainerName,
          notes,
          lockerNumber,
          ptSessionsTotal: ptTotal,
          ptSessionsRemaining: ptTotal,
          photoUrl,
          currentSubscription: {
            subscriptionId: 'sub_' + Date.now(),
            planId,
            planName,
            startDate: startStr,
            endDate: endDateStr,
            fee: planPricePaise,
            status: 'active',
            daysRemaining
          },
          listFeePaise: planPricePaise,
          totalFeePaise: planPricePaise,
          promoCode: promoCodeInput,
          manualDiscountPaise,
          initialPaidPaise: paidPaise,
          initialPaymentMethod: paymentMethod,
          initialPaymentRef: paymentRef,
          emergencyContact: {
            name: emName,
            phone: emPhone,
            relation: emRelation
          }
        });
      } catch (err) {
        showToast(err.message || 'Could not enroll member.', 'error');
        if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = origText; }
        return;
      }

      let portalNote = '';
      let provisionedMode = null;
      if (isLiveFirebaseConfigured() && email) {
        try {
          const res = await auth.provisionAccount({
            fullName,
            email,
            password: portalPassword,
            phone,
            role: ROLES.MEMBER,
            gymId: newMember.gymId,
            memberId: newMember.memberId
          });
          provisionedMode = res.mode;
          portalNote = res.mode === 'created'
            ? ' Portal login created!'
            : ' Google invite created!';
        } catch (err) {
          showToast(`Member saved, but portal login setup failed: ${err.message}`, 'warning');
        }
      }

      showToast(`Member Registered! ${newMember.fullName} (${newMember.memberId}) enrolled in ${planName}.${portalNote}`, 'success');
      closeModal();
      if (provisionedMode) {
        openCredentialsModal({ member: newMember, email, password: portalPassword, mode: provisionedMode });
      } else {
        window.fitpulseRefreshView?.();
      }
    });
  }
}
