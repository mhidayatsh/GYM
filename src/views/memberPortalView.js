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
        <div class="w-full max-w-md bg-slate-950 border border-white/10 rounded-[32px] p-6 shadow-2xl flex flex-col items-center justify-center min-h-[500px]">
          <span class="material-symbols-outlined text-slate-700 text-6xl mb-4">person_off</span>
          <h2 class="text-lg font-bold text-white mb-2">No Member Record Found</h2>
          <p class="text-xs text-slate-400 text-center mb-4">Please enroll a member first from the Members Directory.</p>
          <a href="#/members" class="px-5 py-2.5 rounded-xl text-xs font-bold bg-emerald-500 text-slate-950">Go to Members</a>
        </div>
      </div>
    `;
  }

  const sub = member.currentSubscription;
  const subStatus = sub ? sub.status : 'none';
  const memberAttendance = store.getAttendanceHistory(member.memberId);
  const payments = store.getPayments(member.memberId);
  const plans = store.getPlans();

  const statusBadge = subStatus === 'expired'
    ? '<span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-rose-500/20 text-rose-400 border border-rose-500/30">EXPIRED 🔴</span>'
    : subStatus === 'expiring_soon'
    ? '<span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-amber-500/20 text-amber-300 border border-amber-500/30">EXPIRING ⚠️</span>'
    : '<span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span><span>ACTIVE 🟢</span></span>';

  return `
    <div class="flex justify-center w-full min-h-screen py-2 sm:py-6 animate-fadeIn">
      <div class="w-full max-w-lg bg-slate-950 border border-white/10 rounded-[32px] shadow-2xl flex flex-col min-h-[780px] relative overflow-hidden">
        
        <!-- App Mobile Topbar -->
        <div class="p-5 pb-3 border-b border-white/5 flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-xl flex items-center justify-center text-slate-950 font-black text-xs shadow-md" style="background:${primaryColor};">
              ${gym.gymName.substring(0, 2).toUpperCase()}
            </div>
            <div>
              <h1 class="text-sm font-bold text-white tracking-tight">${gym.gymName}</h1>
              <div class="text-[10px] text-slate-400 flex items-center gap-1">
                <span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                Member Portal
              </div>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <img src="${member.photoUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80'}" class="w-9 h-9 rounded-full object-cover border border-emerald-500/40" alt="${member.fullName}"/>
          </div>
        </div>

        <!-- Scrollable Tab Content Container -->
        <div class="flex-1 p-5 overflow-y-auto">

          <!-- TAB 1: HOME TAB -->
          <div id="portal-tab-home" class="portal-tab-content space-y-5 animate-fadeIn">
            <!-- Digital Access Pass Preview Card -->
            <div class="p-5 rounded-2xl relative overflow-hidden shadow-xl border border-white/10" style="background: linear-gradient(135deg, #171f33 0%, #0f172a 100%);">
              <div class="absolute -top-12 -right-12 w-36 h-36 rounded-full blur-2xl pointer-events-none" style="background: ${primaryColor}25;"></div>
              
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

              <!-- Quick Barcode inside Card -->
              <div class="bg-white p-3 rounded-xl flex flex-col items-center justify-center cursor-pointer hover:bg-slate-50 transition-colors" id="btn-home-open-pass">
                <div class="w-full h-8 flex items-center justify-between px-1 overflow-hidden gap-[2px]">
                  <div class="w-1 h-full bg-slate-950"></div>
                  <div class="w-[2px] h-full bg-slate-950"></div>
                  <div class="w-1.5 h-full bg-slate-950"></div>
                  <div class="w-[1px] h-full bg-slate-950"></div>
                  <div class="w-2 h-full bg-slate-950"></div>
                  <div class="w-[1px] h-full bg-slate-950"></div>
                  <div class="w-1.5 h-full bg-slate-950"></div>
                  <div class="w-1 h-full bg-slate-950"></div>
                  <div class="w-[3px] h-full bg-slate-950"></div>
                  <div class="w-[1px] h-full bg-slate-950"></div>
                  <div class="w-2 h-full bg-slate-950"></div>
                  <div class="w-[2px] h-full bg-slate-950"></div>
                  <div class="w-1 h-full bg-slate-950"></div>
                  <div class="w-[3px] h-full bg-slate-950"></div>
                  <div class="w-1 h-full bg-slate-950"></div>
                  <div class="w-[2px] h-full bg-slate-950"></div>
                  <div class="w-1.5 h-full bg-slate-950"></div>
                  <div class="w-[1px] h-full bg-slate-950"></div>
                  <div class="w-2 h-full bg-slate-950"></div>
                </div>
                <span class="text-[9px] font-mono font-bold text-slate-800 mt-1 flex items-center gap-1">
                  <span class="material-symbols-outlined text-xs">qr_code_scanner</span>
                  Tap for Full-Screen Gate Pass
                </span>
              </div>
            </div>

            <!-- Quick Action Grid -->
            <div class="grid grid-cols-3 gap-2.5">
              <button id="btn-quick-workouts" class="p-3 rounded-2xl bg-slate-900 border border-white/5 hover:border-cyan-500/30 flex flex-col items-center justify-center gap-1 transition-all active:scale-95">
                <span class="material-symbols-outlined text-xl text-cyan-400">fitness_center</span>
                <span class="text-xs font-bold text-white">${memberAttendance.length}</span>
                <span class="text-[10px] text-slate-400">Workouts</span>
              </button>
              <button id="btn-quick-invoices" class="p-3 rounded-2xl bg-slate-900 border border-white/5 hover:border-emerald-500/30 flex flex-col items-center justify-center gap-1 transition-all active:scale-95">
                <span class="material-symbols-outlined text-xl text-emerald-400">receipt</span>
                <span class="text-xs font-bold text-white">${payments.length}</span>
                <span class="text-[10px] text-slate-400">Invoices</span>
              </button>
              <button id="btn-quick-renew" class="p-3 rounded-2xl bg-slate-900 border border-white/5 hover:border-amber-500/30 flex flex-col items-center justify-center gap-1 transition-all active:scale-95">
                <span class="material-symbols-outlined text-xl text-amber-400">autorenew</span>
                <span class="text-xs font-bold text-white">Renew</span>
                <span class="text-[10px] text-slate-400">Membership</span>
              </button>
            </div>

            <!-- Dues Warning (if any) -->
            ${member.totalOutstandingBalance > 0 ? `
              <div class="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3 text-amber-300">
                <span class="material-symbols-outlined text-amber-400 text-xl shrink-0 mt-0.5">warning</span>
                <div>
                  <div class="font-bold text-xs">Pending Fee Balance: ₹${(member.totalOutstandingBalance/100).toLocaleString('en-IN')}</div>
                  <div class="text-[11px] text-amber-300/80 mt-0.5">Please settle your remaining balance with front-desk staff.</div>
                </div>
              </div>
            ` : ''}

            <!-- Facility Notices -->
            <div class="space-y-2">
              <div class="text-[10px] uppercase font-bold tracking-wider text-slate-500 px-1">Gym Notices & Timings</div>
              <div class="p-3 rounded-xl bg-slate-900 border border-white/5 flex items-start gap-2.5 text-xs text-slate-300">
                <span class="material-symbols-outlined text-emerald-400 text-lg shrink-0 mt-0.5">schedule</span>
                <div>
                  <strong class="text-white block font-semibold">Morning & Evening Slots</strong>
                  <span>Morning: 06:00 AM – 11:30 AM • Evening: 04:30 PM – 10:30 PM</span>
                </div>
              </div>
              <div class="p-3 rounded-xl bg-slate-900 border border-white/5 flex items-start gap-2.5 text-xs text-slate-300">
                <span class="material-symbols-outlined text-cyan-400 text-lg shrink-0 mt-0.5">verified_user</span>
                <div>
                  <strong class="text-white block font-semibold">Turnstile Gate Rule</strong>
                  <span>Always tap your digital QR badge at the front desk before workout entry.</span>
                </div>
              </div>
            </div>
          </div>

          <!-- TAB 2: PASS TAB (FULL SCREEN QR & BARCODE) -->
          <div id="portal-tab-pass" class="portal-tab-content space-y-5 hidden animate-fadeIn">
            <div class="text-center">
              <h2 class="text-lg font-black text-white">Turnstile Digital Gate Pass</h2>
              <p class="text-xs text-slate-400">Hold QR code against optical scanner at the entrance</p>
            </div>

            <div class="bg-white rounded-3xl p-6 shadow-2xl flex flex-col items-center justify-center text-slate-950">
              <div class="w-full flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
                <div class="text-left">
                  <div class="text-xs font-black uppercase tracking-wider text-slate-900">${gym.gymName}</div>
                  <div class="text-[10px] text-slate-500">OFFICIAL ATHLETE PASS</div>
                </div>
                ${statusBadge}
              </div>

              <!-- High Contrast QR Code -->
              <div class="p-3 bg-slate-50 rounded-2xl border border-slate-200 mb-4">
                <img src="https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=MEM-${member.memberId}" alt="Pass QR" class="w-48 h-48 object-contain"/>
              </div>

              <div class="text-center mb-4">
                <div class="text-xl font-black text-slate-950">${member.fullName}</div>
                <div class="font-mono text-xs font-bold text-emerald-700">MEMBER ID: ${member.memberId}</div>
                <div class="text-[11px] text-slate-500 mt-1">${sub ? sub.planName : 'Standard Membership'} • Expires: ${sub ? sub.endDate : 'N/A'}</div>
              </div>

              <!-- High Density Barcode -->
              <div class="w-full pt-3 border-t border-slate-200 flex flex-col items-center">
                <div class="w-full h-10 flex items-center justify-between px-2 overflow-hidden gap-[2px]">
                  <div class="w-1.5 h-full bg-slate-950"></div>
                  <div class="w-[2px] h-full bg-slate-950"></div>
                  <div class="w-2 h-full bg-slate-950"></div>
                  <div class="w-[1px] h-full bg-slate-950"></div>
                  <div class="w-1 h-full bg-slate-950"></div>
                  <div class="w-[3px] h-full bg-slate-950"></div>
                  <div class="w-2 h-full bg-slate-950"></div>
                  <div class="w-[1px] h-full bg-slate-950"></div>
                  <div class="w-1.5 h-full bg-slate-950"></div>
                  <div class="w-[2px] h-full bg-slate-950"></div>
                  <div class="w-2.5 h-full bg-slate-950"></div>
                  <div class="w-[1px] h-full bg-slate-950"></div>
                  <div class="w-1 h-full bg-slate-950"></div>
                  <div class="w-[3px] h-full bg-slate-950"></div>
                  <div class="w-1.5 h-full bg-slate-950"></div>
                  <div class="w-[2px] h-full bg-slate-950"></div>
                  <div class="w-2 h-full bg-slate-950"></div>
                </div>
                <span class="text-[10px] font-mono font-bold tracking-widest text-slate-800 mt-1">${member.memberId}-PASS</span>
              </div>
            </div>

            <div class="p-3 rounded-xl bg-slate-900 border border-white/5 text-center text-xs text-slate-400">
              Pass generated live • Turnstile Gate #01 Compatible
            </div>
          </div>

          <!-- TAB 3: WORKOUT HISTORY TAB -->
          <div id="portal-tab-history" class="portal-tab-content space-y-4 hidden animate-fadeIn">
            <div class="flex items-center justify-between">
              <div>
                <h2 class="text-base font-bold text-white">Attendance & Workout History</h2>
                <p class="text-xs text-slate-400">Logged check-ins at gym entry gate</p>
              </div>
              <span class="px-3 py-1 rounded-full text-xs font-bold bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                ${memberAttendance.length} Total Visits
              </span>
            </div>

            <div class="space-y-2">
              ${memberAttendance.length === 0 ? `
                <div class="p-8 text-center bg-slate-900 rounded-2xl border border-white/5 text-slate-500 text-xs">
                  <span class="material-symbols-outlined text-3xl block mb-2 text-slate-600">fitness_center</span>
                  No workouts logged yet. Check in at the front desk terminal!
                </div>
              ` : memberAttendance.map(att => `
                <div class="p-3.5 rounded-2xl bg-slate-900 border border-white/5 flex items-center justify-between hover:border-white/10 transition-colors">
                  <div class="flex items-center gap-3">
                    <div class="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0">
                      <span class="material-symbols-outlined text-lg">check_circle</span>
                    </div>
                    <div>
                      <div class="text-xs font-bold text-white">${att.dateString}</div>
                      <div class="text-[10px] text-slate-400">${att.method || 'Gate Terminal'} • Recorded by ${att.recordedBy || 'Front Desk'}</div>
                    </div>
                  </div>
                  <span class="font-mono text-xs font-bold text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-lg border border-emerald-500/20">
                    ${att.checkInTime}
                  </span>
                </div>
              `).join('')}
            </div>
          </div>

          <!-- TAB 4: INVOICES TAB -->
          <div id="portal-tab-invoices" class="portal-tab-content space-y-4 hidden animate-fadeIn">
            <div class="flex items-center justify-between">
              <div>
                <h2 class="text-base font-bold text-white">Payment Receipts & Invoices</h2>
                <p class="text-xs text-slate-400">Official tax invoices for your membership fees</p>
              </div>
              <span class="px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                ${payments.length} Receipts
              </span>
            </div>

            <div class="space-y-2.5">
              ${payments.length === 0 ? `
                <div class="p-8 text-center bg-slate-900 rounded-2xl border border-white/5 text-slate-500 text-xs">
                  <span class="material-symbols-outlined text-3xl block mb-2 text-slate-600">receipt_long</span>
                  No payment receipts on record.
                </div>
              ` : payments.map(p => `
                <div class="p-4 rounded-2xl bg-slate-900 border border-white/5 flex items-center justify-between hover:border-emerald-500/20 transition-colors">
                  <div>
                    <div class="flex items-center gap-2">
                      <span class="font-mono text-xs font-bold text-emerald-400">${p.receiptNo}</span>
                      <span class="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-semibold">${p.method}</span>
                    </div>
                    <div class="text-xs font-semibold text-white mt-1">₹${(p.amount / 100).toLocaleString('en-IN')} Paid</div>
                    <div class="text-[10px] text-slate-400 mt-0.5">${p.paidAt}</div>
                  </div>
                  <button class="btn-view-receipt-modal px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-white/10 transition-colors flex items-center gap-1" data-receipt="${p.receiptNo}" data-amount="${p.amount}" data-date="${p.paidAt}" data-mode="${p.method}">
                    <span class="material-symbols-outlined text-sm">visibility</span>
                    View
                  </button>
                </div>
              `).join('')}
            </div>
          </div>

        </div>

        <!-- Sticky Bottom Tab Navigation Bar -->
        <div class="p-2 border-t border-white/5 bg-slate-900/90 backdrop-blur-md flex items-center justify-around text-xs">
          <button class="btn-portal-tab flex flex-col items-center gap-1 py-1.5 px-4 rounded-xl text-emerald-400 font-bold transition-all" data-tab="home">
            <span class="material-symbols-outlined text-xl">home</span>
            <span class="text-[10px]">Home</span>
          </button>
          <button class="btn-portal-tab flex flex-col items-center gap-1 py-1.5 px-4 rounded-xl text-slate-400 font-medium hover:text-white transition-all" data-tab="pass">
            <span class="material-symbols-outlined text-xl">qr_code_2</span>
            <span class="text-[10px]">Gate Pass</span>
          </button>
          <button class="btn-portal-tab flex flex-col items-center gap-1 py-1.5 px-4 rounded-xl text-slate-400 font-medium hover:text-white transition-all" data-tab="history">
            <span class="material-symbols-outlined text-xl">calendar_month</span>
            <span class="text-[10px]">History</span>
          </button>
          <button class="btn-portal-tab flex flex-col items-center gap-1 py-1.5 px-4 rounded-xl text-slate-400 font-medium hover:text-white transition-all" data-tab="invoices">
            <span class="material-symbols-outlined text-xl">receipt_long</span>
            <span class="text-[10px]">Invoices</span>
          </button>
        </div>

      </div>
    </div>

    <!-- Renewal Info Modal -->
    <div id="modal-portal-renew" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
      <div class="bg-slate-900 border border-white/10 rounded-3xl w-full max-w-md p-6 shadow-2xl">
        <div class="flex items-center justify-between pb-3 border-b border-white/5 mb-4">
          <div>
            <h3 class="text-base font-bold text-white">Renew Membership Plan</h3>
            <p class="text-xs text-slate-400">Available plans at ${gym.gymName}</p>
          </div>
          <button class="btn-close-portal-modal p-2 rounded-xl text-slate-400 hover:text-white">
            <span class="material-symbols-outlined text-lg">close</span>
          </button>
        </div>

        <div class="space-y-2.5 mb-5 max-h-64 overflow-y-auto">
          ${plans.map(p => `
            <div class="p-3 rounded-2xl bg-slate-950 border border-white/5 flex items-center justify-between">
              <div>
                <div class="text-xs font-bold text-white">${p.name}</div>
                <div class="text-[10px] text-slate-400">${p.durationValue} ${p.durationUnit} full access</div>
              </div>
              <span class="font-mono font-bold text-xs text-emerald-400">₹${(p.price/100).toLocaleString('en-IN')}</span>
            </div>
          `).join('')}
        </div>

        <div class="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-slate-300 mb-5">
          <strong class="text-emerald-400 block mb-1">How to Complete Renewal:</strong>
          Visit the front desk terminal to make payment via UPI QR scan, cash, or card, and receive your official GST tax receipt.
        </div>

        <button class="btn-close-portal-modal w-full py-2.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-white/10">
          Got It
        </button>
      </div>
    </div>

    <!-- Single Invoice Viewer Modal -->
    <div id="modal-portal-single-receipt" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
      <div class="bg-white text-slate-900 rounded-3xl w-full max-w-sm p-6 shadow-2xl">
        <div class="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
          <div>
            <div class="text-xs font-black uppercase text-slate-900">${gym.gymName}</div>
            <div class="text-[10px] text-slate-500">PAYMENT RECEIPT</div>
          </div>
          <button class="btn-close-portal-modal p-1.5 rounded-lg text-slate-400 hover:text-slate-800">
            <span class="material-symbols-outlined text-base">close</span>
          </button>
        </div>

        <div class="space-y-3 text-xs mb-5">
          <div class="flex justify-between">
            <span class="text-slate-500">Receipt No:</span>
            <span class="font-mono font-bold text-slate-900" id="receipt-modal-no"></span>
          </div>
          <div class="flex justify-between">
            <span class="text-slate-500">Date:</span>
            <span class="text-slate-800" id="receipt-modal-date"></span>
          </div>
          <div class="flex justify-between">
            <span class="text-slate-500">Member:</span>
            <span class="font-semibold text-slate-900">${member.fullName} (${member.memberId})</span>
          </div>
          <div class="flex justify-between">
            <span class="text-slate-500">Payment Mode:</span>
            <span class="font-semibold text-slate-800" id="receipt-modal-mode"></span>
          </div>
          <div class="pt-3 border-t border-slate-200 flex justify-between text-sm font-extrabold text-slate-950">
            <span>Amount Paid:</span>
            <span class="font-mono text-emerald-700 text-base" id="receipt-modal-amount"></span>
          </div>
        </div>

        <button onclick="window.print()" class="w-full py-2.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white transition-colors flex items-center justify-center gap-1.5 mb-2">
          <span class="material-symbols-outlined text-sm">print</span>
          Print Receipt
        </button>
        <button class="btn-close-portal-modal w-full py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors">
          Close
        </button>
      </div>
    </div>
  `;
}

export function initMemberPortalEvents() {
  // Tab switching logic (clean & robust, no toast spam)
  const tabs = document.querySelectorAll('.btn-portal-tab');
  const tabContents = document.querySelectorAll('.portal-tab-content');

  function switchTab(targetTabId) {
    tabContents.forEach(c => {
      if (c.id === `portal-tab-${targetTabId}`) {
        c.classList.remove('hidden');
      } else {
        c.classList.add('hidden');
      }
    });

    tabs.forEach(t => {
      const isCurrent = t.getAttribute('data-tab') === targetTabId;
      t.className = isCurrent
        ? 'btn-portal-tab flex flex-col items-center gap-1 py-1.5 px-4 rounded-xl text-emerald-400 font-bold transition-all'
        : 'btn-portal-tab flex flex-col items-center gap-1 py-1.5 px-4 rounded-xl text-slate-400 font-medium hover:text-white transition-all';
    });
  }

  tabs.forEach(t => {
    t.addEventListener('click', () => {
      switchTab(t.getAttribute('data-tab'));
    });
  });

  // Quick Action Buttons
  document.getElementById('btn-home-open-pass')?.addEventListener('click', () => switchTab('pass'));
  document.getElementById('btn-quick-workouts')?.addEventListener('click', () => switchTab('history'));
  document.getElementById('btn-quick-invoices')?.addEventListener('click', () => switchTab('invoices'));

  // Modals
  const renewModal = document.getElementById('modal-portal-renew');
  const receiptModal = document.getElementById('modal-portal-single-receipt');

  document.getElementById('btn-quick-renew')?.addEventListener('click', () => {
    renewModal?.classList.remove('hidden');
  });

  document.querySelectorAll('.btn-view-receipt-modal').forEach(btn => {
    btn.addEventListener('click', () => {
      const receiptNo = btn.getAttribute('data-receipt');
      const amountPaise = parseInt(btn.getAttribute('data-amount'), 10) || 0;
      const date = btn.getAttribute('data-date');
      const mode = btn.getAttribute('data-mode');

      document.getElementById('receipt-modal-no').textContent = receiptNo;
      document.getElementById('receipt-modal-date').textContent = date;
      document.getElementById('receipt-modal-mode').textContent = mode;
      document.getElementById('receipt-modal-amount').textContent = `₹${(amountPaise / 100).toLocaleString('en-IN')}.00`;

      receiptModal?.classList.remove('hidden');
    });
  });

  document.querySelectorAll('.btn-close-portal-modal').forEach(btn => {
    btn.addEventListener('click', () => {
      renewModal?.classList.add('hidden');
      receiptModal?.classList.add('hidden');
    });
  });

  [renewModal, receiptModal].forEach(modal => {
    modal?.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.add('hidden');
    });
  });
}
