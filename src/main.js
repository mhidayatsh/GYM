import { isLiveFirebaseConfigured } from './config/firebase.js';
import { store } from './services/store.js';
import { auth, ROLES } from './services/auth.js';
import { hasFeature, getUpgradePrompt, getTierLabel, getTierBadge, SUBSCRIPTION_TIERS } from './config/features.js';
import { renderDashboard, initDashboardEvents } from './views/dashboardView.js';
import { renderCheckIn, initCheckInEvents, syncCheckInLive } from './views/checkInView.js';
import { renderMembers, initMembersEvents } from './views/membersView.js';
import { renderBilling, initBillingEvents } from './views/billingView.js';
import { renderPlans, initPlansEvents } from './views/plansView.js';
import { renderExpenses, initExpensesEvents } from './views/expensesView.js';
import { renderReports, initReportsEvents } from './views/reportsView.js';
import { renderWhiteLabel, initWhiteLabelEvents } from './views/whiteLabelView.js';
import { renderMemberPortal, initMemberPortalEvents, syncMemberPortalLive } from './views/memberPortalView.js';
import { renderSuperAdmin, initSuperAdminEvents } from './views/superAdminView.js';
import { renderLogin, initLoginEvents } from './views/loginView.js';
import { renderCommunications, initCommunicationsEvents, syncCommunicationsLive } from './views/communicationsView.js';
import { renderSettings, initSettingsEvents } from './views/settingsView.js';
import { renderLeads, initLeadsEvents } from './views/leadsView.js';
import { escapeHtml, sanitizeHexColor, getContrastTextColor, validatePasswordStrength } from './utils/media.js';
import { initTheme, toggleTheme, applyTheme } from './utils/theme.js';

// ─── Reusable Confirmation Modal Helper ─────────────────────────────────
window.showConfirmModal = function({ title = 'Confirm Action', message = 'Are you sure?', confirmLabel = 'Confirm', dangerous = true } = {}) {
  return new Promise((resolve) => {
    const modal = document.getElementById('modal-confirm-dialog');
    const titleEl = document.getElementById('confirm-dialog-title');
    const msgEl = document.getElementById('confirm-dialog-message');
    const okBtn = document.getElementById('btn-confirm-dialog-ok');
    const cancelBtn = document.getElementById('btn-confirm-dialog-cancel');
    const iconWrap = document.getElementById('confirm-dialog-icon-wrap');
    const iconEl = document.getElementById('confirm-dialog-icon');

    if (!modal || !okBtn || !cancelBtn) {
      resolve(window.confirm(message));
      return;
    }

    if (titleEl) titleEl.textContent = title;
    if (msgEl) msgEl.textContent = message;
    okBtn.textContent = confirmLabel;
    okBtn.className = dangerous
      ? 'px-4 py-2 rounded-xl text-xs font-extrabold bg-rose-500 hover:bg-rose-400 text-white'
      : 'px-4 py-2 rounded-xl text-xs font-extrabold bg-emerald-500 hover:bg-emerald-400 text-slate-950';
    if (iconWrap) {
      iconWrap.className = dangerous
        ? 'w-10 h-10 rounded-xl bg-rose-500/15 text-rose-400 flex items-center justify-center shrink-0'
        : 'w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0';
    }
    if (iconEl) iconEl.textContent = dangerous ? 'warning' : 'help';

    const cleanup = (result) => {
      modal.classList.add('hidden');
      okBtn.removeEventListener('click', onOk);
      cancelBtn.removeEventListener('click', onCancel);
      modal.removeEventListener('click', onBackdrop);
      resolve(result);
    };

    const onOk = () => cleanup(true);
    const onCancel = () => cleanup(false);
    const onBackdrop = (e) => { if (e.target === modal) cleanup(false); };

    okBtn.addEventListener('click', onOk);
    cancelBtn.addEventListener('click', onCancel);
    modal.addEventListener('click', onBackdrop);
    modal.classList.remove('hidden');
  });
};

function hexToRgbTuple(hex) {
  const clean = String(hex || '').replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return Number.isNaN(r) ? '16, 185, 129' : `${r}, ${g}, ${b}`;
  }
  if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return Number.isNaN(r) ? '16, 185, 129' : `${r}, ${g}, ${b}`;
  }
  return '16, 185, 129';
}

// ─── Toast Notification System ─────────────────────────────────────────
window.showToast = function(message, type = 'success', duration = 3500) {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toastKey = `${type}::${String(message || '')}`;
  const existing = Array.from(container.querySelectorAll('.toast')).find(
    (el) => el.dataset.toastKey === toastKey && el.dataset.closing !== '1'
  );
  if (existing) return;

  // Keep toast stack clean (max 3 visible notifications at once)
  const activeToasts = Array.from(container.querySelectorAll('.toast')).filter(
    (el) => el.dataset.closing !== '1'
  );
  while (activeToasts.length >= 3) {
    const oldest = activeToasts.shift();
    oldest?.remove();
  }

  const icons = { success: 'check_circle', error: 'error', warning: 'warning', info: 'info' };
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.dataset.toastKey = toastKey;
  toast.innerHTML = `
    <span class="material-symbols-outlined" style="font-size:20px;">${icons[type] || 'info'}</span>
    <span>${escapeHtml(message)}</span>
  `;
  container.appendChild(toast);
  setTimeout(() => {
    toast.dataset.closing = '1';
    toast.style.animation = 'toastOut 0.3s ease-in forwards';
    toast.addEventListener('animationend', () => toast.remove(), { once: true });
  }, duration);
};

