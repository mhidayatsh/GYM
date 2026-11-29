import { store } from '../services/store.js';
import { hasFeature } from '../config/features.js';
import { escapeHtml } from '../utils/media.js';
import { formatDurationCompact } from '../utils/sessionTimer.js';

let _reportStart = '';
let _reportEnd = '';

export function renderReports() {
  const gym = store.getActiveGym();
  const dateRange = (_reportStart || _reportEnd) ? { start: _reportStart, end: _reportEnd } : null;
  const report = store.getFinancialReport(dateRange);
  const payments = store.getPayments(null, dateRange);
  const expenses = store.getExpenses(dateRange);
  const attendance = store.getAttendanceHistory(null, dateRange);
  const attAnalytics = store.getAttendanceAnalytics(dateRange);
  const atRiskCount = store.getAtRiskMembers(14).length;
  const canExportCSV = hasFeature('csvExport', gym);
  const hasAdvanced = hasFeature('advancedAnalytics', gym);
  const maxPeakBucket = Math.max(1, ...attAnalytics.hourlyBuckets.map(b => b.count));

  const channelList = [
    { label: 'UPI / QR Scan', val: (report.methodBreakdown.UPI || 0) / 100, color: '#10b981', textCls: 'text-emerald-400' },
    { label: 'Cash Counter', val: (report.methodBreakdown.Cash || 0) / 100, color: '#cbd5e1', textCls: 'text-slate-200' },
    { label: 'Credit / Debit Card', val: (report.methodBreakdown.Card || 0) / 100, color: '#06b6d4', textCls: 'text-cyan-400' },
    { label: 'Bank Transfer', val: (report.methodBreakdown['Bank Transfer'] || 0) / 100, color: '#818cf8', textCls: 'text-indigo-400' }
  ];
  const maxChannel = Math.max(1, ...channelList.map(c => c.val));
  const revVsExpMax = Math.max(1, report.grossCollectionsRupees, report.totalExpensesRupees);

  return `
    <div class="flex flex-col w-full gap-6 pb-12 animate-fadeIn">
      <!-- Header -->
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 sm:p-5 rounded-2xl bg-slate-900 border border-white/5">
        <div>
          <h1 class="text-lg sm:text-xl font-bold text-white tracking-tight">Executive Reports &amp; Data Export</h1>
          <p class="text-xs text-slate-400">
            Reconcile collections, expenses, and attendance analytics for <strong class="text-white">${escapeHtml(gym.gymName)}</strong>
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
          <button id="btn-export-expenses-csv" class="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-white/10 transition-colors">
            <span class="material-symbols-outlined text-sm text-rose-400">download</span>
            <span>Expenses CSV</span>
          </button>
          ` : `
          <div class="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-800/60 text-slate-500 border border-white/5">
            <span class="material-symbols-outlined text-sm">lock</span>
            <span>CSV Export — Professional Plan &amp; above</span>
          </div>
          `}
        </div>
      </div>

      <!-- Date Range Filter Bar -->
      <div class="p-3.5 sm:p-4 rounded-2xl bg-slate-900 border border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="text-slate-400 font-bold uppercase tracking-wider text-[10px]">Period:</span>
          <button type="button" class="btn-report-preset px-3 py-1.5 rounded-lg font-semibold ${!_reportStart && !_reportEnd ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-slate-800 text-slate-300'}" data-preset="all">All Time</button>
          <button type="button" class="btn-report-preset px-3 py-1.5 rounded-lg font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300" data-preset="month">This Month</button>
          <button type="button" class="btn-report-preset px-3 py-1.5 rounded-lg font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300" data-preset="30d">Last 30 Days</button>
        </div>
        <div class="flex items-center gap-2 flex-wrap w-full md:w-auto">
          <input type="date" id="report-date-start" value="${escapeHtml(_reportStart)}" class="flex-1 min-w-0 sm:flex-none px-2.5 py-1.5 bg-slate-950 border border-white/10 rounded-lg text-white font-mono" />
          <span class="text-slate-500 shrink-0">to</span>
          <input type="date" id="report-date-end" value="${escapeHtml(_reportEnd)}" class="flex-1 min-w-0 sm:flex-none px-2.5 py-1.5 bg-slate-950 border border-white/10 rounded-lg text-white font-mono" />
          <button type="button" id="btn-apply-report-dates" class="w-full sm:w-auto px-3.5 py-1.5 rounded-lg font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950">Apply</button>
        </div>
      </div>

      <!-- Financial Snapshot -->
      <div class="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <div class="bg-slate-900 border border-white/5 p-4 sm:p-5 rounded-2xl">
          <span class="text-xs uppercase tracking-wider text-slate-400 font-bold">Net Collections</span>
          <div class="text-xl sm:text-2xl font-black text-white font-mono mt-1">₹${report.grossCollectionsRupees.toLocaleString('en-IN')}</div>
          <div class="text-[11px] sm:text-xs text-emerald-400 mt-2 font-semibold">${payments.length} receipt${payments.length !== 1 ? 's' : ''}${report.totalRefundsRupees > 0 ? ` • ₹${report.totalRefundsRupees.toLocaleString('en-IN')} ref` : ''}${report.totalDiscountsRupees > 0 ? ` • ₹${report.totalDiscountsRupees.toLocaleString('en-IN')} disc` : ''}</div>
        </div>

        <div class="bg-slate-900 border border-white/5 p-4 sm:p-5 rounded-2xl">
          <span class="text-xs uppercase tracking-wider text-slate-400 font-bold">Total Expenses</span>
          <div class="text-xl sm:text-2xl font-black text-rose-400 font-mono mt-1">₹${report.totalExpensesRupees.toLocaleString('en-IN')}</div>
          <div class="text-[11px] sm:text-xs text-slate-400 mt-2">${expenses.length} voucher${expenses.length !== 1 ? 's' : ''}</div>
        </div>

        <div class="bg-slate-900 border border-white/5 p-4 sm:p-5 rounded-2xl">
          <span class="text-xs uppercase tracking-wider text-slate-400 font-bold">Net Profit</span>
          <div class="text-xl sm:text-2xl font-black ${report.netCollectionsRupees >= 0 ? 'text-emerald-400' : 'text-rose-400'} font-mono mt-1">
            ${report.netCollectionsRupees >= 0 ? '₹' + report.netCollectionsRupees.toLocaleString('en-IN') : '-₹' + Math.abs(report.netCollectionsRupees).toLocaleString('en-IN')}
          </div>
          <div class="text-[11px] sm:text-xs ${report.netCollectionsRupees >= 0 ? 'text-slate-400' : 'text-rose-400 font-semibold'} mt-2">
            ${report.netCollectionsRupees >= 0 ? 'Operating profit' : 'Operating deficit'}
          </div>
        </div>

        <div class="bg-slate-900 border border-white/5 p-4 sm:p-5 rounded-2xl">
          <span class="text-xs uppercase tracking-wider text-slate-400 font-bold">Unpaid Dues</span>
          <div class="text-xl sm:text-2xl font-black text-amber-400 font-mono mt-1">₹${report.pendingDuesRupees.toLocaleString('en-IN')}</div>
          <div class="text-[11px] sm:text-xs text-slate-400 mt-2">To be collected</div>
        </div>

        <div class="col-span-2 lg:col-span-1 bg-slate-900 border border-white/5 p-4 sm:p-5 rounded-2xl">
          <span class="text-xs uppercase tracking-wider text-slate-400 font-bold">Gate Check-Ins</span>
          <div class="text-xl sm:text-2xl font-black text-cyan-400 font-mono mt-1">${attendance.length}</div>
          <div class="text-[11px] sm:text-xs text-slate-400 mt-2">In selected period</div>
        </div>
      </div>

      <!-- Visual Analytics Row -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        <!-- Payment Channel Bar Breakdown -->
        <div class="lg:col-span-7 bg-slate-900 border border-white/5 rounded-2xl p-4 sm:p-6 shadow-md">
          <h3 class="text-base font-bold text-white mb-4 flex items-center gap-2">
            <span class="material-symbols-outlined text-emerald-400">pie_chart</span>
            <span>Payment Channel Breakdown</span>
          </h3>
          <div class="space-y-3.5">
            ${channelList.map(ch => {
              const pct = Math.round((ch.val / maxChannel) * 100);
              return `
                <div>
                  <div class="flex items-center justify-between text-xs mb-1">
                    <span class="text-slate-300 font-semibold">${ch.label}</span>
                    <span class="font-mono font-bold ${ch.textCls}">₹${ch.val.toLocaleString('en-IN')}</span>
                  </div>
                  <div class="w-full h-2.5 rounded-full bg-slate-950 border border-white/5 overflow-hidden">
                    <div class="h-full rounded-full transition-all" style="width:${pct}%; background:${ch.color};"></div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <!-- Revenue vs Expense Comparison Chart -->
        <div class="lg:col-span-5 bg-slate-900 border border-white/5 rounded-2xl p-4 sm:p-6 shadow-md flex flex-col justify-between">
          <h3 class="text-base font-bold text-white mb-4 flex items-center gap-2">
            <span class="material-symbols-outlined text-cyan-400">bar_chart</span>
            <span>Cashflow Comparison</span>
          </h3>
          <div class="flex items-end justify-around h-40 px-3 sm:px-4 pt-4 pb-2 bg-slate-950/60 rounded-2xl border border-white/5 gap-4 sm:gap-6">
            <div class="flex flex-col items-center gap-2 flex-1 h-full justify-end">
              <span class="text-[11px] font-mono font-bold text-emerald-400">₹${report.grossCollectionsRupees.toLocaleString('en-IN')}</span>
              <div class="w-full max-w-[64px] rounded-t-xl bg-emerald-500 transition-all" style="height:${Math.max(8, Math.round((report.grossCollectionsRupees / revVsExpMax) * 100))}%;"></div>
              <span class="text-[11px] text-slate-400 font-semibold">Revenue</span>
            </div>
            <div class="flex flex-col items-center gap-2 flex-1 h-full justify-end">
              <span class="text-[11px] font-mono font-bold text-rose-400">₹${report.totalExpensesRupees.toLocaleString('en-IN')}</span>
              <div class="w-full max-w-[64px] rounded-t-xl bg-rose-500 transition-all" style="height:${Math.max(8, Math.round((report.totalExpensesRupees / revVsExpMax) * 100))}%;"></div>
              <span class="text-[11px] text-slate-400 font-semibold">Expenses</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Workout Stay Duration, Peak Hours & Retention Analytics -->
      <div class="bg-slate-900 border border-white/5 rounded-2xl p-4 sm:p-6 shadow-md space-y-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-white/5">
          <div>
            <h3 class="text-base font-bold text-white flex items-center gap-2">
              <span class="material-symbols-outlined text-cyan-400">analytics</span>
              <span>Stay Duration, Peak Hours &amp; Retention Signals</span>
            </h3>
            <p class="text-xs text-slate-400">Track average workout length, peak floor rush times, and inactive member churn signals.</p>
          </div>
          ${!hasAdvanced ? '<span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 self-start sm:self-auto">Peak Heatmap — Professional Plan+</span>' : ''}
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div class="p-3.5 rounded-xl bg-slate-950/70 border border-white/5">
            <span class="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Avg Workout Stay</span>
            <div class="text-lg font-black text-cyan-400 font-mono mt-1">${attAnalytics.avgDurationMinutes > 0 ? formatDurationCompact(attAnalytics.avgDurationMinutes) : '—'}</div>
            <div class="text-[11px] text-slate-500 mt-1">${attAnalytics.completedSessions} checked-out sessions</div>
          </div>
          <div class="p-3.5 rounded-xl bg-slate-950/70 border border-white/5">
            <span class="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Active On Floor</span>
            <div class="text-lg font-black text-emerald-400 font-mono mt-1">${attAnalytics.activeNowCount}</div>
            <div class="text-[11px] text-slate-500 mt-1">${attAnalytics.autoClosedCount} auto-closed total</div>
          </div>
          <div class="p-3.5 rounded-xl bg-slate-950/70 border border-white/5">
            <span class="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Busiest Peak Window</span>
            <div class="text-lg font-black text-white font-mono mt-1">${escapeHtml(attAnalytics.peakHourLabel)}</div>
            <div class="text-[11px] text-slate-500 mt-1">${attAnalytics.peakHourCount} check-ins in slot</div>
          </div>
          <div class="p-3.5 rounded-xl bg-slate-950/70 border border-white/5">
            <span class="text-[10px] uppercase tracking-wider text-slate-400 font-bold">14d Absent Risk</span>
            <div class="text-lg font-black ${atRiskCount > 0 ? 'text-rose-400' : 'text-emerald-400'} font-mono mt-1">${atRiskCount}</div>
            <div class="text-[11px] text-slate-500 mt-1">Active members inactive</div>
          </div>
        </div>

        ${hasAdvanced ? `
          <div class="space-y-2.5 pt-2">
            <div class="text-[11px] font-bold uppercase tracking-wider text-slate-400">Check-In Rush Distribution By Time Window</div>
            <div class="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
              ${attAnalytics.hourlyBuckets.map(b => {
                const pct = Math.round((b.count / maxPeakBucket) * 100);
                const isPeak = b.count > 0 && b.count === attAnalytics.peakHourCount;
                return `
                  <div class="p-3 rounded-xl bg-slate-950/70 border ${isPeak ? 'border-cyan-500/40' : 'border-white/5'} space-y-2">
                    <div class="flex items-center justify-between text-xs">
                      <span class="font-semibold text-slate-300">${escapeHtml(b.label)}</span>
                      <span class="font-mono font-bold ${isPeak ? 'text-cyan-400' : 'text-white'}">${b.count}</span>
                    </div>
                    <div class="w-full h-2 rounded-full bg-slate-900 overflow-hidden">
                      <div class="h-full rounded-full ${isPeak ? 'bg-cyan-400' : 'bg-emerald-500/70'}" style="width:${pct}%;"></div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        ` : ''}
      </div>

      <!-- Recent Transactions Audit Log -->
      <div class="bg-slate-900 border border-white/5 rounded-2xl p-4 sm:p-6 shadow-md">
        <h3 class="text-base font-bold text-white mb-4 flex items-center gap-2">
          <span class="material-symbols-outlined text-emerald-400">receipt</span>
          <span>Receipts Reconciled (${payments.length})</span>
        </h3>

        <!-- Mobile Receipts Cards -->
        <div class="md:hidden space-y-2.5">
          ${payments.length === 0 ? `
            <div class="py-8 text-center text-xs text-slate-500">No payment receipts found in this date range.</div>
          ` : payments.map(p => {
            const netPaise = store.getNetCollectedAmount(p);
            const refundedPaise = Math.max(0, Number(p.refundedAmount || 0));
            return `
            <div class="p-3.5 rounded-xl bg-slate-950/70 border border-white/10 space-y-1.5 text-xs">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="font-bold text-white truncate">${escapeHtml(p.memberName)}</div>
                  <div class="font-mono text-[11px] text-emerald-400 font-bold">${escapeHtml(p.receiptNo)}${refundedPaise > 0 ? ` <span class="text-amber-300">(Ref ₹${Math.round(refundedPaise / 100).toLocaleString('en-IN')})</span>` : ''}</div>
                </div>
                <div class="text-right shrink-0">
                  <div class="font-mono font-bold text-white">₹${(netPaise / 100).toLocaleString('en-IN')}</div>
                  ${(p.discountAmount > 0 || p.promoCode) ? `
                    <div class="text-[10px] text-amber-400">
                      ${p.promoCode ? `${escapeHtml(p.promoCode)} ` : ''}${p.discountAmount > 0 ? `(-₹${Math.round(p.discountAmount / 100).toLocaleString('en-IN')})` : ''}
                    </div>
                  ` : ''}
                </div>
              </div>
              <div class="flex items-center justify-between gap-2 pt-1.5 border-t border-white/5 text-[11px] text-slate-400">
                <span>${escapeHtml(p.method)} • <span class="font-mono">${escapeHtml(p.reference || 'DIRECT')}</span></span>
                <span class="whitespace-nowrap">${escapeHtml(p.paidAt)}</span>
              </div>
            </div>
          `; }).join('')}
        </div>

        <!-- Desktop Receipts Table -->
        <div class="hidden md:block overflow-x-auto">
          <table class="w-full text-left text-sm">
            <thead>
              <tr class="text-xs text-slate-400 uppercase tracking-wider border-b border-white/5">
                <th class="py-3 px-3">Receipt No</th>
                <th class="py-3 px-3">Date</th>
                <th class="py-3 px-3">Member</th>
                <th class="py-3 px-3">Net Amount</th>
                <th class="py-3 px-3">Channel</th>
                <th class="py-3 px-3">Reference</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-white/5">
              ${payments.length === 0 ? `
                <tr><td colspan="6" class="py-8 text-center text-xs text-slate-500">No payment receipts found in this date range.</td></tr>
              ` : payments.map(p => {
                const netPaise = store.getNetCollectedAmount(p);
                const refundedPaise = Math.max(0, Number(p.refundedAmount || 0));
                return `
                <tr class="hover:bg-slate-800/40 transition-colors">
                  <td class="py-3 px-3 font-mono text-xs font-bold text-emerald-400">${escapeHtml(p.receiptNo)}</td>
                  <td class="py-3 px-3 text-xs text-slate-400 whitespace-nowrap">${escapeHtml(p.paidAt)}</td>
                  <td class="py-3 px-3 font-semibold text-white">${escapeHtml(p.memberName)}</td>
                  <td class="py-3 px-3 font-mono text-xs font-bold text-white">
                    ₹${(netPaise / 100).toLocaleString('en-IN')}
                    ${refundedPaise > 0 ? `<div class="text-[10px] font-normal text-amber-300">Paid ₹${Math.round((p.amount || 0) / 100).toLocaleString('en-IN')} · Refunded ₹${Math.round(refundedPaise / 100).toLocaleString('en-IN')}</div>` : ''}
                    ${(p.discountAmount > 0 || p.promoCode) ? `
                      <div class="text-[10px] font-normal text-amber-400">
                        ${p.promoCode ? `${escapeHtml(p.promoCode)} ` : ''}${p.discountAmount > 0 ? `(-₹${Math.round(p.discountAmount / 100).toLocaleString('en-IN')})` : ''}
                      </div>
                    ` : ''}
                  </td>
                  <td class="py-3 px-3 text-xs text-slate-300">${escapeHtml(p.method)}</td>
                  <td class="py-3 px-3 font-mono text-xs text-slate-500">${escapeHtml(p.reference || 'DIRECT')}</td>
                </tr>
              `; }).join('')}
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

  document.querySelectorAll('.btn-report-preset').forEach(btn => {
    btn.addEventListener('click', () => {
      const preset = btn.dataset.preset;
      const now = new Date();
      if (preset === 'all') {
        _reportStart = '';
        _reportEnd = '';
      } else if (preset === 'month') {
        const y = now.getFullYear();
        const m = String(now.getMonth() + 1).padStart(2, '0');
        _reportStart = `${y}-${m}-01`;
        _reportEnd = now.toISOString().split('T')[0];
      } else if (preset === '30d') {
        const past = new Date();
        past.setDate(past.getDate() - 30);
        _reportStart = past.toISOString().split('T')[0];
        _reportEnd = now.toISOString().split('T')[0];
      }
      window.fitpulseRefreshView?.();
    });
  });

  document.getElementById('btn-apply-report-dates')?.addEventListener('click', () => {
    _reportStart = document.getElementById('report-date-start')?.value || '';
    _reportEnd = document.getElementById('report-date-end')?.value || '';
    window.fitpulseRefreshView?.();
  });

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

  document.getElementById('btn-export-expenses-csv')?.addEventListener('click', () => {
    csvGuard(() => { store.exportExpensesCSV(); showToast('Expenses CSV exported!', 'success'); });
  });
}
