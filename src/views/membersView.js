import { store } from '../services/store.js';

export function renderMembers() {
  const gym = store.getActiveGym();
  const members = store.getMembers();
  const plans = store.data.plans.filter(p => p.gymId === gym.gymId);

  const countActive = members.filter(m => m.currentSubscription && m.currentSubscription.status === 'active').length;
  const countExpiring = members.filter(m => m.currentSubscription && m.currentSubscription.status === 'expiring_soon').length;
  const countExpired = members.filter(m => !m.currentSubscription || m.currentSubscription.status === 'expired').length;

  return `
    <div class="flex flex-col w-full gap-6 pb-12 animate-fadeIn">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-slate-900 border border-white/5">
        <div>
          <h1 class="text-xl font-bold text-white tracking-tight">Members Directory</h1>
          <p class="text-xs text-slate-400">
            Total <strong class="text-white">${members.length}</strong> registered members in ${gym.gymName}
          </p>
        </div>

        <button id="btn-open-add-member-modal" class="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-slate-950 bg-emerald-500 hover:bg-emerald-400 shadow-lg shadow-emerald-500/20 active:scale-95 transition-all">
          <span class="material-symbols-outlined text-lg">person_add</span>
          <span>Enroll New Member</span>
        </button>
      </div>

      <!-- Search & Filters -->
      <div class="flex flex-col sm:flex-row gap-3 items-center justify-between bg-slate-900/80 p-4 rounded-xl border border-white/5">
        <div class="relative w-full sm:w-80">
          <span class="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-lg">search</span>
          <input 
            type="text" 
            id="member-dir-search" 
            placeholder="Search by name, phone, ID..."
            class="w-full pl-9 pr-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-xs text-white focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div class="flex items-center gap-2 w-full sm:w-auto flex-wrap">
          <button class="btn-member-filter px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30" data-filter="all">
            All (${members.length})
          </button>
          <button class="btn-member-filter px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 text-slate-400 hover:text-white transition-colors" data-filter="active">
            Active (${countActive})
          </button>
          <button class="btn-member-filter px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 text-slate-400 hover:text-white transition-colors" data-filter="expiring_soon">
            Expiring (${countExpiring})
          </button>
          <button class="btn-member-filter px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 text-slate-400 hover:text-white transition-colors" data-filter="expired">
            Expired (${countExpired})
          </button>
        </div>
      </div>

      <!-- Member Table -->
      <div class="bg-slate-900 border border-white/5 rounded-2xl overflow-hidden shadow-md">
        <div class="overflow-x-auto">
          <table class="w-full text-left text-sm">
            <thead>
              <tr class="text-xs text-slate-400 uppercase tracking-wider bg-slate-950/60 border-b border-white/5">
                <th class="py-3.5 px-4">Member</th>
                <th class="py-3.5 px-4">ID</th>
                <th class="py-3.5 px-4">Contact</th>
                <th class="py-3.5 px-4">Active Plan</th>
                <th class="py-3.5 px-4">Expiry Status</th>
                <th class="py-3.5 px-4">Dues</th>
                <th class="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody id="member-dir-tbody" class="divide-y divide-white/5">
              ${members.map(m => {
                const subStatus = m.currentSubscription ? m.currentSubscription.status : 'no_plan';
                return `
                <tr class="hover:bg-slate-800/40 transition-colors member-row" data-name="${m.fullName.toLowerCase()}" data-phone="${m.phone}" data-id="${m.memberId.toLowerCase()}" data-status="${subStatus}">
                  <td class="py-3.5 px-4">
                    <div class="flex items-center gap-3">
                      <img src="${m.photoUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80'}" class="w-9 h-9 rounded-full object-cover border border-white/10" alt="${m.fullName}"/>
                      <div>
                        <div class="font-bold text-white">${m.fullName}</div>
                        <div class="text-[11px] text-slate-400">Joined ${m.joiningDate}</div>
                      </div>
                    </div>
                  </td>
                  <td class="py-3.5 px-4 font-mono text-xs text-emerald-400 font-bold">${m.memberId}</td>
                  <td class="py-3.5 px-4 text-xs text-slate-300 font-mono">${m.phone}</td>
                  <td class="py-3.5 px-4 text-xs font-semibold text-white">
                    ${m.currentSubscription ? m.currentSubscription.planName : 'No Active Plan'}
                  </td>
                  <td class="py-3.5 px-4">
                    ${!m.currentSubscription ? `
                      <span class="px-2 py-0.5 rounded text-[11px] font-bold bg-slate-800 text-slate-400">NO PLAN</span>
                    ` : m.currentSubscription.status === 'expired' ? `
                      <span class="px-2 py-0.5 rounded text-[11px] font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30">EXPIRED 🔴</span>
                    ` : m.currentSubscription.status === 'expiring_soon' ? `
                      <span class="px-2 py-0.5 rounded text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        ${m.currentSubscription.daysRemaining}d LEFT ⚠️
                      </span>
                    ` : `
                      <span class="px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                        ACTIVE 🟢
                      </span>
                    `}
                  </td>
                  <td class="py-3.5 px-4 font-mono text-xs font-bold ${m.totalOutstandingBalance > 0 ? 'text-amber-400' : 'text-slate-400'}">
                    ₹${(m.totalOutstandingBalance / 100).toLocaleString('en-IN')}
                  </td>
                  <td class="py-3.5 px-4 text-right">
                    <div class="flex items-center justify-end gap-1.5">
                      <a href="#/billing" class="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors" title="Collect Fee">
                        <span class="material-symbols-outlined text-sm">payment</span>
                      </a>
                      <a href="#/checkin" class="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-400 transition-colors" title="Check In">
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

      <!-- Add Member Modal (Hidden by Default) -->
      <div id="modal-add-member" class="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 hidden flex items-center justify-center p-4">
        <div class="bg-slate-900 border border-white/10 rounded-2xl p-6 max-w-lg w-full shadow-2xl animate-scaleUp modal-content">
          <div class="flex items-center justify-between pb-4 border-b border-white/5 mb-4">
            <h3 class="text-lg font-bold text-white flex items-center gap-2">
              <span class="material-symbols-outlined text-emerald-400">person_add</span>
              <span>Register New Member</span>
            </h3>
            <button id="btn-close-modal" class="text-slate-400 hover:text-white transition-colors">
              <span class="material-symbols-outlined">close</span>
            </button>
          </div>

          <form id="form-new-member" class="flex flex-col gap-4 text-xs">
            <div>
              <label class="block text-slate-300 font-semibold mb-1">Full Name *</label>
              <input type="text" id="new-member-name" required placeholder="e.g. Arjun Kapoor" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500"/>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Phone Number *</label>
                <input type="tel" id="new-member-phone" required placeholder="+91 98765 00000" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500 font-mono"/>
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Gender</label>
                <select id="new-member-gender" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500">
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </div>
            </div>

            <div>
              <label class="block text-slate-300 font-semibold mb-1">Select Membership Plan *</label>
              <select id="new-member-plan" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500">
                ${plans.map(p => `
                  <option value="${p.planId}" data-price="${p.price}" data-months="${p.durationValue}">
                    ${p.name} — ₹${(p.price/100).toLocaleString('en-IN')} (${p.durationValue} ${p.durationUnit})
                  </option>
                `).join('')}
              </select>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Initial Fee Paid (₹)</label>
                <input type="number" id="new-member-paid" value="2500" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-emerald-500"/>
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Emergency Contact</label>
                <input type="text" id="new-member-emergency" placeholder="Name & Phone" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500"/>
              </div>
            </div>

            <div class="pt-3 border-t border-white/5 flex items-center justify-end gap-3 mt-2">
              <button type="button" id="btn-cancel-modal" class="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold transition-colors">
                Cancel
              </button>
              <button type="submit" class="px-5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold shadow-md shadow-emerald-500/20 transition-colors">
                Enroll & Save
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `;
}

export function initMembersEvents() {
  const btnOpen = document.getElementById('btn-open-add-member-modal');
  const btnClose = document.getElementById('btn-close-modal');
  const btnCancel = document.getElementById('btn-cancel-modal');
  const modal = document.getElementById('modal-add-member');
  const form = document.getElementById('form-new-member');
  const searchInput = document.getElementById('member-dir-search');
  const emptyState = document.getElementById('member-empty-search');

  const openModal = () => modal?.classList.remove('hidden');
  const closeModal = () => modal?.classList.add('hidden');

  btnOpen?.addEventListener('click', openModal);
  btnClose?.addEventListener('click', closeModal);
  btnCancel?.addEventListener('click', closeModal);

  // Backdrop click to close modal
  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal();
    });
  }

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
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const fullName = document.getElementById('new-member-name')?.value;
      const phone = document.getElementById('new-member-phone')?.value;
      const gender = document.getElementById('new-member-gender')?.value;
      const planSelect = document.getElementById('new-member-plan');
      const paidAmountRupees = parseFloat(document.getElementById('new-member-paid')?.value) || 0;
      const emergency = document.getElementById('new-member-emergency')?.value || '';

      const planOpt = planSelect?.selectedOptions[0];
      const planName = planOpt ? planOpt.text.split('—')[0].trim() : 'Monthly Standard';
      const planMonths = planOpt ? parseInt(planOpt.getAttribute('data-months'), 10) : 1;
      const planPricePaise = planOpt ? parseInt(planOpt.getAttribute('data-price'), 10) : 250000;

      // Calculate end date
      const endD = new Date();
      endD.setMonth(endD.getMonth() + planMonths);
      const endDateStr = endD.toISOString().split('T')[0];

      const balancePaise = Math.max(0, planPricePaise - Math.round(paidAmountRupees * 100));

      const newMember = store.addMember({
        fullName,
        phone,
        gender,
        currentSubscription: {
          subscriptionId: 'sub_' + Date.now(),
          planName,
          startDate: new Date().toISOString().split('T')[0],
          endDate: endDateStr,
          status: 'active',
          daysRemaining: planMonths * 30
        },
        totalOutstandingBalance: balancePaise,
        emergencyContact: {
          name: emergency,
          phone: '',
          relation: 'Contact'
        }
      });

      showToast(`Member Registered! ${newMember.fullName} (${newMember.memberId}) enrolled in ${planName}`, 'success');
      closeModal();
      window.location.hash = '#/members';
    });
  }
}