// ─── Route Registry with Feature-Gate Config ───────────────────────────
// requiredRole: minimum role to access (super_admin > gym_owner > receptionist > member)
// requiredFeature: feature key from FEATURE_MATRIX; null = always accessible
// receptionistAllowed: explicitly mark if receptionist can access
const routes = {
  'dashboard':     { render: renderDashboard,    init: initDashboardEvents,    requiredRole: 'trainer',        requiredFeature: null             },
  'checkin':       { render: renderCheckIn,       init: initCheckInEvents,       requiredRole: 'trainer',        requiredFeature: 'checkIn'        },
  'members':       { render: renderMembers,       init: initMembersEvents,       requiredRole: 'trainer',        requiredFeature: 'memberDirectory' },
  'billing':       { render: renderBilling,       init: initBillingEvents,       requiredRole: 'receptionist',   requiredFeature: 'billing'        },
  'leads':         { render: renderLeads,         init: initLeadsEvents,         requiredRole: 'trainer',        requiredFeature: null             },
  'communications':{ render: renderCommunications,init: initCommunicationsEvents,requiredRole: 'trainer',        requiredFeature: null             },
  'plans':         { render: renderPlans,         init: initPlansEvents,         requiredRole: 'gym_owner',      requiredFeature: 'memberPlans'    },
  'expenses':      { render: renderExpenses,      init: initExpensesEvents,      requiredRole: 'gym_owner',      requiredFeature: 'expenses'       },
  'reports':       { render: renderReports,       init: initReportsEvents,       requiredRole: 'gym_owner',      requiredFeature: 'basicReports'   },
  'whitelabel':    { render: renderWhiteLabel,    init: initWhiteLabelEvents,    requiredRole: 'gym_owner',      requiredFeature: 'whiteLabel'     },
  'member-portal': { render: renderMemberPortal,  init: initMemberPortalEvents,  requiredRole: 'member',         requiredFeature: null             },
  'settings':      { render: renderSettings,      init: initSettingsEvents,      requiredRole: 'member',         requiredFeature: null             },
  'super-admin':   { render: renderSuperAdmin,    init: initSuperAdminEvents,    requiredRole: 'super_admin',    requiredFeature: null             },
  'login':         { render: renderLogin,         init: initLoginEvents,         requiredRole: null,             requiredFeature: null             }
};

// Role hierarchy for comparison
const ROLE_WEIGHT = {
  super_admin: 100,
  gym_owner: 50,
  receptionist: 20,
  trainer: 18,
  member: 10,
  guest: 0
};

function roleAllows(userRole, requiredRole) {
  if (!requiredRole) return true;
  return (ROLE_WEIGHT[userRole] || 0) >= (ROLE_WEIGHT[requiredRole] || 0);
}

// ─── Upgrade Prompt Card ───────────────────────────────────────────────
function renderUpgradeCard(featureName, gym) {
  const info = getUpgradePrompt(featureName, gym.subscriptionTier?.tier);
  const tierInfo = SUBSCRIPTION_TIERS[info.requiredTier.toLowerCase().replace(/[^a-z_]/g, '_')] || {};
  return `
    <div class="flex flex-col items-center justify-center min-h-[460px] text-center p-8 animate-fadeIn">
      <div class="w-20 h-20 rounded-2xl bg-gradient-to-br from-amber-500/20 to-orange-500/20 border border-amber-500/30 flex items-center justify-center mb-6">
        <span class="material-symbols-outlined text-amber-400 text-4xl">${info.featureIcon}</span>
      </div>
      <div class="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-bold mb-4">
        <span class="material-symbols-outlined text-sm">lock</span>
        Feature Locked
      </div>
      <h2 class="text-2xl font-extrabold text-white mb-2">${escapeHtml(info.featureLabel)}</h2>
      <p class="text-sm text-slate-400 max-w-md mb-6">
        This feature is available from the <strong class="text-white">${escapeHtml(info.requiredTier)}</strong> plan 
        (${escapeHtml(info.requiredTierPrice)}). Your current plan is <strong class="text-white">${escapeHtml(info.currentTier)}</strong> 
        (${escapeHtml(info.currentTierPrice)}).
      </p>
      <div class="flex flex-col sm:flex-row gap-3">
        <a href="mailto:sales@fitpulse.app?subject=${encodeURIComponent(`Upgrade Request: ${info.featureLabel}`)}" 
          class="px-6 py-3 rounded-xl text-sm font-bold brand-accent-btn transition-all flex items-center gap-2">
          <span class="material-symbols-outlined text-base">upgrade</span>
          Upgrade to ${escapeHtml(info.requiredTier)}
        </a>
        <a href="#/dashboard" class="px-5 py-3 rounded-xl text-sm font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-white/10 transition-colors">
          Return to Dashboard
        </a>
      </div>
      <p class="text-xs text-slate-500 mt-6">
        Contact <a href="mailto:sales@fitpulse.app" class="text-emerald-400 hover:underline">sales@fitpulse.app</a> 
        or call <strong>+91 99999 88888</strong> to upgrade your plan.
      </p>
    </div>
  `;
}

