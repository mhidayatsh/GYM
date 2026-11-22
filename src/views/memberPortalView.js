import { store } from '../services/store.js';
import { auth } from '../services/auth.js';

export function renderMemberPortal() {
  const gym = store.getActiveGym();
  const primaryColor = gym.branding.primaryColor || '#10b981';

  let member;
  const currentUser = auth.getCurrentUser();
  if (currentUser.memberId) member = store.getMemberById(currentUser.memberId);
  if (!member) member = store.getMembers()[0];

  if (!member) {
    return `
      <div class="flex justify-center w-full min-h-screen py-6 animate-fadeIn">
        <div class="w-full max-w-md bg-slate-950 border border-white/10 rounded-[32px] p-5 shadow-2xl shadow-black/80 flex flex-col items-center justify-center min-h-[760px]">
          <span class="material-symbols-outlined text-slate-700 text-6xl mb-4">person_off</span>
          <h2 class="text-lg font-bold text-white mb-2">No Members Found</h2>
          <p class="text-xs text-slate-400 text-center mb-4">Please enroll a member first from the Members Directory.</p>
          <a href="#/members" class="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-500 text-slate-950">Go to Members</a>
        </div>
      </div>
    `;
  }

  const sub = member.currentSubscription;
  const subStatus = sub ? sub.status : 'none';
  const memberAttendance = store.getAttendanceHistory(member.memberId);

  const statusBadge = subStatus === 'expired'
    ? '<span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-rose-500/20 text-rose-400 border border-rose-500/30">EXPIRED 🔴</span>'
    : subStatus === 'expiring_soon'
    ? '<span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-amber-500/20 text-amber-300 border border-amber-500/30">EXPIRING ⚠️</span>'
    : '<span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span><span>ACTIVE 🟢</span></span>';

  return `
    <div class="flex justify-center w-full min-h-screen py-6 animate-fadeIn">
      <div class="w-full max-w-md bg-slate-950 border border-white/10 rounded-[32px] p-5 shadow-2xl shadow-black/80 flex flex-col justify-between min-h-[760px] relative overflow-hidden">
        <div>
          <div class="flex items-center justify-between pb-4 border-b border-white/5 mb-5">
            <div class="flex items-center gap-2.5">
              <div class="w-8 h-8 rounded-lg flex items-center justify-center text-slate-950 font-black text-xs shadow-md" style="background:${primaryColor}; box-shadow: 0 4px 12px ${primaryColor}40;">
                ${gym.gymName.substring(0, 2).toUpperCase()}
              </div>
              <div>
                <h1 class="text-sm font-bold text-white tracking-tight">${gym.gymName}</h1>
                <div class="text-[10px] text-slate-400">Member Self-Service App</div>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <button id="btn-portal-notifications" class="relative p-2 rounded-xl bg-slate-900 border border-white/10 text-slate-300 hover:text-white transition-colors">
                <span class="material-symbols-outlined text-lg">notifications</span>
                ${member.totalOutstandingBalance > 0 ? '<span class="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-slate-950"></span>' : '<span class="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-slate-950"></span>'}
              </button>
              <img src="${member.photoUrl || ''}" class="w-8 h-8 rounded-full object-cover border border-emerald-500/40" alt="${member.fullName}" onerror="this.style.display='none'"/>
            </div>
          </div>

          <div class="p-5 rounded-2xl relative overflow-hidden shadow-xl mb-5 border border-white/10" style="background: linear-gradient(135deg, #171f33 0%, #0f172a 100%);">
            <div class="absolute -top-12 -right-12 w-32 h-32 rounded-full blur-2xl pointer-events-none" style="background: ${primaryColor}20;"></div>
            <div class="flex items-start justify-between mb-4">
              <div>
                <span class="text-[10px] uppercase font-bold tracking-wider text-slate-400">Digital Access Pass</span>
                <h2 class="text-xl font-black text-white mt-0.5">${member.fullName}</h2>
                <div class="text-xs font-mono text-slate-400">Member ID: <strong class="text-slate-200">${member.memberId}</strong></div>
              </div>
              ${statusBadge}
            </div>
            <div class="p-3 rounded-xl bg-slate-950/70 border border-white/5 flex items-center justify-between mb-4">
              <div>
                <div class="text-xs font-bold text-white">${sub ? sub.planName : 'No Active Plan'}</div>
                <div class="text-[10px] text-slate-400">Valid until: ${sub ? sub.endDate : 'N/A'}</div>
              </div>
              <span class="px-2.5 py-1 rounded-lg text-xs font-mono font-bold ${subStatus === 'expired' ? 'text-rose-400 bg-rose-500/10 border border-rose-500/20' : 'text-emerald-400 bg-emerald-500/10 border border-emerald-500/20'}">
                ${sub ? sub.daysRemaining + ' Days Left' : '—'}
              </span>
            </div>
            <div class="bg-white p-3 rounded-xl flex flex-col items-center justify-center">
              <img src="https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=MEM-${member.memberId}" alt="Member QR" class="w-28 h-28 object-contain"/>
              <span class="text-[10px] font-mono font-bold text-slate-800 mt-1">Tap or Scan for Turnstile Entry</span>
            </div>
          </div>

          <div class="grid grid-cols-3 gap-2.5 mb-5">
            <button id="btn-portal-receipt" class="p-3 rounded-2xl bg-slate-900 border border-white/5 hover:border-emerald-500/30 flex flex-col items-center justify-center gap-1 transition-all">
              <span class="material-symbols-outlined text-xl text-emerald-400">receipt</span>
              <span class="text-[11px] font-semibold text-slate-200">My Receipt</span>
            </button>
            <button id="btn-portal-workouts" class="p-3 rounded-2xl bg-slate-900 border border-white/5 hover:border-cyan-500/30 flex flex-col items-center justify-center gap-1 transition-all">
              <span class="material-symbols-outlined text-xl text-cyan-400">fitness_center</span>
              <span class="text-[11px] font-semibold text-slate-200">${memberAttendance.length} Workouts</span>
            </button>
            <a href="#/billing" class="p-3 rounded-2xl bg-slate-900 border border-white/5 hover:border-amber-500/30 flex flex-col items-center justify-center gap-1 transition-all text-center">
              <span class="material-symbols-outlined text-xl text-amber-400">update</span>
              <span class="text-[11px] font-semibold text-slate-200">Renew</span>
            </a>
          </div>

          <div class="flex flex-col gap-2.5 mb-6">
            <div class="text-xs uppercase font-bold tracking-wider text-slate-400 mb-0.5">Facility Notices</div>
            ${member.totalOutstandingBalance > 0 ? `
              <div class="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-2.5 text-xs text-amber-300">
                <span class="material-symbols-outlined text-amber-400 text-lg shrink-0 mt-0.5">warning</span>
                <div><strong class="font-bold">Fee Reminder:</strong> You have an outstanding balance of ₹${(member.totalOutstandingBalance/100).toLocaleString('en-IN')}. Please settle at front desk.</div>
              </div>
            ` : ''}
            ${subStatus === 'expiring_soon' && sub ? `
              <div class="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-2.5 text-xs text-amber-200">
                <span class="material-symbols-outlined text-amber-400 text-lg shrink-0 mt-0.5">schedule</span>
                <div><strong class="text-white">Subscription Expiring Soon:</strong> Your ${sub.planName} plan expires in ${sub.daysRemaining} days. Renew now to avoid interruption.</div>
              </div>
            ` : ''}
            <div class="p-3 rounded-xl bg-slate-900 border border-white/5 flex items-start gap-2.5 text-xs text-slate-300">
              <span class="material-symbols-outlined text-emerald-400 text-lg shrink-0 mt-0.5">schedule</span>
              <div><strong class="text-white">Facility Update:</strong> 24/7 weekend access is active for VIP pass holders.</div>
            </div>
          </div>
        </div>

        <div class="pt-3 border-t border-white/5 flex items-center justify-around text-slate-400 text-xs">
          <button class="flex flex-col items-center gap-0.5 text-emerald-400 font-bold">
            <span class="material-symbols-outlined text-xl">home</span>
            <span class="text-[10px]">Home</span>
          </button>
          <button id="btn-portal-qr" class="flex flex-col items-center gap-0.5 hover:text-white transition-colors">
            <span class="material-symbols-outlined text-xl">qr_code</span>
            <span class="text-[10px]">Pass</span>
          </button>
          <button id="btn-portal-history" class="flex flex-col items-center gap-0.5 hover:text-white transition-colors">
            <span class="material-symbols-outlined text-xl">calendar_month</span>
            <span class="text-[10px]">History</span>
          </button>
          <button id="btn-portal-invoices" class="flex flex-col items-center gap-0.5 hover:text-white transition-colors">
            <span class="material-symbols-outlined text-xl">description</span>
            <span class="text-[10px]">Invoices</span>
          </button>
        </div>
      </div>
    </div>
  `;
}

