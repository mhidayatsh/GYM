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
  'super-admin': { render: renderSuperAdmin, init: initSuperAdminEvents, ownerOnly: false }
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
  const currentUser = auth.getCurrentUser();
  if (userNameEl) userNameEl.textContent = currentUser.fullName;
  if (userRoleEl) userRoleEl.textContent = currentUser.role.replace('_', ' ').toUpperCase();

  updateTopbarDate();
}

function handleNavigation() {
  const rawHash = window.location.hash.replace(/^#\/?/, '') || 'dashboard';
  const cleanRoute = rawHash.split('?')[0] || 'dashboard';

  if (auth.isMember() && cleanRoute !== 'member-portal') {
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

  store.subscribe(() => { applyBranding(); updateGymDropdown(); });

  window.addEventListener('hashchange', handleNavigation);

  handleNavigation();
});