// ─── Suspended Gym Block ───────────────────────────────────────────────
function renderSuspendedBlock(gym) {
  const reason = gym.subscriptionTier?.suspendedReason || 'Policy violation';
  return `
    <div class="flex flex-col items-center justify-center min-h-[460px] text-center p-8 animate-fadeIn">
      <div class="w-20 h-20 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center mb-6">
        <span class="material-symbols-outlined text-rose-400 text-4xl">block</span>
      </div>
      <h2 class="text-2xl font-extrabold text-rose-400 mb-2">Account Suspended</h2>
      <p class="text-sm text-slate-400 max-w-md mb-3">
        Your gym workspace has been temporarily suspended by FitPulse Platform.
      </p>
      <div class="px-4 py-2.5 rounded-xl bg-slate-900 border border-rose-500/20 text-xs text-rose-300 mb-6 max-w-sm">
        <strong>Reason:</strong> ${escapeHtml(reason)}
      </div>
      <p class="text-xs text-slate-500">
        Contact <a href="mailto:support@fitpulse.app" class="text-cyan-400 hover:underline">support@fitpulse.app</a> 
        or call <strong>+91 99999 88888</strong> to resolve this.
      </p>
    </div>
  `;
}

// ─── Role Restricted Block ─────────────────────────────────────────────
function renderRoleRestricted(userRole, requiredRole) {
  const roleLabels = {
    trainer: 'Coach / Trainer',
    receptionist: 'Front-Desk Receptionist',
    gym_owner: 'Gym Owner',
    super_admin: 'Super Admin',
    member: 'Member'
  };
  return `
    <div class="flex flex-col items-center justify-center min-h-[400px] text-center p-8 bg-slate-900 border border-rose-500/20 rounded-2xl animate-fadeIn">
      <span class="material-symbols-outlined text-rose-400 text-5xl mb-3">shield_lock</span>
      <h2 class="text-xl font-bold text-white mb-2">Access Restricted</h2>
      <p class="text-xs text-slate-400 max-w-md mb-4">
        You are signed in as <strong class="text-white">${escapeHtml(roleLabels[userRole] || userRole)}</strong>. 
        This section requires <strong class="text-white">${escapeHtml(roleLabels[requiredRole] || requiredRole)}</strong> access or higher.
      </p>
      <a href="#/dashboard" class="px-4 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-white/10">
        Return to Dashboard
      </a>
    </div>
  `;
}

function render404() {
  return `
    <div class="flex flex-col items-center justify-center min-h-[500px] text-center p-8 animate-fadeIn">
      <span class="material-symbols-outlined text-slate-600 text-7xl mb-4">explore_off</span>
      <h2 class="text-2xl font-bold text-white mb-2">Page Not Found</h2>
      <p class="text-sm text-slate-400 max-w-md mb-6">The page you're looking for doesn't exist or has been moved.</p>
      <a href="#/dashboard" class="px-5 py-2.5 rounded-xl text-sm font-bold brand-accent-btn transition-colors">
        Return to Dashboard
      </a>
    </div>
  `;
}

function updateTopbarDate() {
  const el = document.getElementById('topbar-date');
  if (el) {
    const now = new Date();
    el.textContent = `Today: ${now.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`;
  }
}

function updateGymDropdown() {
  const selectGym = document.getElementById('select-active-gym');
  if (!selectGym) return;
  const gyms = Object.values(store.data.gyms);
  const currentVal = store.data.activeGymId;
  const tierLabels = { trial: 'Trial', standard: 'Standard', professional: 'Pro', white_label_pro: 'WL Pro' };
  selectGym.innerHTML = gyms.map(g =>
    `<option value="${escapeHtml(g.gymId)}" ${g.gymId === currentVal ? 'selected' : ''}>${escapeHtml(g.gymName)} (${tierLabels[g.subscriptionTier?.tier] || 'Std'})</option>`
  ).join('');
}

function updateShellVisibility(isAuthScreen, activeRoute = '') {
  const sidebar = document.getElementById('app-sidebar');
  const header = document.getElementById('app-header');
  const backdrop = document.getElementById('sidebar-backdrop');
  const mainWrapper = document.getElementById('app-main-wrapper');
  const mainContent = document.getElementById('app-main-content');

  if (isAuthScreen) {
    if (sidebar) sidebar.style.display = 'none';
    if (header) header.style.display = 'none';
    if (backdrop) backdrop.classList.add('hidden');
    if (mainWrapper) mainWrapper.classList.remove('lg:pl-64');
    if (mainContent) mainContent.className = 'flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto';
    return;
  }

  const isMemberPortalView = auth.isMember() && activeRoute === 'member-portal';
  if (sidebar) sidebar.style.display = '';
  if (header) {
    header.style.display = '';
    // On mobile (< lg), Member Portal provides its own native single header bar so avoid double-header overlap
    header.classList.toggle('hidden', isMemberPortalView);
    header.classList.toggle('lg:flex', isMemberPortalView);
    header.classList.toggle('flex', !isMemberPortalView);
  }
  if (mainWrapper) mainWrapper.classList.add('lg:pl-64');
  if (mainContent) {
    mainContent.className = isMemberPortalView
      ? 'flex-1 p-0 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto'
      : 'flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto';
  }
}

