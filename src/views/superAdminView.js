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

      <!-- Provision New Gym Modal -->
      <div id="modal-create-gym" class="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 hidden flex items-center justify-center p-4">
        <div class="bg-slate-900 border border-white/10 rounded-2xl p-6 max-w-lg w-full shadow-2xl animate-scaleUp modal-content">
          <div class="flex items-center justify-between pb-4 border-b border-white/5 mb-4">
            <h3 class="text-lg font-bold text-white flex items-center gap-2">
              <span class="material-symbols-outlined text-indigo-400">domain_add</span>
              <span>Provision New Gym Tenant</span>
            </h3>
            <button id="btn-close-gym-modal" class="text-slate-400 hover:text-white transition-colors">
              <span class="material-symbols-outlined">close</span>
            </button>
          </div>

          <form id="form-create-gym" class="flex flex-col gap-4 text-xs">
            <div>
              <label class="block text-slate-300 font-semibold mb-1">Gym Name *</label>
              <input type="text" id="new-gym-name" required placeholder="e.g. Spartan Fitness Club" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-lg text-white text-sm font-bold focus:outline-none focus:border-indigo-500"/>
            </div>

            <div>
              <label class="block text-slate-300 font-semibold mb-1">Legal Entity Name</label>
              <input type="text" id="new-gym-entity" placeholder="e.g. Spartan Fitness Pvt. Ltd." class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-indigo-500"/>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">City *</label>
                <input type="text" id="new-gym-city" required placeholder="e.g. Pune" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-indigo-500"/>
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">State</label>
                <input type="text" id="new-gym-state" placeholder="e.g. Maharashtra" value="State" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-indigo-500"/>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Contact Phone</label>
                <input type="tel" id="new-gym-phone" placeholder="+91 99000 11223" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-indigo-500"/>
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Contact Email</label>
                <input type="email" id="new-gym-email" placeholder="contact@gym.com" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-indigo-500"/>
              </div>
            </div>

            <div>
              <label class="block text-slate-300 font-semibold mb-1">Street Address</label>
              <input type="text" id="new-gym-street" placeholder="e.g. 42 MG Road, Koregaon Park" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-indigo-500"/>
            </div>

            <div>
              <label class="block text-slate-300 font-semibold mb-1">GSTIN / Tax ID</label>
              <input type="text" id="new-gym-gstin" placeholder="29ABCDE1234F1Z5 (optional)" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-indigo-500"/>
            </div>

            <div class="p-3 rounded-xl bg-indigo-950/30 border border-indigo-500/20 text-xs text-indigo-300">
              <strong>Default Plan:</strong> Standard SaaS (₹999/mo). White-Label Pro (₹2,499/mo) can be activated later from the Brand Customizer.
            </div>

            <div class="pt-3 border-t border-white/5 flex items-center justify-end gap-3 mt-1">
              <button type="button" id="btn-cancel-gym-modal" class="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold transition-colors">
                Cancel
              </button>
              <button type="submit" class="px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold shadow-md shadow-indigo-600/20 transition-colors">
                Create Gym Workspace
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `;
}

export function initSuperAdminEvents() {
  // Switch gym workspace buttons
  document.querySelectorAll('.btn-switch-gym-workspace').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-id');
      store.switchGym(id);
      showToast(`Switched workspace to: ${store.getActiveGym().gymName}`, 'success');
      window.location.hash = '#/dashboard';
    });
  });

  // Modal elements
  const modal = document.getElementById('modal-create-gym');
  const btnCreate = document.getElementById('btn-create-gym-workspace');
  const btnClose = document.getElementById('btn-close-gym-modal');
  const btnCancel = document.getElementById('btn-cancel-gym-modal');
  const form = document.getElementById('form-create-gym');

  const openModal = () => modal?.classList.remove('hidden');
  const closeModal = () => modal?.classList.add('hidden');

  btnCreate?.addEventListener('click', openModal);
  btnClose?.addEventListener('click', closeModal);
  btnCancel?.addEventListener('click', closeModal);

  // Backdrop click to close
  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal();
    });
  }

  // Form submit — create new gym
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();

      const name = document.getElementById('new-gym-name')?.value?.trim();
      if (!name) return;

      const entity = document.getElementById('new-gym-entity')?.value?.trim() || `${name} Pvt. Ltd.`;
      const city = document.getElementById('new-gym-city')?.value?.trim() || 'India';
      const state = document.getElementById('new-gym-state')?.value?.trim() || 'State';
      const phone = document.getElementById('new-gym-phone')?.value?.trim() || '+91 99000 11223';
      const email = document.getElementById('new-gym-email')?.value?.trim() || '';
      const street = document.getElementById('new-gym-street')?.value?.trim() || 'Main Road';
      const gstin = document.getElementById('new-gym-gstin')?.value?.trim() || '';

      const newId = 'gym_' + Date.now();
      const slug = name.toLowerCase().replace(/[^a-z0-9]/g, '');
      const prefix = name.substring(0, 3).toUpperCase();

      store.data.gyms[newId] = {
        gymId: newId,
        gymName: name,
        legalEntity: entity,
        slug,
        ownerUid: 'user_' + Date.now(),
        phone,
        email: email || `contact@${slug}.com`,
        address: {
          street,
          city,
          state,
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
          subText: 'Fitness Center',
          logoUrl: '',
          primaryColor: '#10b981',
          secondaryColor: '#06b6d4',
          receiptHeader: name,
          gstin,
          memberIdPrefix: prefix + '-',
          receiptPrefix: prefix + '-REC-',
          customDomain: ''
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
      showToast(`New Gym Tenant Provisioned: ${name} (${city})`, 'success');
      closeModal();
      window.location.hash = '#/super-admin';
    });
  }
}