export function initMemberPortalEvents() {
  const member = store.getMembers()[0];
  if (!member) return;

  const memberAttendance = store.getAttendanceHistory(member.memberId);
  const payments = store.getPayments(member.memberId);
  const latestPayment = payments[0];

  document.getElementById('btn-portal-receipt')?.addEventListener('click', () => {
    if (latestPayment) showToast(`Latest Receipt: ${latestPayment.receiptNo} | ₹${(latestPayment.amount/100).toLocaleString('en-IN')} paid via ${latestPayment.method}`, 'info');
    else showToast('No payment receipts found.', 'warning');
  });

  document.getElementById('btn-portal-workouts')?.addEventListener('click', () => {
    showToast(`Total workouts: ${memberAttendance.length} visits logged! Keep it up 🔥`, 'success');
  });

  document.getElementById('btn-portal-qr')?.addEventListener('click', () => {
    showToast('Showing digital QR badge for turnstile entry', 'info');
  });

  document.getElementById('btn-portal-history')?.addEventListener('click', () => {
    showToast(`All time: ${memberAttendance.length} total workouts recorded`, 'info');
  });

  document.getElementById('btn-portal-invoices')?.addEventListener('click', () => {
    if (latestPayment) showToast(`Invoice ${latestPayment.receiptNo} (₹${(latestPayment.amount/100).toLocaleString('en-IN')} Paid via ${latestPayment.method})`, 'info');
    else showToast('No invoices found.', 'warning');
  });

  document.getElementById('btn-portal-notifications')?.addEventListener('click', () => {
    if (member.totalOutstandingBalance > 0) showToast(`Pending dues: ₹${(member.totalOutstandingBalance/100).toLocaleString('en-IN')}`, 'warning');
    else showToast('No new notifications. All clear! ✨', 'success');
  });
}