function updateNotifications() {
  const notifBadge = document.getElementById('topbar-notif-badge');
  const notifCount = document.getElementById('notif-count-text');
  const container = document.getElementById('notif-list-container');
  if (!container) return;
  if (!auth.isAuthenticated() || auth.isMember()) return;

  const members = store.getMembers();
  const isOwner = auth.isOwner();
  const isTrainer = auth.isTrainer();
  const alerts = [];

  // Gym-level alerts (subscription - Owner only)
  const gym = store.getActiveGym();
  const sub = gym?.subscriptionTier;
  if (isOwner && sub?.status === 'trial' && sub?.trialEndsAt) {
    const daysLeft = Math.ceil((new Date(sub.trialEndsAt) - new Date()) / (1000 * 60 * 60 * 24));
    if (daysLeft >= 0) {
      alerts.push({
        type: 'trial',
        title: `Free Trial — ${daysLeft} days left`,
        desc: 'Upgrade before trial expires to keep your data',
        link: 'mailto:sales@fitpulse.app',
        action: 'Upgrade',
        badgeBg: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
        dotColor: 'bg-amber-400'
      });
    }
  }

  members.forEach(m => {
    const msub = m.currentSubscription;
    if (msub && msub.status === 'expiring_soon') {
      alerts.push({
        type: 'expiring',
        title: `${m.fullName} — Plan Expiring`,
        desc: `${msub.planName} expires in ${msub.daysRemaining} days`,
        link: isTrainer ? `#/members?member=${encodeURIComponent(m.memberId)}` : `#/billing?member=${encodeURIComponent(m.memberId)}`,
        action: isTrainer ? 'Profile' : 'Renew',
        badgeBg: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
        dotColor: 'bg-amber-400'
      });
    } else if (msub && msub.status === 'expired') {
      alerts.push({
        type: 'expired',
        title: `${m.fullName} — Expired Membership`,
        desc: `Plan expired. Gate check-in requires override.`,
        link: `#/checkin?member=${encodeURIComponent(m.memberId)}`,
        action: 'Check-In',
        badgeBg: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
        dotColor: 'bg-rose-400'
      });
    }
    if (!isTrainer && m.totalOutstandingBalance > 0) {
      alerts.push({
        type: 'dues',
        title: `${m.fullName} — Outstanding Balance`,
        desc: `Pending dues: ₹${(m.totalOutstandingBalance / 100).toLocaleString('en-IN')}`,
        link: `#/billing?member=${encodeURIComponent(m.memberId)}&mode=dues`,
        action: 'Collect Fee',
        badgeBg: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20',
        dotColor: 'bg-cyan-400'
      });
    }
  });

  const unreadMsgs = store.getMessages().filter(msg => !msg.readByStaff);
  if (unreadMsgs.length > 0) {
    const byMember = new Map();
    unreadMsgs.forEach((msg) => {
      const prev = byMember.get(msg.memberId) || { count: 0, name: msg.memberName || msg.memberId, lastBody: '' };
      prev.count += 1;
      prev.lastBody = msg.body || '';
      byMember.set(msg.memberId, prev);
    });
    byMember.forEach((info, memberId) => {
      alerts.unshift({
        type: 'message',
        title: `${info.name} — ${info.count} Unread Message${info.count > 1 ? 's' : ''}`,
        desc: info.lastBody.slice(0, 70),
        link: `#/communications?tab=messages&member=${encodeURIComponent(memberId)}`,
        action: 'Reply',
        badgeBg: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
        dotColor: 'bg-emerald-400'
      });
    });
  }

  if (notifBadge) {
    notifBadge.textContent = alerts.length;
    notifBadge.style.display = alerts.length > 0 ? 'flex' : 'none';
  }
  if (notifCount) notifCount.textContent = `${alerts.length} Alerts`;

  if (alerts.length === 0) {
    container.innerHTML = `
      <div class="py-6 text-center text-slate-500">
        <span class="material-symbols-outlined text-2xl block mb-1 text-slate-600">verified</span>
        <span>All clear! No overdue memberships or pending dues.</span>
      </div>
    `;
    return;
  }

  container.innerHTML = alerts.map(a => `
    <div class="p-2.5 rounded-xl bg-slate-950/70 border border-white/5 flex items-start justify-between gap-2 hover:bg-slate-950 transition-colors">
      <div>
        <div class="font-bold text-white text-xs flex items-center gap-1.5">
          <span class="w-1.5 h-1.5 rounded-full ${a.dotColor}"></span>
          <span>${escapeHtml(a.title)}</span>
        </div>
        <div class="text-[11px] text-slate-400 mt-0.5">${escapeHtml(a.desc)}</div>
      </div>
      <a href="${escapeHtml(a.link)}" class="px-2 py-1 rounded-lg text-[10px] font-bold border ${a.badgeBg} hover:brightness-110 shrink-0">
        ${escapeHtml(a.action)}
      </a>
    </div>
  `).join('');
}

