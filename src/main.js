import { store } from './services/store.js';
import { auth, ROLES } from './services/auth.js';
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

// ─── Route Handlers Registry ───────────────────────────────────────────
const routes = {
  'dashboard': { render: renderDashboard, init: initDashboardEvents, ownerOnly: false },
  'checkin': { render: renderCheckIn, init: initCheckInEvents, ownerOnly: false },
  'members': { render: renderMembers, init: initMembersEvents, ownerOnly: false },
  'billing': { render: renderBilling, init: initBillingEvents, ownerOnly: false },
  'plans': { render: renderPlans, init: initPlansEvents, ownerOnly: true },
  'expenses': { render: renderExpenses, init: initExpensesEvents, ownerOnly: true },
  'reports': { render: renderReports, init: initReportsEvents, ownerOnly: true },
  'whitelabel': { render: renderWhiteLabel, init: initWhiteLabelEvents, ownerOnly: true },
  'member-portal': { render: renderMemberPortal, init: initMemberPortalEvents, ownerOnly: false },
  'super-admin': { render: renderSuperAdmin, init: initSuperAdminEvents, ownerOnly: false },
  'login': { render: renderLogin, init: initLoginEvents, ownerOnly: false }
};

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
  selectGym.innerHTML = gyms.map(g =>
    `<option value="${g.gymId}" ${g.gymId === currentVal ? 'selected' : ''}>${g.gymName} (${g.branding.isWhiteLabelActive ? 'White-Label' : 'Standard'})</option>`
  ).join('');
}

function updateNotifications() {
  const notifBadge = document.getElementById('topbar-notif-badge');
  const notifCount = document.getElementById('notif-count-text');
  const container = document.getElementById('notif-list-container');
  if (!container) return;

  const members = store.getMembers();
  const alerts = [];

  members.forEach(m => {
    const sub = m.currentSubscription;
    if (sub && sub.status === 'expiring_soon') {
      alerts.push({
        type: 'expiring',
        title: `${m.fullName} — Plan Expiring`,
        desc: `${sub.planName} expires in ${sub.daysRemaining} days`,
        link: '#/billing',
        action: 'Renew',
        badgeBg: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
        dotColor: 'bg-amber-400'
      });
    } else if (sub && sub.status === 'expired') {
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

function applyBranding() {
  const gym = store.getActiveGym();
  const branding = gym.branding;

  if (branding.primaryColor) document.documentElement.style.setProperty('--primary-accent', branding.primaryColor);
  if (branding.secondaryColor) document.documentElement.style.setProperty('--secondary-accent', branding.secondaryColor);

  const logoIcon = document.getElementById('sidebar-logo-icon');
  const gymNameEl = document.getElementById('sidebar-gym-name');
  const tierBadge = document.getElementById('sidebar-tier-badge');
  const pageTitle = document.querySelector('title');

  if (gymNameEl) gymNameEl.textContent = gym.gymName;
  if (pageTitle) pageTitle.textContent = `${gym.gymName} — Gym SaaS Portal`;

  if (logoIcon) {
    logoIcon.style.backgroundColor = branding.primaryColor || '#10b981';
    logoIcon.textContent = gym.gymName.substring(0, 2).toUpperCase();
  }

  if (tierBadge) {
    if (branding.isWhiteLabelActive) {
      tierBadge.className = 'text-[9px] font-extrabold text-emerald-400 tracking-wider uppercase';
      tierBadge.textContent = 'Pro White-Label';
    } else {
      tierBadge.className = 'text-[9px] font-extrabold text-blue-400 tracking-wider uppercase';
      tierBadge.textContent = 'Standard SaaS';
    }
  }

  updateGymDropdown();

  const userNameEl = document.getElementById('sidebar-user-name');
  const userRoleEl = document.getElementById('sidebar-user-role');
  const userAvatarEl = document.getElementById('sidebar-user-avatar');
  const currentUser = auth.getCurrentUser();

  if (userNameEl) userNameEl.textContent = currentUser.fullName;
  if (userRoleEl) userRoleEl.textContent = currentUser.role.replace('_', ' ').toUpperCase();
  if (userAvatarEl) {
    const initials = currentUser.fullName.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
    userAvatarEl.textContent = initials || 'FP';
  }

  updateTopbarDate();
  updateNotifications();
}

function handleNavigation() {
  const rawHash = window.location.hash.replace(/^#\/?/, '') || 'dashboard';
  const cleanRoute = rawHash.split('?')[0] || 'dashboard';

  // Auth gate: redirect unauthenticated users to login
  if (!auth.isAuthenticated() && cleanRoute !== 'login') {
    window.location.hash = '#/login';
    return;
  }

  if (auth.isMember() && cleanRoute !== 'member-portal' && cleanRoute !== 'login') {
    window.location.hash = '#/member-portal';
    return;
  }

  const routeConfig = routes[cleanRoute];
  const appContainer = document.getElementById('app-view');
  if (!appContainer) return;

  if (!routeConfig) {
    appContainer.innerHTML = render404();
    return;
  }

  if (routeConfig.ownerOnly && auth.isReceptionist()) {
    appContainer.innerHTML = `
      <div class="flex flex-col items-center justify-center min-h-[400px] text-center p-8 bg-slate-900 border border-rose-500/30 rounded-2xl animate-fadeIn">
        <span class="material-symbols-outlined text-rose-400 text-5xl mb-3">lock</span>
        <h2 class="text-xl font-bold text-white mb-2">Access Restricted (Owner / Admin Only)</h2>
        <p class="text-xs text-slate-400 max-w-md mb-4">You are currently signed in as a Front-Desk Receptionist. Financial reports, plans, expenses, and white-label settings are restricted to Gym Owners.</p>
        <a href="#/dashboard" class="px-4 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-white/10">Return to Desk Dashboard</a>
      </div>
    `;
    updateNavHighlight(cleanRoute);
    return;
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
    auth.switchPersona(e.target.value);
    applyBranding();
    handleNavigation();
    showToast(`Switched to: ${auth.getCurrentUser().fullName} (${auth.getCurrentUser().role.replace('_', ' ')})`, 'info');
  });

  // Logout button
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

  // Register PWA Service Worker if supported
  if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Offline caching active
    });
  }
});
