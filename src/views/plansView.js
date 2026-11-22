import { store } from '../services/store.js';

export function renderPlans() {
  const gym = store.getActiveGym();
  const plans = store.getPlans();
  const primaryColor = gym.branding.primaryColor || '#10b981';

  return `
    <div class="flex flex-col w-full gap-6 pb-12 animate-fadeIn">
      <!-- Plans Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-slate-900 border border-white/5">
        <div>
          <h1 class="text-xl font-bold text-white tracking-tight">Membership Plans & Tiers</h1>
          <p class="text-xs text-slate-400">
            Configure subscription offerings, durations, and pricing for <strong class="text-white">${gym.gymName}</strong>
          </p>
        </div>

        <button id="btn-open-add-plan" class="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-slate-950 bg-emerald-500 hover:bg-emerald-400 shadow-md shadow-emerald-500/20 active:scale-95 transition-all">
          <span class="material-symbols-outlined text-base">add_circle</span>
          <span>Create New Plan</span>
        </button>
      </div>

      <!-- Plan Cards Grid -->
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        ${plans.map(p => `
          <div class="bg-slate-900 border ${p.active ? 'border-white/10' : 'border-rose-500/30 opacity-60'} rounded-2xl p-5 flex flex-col justify-between hover:border-emerald-500/40 transition-all relative overflow-hidden group shadow-lg">
            <div>
              <div class="flex items-center justify-between mb-2">
                <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold ${p.active ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-800 text-slate-500'} uppercase">
                  ${p.active ? 'ACTIVE' : 'ARCHIVED'}
                </span>
                <span class="text-xs text-slate-400 font-mono">${p.durationValue} ${p.durationUnit}</span>
              </div>

              <h3 class="text-lg font-black text-white group-hover:text-emerald-400 transition-colors">${p.name}</h3>
              <p class="text-xs text-slate-400 mt-1 min-h-[36px]">${p.description || 'Full gym facility access'}</p>
            </div>

            <div class="pt-4 border-t border-white/5 mt-4">
              <div class="flex items-baseline justify-between mb-4">
                <span class="text-xs text-slate-400">Price</span>
                <span class="text-2xl font-black text-white font-mono">
                  ₹${(p.price / 100).toLocaleString('en-IN')}
                </span>
              </div>

              <div class="flex items-center gap-2">
                <button 
                  class="btn-archive-plan flex-1 py-2 rounded-lg text-xs font-semibold ${p.active ? 'bg-slate-800 hover:bg-rose-950/40 text-slate-300 hover:text-rose-400' : 'bg-slate-800 text-slate-500'} border border-white/5 transition-colors"
                  data-id="${p.planId}"
                >
                  ${p.active ? 'Archive' : 'Archived'}
                </button>
              </div>
            </div>
          </div>
        `).join('')}
      </div>

      <!-- Add Plan Modal -->
      <div id="modal-add-plan" class="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 hidden flex items-center justify-center p-4">
        <div class="bg-slate-900 border border-white/10 rounded-2xl p-6 max-w-md w-full shadow-2xl">
          <div class="flex items-center justify-between pb-3 border-b border-white/5 mb-4">
            <h3 class="text-base font-bold text-white flex items-center gap-2">
              <span class="material-symbols-outlined text-emerald-400">card_membership</span>
              <span>Create Membership Plan</span>
            </h3>
            <button id="btn-close-plan-modal" class="text-slate-400 hover:text-white">
              <span class="material-symbols-outlined">close</span>
            </button>
          </div>

          <form id="form-new-plan" class="flex flex-col gap-3.5 text-xs">
            <div>
              <label class="block text-slate-300 font-semibold mb-1">Plan Name *</label>
              <input type="text" id="new-plan-name" required placeholder="e.g. 3 Months Student Special" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500"/>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Duration *</label>
                <input type="number" id="new-plan-duration" required value="3" min="1" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-emerald-500"/>
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Unit</label>
                <select id="new-plan-unit" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500">
                  <option value="months">Months</option>
                  <option value="days">Days</option>
                  <option value="years">Years</option>
                </select>
              </div>
            </div>

            <div>
              <label class="block text-slate-300 font-semibold mb-1">Plan Fee (₹) *</label>
              <input type="number" id="new-plan-price" required value="5000" step="100" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-emerald-500"/>
            </div>

            <div>
              <label class="block text-slate-300 font-semibold mb-1">Description</label>
              <input type="text" id="new-plan-desc" placeholder="e.g. Access to gym floor and morning sauna" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500"/>
            </div>

            <div class="pt-3 border-t border-white/5 flex items-center justify-end gap-2 mt-2">
              <button type="button" id="btn-cancel-plan-modal" class="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 font-semibold">
                Cancel
              </button>
              <button type="submit" class="px-5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold shadow-md shadow-emerald-500/20">
                Create Plan
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `;
}

export function initPlansEvents() {
  const modal = document.getElementById('modal-add-plan');
  const btnOpen = document.getElementById('btn-open-add-plan');
  const btnClose = document.getElementById('btn-close-plan-modal');
  const btnCancel = document.getElementById('btn-cancel-plan-modal');
  const form = document.getElementById('form-new-plan');

  const openM = () => modal?.classList.remove('hidden');
  const closeM = () => modal?.classList.add('hidden');

  btnOpen?.addEventListener('click', openM);
  btnClose?.addEventListener('click', closeM);
  btnCancel?.addEventListener('click', closeM);

  // Backdrop click to close
  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeM();
    });
  }

  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = document.getElementById('new-plan-name')?.value;
      const duration = parseInt(document.getElementById('new-plan-duration')?.value, 10);
      const unit = document.getElementById('new-plan-unit')?.value;
      const priceRupees = parseFloat(document.getElementById('new-plan-price')?.value) || 0;
      const desc = document.getElementById('new-plan-desc')?.value;

      store.addPlan({
        name,
        durationValue: duration,
        durationUnit: unit,
        price: Math.round(priceRupees * 100),
        description: desc
      });

      showToast(`Plan Created: ${name} (₹${priceRupees})`, 'success');
      closeM();
      window.location.hash = '#/plans';
    });
  }

  document.querySelectorAll('.btn-archive-plan').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-id');
      if (confirm('Are you sure you want to archive this plan?')) {
        store.archivePlan(id);
        showToast('Plan archived successfully', 'info');
        window.location.hash = '#/plans';
      }
    });
  });
}