function updateSubscriptionBanner() {
  const bannerEl = document.getElementById('subscription-status-banner');
  if (!bannerEl) return;

  const gym = store.getActiveGym();
  const sub = gym?.subscriptionTier;
  if (!sub) { bannerEl.style.display = 'none'; return; }

  if (sub.status === 'suspended') {
    bannerEl.className = 'mx-3 mb-2 px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-bold flex items-center gap-2';
    bannerEl.innerHTML = `<span class="material-symbols-outlined text-sm">block</span><span>Account Suspended</span>`;
    bannerEl.style.display = 'flex';
    return;
  }

  if (sub.status === 'trial' && sub.trialEndsAt) {
    const daysLeft = Math.ceil((new Date(sub.trialEndsAt) - new Date()) / (1000 * 60 * 60 * 24));
    if (daysLeft >= 0) {
      bannerEl.className = 'mx-3 mb-2 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-semibold flex items-center gap-2';
      bannerEl.innerHTML = `<span class="material-symbols-outlined text-sm">schedule</span><span>Trial: ${daysLeft}d left</span>`;
      bannerEl.style.display = 'flex';
      return;
    }
  }

  // Check subscription expiry approaching
  if (sub.expiresAt) {
    const daysToExpiry = Math.ceil((new Date(sub.expiresAt) - new Date()) / (1000 * 60 * 60 * 24));
    if (daysToExpiry <= 14 && daysToExpiry > 0) {
      bannerEl.className = 'mx-3 mb-2 px-3 py-2 rounded-xl bg-orange-500/10 border border-orange-500/30 text-orange-400 text-xs font-semibold flex items-center gap-2';
      bannerEl.innerHTML = `<span class="material-symbols-outlined text-sm">warning</span><span>Renews in ${daysToExpiry}d</span>`;
      bannerEl.style.display = 'flex';
      return;
    }
  }

  bannerEl.style.display = 'none';
}

function applyBranding() {
  const gym = store.getActiveGym();
  const branding = gym.branding || {};
  const sub = gym.subscriptionTier;
  const isWhiteLabelEffective = hasFeature('whiteLabel', gym) && branding.isWhiteLabelActive !== false;
  const primary = sanitizeHexColor(isWhiteLabelEffective ? branding.primaryColor : '#10b981', '#10b981');
  const primaryFg = getContrastTextColor(primary);
  const secondary = sanitizeHexColor(isWhiteLabelEffective ? branding.secondaryColor : '#06b6d4', '#06b6d4');

  document.documentElement.style.setProperty('--primary-accent', primary);
  document.documentElement.style.setProperty('--primary-accent-fg', primaryFg);
  document.documentElement.style.setProperty('--primary-accent-rgb', hexToRgbTuple(primary));
  document.documentElement.style.setProperty('--secondary-accent', secondary);

  const logoIcon = document.getElementById('sidebar-logo-icon');
  const gymNameEl = document.getElementById('sidebar-gym-name');
  const tierBadge = document.getElementById('sidebar-tier-badge');
  const pageTitle = document.querySelector('title');
  const themeMeta = document.querySelector('meta[name="theme-color"]');

  if (gymNameEl) gymNameEl.textContent = gym.gymName;
  if (pageTitle) {
    pageTitle.textContent = isWhiteLabelEffective
      ? `${gym.gymName} — ${branding.subText || 'Fitness Portal'}`
      : `${gym.gymName} — FitPulse SaaS Portal`;
  }
  if (themeMeta) themeMeta.setAttribute('content', primary);

  if (logoIcon) {
    logoIcon.style.backgroundColor = primary;
    logoIcon.style.color = primaryFg;
    const initials = (gym.gymName || 'FP').substring(0, 2).toUpperCase();
    if (isWhiteLabelEffective && branding.logoUrl) {
      logoIcon.innerHTML = `<img src="${escapeHtml(branding.logoUrl)}" class="w-full h-full object-cover rounded-lg" alt="${escapeHtml(initials)}" />`;
      logoIcon.querySelector('img')?.addEventListener('error', (ev) => ev.currentTarget.remove());
      logoIcon.classList.add('overflow-hidden');
    } else {
      logoIcon.textContent = initials;
      logoIcon.classList.remove('overflow-hidden');
    }
  }

  if (tierBadge) {
    const badge = getTierBadge(sub?.tier);
    const label = getTierLabel(sub?.tier);
    tierBadge.className = `text-[9px] font-extrabold tracking-wider uppercase px-1.5 py-0.5 rounded-md border ${badge}`;
    tierBadge.textContent = label;
  }

  updateGymDropdown();

  const userNameEl = document.getElementById('sidebar-user-name');
  const userRoleEl = document.getElementById('sidebar-user-role');
  const userAvatarEl = document.getElementById('sidebar-user-avatar');
  const selectPersona = document.getElementById('select-persona-role');
  const currentUser = auth.getCurrentUser();
  const currentRole = auth.getCurrentRole();

  if (selectPersona) {
    selectPersona.value = currentRole;
  }

  if (userNameEl) userNameEl.textContent = currentUser.fullName;
  if (userRoleEl) {
    const roleDisplay = {
      super_admin: 'Super Admin',
      gym_owner: 'Gym Owner',
      receptionist: 'Receptionist',
      trainer: 'Coach / Trainer',
      member: 'Member'
    };
    userRoleEl.textContent = roleDisplay[currentUser.role] || currentUser.role.replace('_', ' ').toUpperCase();
  }
  if (userAvatarEl) {
    const initials = (currentUser.fullName || 'FP').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() || 'FP';
    const resolvedAvatar = auth.getResolvedAvatarUrl();
    if (resolvedAvatar) {
      userAvatarEl.innerHTML = `<img src="${escapeHtml(resolvedAvatar)}" class="w-full h-full object-cover rounded-full" alt="${escapeHtml(initials)}" />`;
    } else {
      userAvatarEl.textContent = initials;
    }
  }

  // Topbar Adaptation (Privacy & White-Label Protection)
  const topbarCheckIn = document.getElementById('topbar-btn-checkin');
  const topbarNotif = document.getElementById('topbar-notif-wrapper');
  const topbarContext = document.getElementById('topbar-context-badge');

  if (topbarCheckIn) {
    topbarCheckIn.style.backgroundColor = primary;
    topbarCheckIn.style.color = primaryFg;
  }

  if (currentRole === ROLES.MEMBER) {
    if (topbarCheckIn) topbarCheckIn.style.display = 'none';
    if (topbarNotif) topbarNotif.style.display = 'none';
    if (topbarContext) topbarContext.textContent = `${gym.gymName} • Member Self-Service`;
  } else {
    if (topbarCheckIn) topbarCheckIn.style.display = 'flex';
    if (topbarNotif) topbarNotif.style.display = 'block';
    if (topbarContext) {
      topbarContext.textContent = isWhiteLabelEffective
        ? `${gym.gymName} • ${branding.subText || 'Official Club Portal'}`
        : `FitPulse Cloud • Multi-Gym SaaS`;
    }
  }

  const unreadNavBadge = document.getElementById('nav-unread-msg-badge');
  if (unreadNavBadge && currentRole !== ROLES.MEMBER) {
    const unreadMsgs = store.getUnreadMessagesCount(currentRole);
    unreadNavBadge.textContent = unreadMsgs;
    unreadNavBadge.classList.toggle('hidden', unreadMsgs <= 0);
  }

  // Update sidebar nav visibility based on role
  updateSidebarNavForRole(currentRole, gym);
  updateSubscriptionBanner();
  updateTopbarDate();
  updateNotifications();
}

