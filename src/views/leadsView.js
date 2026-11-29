import { store } from '../services/store.js';
import { auth } from '../services/auth.js';
import { escapeHtml, buildWhatsAppLink } from '../utils/media.js';

let _leadStatusFilter = 'all';
let _leadSearch = '';

const STATUS_META = {
  new: { label: 'New Enquiry', cls: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30' },
  contacted: { label: 'Contacted', cls: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30' },
  trial: { label: 'Trial Pass', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  converted: { label: 'Converted', cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' },
  lost: { label: 'Not Interested', cls: 'bg-slate-800 text-slate-400 border-white/10' }
};

function filterLeadList(leads) {
  const q = _leadSearch.trim().toLowerCase();
  return leads.filter((l) => {
    const matchStatus = _leadStatusFilter === 'all' || l.status === _leadStatusFilter;
    if (!matchStatus) return false;
    if (!q) return true;
    return [l.fullName, l.phone, l.email, l.goal, l.source, l.notes]
      .some((v) => String(v || '').toLowerCase().includes(q));
  });
}

export function renderLeads() {
  const gym = store.getActiveGym();
  const isOwner = auth.isOwner();
  const isTrainer = auth.isTrainer();
  const allLeads = store.getLeads();
  const plans = store.getPlans().filter(p => p.active !== false);
  const filtered = filterLeadList(allLeads);

  const todayStr = new Date().toISOString().split('T')[0];
  const openCount = allLeads.filter(l => l.status !== 'converted' && l.status !== 'lost').length;
  const trialCount = allLeads.filter(l => l.status === 'trial').length;
  const convertedCount = allLeads.filter(l => l.status === 'converted').length;
  const convRate = allLeads.length > 0 ? Math.round((convertedCount / allLeads.length) * 100) : 0;
  const dueFollowUps = allLeads.filter(l => l.status !== 'converted' && l.status !== 'lost' && l.followUpDate && l.followUpDate <= todayStr).length;

  return `
    <div class="flex flex-col w-full gap-6 pb-12 animate-fadeIn">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 rounded-2xl bg-slate-900 border border-white/5 shadow-lg">
        <div>
          <h1 class="text-lg sm:text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <span class="material-symbols-outlined text-amber-400">person_search</span>
            <span>Enquiries, Walk-Ins &amp; Trial CRM</span>
          </h1>
          <p class="text-xs text-slate-400 mt-0.5">
            Track prospective members, schedule free trials, and convert leads to active plans for <strong class="text-white">${escapeHtml(gym.gymName)}</strong>
          </p>
        </div>

        <div class="flex items-center gap-2 flex-wrap w-full sm:w-auto">
          <button type="button" id="btn-export-leads-csv" class="flex-1 sm:flex-none justify-center flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-white/10 transition-colors">
            <span class="material-symbols-outlined text-sm text-emerald-400">download</span>
            <span>Export CSV</span>
          </button>
          <button type="button" id="btn-open-add-lead" class="flex-1 sm:flex-none justify-center flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-500/20 transition-all">
            <span class="material-symbols-outlined text-sm">add</span>
            <span>Log New Enquiry</span>
          </button>
        </div>
      </div>

      <!-- KPI Strip -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div class="p-4 rounded-2xl bg-slate-900 border border-white/5">
          <div class="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Open Leads</div>
          <div class="text-2xl font-black text-white mt-1">${openCount}</div>
          <div class="text-[11px] text-cyan-400 mt-1">${dueFollowUps} due for follow-up today</div>
        </div>
        <div class="p-4 rounded-2xl bg-slate-900 border border-white/5">
          <div class="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Active Trials</div>
          <div class="text-2xl font-black text-amber-400 mt-1">${trialCount}</div>
          <div class="text-[11px] text-slate-400 mt-1">Scheduled / ongoing</div>
        </div>
        <div class="p-4 rounded-2xl bg-slate-900 border border-white/5">
          <div class="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Converted Members</div>
          <div class="text-2xl font-black text-emerald-400 mt-1">${convertedCount}</div>
          <div class="text-[11px] text-slate-400 mt-1">Joined paid plans</div>
        </div>
        <div class="p-4 rounded-2xl bg-slate-900 border border-white/5">
          <div class="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Conversion Rate</div>
          <div class="text-2xl font-black text-white mt-1 font-mono">${convRate}%</div>
          <div class="text-[11px] text-slate-400 mt-1">Out of ${allLeads.length} total enquiries</div>
        </div>
      </div>

      <!-- Filter Bar -->
      <div class="p-4 rounded-2xl bg-slate-900 border border-white/5 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
        <div class="flex items-center gap-1.5 flex-wrap">
          ${['all', 'new', 'contacted', 'trial', 'converted', 'lost'].map(st => {
            const label = st === 'all' ? `All (${allLeads.length})` : `${STATUS_META[st].label} (${allLeads.filter(l => l.status === st).length})`;
            const active = _leadStatusFilter === st;
            return `<button type="button" class="btn-lead-filter px-3 py-1.5 rounded-lg font-bold transition-colors ${active ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:text-white'}" data-status="${st}">${label}</button>`;
          }).join('')}
        </div>
        <div class="relative w-full md:w-64">
          <span class="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-base pointer-events-none">search</span>
          <input type="text" id="input-lead-search" value="${escapeHtml(_leadSearch)}" placeholder="Search lead name, phone, goal..." style="padding-left:2.25rem;" class="w-full pr-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-white focus:outline-none focus:border-emerald-500" />
        </div>
      </div>

      <!-- Leads Grid / List -->
      ${filtered.length === 0 ? `
        <div class="p-12 rounded-2xl bg-slate-900 border border-white/5 text-center text-slate-400 text-xs space-y-2">
          <span class="material-symbols-outlined text-4xl text-slate-600 block">inbox</span>
          <p class="font-semibold text-white">No enquiries match this filter.</p>
          <p>Log walk-in visitors, Instagram DMs, or free trial guests so your front desk never misses a follow-up.</p>
        </div>
      ` : `
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          ${filtered.map(l => {
            const meta = STATUS_META[l.status] || STATUS_META.new;
            const waLink = buildWhatsAppLink(l.phone, `Hi ${l.fullName}, thanks for visiting ${gym.gymName}! Would you like to book your workout trial or activate your membership plan today?`);
            const isOverdue = l.status !== 'converted' && l.status !== 'lost' && l.followUpDate && l.followUpDate <= todayStr;
            return `
              <div class="p-5 rounded-2xl bg-slate-900 border ${isOverdue ? 'border-amber-500/35' : 'border-white/5'} flex flex-col justify-between gap-4 shadow-md">
                <div class="space-y-2.5">
                  <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0">
                      <div class="flex items-center gap-2 flex-wrap">
                        <h3 class="text-sm font-bold text-white truncate">${escapeHtml(l.fullName)}</h3>
                        <span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-800 text-slate-300">${escapeHtml(l.source)}</span>
                      </div>
                      <div class="text-xs font-mono text-slate-400 mt-0.5 flex items-center gap-2 flex-wrap">
                        <span>${escapeHtml(l.phone)}</span>
                        ${l.email ? `<span>• ${escapeHtml(l.email)}</span>` : ''}
                      </div>
                    </div>
                    <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap shrink-0 ${meta.cls}">${meta.label}</span>
                  </div>

                  <div class="flex items-center gap-2 flex-wrap text-[11px]">
                    ${l.goal ? `<span class="px-2 py-1 rounded-lg bg-slate-950 border border-white/5 text-slate-300">Goal: <strong class="text-white">${escapeHtml(l.goal)}</strong></span>` : ''}
                    ${l.followUpDate ? `<span class="px-2 py-1 rounded-lg border ${isOverdue ? 'bg-amber-500/10 border-amber-500/30 text-amber-300 font-bold' : 'bg-slate-950 border-white/5 text-slate-300'}">Follow-Up: ${escapeHtml(l.followUpDate)}${isOverdue ? ' (Due)' : ''}</span>` : ''}
                    ${l.trialDate ? `<span class="px-2 py-1 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-cyan-300">Trial: ${escapeHtml(l.trialDate)}</span>` : ''}
                  </div>

                  ${l.notes ? `<p class="text-xs text-slate-300 bg-slate-950/60 p-2.5 rounded-xl border border-white/5 leading-relaxed">${escapeHtml(l.notes)}</p>` : ''}

                  ${l.convertedMemberId ? `
                    <div class="text-[11px] font-bold text-emerald-400 flex items-center gap-1">
                      <span class="material-symbols-outlined text-sm">verified</span>
                      <span>Converted to Member ID: ${escapeHtml(l.convertedMemberId)}</span>
                    </div>
                  ` : ''}
                </div>

                <div class="pt-3 border-t border-white/5 flex items-center justify-between gap-2 flex-wrap text-xs">
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <a href="tel:${escapeHtml(l.phone)}" class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold inline-flex items-center gap-1">
                      <span class="material-symbols-outlined text-sm text-cyan-400">call</span> Call
                    </a>
                    ${waLink ? `
                      <a href="${waLink}" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30 font-semibold inline-flex items-center gap-1">
                        <span class="material-symbols-outlined text-sm">chat</span> WhatsApp
                      </a>
                    ` : ''}
                    <select class="select-lead-status px-2 py-1.5 rounded-lg bg-slate-950 border border-white/10 text-[11px] text-slate-200 font-semibold" data-id="${escapeHtml(l.leadId)}">
                      ${Object.entries(STATUS_META).map(([k, v]) => `<option value="${k}" ${l.status === k ? 'selected' : ''}>${v.label}</option>`).join('')}
                    </select>
                  </div>

                  <div class="flex items-center gap-1.5">
                    ${l.status !== 'converted' && !isTrainer ? `
                      <button type="button" class="btn-convert-lead px-3 py-1.5 rounded-lg font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 whitespace-nowrap" data-id="${escapeHtml(l.leadId)}" data-name="${escapeHtml(l.fullName)}">
                        Convert →
                      </button>
                    ` : ''}
                    <button type="button" class="btn-edit-lead p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300" data-id="${escapeHtml(l.leadId)}" title="Edit Lead">
                      <span class="material-symbols-outlined text-sm">edit</span>
                    </button>
                    ${isOwner ? `
                      <button type="button" class="btn-delete-lead p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400" data-id="${escapeHtml(l.leadId)}" data-name="${escapeHtml(l.fullName)}" title="Delete Lead">
                        <span class="material-symbols-outlined text-sm">delete</span>
                      </button>
                    ` : ''}
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    </div>

    <!-- Add / Edit Lead Modal -->
    <div id="modal-lead-form" class="hidden fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm">
      <div class="bg-slate-900 border border-white/10 rounded-2xl w-full max-w-lg p-4 sm:p-6 shadow-2xl animate-scaleUp max-h-[90vh] overflow-y-auto">
        <div class="flex items-center justify-between pb-3 border-b border-white/5 mb-4">
          <h3 id="lead-modal-title" class="text-base font-bold text-white">Log New Enquiry</h3>
          <button type="button" class="btn-close-lead-modal text-slate-400 hover:text-white">
            <span class="material-symbols-outlined">close</span>
          </button>
        </div>
        <form id="form-save-lead" class="space-y-3.5 text-xs">
          <input type="hidden" id="lead-form-id" />
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-slate-300 font-semibold mb-1">Full Name *</label>
              <input type="text" id="lead-form-name" required maxlength="100" placeholder="e.g. Rohan Kulkarni" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-white" />
            </div>
            <div>
              <label class="block text-slate-300 font-semibold mb-1">Phone *</label>
              <input type="tel" id="lead-form-phone" required maxlength="25" placeholder="+91 98..." class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-white font-mono" />
            </div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-slate-300 font-semibold mb-1">Email (optional)</label>
              <input type="email" id="lead-form-email" maxlength="120" placeholder="rohan@email.com" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-white" />
            </div>
            <div>
              <label class="block text-slate-300 font-semibold mb-1">Source</label>
              <select id="lead-form-source" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-white">
                <option value="Walk-In">Walk-In</option>
                <option value="Instagram">Instagram</option>
                <option value="Referral">Referral</option>
                <option value="Website">Website</option>
                <option value="Phone Call">Phone Call</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label class="block text-slate-300 font-semibold mb-1">Status</label>
              <select id="lead-form-status" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-white">
                <option value="new">New Enquiry</option>
                <option value="contacted">Contacted</option>
                <option value="trial">Trial Pass</option>
                <option value="lost">Not Interested</option>
              </select>
            </div>
            <div>
              <label class="block text-slate-300 font-semibold mb-1">Follow-Up Date</label>
              <input type="date" id="lead-form-followup" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-white font-mono" />
            </div>
            <div>
              <label class="block text-slate-300 font-semibold mb-1">Trial Pass Date</label>
              <input type="date" id="lead-form-trial" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-white font-mono" />
            </div>
          </div>
          <div>
            <label class="block text-slate-300 font-semibold mb-1">Fitness Goal / Interest</label>
            <input type="text" id="lead-form-goal" maxlength="150" placeholder="e.g. Weight loss + evening batch" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-white" />
          </div>
          <div>
            <label class="block text-slate-300 font-semibold mb-1">Notes</label>
            <textarea id="lead-form-notes" rows="2" maxlength="600" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-white"></textarea>
          </div>
          <div class="pt-2 border-t border-white/5 flex justify-end gap-2">
            <button type="button" class="btn-close-lead-modal px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-semibold">Cancel</button>
            <button type="submit" class="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold">Save Enquiry</button>
          </div>
        </form>
      </div>
    </div>

    <!-- Convert Lead to Member Modal -->
    <div id="modal-convert-lead" class="hidden fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm">
      <div class="bg-slate-900 border border-emerald-500/30 rounded-2xl w-full max-w-md p-4 sm:p-6 shadow-2xl animate-scaleUp max-h-[90vh] overflow-y-auto">
        <div class="flex items-center justify-between pb-3 border-b border-white/5 mb-4">
          <div>
            <h3 class="text-base font-bold text-white">Convert Lead to Member</h3>
            <p id="convert-lead-subtitle" class="text-xs text-slate-400"></p>
          </div>
          <button type="button" class="btn-close-convert-modal text-slate-400 hover:text-white p-1">
            <span class="material-symbols-outlined">close</span>
          </button>
        </div>
        <form id="form-convert-lead" class="space-y-3.5 text-xs">
          <input type="hidden" id="convert-lead-id" />
          <div>
            <label class="block text-slate-300 font-semibold mb-1">Membership Plan</label>
            <select id="convert-lead-plan" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-white">
              <option value="">Enroll without plan yet</option>
              ${plans.map(p => `<option value="${p.planId}" data-price="${Math.round((p.price || 0) / 100)}">${escapeHtml(p.name)} — ₹${Math.round((p.price || 0) / 100).toLocaleString('en-IN')}</option>`).join('')}
            </select>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-slate-300 font-semibold mb-1">Paid Now (₹)</label>
              <input type="number" id="convert-lead-paid" min="0" value="0" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-white font-mono" />
            </div>
            <div>
              <label class="block text-slate-300 font-semibold mb-1">Mode &amp; Gender</label>
              <div class="flex gap-1.5">
                <select id="convert-lead-mode" class="w-1/2 px-2 py-2 bg-slate-950 border border-white/10 rounded-xl text-white">
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Card">Card</option>
                </select>
                <select id="convert-lead-gender" class="w-1/2 px-2 py-2 bg-slate-950 border border-white/10 rounded-xl text-white">
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </div>
            </div>
          </div>
          <div class="pt-2 border-t border-white/5 flex flex-wrap justify-end gap-2">
            <button type="button" class="btn-close-convert-modal px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-semibold">Cancel</button>
            <button type="submit" class="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold">Convert &amp; Enroll</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

export function initLeadsEvents() {
  const leadModal = document.getElementById('modal-lead-form');
  const convertModal = document.getElementById('modal-convert-lead');

  document.querySelectorAll('.btn-lead-filter').forEach(btn => {
    btn.addEventListener('click', () => {
      _leadStatusFilter = btn.dataset.status || 'all';
      window.fitpulseRefreshView?.();
    });
  });

  document.getElementById('input-lead-search')?.addEventListener('input', (e) => {
    _leadSearch = e.target.value || '';
    const cursorPos = e.target.selectionStart;
    window.fitpulseRefreshView?.();
    const el = document.getElementById('input-lead-search');
    if (el) {
      el.focus();
      try { el.setSelectionRange(cursorPos, cursorPos); } catch (_) {}
    }
  });

  document.getElementById('btn-export-leads-csv')?.addEventListener('click', () => {
    store.exportLeadsCSV();
    showToast('Enquiries & Leads exported to CSV.', 'success');
  });

  document.getElementById('btn-open-add-lead')?.addEventListener('click', () => {
    document.getElementById('lead-modal-title').textContent = 'Log New Enquiry';
    document.getElementById('lead-form-id').value = '';
    document.getElementById('form-save-lead')?.reset();
    leadModal?.classList.remove('hidden');
  });

  document.querySelectorAll('.btn-edit-lead').forEach(btn => {
    btn.addEventListener('click', () => {
      const lead = store.getLeads().find(l => l.leadId === btn.dataset.id);
      if (!lead) return;
      document.getElementById('lead-modal-title').textContent = 'Edit Enquiry Details';
      document.getElementById('lead-form-id').value = lead.leadId;
      document.getElementById('lead-form-name').value = lead.fullName || '';
      document.getElementById('lead-form-phone').value = lead.phone || '';
      document.getElementById('lead-form-email').value = lead.email || '';
      document.getElementById('lead-form-source').value = lead.source || 'Walk-In';
      document.getElementById('lead-form-status').value = lead.status === 'converted' ? 'trial' : (lead.status || 'new');
      document.getElementById('lead-form-followup').value = lead.followUpDate || '';
      document.getElementById('lead-form-trial').value = lead.trialDate || '';
      document.getElementById('lead-form-goal').value = lead.goal || '';
      document.getElementById('lead-form-notes').value = lead.notes || '';
      leadModal?.classList.remove('hidden');
    });
  });

  document.querySelectorAll('.btn-close-lead-modal').forEach(b => b.addEventListener('click', () => leadModal?.classList.add('hidden')));
  leadModal?.addEventListener('click', e => { if (e.target === leadModal) leadModal.classList.add('hidden'); });

  document.getElementById('form-save-lead')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = e.currentTarget?.querySelector('button[type="submit"]');
    const id = document.getElementById('lead-form-id')?.value;
    const payload = {
      fullName: document.getElementById('lead-form-name').value.trim(),
      phone: document.getElementById('lead-form-phone').value.trim(),
      email: document.getElementById('lead-form-email').value.trim(),
      source: document.getElementById('lead-form-source').value,
      status: document.getElementById('lead-form-status').value,
      followUpDate: document.getElementById('lead-form-followup').value,
      trialDate: document.getElementById('lead-form-trial').value,
      goal: document.getElementById('lead-form-goal').value.trim(),
      notes: document.getElementById('lead-form-notes').value.trim()
    };
    const origText = submitBtn?.textContent;
    if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Saving...'; }
    try {
      if (id) {
        await store.updateLead(id, payload);
        showToast('Enquiry updated!', 'success');
      } else {
        await store.addLead(payload);
        showToast('New enquiry logged!', 'success');
      }
      leadModal?.classList.add('hidden');
      window.fitpulseRefreshView?.();
    } catch (err) {
      showToast(err.message, 'error');
      if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = origText; }
    }
  });

  document.querySelectorAll('.select-lead-status').forEach(sel => {
    sel.addEventListener('change', async () => {
      try {
        await store.updateLead(sel.dataset.id, { status: sel.value });
        showToast('Lead status updated.', 'info');
        window.fitpulseRefreshView?.();
      } catch (err) {
        showToast(err.message || 'Could not update lead status.', 'error');
        window.fitpulseRefreshView?.();
      }
    });
  });

  document.querySelectorAll('.btn-delete-lead').forEach(btn => {
    btn.addEventListener('click', async () => {
      const ok = await window.showConfirmModal?.({
        title: `Delete Enquiry (${btn.dataset.name})?`,
        message: 'This removes the prospect record permanently.',
        confirmLabel: 'Delete Enquiry',
        dangerous: true
      });
      if (!ok) return;
      try {
        await store.deleteLead(btn.dataset.id);
        showToast('Enquiry deleted.', 'warning');
        window.fitpulseRefreshView?.();
      } catch (err) {
        showToast(err.message || 'Could not delete enquiry.', 'error');
      }
    });
  });

  document.querySelectorAll('.btn-convert-lead').forEach(btn => {
    btn.addEventListener('click', () => {
      document.getElementById('convert-lead-id').value = btn.dataset.id;
      document.getElementById('convert-lead-subtitle').textContent = `Converting: ${btn.dataset.name}`;
      const planSelect = document.getElementById('convert-lead-plan');
      const opt = planSelect?.selectedOptions[0];
      document.getElementById('convert-lead-paid').value = opt?.getAttribute('data-price') || '0';
      convertModal?.classList.remove('hidden');
    });
  });

  document.getElementById('convert-lead-plan')?.addEventListener('change', (e) => {
    const opt = e.target.selectedOptions[0];
    document.getElementById('convert-lead-paid').value = opt?.getAttribute('data-price') || '0';
  });

  document.querySelectorAll('.btn-close-convert-modal').forEach(b => b.addEventListener('click', () => convertModal?.classList.add('hidden')));
  convertModal?.addEventListener('click', e => { if (e.target === convertModal) convertModal.classList.add('hidden'); });

  document.getElementById('form-convert-lead')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = e.currentTarget?.querySelector('button[type="submit"]');
    const leadId = document.getElementById('convert-lead-id')?.value;
    const planId = document.getElementById('convert-lead-plan')?.value || '';
    const paidRupees = parseFloat(document.getElementById('convert-lead-paid')?.value || '0') || 0;
    const paymentMethod = document.getElementById('convert-lead-mode')?.value || 'UPI';
    const gender = document.getElementById('convert-lead-gender')?.value || 'male';
    const origText = submitBtn?.textContent;
    if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Enrolling...'; }
    try {
      const member = await store.convertLeadToMember(leadId, {
        planId,
        paidPaise: Math.round(paidRupees * 100),
        paymentMethod,
        gender
      });
      convertModal?.classList.add('hidden');
      showToast(`${member.fullName} enrolled as Member ${member.memberId}!`, 'success');
      window.fitpulseRefreshView?.();
    } catch (err) {
      showToast(err.message, 'error');
      if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = origText; }
    }
  });
}
