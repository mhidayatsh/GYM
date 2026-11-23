import { store } from './services/store.js';
import { auth, ROLES } from './services/auth.js';
import { hasFeature, getUpgradePrompt, getTierLabel, getTierBadge, SUBSCRIPTION_TIERS } from './config/features.js';
import { renderDashboard, initDashboardEvents } from './views/dashboardView.js';
import { renderCheckIn, initCheckInEvents } from './views/checkInView.js';
import { renderMembers, initMembersEvents } from './views/membersView.js';
import { renderBilling, initBillingEvents } from './views/billingView.js';
import { renderPlans, initPlansEvents } from './views/plansView.js';
import { renderExpenses, initExpensesEvents } from './views/expensesView.js';
import { renderReports, initReportsEvents } from './views/reportsView.js';
import { renderWhiteLabel, initWhiteLabelEvents } from './views/whiteLabelView.js';
import { renderMemberPortal, initMemberPortalEvents } from './views/memberPortalView.js';
import { renderSuperAdmin, initSuperAdminEvents } from './views/superAdminView.js';
import { renderLogin, initLoginEvents } from './views/loginView.js';

// ─── Toast Notification System ─────────────────────────────────────────
window.showToast = function(message, type = 'success', duration = 3500) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const icons = { success: 'check_circle', error: 'error', warning: 'warning', info: 'info' };
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <span class="material-symbols-outlined" style="font-size:20px;">${icons[type] || 'info'}</span>
    <span>${message}</span>
  `;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.animation = 'toastOut 0.3s ease-in forwards';
    toast.addEventListener('animationend', () => toast.remove());
  }, duration);
};

// ─── Route Registry with Feature-Gate Config ───────────────────────────
// requiredRole: minimum role to access (super_admin > gym_owner > receptionist > member)
// requiredFeature: feature key from FEATURE_MATRIX; null = always accessible
// receptionistAllowed: explicitly mark if receptionist can access
const routes = {
  'dashboard':     { render: renderDashboard,    init: initDashboardEvents,    requiredRole: 'receptionist',   requiredFeature: null             },
  'checkin':       { render: renderCheckIn,       init: initCheckInEvents,       requiredRole: 'receptionist',   requiredFeature: 'checkIn'        },
  'members':       { render: renderMembers,       init: initMembersEvents,       requiredRole: 'receptionist',   requiredFeature: 'memberDirectory' },
  'billing':       { render: renderBilling,       init: initBillingEvents,       requiredRole: 'receptionist',   requiredFeature: 'billing'        },
  'plans':         { render: renderPlans,         init: initPlansEvents,         requiredRole: 'gym_owner',      requiredFeature: 'memberPlans'    },
  'expenses':      { render: renderExpenses,      init: initExpensesEvents,      requiredRole: 'gym_owner',      requiredFeature: 'expenses'       },
  'reports':       { render: renderReports,       init: initReportsEvents,       requiredRole: 'gym_owner',      requiredFeature: 'basicReports'   },
  'whitelabel':    { render: renderWhiteLabel,    init: initWhiteLabelEvents,    requiredRole: 'gym_owner',      requiredFeature: 'whiteLabel'     },
  'member-portal': { render: renderMemberPortal,  init: initMemberPortalEvents,  requiredRole: 'member',         requiredFeature: null             },
  'super-admin':   { render: renderSuperAdmin,    init: initSuperAdminEvents,    requiredRole: 'super_admin',    requiredFeature: null             },
  'login':         { render: renderLogin,         init: initLoginEvents,         requiredRole: null,             requiredFeature: null             }
};

// Role hierarchy for comparison
const ROLE_WEIGHT = {
  super_admin: 100,
  gym_owner: 50,
  receptionist: 20,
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
      <h2 class="text-2xl font-extrabold text-white mb-2">${info.featureLabel}</h2>
      <p class="text-sm text-slate-400 max-w-md mb-6">
        This feature is available from the <strong class="text-white">${info.requiredTier}</strong> plan 
        (${info.requiredTierPrice}). Your current plan is <strong class="text-white">${info.currentTier}</strong> 
        (${info.currentTierPrice}).
      </p>
      <div class="flex flex-col sm:flex-row gap-3">
        <a href="mailto:sales@fitpulse.app?subject=Upgrade Request: ${info.featureLabel}" 
          class="px-6 py-3 rounded-xl text-sm font-bold bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 hover:from-emerald-400 hover:to-cyan-400 transition-all shadow-lg shadow-emerald-500/20 flex items-center gap-2">
          <span class="material-symbols-outlined text-base">upgrade</span>
          Upgrade to ${info.requiredTier}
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
        <strong>Reason:</strong> ${reason}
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
        You are signed in as <strong class="text-white">${roleLabels[userRole] || userRole}</strong>. 
        This section requires <strong class="text-white">${roleLabels[requiredRole] || requiredRole}</strong> access or higher.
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
      <a href="#/dashboard" class="px-5 py-2.5 rounded-xl text-sm font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-colors shadow-md shadow-emerald-500/20">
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
    `<option value="${g.gymId}" ${g.gymId === currentVal ? 'selected' : ''}>${g.gymName} (${tierLabels[g.subscriptionTier?.tier] || 'Std'})</option>`
  ).join('');
}

function updateNotifications() {
  const notifBadge = document.getElementById('topbar-notif-badge');
  const notifCount = document.getElementById('notif-count-text');
  const container = document.getElementById('notif-list-container');
  if (!container) return;

  const members = store.getMembers();
  const alerts = [];

  // Gym-level alerts (subscription)
  const gym = store.getActiveGym();
  const sub = gym?.subscriptionTier;
  if (sub?.status === 'trial' && sub?.trialEndsAt) {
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
        link: '#/billing',
        action: 'Renew',
        badgeBg: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
        dotColor: 'bg-amber-400'
      });
    } else if (msub && msub.status === 'expired') {
      alerts.push({
        type: 'expired',
        title: `${m.fullName} — Expired Membership`,
        desc: `Plan expired. Gate check-in requires override.`,
        link: '#/checkin',
        action: 'Override',
        badgeBg: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
        dotColor: 'bg-rose-400'
      });
    }
    if (m.totalOutstandingBalance > 0) {
      alerts.push({
        type: 'dues',
        title: `${m.fullName} — Outstanding Balance`,
        desc: `Pending dues: ₹${(m.totalOutstandingBalance / 100).toLocaleString('en-IN')}`,
        link: '#/billing',
        action: 'Collect Fee',
        badgeBg: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20',
        dotColor: 'bg-cyan-400'
      });
    }
  });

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
          <span>${a.title}</span>
        </div>
        <div class="text-[11px] text-slate-400 mt-0.5">${a.desc}</div>
      </div>
      <a href="${a.link}" class="px-2 py-1 rounded-lg text-[10px] font-bold border ${a.badgeBg} hover:brightness-110 shrink-0">
        ${a.action}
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
  const branding = gym.branding;
  const sub = gym.subscriptionTier;

  if (branding.primaryColor) document.documentElement.style.setProperty('--primary-accent', branding.primaryColor);
  if (branding.secondaryColor) document.documentElement.style.setProperty('--secondary-accent', branding.secondaryColor);

  const logoIcon = document.getElementById('sidebar-logo-icon');
  const gymNameEl = document.getElementById('sidebar-gym-name');
  const tierBadge = document.getElementById('sidebar-tier-badge');
  const pageTitle = document.querySelector('title');

  if (gymNameEl) gymNameEl.textContent = gym.gymName;
  if (pageTitle) pageTitle.textContent = `${gym.gymName} — FitPulse SaaS Portal`;

  if (logoIcon) {
    logoIcon.style.backgroundColor = branding.primaryColor || '#10b981';
    logoIcon.textContent = gym.gymName.substring(0, 2).toUpperCase();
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
      super_admin: '⚡ Super Admin',
      gym_owner: '👑 Gym Owner',
      receptionist: '🖥 Receptionist',
      member: '🏋️ Member'
    };
    userRoleEl.textContent = roleDisplay[currentUser.role] || currentUser.role.replace('_', ' ').toUpperCase();
  }
  if (userAvatarEl) {
    const initials = currentUser.fullName.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
    userAvatarEl.textContent = initials || 'FP';
  }

  // Member-specific Topbar Adaptation (Privacy & RBAC Protection)
  const topbarCheckIn = document.getElementById('topbar-btn-checkin');
  const topbarNotif = document.getElementById('topbar-notif-wrapper');
  const topbarContext = document.getElementById('topbar-context-badge');

  if (currentRole === ROLES.MEMBER) {
    if (topbarCheckIn) topbarCheckIn.style.display = 'none';
    if (topbarNotif) topbarNotif.style.display = 'none';
    if (topbarContext) topbarContext.textContent = `${gym.gymName} • Member Self-Service`;
  } else {
    if (topbarCheckIn) topbarCheckIn.style.display = 'flex';
    if (topbarNotif) topbarNotif.style.display = 'block';
    if (topbarContext) topbarContext.textContent = `FitPulse Cloud • Multi-Gym SaaS`;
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

  // ── All nav items categorized ──────────────────────────────────────────
  const memberOnlyRoutes    = ['member-portal'];
  const ownerOnlyRoutes     = ['plans', 'expenses', 'reports', 'whitelabel'];
  const superAdminRoutes    = ['super-admin'];
  const operationalRoutes   = ['dashboard', 'checkin', 'members', 'billing'];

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
      el.style.display = isMember ? 'none' : '';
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

  // ── Owner-only routes: hide from receptionist + show lock icon if tier-locked ──
  ownerOnlyRoutes.forEach(routeName => {
    document.querySelectorAll(`[data-route="${routeName}"]`).forEach(el => {
      if (isMember) return; // already hidden above
      if (isReceptionist) {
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

  // ── Workspace switcher: hide from members ─────────────────────────────
  const gymSwitcherWrap = document.getElementById('select-active-gym')?.closest('div');
  if (gymSwitcherWrap) gymSwitcherWrap.style.display = isMember ? 'none' : '';

  // ── Subscription banner: hide from members ────────────────────────────
  const subBanner = document.getElementById('subscription-status-banner');
  if (subBanner && isMember) subBanner.style.display = 'none';
}

function handleNavigation() {
  const rawHash = window.location.hash.replace(/^#\/?/, '') || 'dashboard';
  const cleanRoute = rawHash.split('?')[0] || 'dashboard';

  // ── Auth gate ──────────────────────────────────────────────────────────
  if (!auth.isAuthenticated() && cleanRoute !== 'login') {
    window.location.hash = '#/login';
    return;
  }

  const currentUser = auth.getCurrentUser();
  const userRole = currentUser.role || 'guest';

  // ── Members can ONLY see their portal ─────────────────────────────────
  if (auth.isMember() && cleanRoute !== 'member-portal' && cleanRoute !== 'login') {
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
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function updateNavHighlight(activeRoute) {
  document.querySelectorAll('.nav-item').forEach(item => {
    const itemRoute = item.getAttribute('data-route');
    if (itemRoute === activeRoute) {
      item.className = 'nav-item flex items-center gap-3 px-3 py-2 rounded-xl transition-colors bg-emerald-500/10 text-emerald-400 font-bold border border-emerald-500/30';
    } else {
      item.className = 'nav-item flex items-center gap-3 px-3 py-2 rounded-xl transition-colors hover:bg-slate-800 text-slate-400 hover:text-white font-semibold';
    }
  });
}

// ─── Initialize Application ────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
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
  selectGym?.addEventListener('change', (e) => {
    store.switchGym(e.target.value);
    applyBranding();
    handleNavigation();
    showToast(`Switched workspace to: ${store.getActiveGym().gymName}`, 'info');
  });

  const selectPersona = document.getElementById('select-persona-role');
  selectPersona?.addEventListener('change', (e) => {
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

  document.getElementById('btn-sidebar-logout')?.addEventListener('click', () => {
    auth.logout();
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
    applyBranding();
    updateGymDropdown();
    updateNotifications();
  });

  window.addEventListener('hashchange', handleNavigation);
  handleNavigation();

  if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
});
