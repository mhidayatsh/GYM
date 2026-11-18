import { store } from './services/store.js';
import { auth, ROLES } from './services/auth.js';
import { renderDashboard } from './views/dashboardView.js';
import { renderCheckIn, initCheckInEvents } from './views/checkInView.js';
import { renderMembers, initMembersEvents } from './views/membersView.js';
import { renderBilling, initBillingEvents } from './views/billingView.js';
import { renderPlans, initPlansEvents } from './views/plansView.js';
import { renderExpenses, initExpensesEvents } from './views/expensesView.js';
import { renderReports, initReportsEvents } from './views/reportsView.js';
import { renderWhiteLabel, initWhiteLabelEvents } from './views/whiteLabelView.js';
import { renderMemberPortal } from './views/memberPortalView.js';
import { renderSuperAdmin, initSuperAdminEvents } from './views/superAdminView.js';

// Route Handlers Registry
const routes = {
  'dashboard': { render: renderDashboard, init: null, ownerOnly: false },
  'checkin': { render: renderCheckIn, init: initCheckInEvents, ownerOnly: false },
  'members': { render: renderMembers, init: initMembersEvents, ownerOnly: false },
  'billing': { render: renderBilling, init: initBillingEvents, ownerOnly: false },
  'plans': { render: renderPlans, init: initPlansEvents, ownerOnly: true },
  'expenses': { render: renderExpenses, init: initExpensesEvents, ownerOnly: true },
  'reports': { render: renderReports, init: initReportsEvents, ownerOnly: true },
  'whitelabel': { render: renderWhiteLabel, init: initWhiteLabelEvents, ownerOnly: true },
  'member-portal': { render: renderMemberPortal, init: null, ownerOnly: false },
  'super-admin': { render: renderSuperAdmin, init: initSuperAdminEvents, ownerOnly: false }
};

function applyBranding() {
  const gym = store.getActiveGym();
  const branding = gym.branding;

  // Dynamic CSS Custom Properties
  if (branding.primaryColor) {
    document.documentElement.style.setProperty('--primary-accent', branding.primaryColor);
  }
  if (branding.secondaryColor) {
    document.documentElement.style.setProperty('--secondary-accent', branding.secondaryColor);
  }

  // Update Sidebar Branding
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

  // Update Workspace Switcher Dropdown
  const selectGym = document.getElementById('select-active-gym');
  if (selectGym && selectGym.value !== gym.gymId) {
    selectGym.value = gym.gymId;
  }

  // Update Role UI in sidebar
  const userNameEl = document.getElementById('sidebar-user-name');
  const userRoleEl = document.getElementById('sidebar-user-role');
  const currentUser = auth.getCurrentUser();
  if (userNameEl) userNameEl.textContent = currentUser.fullName;
  if (userRoleEl) {
    userRoleEl.textContent = currentUser.role.replace('_', ' ').toUpperCase();
  }
}

function handleNavigation() {
  const rawHash = window.location.hash.replace(/^#\/?/, '') || 'dashboard';
  const cleanRoute = rawHash.split('?')[0] || 'dashboard';

  const routeConfig = routes[cleanRoute] || routes['dashboard'];
  const appContainer = document.getElementById('app-view');

  // Role Protection Check: If receptionist tries to access Owner-only screen
  if (routeConfig.ownerOnly && auth.isReceptionist()) {
    if (appContainer) {
      appContainer.innerHTML = `
        <div class="flex flex-col items-center justify-center min-h-[400px] text-center p-8 bg-slate-900 border border-rose-500/30 rounded-2xl">
          <span class="material-symbols-outlined text-rose-400 text-5xl mb-3">lock</span>
          <h2 class="text-xl font-bold text-white mb-2">Access Restricted (Owner / Admin Only)</h2>
          <p class="text-xs text-slate-400 max-w-md mb-4">
            You are currently signed in as a Front-Desk Receptionist. Financial reports, plans, expenses, and white-label settings are restricted to Gym Owners.
          </p>
          <a href="#/dashboard" class="px-4 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-white/10">
            Return to Desk Dashboard
          </a>
        </div>
      `;
    }
    return;
  }

  if (appContainer) {
    appContainer.innerHTML = routeConfig.render();
    if (routeConfig.init) {
      routeConfig.init();
    }
  }

  // Highlight active sidebar navigation item
  document.querySelectorAll('.nav-item').forEach(item => {
    const itemRoute = item.getAttribute('data-route');
    if (itemRoute === cleanRoute) {
      item.className = 'nav-item flex items-center gap-3 px-3 py-2 rounded-xl transition-colors bg-emerald-500/10 text-emerald-400 font-bold border border-emerald-500/30';
    } else {
      item.className = 'nav-item flex items-center gap-3 px-3 py-2 rounded-xl transition-colors hover:bg-slate-800 text-slate-400 hover:text-white font-semibold';
    }
  });

  applyBranding();
  window.scrollTo(0, 0);
}

// Initialize Application
document.addEventListener('DOMContentLoaded', () => {
  // Mobile Sidebar Drawer
  const btnToggle = document.getElementById('btn-toggle-mobile-sidebar');
  const sidebar = document.getElementById('app-sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');

  const toggleSidebar = () => {
    sidebar.classList.toggle('-translate-x-full');
    backdrop.classList.toggle('hidden');
  };

  btnToggle?.addEventListener('click', toggleSidebar);
  backdrop?.addEventListener('click', toggleSidebar);

  // Gym Workspace Switcher Listener
  const selectGym = document.getElementById('select-active-gym');
  selectGym?.addEventListener('change', (e) => {
    store.switchGym(e.target.value);
    applyBranding();
    handleNavigation();
  });

  // Fast Persona Switcher Listener
  const selectPersona = document.getElementById('select-persona-role');
  selectPersona?.addEventListener('change', (e) => {
    auth.switchPersona(e.target.value);
    applyBranding();
    handleNavigation();
  });

  // Re-render when store updates
  store.subscribe(() => {
    applyBranding();
  });

  // Handle URL hash changes
  window.addEventListener('hashchange', handleNavigation);

  // Initial load
  handleNavigation();
});