function updateSidebarNavForRole(role, gym) {
  const isMember = role === ROLES.MEMBER;
  const isSuperAdmin = role === ROLES.SUPER_ADMIN;
  const isReceptionist = role === ROLES.RECEPTIONIST;
  const isTrainer = role === ROLES.TRAINER;

  // ── All nav items categorized ──────────────────────────────────────────
  const memberOnlyRoutes    = ['member-portal'];
  const ownerOnlyRoutes     = ['plans', 'expenses', 'reports', 'whitelabel'];
  const superAdminRoutes    = ['super-admin'];
  const operationalRoutes   = ['dashboard', 'checkin', 'members', 'leads', 'billing', 'communications'];

  // ── Section headings ───────────────────────────────────────────────────
  const sections = {
    'nav-section-platform': isSuperAdmin,
    // hide section headings from members
  };

  const platformSection = document.getElementById('nav-section-platform');
  if (platformSection) platformSection.style.display = isSuperAdmin ? '' : 'none';

  // ── Hide ALL nav items from members except their portal ────────────────
  [...operationalRoutes, ...ownerOnlyRoutes, 'whitelabel'].forEach(routeName => {
    document.querySelectorAll(`[data-route="${routeName}"]`).forEach(el => {
      if (isMember || (isTrainer && routeName === 'billing')) {
        el.style.display = 'none';
      } else {
        el.style.display = '';
      }
    });
  });

  // Also hide section labels from members
  document.querySelectorAll('.nav-section-label').forEach(el => {
    el.style.display = isMember ? 'none' : '';
  });

  // ── Super admin nav ────────────────────────────────────────────────────
  superAdminRoutes.forEach(routeName => {
    document.querySelectorAll(`[data-route="${routeName}"]`).forEach(el => {
      el.style.display = isSuperAdmin ? '' : 'none';
    });
  });

  // ── Member portal (only for members) ──────────────────────────────────
  memberOnlyRoutes.forEach(routeName => {
    document.querySelectorAll(`[data-route="${routeName}"]`).forEach(el => {
      el.style.display = isMember ? '' : 'none';
    });
  });

  // ── Owner-only routes: hide from receptionist/trainer + show lock icon if tier-locked ──
  ownerOnlyRoutes.forEach(routeName => {
    document.querySelectorAll(`[data-route="${routeName}"]`).forEach(el => {
      if (isMember) return; // already hidden above
      if (isReceptionist || isTrainer) {
        el.style.display = 'none';
        return;
      }
      el.style.display = '';
      const featureKey = routes[routeName]?.requiredFeature;
      const locked = featureKey && !hasFeature(featureKey, gym);
      const lockIcon = el.querySelector('.nav-lock-icon');
      if (lockIcon) lockIcon.style.display = locked ? 'inline' : 'none';
    });
  });

  // ── Demo Role Switcher: strictly hidden when Live Firebase is active ────
  const demoWrap = document.getElementById('demo-role-switcher-wrap');
  if (demoWrap) {
    demoWrap.style.display = isLiveFirebaseConfigured() ? 'none' : '';
  }

  // ── Workspace switcher: Super Admin only in Live Mode; hide from members ──
  const gymSwitcherWrap = document.getElementById('active-gym-switcher-wrap') || document.getElementById('select-active-gym')?.closest('div');
  if (gymSwitcherWrap) {
    const showWorkspaceSwitcher = isLiveFirebaseConfigured()
      ? (isSuperAdmin && Object.keys(store.data.gyms || {}).length > 0)
      : !isMember;
    gymSwitcherWrap.style.display = showWorkspaceSwitcher ? '' : 'none';
  }

  // ── Subscription banner: hide from members ────────────────────────────
  const subBanner = document.getElementById('subscription-status-banner');
  if (subBanner && isMember) subBanner.style.display = 'none';
}

