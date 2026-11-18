import { store } from '../services/store.js';

export function renderSuperAdmin() {
  const gymsList = Object.values(store.data.gyms);
  const totalMrr = gymsList.reduce((acc, g) => acc + (g.subscriptionTier.pricePaid || 0), 0);

  return `
    <div class="flex flex-col w-full gap-6 pb-12 animate-fadeIn">
      <!-- Founder Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-2xl bg-slate-900 border border-white/10 shadow-xl" style="background: radial-gradient(circle at top right, rgba(99,102,241,0.15), transparent 70%), #0f172a;">
        <div>
          <div class="flex items-center gap-2 mb-1">
            <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
              FOUNDER PLATFORM CONTROL
            </span>
          </div>
          <h1 class="text-2xl font-black text-white tracking-tight">SaaS Multi-Gym Super Admin</h1>
          <p class="text-xs text-slate-400">
            Manage all onboarded gyms, white-label add-on activations, and software subscription revenue.
          </p>
        </div>

        <button id="btn-create-gym-workspace" class="flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 shadow-lg shadow-indigo-600/30 active:scale-95 transition-all">
          <span class="material-symbols-outlined text-base">domain_add</span>
          <span>Provision New Gym Tenant</span>
        </button>
      </div>

      <!-- SaaS Founder KPI Cards -->
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div class="bg-slate-900 border border-white/5 p-5 rounded-2xl">
          <span class="text-xs uppercase tracking-wider text-slate-400 font-bold">Total Gyms Active</span>
          <div class="text-3xl font-extrabold text-white mt-1">${gymsList.length}</div>
          <div class="text-xs text-emerald-400 font-semibold mt-2">100% cloud workspace isolation</div>
        </div>

        <div class="bg-slate-900 border border-white/5 p-5 rounded-2xl">
          <span class="text-xs uppercase tracking-wider text-slate-400 font-bold">Monthly Recurring Revenue (MRR)</span>
          <div class="text-3xl font-extrabold text-indigo-400 font-mono mt-1">₹${totalMrr.toLocaleString('en-IN')}</div>
          <div class="text-xs text-slate-400 mt-2">SaaS software subscriptions</div>
        </div>

        <div class="bg-slate-900 border border-white/5 p-5 rounded-2xl">
          <span class="text-xs uppercase tracking-wider text-slate-400 font-bold">White-Label Pro Gyms</span>
          <div class="text-3xl font-extrabold text-emerald-400 mt-1">
            ${gymsList.filter(g => g.branding.isWhiteLabelActive).length} / ${gymsList.length}
          </div>
          <div class="text-xs text-slate-400 mt-2">Gyms paying extra for their own branding</div>
        </div>
      </div>

      <!-- Onboarded Gyms Directory -->
      <div class="bg-slate-900 border border-white/5 rounded-2xl p-6 shadow-md">
        <div class="flex items-center justify-between pb-4 border-b border-white/5 mb-4">
          <h3 class="text-base font-bold text-white flex items-center gap-2">
            <span class="material-symbols-outlined text-indigo-400">fitness_center</span>
            <span>Onboarded Gym Tenants</span>
          </h3>
          <span class="text-xs text-slate-400 font-mono">${gymsList.length} Tenant Workspaces</span>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left text-sm">
            <thead>
              <tr class="text-xs text-slate-400 uppercase tracking-wider border-b border-white/5">
                <th class="py-3 px-3">Gym Facility</th>
                <th class="py-3 px-3">Workspace ID</th>
                <th class="py-3 px-3">Location</th>
                <th class="py-3 px-3">SaaS Tier</th>
                <th class="py-3 px-3">Monthly Fee</th>
                <th class="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-white/5">
              ${gymsList.map(g => `
                <tr class="hover:bg-slate-800/40 transition-colors">
                  <td class="py-3.5 px-3">
                    <div class="font-bold text-white">${g.gymName}</div>
                    <div class="text-xs text-slate-400">${g.legalEntity || g.gymName}</div>
                  </td>
                  <td class="py-3.5 px-3 font-mono text-xs text-indigo-400 font-bold">${g.gymId}</td>
                  <td class="py-3.5 px-3 text-xs text-slate-300">${g.address.city}, ${g.address.state}</td>
                  <td class="py-3.5 px-3">
                    ${g.branding.isWhiteLabelActive ? `
                      <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                        WHITE-LABEL PRO
                      </span>
                    ` : `
                      <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-500/20 text-blue-400 border border-blue-500/30">
                        STANDARD PLAN
                      </span>
                    `}
                  </td>
                  <td class="py-3.5 px-3 font-mono font-bold text-white">
                    ₹${g.subscriptionTier.pricePaid.toLocaleString('en-IN')}/mo
                  </td>
                  <td class="py-3.5 px-3 text-right">
                    <div class="flex items-center justify-end gap-2">
                      <button 
                        class="btn-switch-gym-workspace px-3 py-1.5 rounded-lg text-xs font-bold ${store.data.activeGymId === g.gymId ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:text-white'} transition-colors"
                        data-id="${g.gymId}"
                      >
                        ${store.data.activeGymId === g.gymId ? '✓ ACTIVE' : 'Switch Into Gym'}
                      </button>
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

export function initSuperAdminEvents() {
  document.querySelectorAll('.btn-switch-gym-workspace').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-id');
      store.switchGym(id);
      alert(`Switched active workspace to: ${store.getActiveGym().gymName}`);
      window.location.hash = '#/dashboard';
    });
  });

  const btnCreate = document.getElementById('btn-create-gym-workspace');
  if (btnCreate) {
    btnCreate.addEventListener('click', () => {
      const name = prompt('Enter new gym name: (e.g. Spartan Fitness Club)');
      if (!name) return;
      const city = prompt('Enter gym city: (e.g. Pune)') || 'India';
      
      const newId = 'gym_' + Date.now();
      const slug = name.toLowerCase().replace(/[^a-z0-9]/g, '');

      store.data.gyms[newId] = {
        gymId: newId,
        gymName: name,
        legalEntity: `${name} Pvt. Ltd.`,
        slug,
        ownerUid: 'user_' + Date.now(),
        phone: '+91 99000 11223',
        email: `contact@${slug}.com`,
        address: {
          street: 'Main Road',
          city,
          state: 'State',
          pincode: '400001',
          country: 'India'
        },
        subscriptionTier: {
          tier: 'standard',
          pricePaid: 999,
          status: 'active',
          expiresAt: '2027-11-01'
        },
        branding: {
          isWhiteLabelActive: false,
          logoText: name,
          primaryColor: '#10b981',
          secondaryColor: '#06b6d4',
          receiptHeader: name,
          memberIdPrefix: name.substring(0, 3).toUpperCase() + '-',
          receiptPrefix: name.substring(0, 3).toUpperCase() + '-REC-'
        },
        settings: {
          currency: 'INR',
          currencySymbol: '₹',
          timezone: 'Asia/Kolkata',
          expiringAlertDays: 7,
          allowMultipleDailyCheckIns: false,
          allowExpiredCheckInOverride: true
        }
      };

      store.save();
      alert(`🎉 New Gym Tenant Created: ${name} (${newId})`);
      window.location.hash = '#/super-admin';
    });
  }
}
