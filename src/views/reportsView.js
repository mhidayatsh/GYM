import { store } from '../services/store.js';
import { hasFeature } from '../config/features.js';

export function renderReports() {
  const gym = store.getActiveGym();
  const report = store.getFinancialReport();
  const members = store.getMembers();
  const payments = store.getPayments();
  const canExportCSV = hasFeature('csvExport', gym);

  return `
    <div class="flex flex-col w-full gap-6 pb-12 animate-fadeIn">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-slate-900 border border-white/5">
        <div>
          <h1 class="text-xl font-bold text-white tracking-tight">Executive Reports & Data Export</h1>
          <p class="text-xs text-slate-400">
            Reconcile collections, breakdown payment modes, and export audit files for <strong class="text-white">${gym.gymName}</strong>
          </p>
        </div>

        <!-- CSV Export Buttons -->
        <div class="flex items-center gap-2 flex-wrap">
          ${canExportCSV ? `
          <button id="btn-export-members-csv" class="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-white/10 transition-colors">
            <span class="material-symbols-outlined text-sm text-emerald-400">download</span>
            <span>Members CSV</span>
          </button>
          <button id="btn-export-attendance-csv" class="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-white/10 transition-colors">
            <span class="material-symbols-outlined text-sm text-cyan-400">download</span>
            <span>Attendance CSV</span>
          </button>
          <button id="btn-export-payments-csv" class="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-white/10 transition-colors">
            <span class="material-symbols-outlined text-sm text-amber-400">download</span>
            <span>Payments CSV</span>
          </button>
          ` : `
          <div class="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-800/60 text-slate-500 border border-white/5">
            <span class="material-symbols-outlined text-sm">lock</span>
            <span>CSV Export — Professional Plan & above</span>
          </div>
          `}
        </div>
      </div>

      <!-- Financial Snapshot -->
      <div class="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div class="bg-slate-900 border border-white/5 p-5 rounded-2xl">
          <span class="text-xs uppercase tracking-wider text-slate-400 font-bold">Gross Collections</span>
          <div class="text-2xl font-black text-white font-mono mt-1">₹${report.grossCollectionsRupees.toLocaleString('en-IN')}</div>
          <div class="text-xs text-emerald-400 mt-2 font-semibold">100% confirmed receipts</div>
        </div>

        <div class="bg-slate-900 border border-white/5 p-5 rounded-2xl">
          <span class="text-xs uppercase tracking-wider text-slate-400 font-bold">Total Expenses</span>
          <div class="text-2xl font-black text-rose-400 font-mono mt-1">₹${report.totalExpensesRupees.toLocaleString('en-IN')}</div>
          <div class="text-xs text-slate-400 mt-2">Facility operations</div>
        </div>

        <div class="bg-slate-900 border border-white/5 p-5 rounded-2xl">
          <span class="text-xs uppercase tracking-wider text-slate-400 font-bold">Net Profit</span>
          <div class="text-2xl font-black ${report.netCollectionsRupees >= 0 ? 'text-emerald-400' : 'text-rose-400'} font-mono mt-1">
            ${report.netCollectionsRupees >= 0 ? '₹' + report.netCollectionsRupees.toLocaleString('en-IN') : '-₹' + Math.abs(report.netCollectionsRupees).toLocaleString('en-IN')}
          </div>
          <div class="text-xs ${report.netCollectionsRupees >= 0 ? 'text-slate-400' : 'text-rose-400 font-semibold'} mt-2">
            ${report.netCollectionsRupees >= 0 ? 'Operating profit' : 'Operating deficit'}
          </div>
        </div>

        <div class="bg-slate-900 border border-white/5 p-5 rounded-2xl">
          <span class="text-xs uppercase tracking-wider text-slate-400 font-bold">Unpaid Dues</span>
          <div class="text-2xl font-black text-amber-400 font-mono mt-1">₹${report.pendingDuesRupees.toLocaleString('en-IN')}</div>
          <div class="text-xs text-slate-400 mt-2">To be collected</div>
        </div>
      </div>

      <!-- Payment Method Breakdown -->
      <div class="bg-slate-900 border border-white/5 rounded-2xl p-6 shadow-md">
        <h3 class="text-base font-bold text-white mb-4 flex items-center gap-2">
          <span class="material-symbols-outlined text-emerald-400">pie_chart</span>
          <span>Payment Channel Breakdown</span>
        </h3>

        <div class="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div class="p-4 rounded-xl bg-slate-950/70 border border-white/5">
            <span class="text-xs font-semibold text-slate-400 block mb-1">UPI / QR Scan</span>
            <div class="text-xl font-black text-emerald-400 font-mono">
              ₹${((report.methodBreakdown.UPI || 0) / 100).toLocaleString('en-IN')}
            </div>
          </div>

          <div class="p-4 rounded-xl bg-slate-950/70 border border-white/5">
            <span class="text-xs font-semibold text-slate-400 block mb-1">Cash Counter</span>
            <div class="text-xl font-black text-slate-200 font-mono">
              ₹${((report.methodBreakdown.Cash || 0) / 100).toLocaleString('en-IN')}
            </div>
          </div>

          <div class="p-4 rounded-xl bg-slate-950/70 border border-white/5">
            <span class="text-xs font-semibold text-slate-400 block mb-1">Credit / Debit Card</span>
            <div class="text-xl font-black text-cyan-400 font-mono">
              ₹${((report.methodBreakdown.Card || 0) / 100).toLocaleString('en-IN')}
            </div>
          </div>

          <div class="p-4 rounded-xl bg-slate-950/70 border border-white/5">
            <span class="text-xs font-semibold text-slate-400 block mb-1">Bank Transfer</span>
            <div class="text-xl font-black text-indigo-400 font-mono">
              ₹${((report.methodBreakdown['Bank Transfer'] || 0) / 100).toLocaleString('en-IN')}
            </div>
          </div>
        </div>
      </div>

      <!-- Recent Transactions Audit Log -->
      <div class="bg-slate-900 border border-white/5 rounded-2xl p-6 shadow-md">
        <h3 class="text-base font-bold text-white mb-4 flex items-center gap-2">
          <span class="material-symbols-outlined text-emerald-400">receipt</span>
          <span>Recent Receipts Reconciled</span>
        </h3>

        <div class="overflow-x-auto">
          <table class="w-full text-left text-sm">
            <thead>
              <tr class="text-xs text-slate-400 uppercase tracking-wider border-b border-white/5">
                <th class="py-3 px-3">Receipt No</th>
                <th class="py-3 px-3">Date</th>
                <th class="py-3 px-3">Member</th>
                <th class="py-3 px-3">Amount</th>
                <th class="py-3 px-3">Channel</th>
                <th class="py-3 px-3">Reference</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-white/5">
              ${payments.map(p => `
                <tr class="hover:bg-slate-800/40 transition-colors">
                  <td class="py-3 px-3 font-mono text-xs font-bold text-emerald-400">${p.receiptNo}</td>
                  <td class="py-3 px-3 text-xs text-slate-400 whitespace-nowrap">${p.paidAt}</td>
                  <td class="py-3 px-3 font-semibold text-white">${p.memberName}</td>
                  <td class="py-3 px-3 font-mono font-bold text-white">₹${(p.amount / 100).toLocaleString('en-IN')}</td>
                  <td class="py-3 px-3 text-xs text-slate-300">${p.method}</td>
                  <td class="py-3 px-3 font-mono text-xs text-slate-500">${p.reference || 'DIRECT'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

export function initReportsEvents() {
  const gym = store.getActiveGym();
  const canExportCSV = hasFeature('csvExport', gym);

  const csvGuard = (action) => {
    if (!canExportCSV) {
      showToast('CSV Export requires Professional plan or higher. Contact sales@fitpulse.app to upgrade.', 'warning', 5000);
      return;
    }
    action();
  };

  document.getElementById('btn-export-members-csv')?.addEventListener('click', () => {
    csvGuard(() => { store.exportMembersCSV(); showToast('Members CSV exported!', 'success'); });
  });

  document.getElementById('btn-export-attendance-csv')?.addEventListener('click', () => {
    csvGuard(() => { store.exportAttendanceCSV(); showToast('Attendance CSV exported!', 'success'); });
  });

  document.getElementById('btn-export-payments-csv')?.addEventListener('click', () => {
    csvGuard(() => { store.exportPaymentsCSV(); showToast('Payments CSV exported!', 'success'); });
  });
}
