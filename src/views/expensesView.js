import { store } from '../services/store.js';
import { escapeHtml } from '../utils/media.js';

export function renderExpenses() {
  const gym = store.getActiveGym();
  const expenses = store.getExpenses();
  const report = store.getFinancialReport();

  return `
    <div class="flex flex-col w-full gap-6 pb-12 animate-fadeIn">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 rounded-2xl bg-slate-900 border border-white/5">
        <div>
          <h1 class="text-lg sm:text-xl font-bold text-white tracking-tight">Facility Expenses &amp; Net Collections</h1>
          <p class="text-xs text-slate-400">
            Log facility operating costs and monitor profitability for <strong class="text-white">${escapeHtml(gym.gymName)}</strong>
          </p>
        </div>

        <button id="btn-open-add-expense" class="w-full sm:w-auto justify-center flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-slate-950 bg-emerald-500 hover:bg-emerald-400 shadow-md shadow-emerald-500/20 active:scale-95 transition-all">
          <span class="material-symbols-outlined text-base">receipt</span>
          <span>Record New Expense</span>
        </button>
      </div>

      <!-- Financial Balance Summary -->
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div class="bg-slate-900 border border-white/5 p-4 sm:p-5 rounded-2xl">
          <span class="text-xs uppercase tracking-wider text-slate-400 font-bold">Total Confirmed Collections</span>
          <div class="text-2xl font-black text-emerald-400 font-mono mt-1">₹${report.grossCollectionsRupees.toLocaleString('en-IN')}</div>
          <div class="text-[11px] text-slate-400 mt-2">Member payments received</div>
        </div>

        <div class="bg-slate-900 border border-white/5 p-4 sm:p-5 rounded-2xl">
          <span class="text-xs uppercase tracking-wider text-slate-400 font-bold">Total Expenses Outflow</span>
          <div class="text-2xl font-black text-rose-400 font-mono mt-1">₹${report.totalExpensesRupees.toLocaleString('en-IN')}</div>
          <div class="text-[11px] text-slate-400 mt-2">${expenses.length} operating vouchers logged</div>
        </div>

        <div class="bg-slate-900 border border-white/5 p-4 sm:p-5 rounded-2xl">
          <span class="text-xs uppercase tracking-wider text-slate-400 font-bold">Estimated Net Profit</span>
          <div class="text-2xl font-black ${report.netCollectionsRupees >= 0 ? 'text-emerald-400' : 'text-rose-400'} font-mono mt-1">
            ${report.netCollectionsRupees >= 0 ? '₹' + report.netCollectionsRupees.toLocaleString('en-IN') : '-₹' + Math.abs(report.netCollectionsRupees).toLocaleString('en-IN')}
          </div>
          <div class="text-[11px] ${report.netCollectionsRupees >= 0 ? 'text-slate-400' : 'text-rose-400 font-semibold'} mt-2">
            ${report.netCollectionsRupees >= 0 ? 'Collections minus expenses' : 'Operating deficit (expenses > revenue)'}
          </div>
        </div>
      </div>

      <!-- Expenses Ledger Table -->
      <div class="bg-slate-900 border border-white/5 rounded-2xl p-4 sm:p-6 shadow-md">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/5 mb-4">
          <h3 class="text-base font-bold text-white flex items-center gap-2">
            <span class="material-symbols-outlined text-emerald-400">payments</span>
            <span>Recorded Expense Vouchers</span>
          </h3>
          <div class="flex items-center justify-between sm:justify-end gap-2">
            <select id="filter-expense-category" class="flex-1 sm:flex-none px-3 py-1.5 bg-slate-950 border border-white/10 rounded-xl text-xs text-slate-300 focus:outline-none">
              <option value="">All Categories</option>
              <option value="Rent">Rent</option>
              <option value="Utilities">Utilities</option>
              <option value="Salary">Salary</option>
              <option value="Maintenance">Maintenance</option>
              <option value="Equipment">Equipment</option>
              <option value="Marketing">Marketing</option>
              <option value="Other">Other</option>
            </select>
            <span class="text-xs text-slate-400 font-mono shrink-0">${expenses.length} vouchers</span>
          </div>
        </div>

        <!-- Mobile Expense Voucher Cards -->
        <div class="md:hidden space-y-2.5">
          ${expenses.map(exp => `
            <div class="expense-row p-3.5 rounded-xl bg-slate-950/70 border border-white/10 space-y-2" data-category="${escapeHtml(exp.category)}">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="flex items-center gap-2 flex-wrap">
                    <span class="px-2 py-0.5 rounded text-[11px] font-bold bg-slate-800 text-slate-200 border border-white/5">${escapeHtml(exp.category)}</span>
                    <span class="text-[11px] font-mono text-slate-400">${escapeHtml(exp.expenseDate)}</span>
                  </div>
                  <div class="text-xs text-slate-200 font-medium mt-1.5 break-words">${escapeHtml(exp.note)}</div>
                </div>
                <div class="text-right shrink-0">
                  <div class="font-mono font-bold text-sm text-rose-400">₹${(exp.amount / 100).toLocaleString('en-IN')}</div>
                </div>
              </div>
              <div class="flex items-center justify-between pt-2 border-t border-white/5 text-[11px] text-slate-400">
                <span class="truncate">By: ${escapeHtml(exp.createdBy)}</span>
                <div class="flex items-center gap-1.5 shrink-0">
                  <button class="btn-edit-expense p-1.5 rounded-lg bg-slate-800 hover:bg-cyan-950/40 text-slate-300 hover:text-cyan-400 transition-colors" data-id="${escapeHtml(exp.expenseId)}" title="Edit">
                    <span class="material-symbols-outlined text-sm">edit</span>
                  </button>
                  <button class="btn-delete-expense p-1.5 rounded-lg bg-slate-800 hover:bg-rose-950/40 text-slate-300 hover:text-rose-400 transition-colors" data-id="${escapeHtml(exp.expenseId)}" title="Delete">
                    <span class="material-symbols-outlined text-sm">delete</span>
                  </button>
                </div>
              </div>
            </div>
          `).join('')}
        </div>

        <!-- Desktop Table -->
        <div class="hidden md:block overflow-x-auto">
          <table class="w-full text-left text-sm">
            <thead>
              <tr class="text-xs text-slate-400 uppercase tracking-wider border-b border-white/5">
                <th class="py-3 px-3">Date</th>
                <th class="py-3 px-3">Category</th>
                <th class="py-3 px-3">Note / Details</th>
                <th class="py-3 px-3">Amount</th>
                <th class="py-3 px-3">Recorded By</th>
                <th class="py-3 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-white/5">
              ${expenses.map(exp => `
                <tr class="expense-row hover:bg-slate-800/40 transition-colors" data-category="${escapeHtml(exp.category)}">
                  <td class="py-3 px-3 text-xs font-mono text-slate-400 whitespace-nowrap">${escapeHtml(exp.expenseDate)}</td>
                  <td class="py-3 px-3">
                    <span class="px-2 py-0.5 rounded text-[11px] font-bold bg-slate-800 text-slate-200 border border-white/5">
                      ${escapeHtml(exp.category)}
                    </span>
                  </td>
                  <td class="py-3 px-3 text-xs text-slate-300 font-medium">${escapeHtml(exp.note)}</td>
                  <td class="py-3 px-3 font-mono font-bold text-rose-400">
                    ₹${(exp.amount / 100).toLocaleString('en-IN')}
                  </td>
                  <td class="py-3 px-3 text-xs text-slate-400">${escapeHtml(exp.createdBy)}</td>
                  <td class="py-3 px-3 text-right">
                    <div class="flex items-center justify-end gap-1.5">
                      <button class="btn-edit-expense p-1.5 rounded-lg bg-slate-800 hover:bg-cyan-950/40 text-slate-400 hover:text-cyan-400 transition-colors" data-id="${escapeHtml(exp.expenseId)}" title="Edit">
                        <span class="material-symbols-outlined text-sm">edit</span>
                      </button>
                      <button class="btn-delete-expense p-1.5 rounded-lg bg-slate-800 hover:bg-rose-950/40 text-slate-400 hover:text-rose-400 transition-colors" data-id="${escapeHtml(exp.expenseId)}" title="Delete">
                        <span class="material-symbols-outlined text-sm">delete</span>
                      </button>
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Add / Edit Expense Modal -->
      <div id="modal-add-expense" class="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 hidden flex items-center justify-center p-3 sm:p-4">
        <div class="bg-slate-900 border border-white/10 rounded-2xl p-4 sm:p-6 max-w-md w-full shadow-2xl max-h-[90vh] overflow-y-auto">
          <div class="flex items-center justify-between pb-3 border-b border-white/5 mb-4">
            <h3 class="text-base font-bold text-white flex items-center gap-2">
              <span class="material-symbols-outlined text-emerald-400">receipt_long</span>
              <span id="expense-modal-title">Record Expense Voucher</span>
            </h3>
            <button id="btn-close-expense-modal" class="text-slate-400 hover:text-white p-1">
              <span class="material-symbols-outlined">close</span>
            </button>
          </div>

          <form id="form-new-expense" class="flex flex-col gap-3.5 text-xs">
            <input type="hidden" id="edit-expense-id" value="" />
            <div>
              <label class="block text-slate-300 font-semibold mb-1">Expense Category *</label>
              <select id="expense-category" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500">
                <option value="Rent">Facility Rent</option>
                <option value="Utilities">Electricity & Utilities</option>
                <option value="Salary">Trainer & Staff Salaries</option>
                <option value="Maintenance">Equipment Repairs & Maintenance</option>
                <option value="Equipment">New Gym Equipment Purchase</option>
                <option value="Marketing">Marketing & Advertising</option>
                <option value="Other">Other Expenses</option>
              </select>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Amount (₹) *</label>
                <input type="number" id="expense-amount" required placeholder="5000" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white font-mono focus:outline-none focus:border-emerald-500"/>
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Expense Date *</label>
                <input type="date" id="expense-date" value="${new Date().toISOString().split('T')[0]}" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500"/>
              </div>
            </div>

            <div>
              <label class="block text-slate-300 font-semibold mb-1">Expense Description / Note *</label>
              <input type="text" id="expense-note" required placeholder="e.g. Paid trainer monthly honorarium" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-lg text-white focus:outline-none focus:border-emerald-500"/>
            </div>

            <div class="pt-3 border-t border-white/5 flex items-center justify-end gap-2 mt-2">
              <button type="button" id="btn-cancel-expense-modal" class="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 font-semibold">
                Cancel
              </button>
              <button type="submit" id="btn-submit-expense" class="px-5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold shadow-md shadow-emerald-500/20">
                Record Expense
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `;
}

export function initExpensesEvents() {
  const modal = document.getElementById('modal-add-expense');
  const btnOpen = document.getElementById('btn-open-add-expense');
  const btnClose = document.getElementById('btn-close-expense-modal');
  const btnCancel = document.getElementById('btn-cancel-expense-modal');
  const form = document.getElementById('form-new-expense');

  const openM = () => modal?.classList.remove('hidden');
  const closeM = () => modal?.classList.add('hidden');

  btnOpen?.addEventListener('click', () => {
    form?.reset();
    document.getElementById('edit-expense-id').value = '';
    document.getElementById('expense-date').value = new Date().toISOString().split('T')[0];
    document.getElementById('expense-modal-title').textContent = 'Record Expense Voucher';
    document.getElementById('btn-submit-expense').textContent = 'Record Expense';
    openM();
  });
  btnClose?.addEventListener('click', closeM);
  btnCancel?.addEventListener('click', closeM);

  // Category Filter
  document.getElementById('filter-expense-category')?.addEventListener('change', (e) => {
    const cat = e.target.value;
    document.querySelectorAll('.expense-row').forEach(row => {
      row.style.display = !cat || row.dataset.category === cat ? '' : 'none';
    });
  });

  // Backdrop click to close
  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeM();
    });
  }

  document.querySelectorAll('.btn-edit-expense').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-id');
      const exp = store.getExpenses().find(item => item.expenseId === id);
      if (!exp) return;
      document.getElementById('edit-expense-id').value = exp.expenseId;
      document.getElementById('expense-category').value = exp.category;
      document.getElementById('expense-amount').value = Math.round((exp.amount || 0) / 100);
      document.getElementById('expense-date').value = exp.expenseDate;
      document.getElementById('expense-note').value = exp.note || '';
      document.getElementById('expense-modal-title').textContent = 'Edit Expense Voucher';
      document.getElementById('btn-submit-expense').textContent = 'Save Changes';
      openM();
    });
  });

  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = document.getElementById('btn-submit-expense');
      const editId = document.getElementById('edit-expense-id')?.value;
      const category = document.getElementById('expense-category')?.value;
      const amountRupees = parseFloat(document.getElementById('expense-amount')?.value) || 0;
      const expenseDate = document.getElementById('expense-date')?.value;
      const note = document.getElementById('expense-note')?.value;

      const origText = submitBtn?.textContent;
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Saving...';
      }

      try {
        if (editId) {
          await store.updateExpense(editId, {
            category,
            amount: Math.round(amountRupees * 100),
            expenseDate,
            note
          });
          showToast(`Expense Updated: ₹${amountRupees} (${category})`, 'success');
        } else {
          await store.addExpense({
            category,
            amount: Math.round(amountRupees * 100),
            expenseDate,
            note
          });
          showToast(`Expense Logged: ₹${amountRupees} for ${category}`, 'success');
        }
        closeM();
        window.fitpulseRefreshView?.();
      } catch (err) {
        showToast(err.message || 'Could not save expense voucher.', 'error');
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = origText;
        }
      }
    });
  }

  document.querySelectorAll('.btn-delete-expense').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-id');
      const ok = await window.showConfirmModal?.({
        title: 'Delete Expense Voucher',
        message: 'Permanently delete this facility expense voucher from financial calculations?',
        confirmLabel: 'Delete Expense',
        dangerous: true
      });
      if (!ok) return;
      try {
        await store.deleteExpense(id);
        showToast('Expense record deleted', 'info');
        window.fitpulseRefreshView?.();
      } catch (err) {
        showToast(err.message || 'Could not delete expense.', 'error');
      }
    });
  });
}