let _activeViewCleanup = null;

window.setFitpulseViewCleanup = function(fn) {
  if (typeof _activeViewCleanup === 'function') {
    try { _activeViewCleanup(); } catch (_) { /* ignore cleanup error */ }
  }
  _activeViewCleanup = typeof fn === 'function' ? fn : null;
};

function handleNavigation() {
  if (!auth.initialized) return;

  if (typeof _activeViewCleanup === 'function') {
    try { _activeViewCleanup(); } catch (_) { /* ignore cleanup error */ }
    _activeViewCleanup = null;
  }

  const rawHash = window.location.hash.replace(/^#\/?/, '') || 'dashboard';
  const cleanRoute = rawHash.split('?')[0] || 'dashboard';

  // ── Auth gate ──────────────────────────────────────────────────────────
  if (!auth.isAuthenticated() && cleanRoute !== 'login') {
    updateShellVisibility(true);
    window.location.hash = '#/login';
    return;
  }

  // Already logged in visiting #/login -> redirect to landing workspace
  if (auth.isAuthenticated() && cleanRoute === 'login') {
    window.location.hash = auth.isMember() ? '#/member-portal' : '#/dashboard';
    return;
  }

  if (cleanRoute === 'login' || !auth.isAuthenticated()) {
    updateShellVisibility(true);
    const appContainer = document.getElementById('app-view');
    if (appContainer) {
      appContainer.innerHTML = renderLogin();
      initLoginEvents();
      applyTheme();
    }
    return;
  }

  updateShellVisibility(false, cleanRoute);

  const currentUser = auth.getCurrentUser();
  const forcePwdModal = document.getElementById('modal-force-password-change');
  if (forcePwdModal) {
    const mustChange = Boolean(isLiveFirebaseConfigured() && auth.isAuthenticated() && currentUser?.mustChangePassword);
    forcePwdModal.classList.toggle('hidden', !mustChange);
    const pwdUserEl = document.getElementById('force-pwd-username');
    if (pwdUserEl) pwdUserEl.value = currentUser?.email || currentUser?.phone || '';
  }
  const userRole = currentUser.role || 'guest';

  // ── Super Admin with empty live database -> jump straight to Developer Console ──
  if (
    isLiveFirebaseConfigured() &&
    userRole === ROLES.SUPER_ADMIN &&
    cleanRoute === 'dashboard' &&
    Object.keys(store.data.gyms || {}).length === 0
  ) {
    window.location.hash = '#/super-admin';
    return;
  }

  // ── Members can ONLY see their portal & personal profile settings ─────
  if (auth.isMember() && cleanRoute !== 'member-portal' && cleanRoute !== 'settings') {
    window.location.hash = '#/member-portal';
    return;
  }

  // ── After login, non-members should NOT go to member-portal ───────────
  if (!auth.isMember() && cleanRoute === 'member-portal') {
    window.location.hash = '#/dashboard';
    return;
  }

  const routeConfig = routes[cleanRoute];
  const appContainer = document.getElementById('app-view');
  if (!appContainer) return;

  if (!routeConfig) {
    appContainer.innerHTML = render404();
    return;
  }

  // ── Role-based access check ────────────────────────────────────────────
  if (routeConfig.requiredRole && !roleAllows(userRole, routeConfig.requiredRole)) {
    appContainer.innerHTML = renderRoleRestricted(userRole, routeConfig.requiredRole);
    updateNavHighlight(cleanRoute);
    applyBranding();
    return;
  }

  // ── Feature-based access check (for gym_owner and below) ─────────────
  if (routeConfig.requiredFeature && userRole !== ROLES.SUPER_ADMIN) {
    const gym = store.getActiveGym();
    const sub = gym?.subscriptionTier;

    // Suspended gym = block everything except dashboard
    if (sub?.status === 'suspended' && cleanRoute !== 'dashboard') {
      appContainer.innerHTML = renderSuspendedBlock(gym);
      updateNavHighlight(cleanRoute);
      applyBranding();
      return;
    }

    if (!hasFeature(routeConfig.requiredFeature, gym)) {
      appContainer.innerHTML = renderUpgradeCard(routeConfig.requiredFeature, gym);
      updateNavHighlight(cleanRoute);
      applyBranding();
      return;
    }
  }

  appContainer.innerHTML = routeConfig.render();
  if (routeConfig.init) routeConfig.init();

  updateNavHighlight(cleanRoute);
  applyBranding();
  applyTheme();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function updateNavHighlight(activeRoute) {
  document.querySelectorAll('.nav-item').forEach(item => {
    const itemRoute = item.getAttribute('data-route');
    if (itemRoute === activeRoute) {
      item.className = 'nav-item flex items-center gap-3 px-3 py-2 rounded-xl transition-colors nav-active font-bold';
    } else {
      item.className = 'nav-item flex items-center gap-3 px-3 py-2 rounded-xl transition-colors hover:bg-slate-800 text-slate-400 hover:text-white font-semibold';
    }
  });
}

// ─── Initialize Application ────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  initTheme();
  document.addEventListener('click', (e) => {
    const printBtn = e.target.closest?.('[data-action="print"]');
    if (printBtn) {
      window.print();
      return;
    }
    const navCard = e.target.closest?.('[data-nav-hash]');
    if (navCard && !e.target.closest?.('a, button')) {
      const targetHash = navCard.getAttribute('data-nav-hash');
      if (targetHash && targetHash.startsWith('#/')) {
        window.location.hash = targetHash;
      }
      return;
    }
    const toggleBtn = e.target.closest?.('.btn-theme-toggle');
    if (!toggleBtn) return;
    const mode = toggleTheme();
    showToast(`Switched to ${mode === 'light' ? 'Light' : 'Dark'} theme`, 'info', 1800);
  });
  document.addEventListener('submit', (e) => {
    if (e.target?.matches?.('[data-prevent-submit="true"]')) {
      e.preventDefault();
    }
  });
  document.addEventListener('error', (e) => {
    if (e.target?.matches?.('img[data-hide-on-error="true"]')) {
      e.target.style.display = 'none';
    }
  }, true);

  document.getElementById('btn-force-pwd-logout')?.addEventListener('click', async () => {
    document.getElementById('modal-force-password-change')?.classList.add('hidden');
    await auth.logout();
    window.location.hash = '#/login';
  });

  document.getElementById('form-force-password-change')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const curPwd = document.getElementById('force-pwd-current')?.value || '';
    const newPwd = document.getElementById('force-pwd-new')?.value || '';
    const confPwd = document.getElementById('force-pwd-confirm')?.value || '';
    const submitBtn = document.getElementById('btn-force-pwd-submit');
    const pwdCheck = validatePasswordStrength(newPwd);
    if (!pwdCheck.valid) {
      showToast(pwdCheck.error, 'warning');
      return;
    }
    if (newPwd !== confPwd) {
      showToast('Passwords do not match.', 'warning');
      return;
    }
    if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Updating...'; }
    try {
      await auth.changeOwnPassword({ currentPassword: curPwd, newPassword: newPwd });
      document.getElementById('modal-force-password-change')?.classList.add('hidden');
      e.currentTarget?.reset?.();
      showToast('Personal password saved! Your account is now secured.', 'success', 4000);
      handleNavigation();
    } catch (err) {
      showToast(err.message || 'Could not update password.', 'error');
    } finally {
      if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = 'Save Password & Continue'; }
    }
  });

  const btnToggle = document.getElementById('btn-toggle-mobile-sidebar');
  const sidebar = document.getElementById('app-sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');

  const openSidebar = () => { sidebar.classList.remove('-translate-x-full'); backdrop.classList.remove('hidden'); };
  const closeSidebar = () => { sidebar.classList.add('-translate-x-full'); backdrop.classList.add('hidden'); };

  btnToggle?.addEventListener('click', openSidebar);
  backdrop?.addEventListener('click', closeSidebar);

  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', () => { if (window.innerWidth < 1024) closeSidebar(); });
  });

  const selectGym = document.getElementById('select-active-gym');
  selectGym?.addEventListener('change', async (e) => {
    if (isLiveFirebaseConfigured() && !auth.isSuperAdmin()) return;
    await store.switchGym(e.target.value);
    applyBranding();
    handleNavigation();
    showToast(`Switched workspace to: ${store.getActiveGym().gymName}`, 'info');
  });

  const selectPersona = document.getElementById('select-persona-role');
  selectPersona?.addEventListener('change', (e) => {
    if (isLiveFirebaseConfigured()) return;
    const targetRole = e.target.value;
    auth.switchPersona(targetRole);
    applyBranding();
    
    if (targetRole === ROLES.MEMBER) {
      window.location.hash = '#/member-portal';
    } else {
      const currentRoute = window.location.hash.replace(/^#\/?/, '').split('?')[0];
      if (currentRoute === 'member-portal') {
        window.location.hash = '#/dashboard';
      } else {
        handleNavigation();
      }
    }
    showToast(`Switched to: ${auth.getCurrentUser().fullName} (${auth.getCurrentUser().role.replace('_', ' ')})`, 'info');
  });

  document.getElementById('btn-sidebar-logout')?.addEventListener('click', async () => {
    await auth.logout();
    showToast('Signed out of session.', 'info');
    window.location.hash = '#/login';
  });

  // Notification Bell Popover Toggle
  const btnNotif = document.getElementById('btn-toggle-notifications');
  const menuNotif = document.getElementById('dropdown-notifications');
  btnNotif?.addEventListener('click', (e) => {
    e.stopPropagation();
    menuNotif?.classList.toggle('hidden');
  });
  document.addEventListener('click', (e) => {
    if (menuNotif && !menuNotif.contains(e.target) && !btnNotif?.contains(e.target)) {
      menuNotif.classList.add('hidden');
    }
  });

  store.subscribe(() => {
    if (auth.isAuthenticated()) {
      applyBranding();
      const cleanRoute = (window.location.hash.replace(/^#\/?/, '') || 'dashboard').split('?')[0] || 'dashboard';
      if (cleanRoute === 'communications') {
        syncCommunicationsLive();
      } else if (cleanRoute === 'member-portal') {
        syncMemberPortalLive();
      } else if (cleanRoute === 'checkin') {
        syncCheckInLive();
      }
    }
  });

  window.fitpulseRefreshView = () => handleNavigation();
  window.addEventListener('hashchange', handleNavigation);

  if (isLiveFirebaseConfigured()) {
    updateShellVisibility(true);
  }

  await auth.init();

  auth.onChange(() => {
    handleNavigation();
  });

  handleNavigation();

  if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
  }
});
