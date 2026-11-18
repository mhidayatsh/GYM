import { store } from './services/store.js';
import { renderDashboard } from './views/dashboardView.js';
import { renderCheckIn, initCheckInEvents } from './views/checkInView.js';
import { renderMembers, initMembersEvents } from './views/membersView.js';
import { renderBilling, initBillingEvents } from './views/billingView.js';
import { renderWhiteLabel, initWhiteLabelEvents } from './views/whiteLabelView.js';
import { renderMemberPortal } from './views/memberPortalView.js';
import { renderSuperAdmin, initSuperAdminEvents } from './views/superAdminView.js';

// Route Handlers Registry
const routes = {
  'dashboard': { render: renderDashboard, init: null },
  'checkin': { render: renderCheckIn, init: initCheckInEvents },
  'members': { render: renderMembers, init: initMembersEvents },
  'billing': { render: renderBilling, init: initBillingEvents },
  'whitelabel': { render: renderWhiteLabel, init: initWhiteLabelEvents },
  'member-portal': { render: renderMemberPortal, init: null },
  'super-admin': { render: renderSuperAdmin, init: initSuperAdminEvents }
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
}

function handleNavigation() {
  const rawHash = window.location.hash.replace(/^#\/?/, '') || 'dashboard';
  const cleanRoute = rawHash.split('?')[0] || 'dashboard';

  const routeConfig = routes[cleanRoute] || routes['dashboard'];
  const appContainer = document.getElementById('app-view');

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
      item.className = 'nav-item flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors bg-emerald-500/10 text-emerald-400 font-bold border border-emerald-500/30';
    } else {
      item.className = 'nav-item flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors hover:bg-slate-800 text-slate-400 hover:text-white font-semibold';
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

  // Re-render when store updates
  store.subscribe(() => {
    applyBranding();
  });

  // Handle URL hash changes
  window.addEventListener('hashchange', handleNavigation);

  // Initial load
  handleNavigation();
});
