import { store } from '../services/store.js';
import { playCashChime } from '../utils/audio.js';

export function renderBilling() {
  const gym = store.getActiveGym();
  const members = store.getMembers();
  const primaryColor = gym.branding.primaryColor || '#10b981';

  return `
    <div class="flex flex-col w-full gap-6 pb-12 animate-fadeIn">
      <!-- POS Top Bar -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-slate-900 border border-white/5">
        <div class="flex items-center gap-3">
          <div class="p-3 rounded-xl bg-emerald-500/10 text-emerald-400">
            <span class="material-symbols-outlined text-2xl">point_of_sale</span>
          </div>
          <div>
            <h1 class="text-xl font-bold text-white tracking-tight">POS Billing & Payment Terminal</h1>
            <p class="text-xs text-slate-400">
              Terminal #01 (Operator: <strong class="text-white">${store.data.currentUser.fullName}</strong>) • Fast Payment Ledger
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2">
          <button onclick="window.print()" class="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-white/10 transition-colors">
            <span class="material-symbols-outlined text-base">print</span>
            <span>Print Invoice (Ctrl+P)</span>
          </button>
        </div>
      </div>

      <!-- Two-Column POS Split -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <!-- Left: Payment Entry Form (7 cols) -->
        <div class="lg:col-span-7 bg-slate-900 border border-white/10 rounded-2xl p-6 shadow-xl flex flex-col gap-5">
          <div class="flex items-center justify-between pb-3 border-b border-white/5">
            <h3 class="text-base font-bold text-white flex items-center gap-2">
              <span class="material-symbols-outlined text-emerald-400">receipt_long</span>
              <span>1. Enter Payment Details</span>
            </h3>
            <span class="text-xs text-slate-400">Step 1 of 2</span>
          </div>

          <!-- Select Member -->
          <div>
            <label class="block text-xs uppercase tracking-wider text-slate-400 font-bold mb-1.5">
              Select Member / Athlete
            </label>
            <select 
              id="billing-member-select" 
              class="w-full px-4 py-3 bg-slate-950 border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500 font-medium"
            >
              ${members.map(m => `
                <option value="${m.memberId}">
                  ${m.fullName} (${m.memberId}) — ${m.currentSubscription ? m.currentSubscription.planName : 'No Plan'} [Dues: ₹${(m.totalOutstandingBalance/100)}]
                </option>
              `).join('')}
            </select>
          </div>

          <!-- Line Items & Fee Selection -->
          <div class="p-4 rounded-xl bg-slate-950/70 border border-white/5 flex flex-col gap-3">
            <div class="flex items-center justify-between text-sm">
              <span class="text-slate-300 font-medium">Plan Renewal / Fee Item:</span>
              <span id="pos-plan-name" class="font-bold text-white">Annual VIP Athlete Pass Renewal</span>
            </div>
            <div class="flex items-center justify-between text-sm">
              <span class="text-slate-400">Base Plan Price:</span>
              <span id="pos-base-price" class="font-mono text-slate-200">₹18,000</span>
            </div>
            <div class="flex items-center justify-between text-sm">
              <span class="text-slate-400">Promotional Discount (Voucher):</span>
              <span class="font-mono text-emerald-400">-₹1,500</span>
            </div>
            <div class="pt-2 border-t border-white/10 flex items-center justify-between">
              <span class="text-base font-bold text-white">Net Amount Payable:</span>
              <span id="pos-net-payable" class="text-2xl font-extrabold text-emerald-400 font-mono">₹16,500</span>
            </div>
          </div>

          <!-- Payment Amount Input (Support Partial Payments) -->
          <div>
            <div class="flex items-center justify-between mb-1.5">
              <label class="text-xs uppercase tracking-wider text-slate-400 font-bold">
                Amount Collecting Now (₹)
              </label>
              <span class="text-xs text-slate-500">Partial payments supported</span>
            </div>
            <div class="relative">
              <span class="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 text-lg font-bold">₹</span>
              <input 
                type="number" 
                id="input-pos-amount" 
                value="16500" 
                step="500"
                class="w-full pl-9 pr-4 py-3 bg-slate-950 border border-white/10 rounded-xl text-lg font-bold text-white focus:outline-none focus:border-emerald-500 font-mono"
              />
            </div>
          </div>

          <!-- Payment Method Selector (Tactile Tiles) -->
          <div>
            <label class="block text-xs uppercase tracking-wider text-slate-400 font-bold mb-2">
              Payment Method
            </label>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <button type="button" class="btn-pos-mode px-3 py-3 rounded-xl border border-emerald-500 bg-emerald-500/10 text-emerald-400 flex flex-col items-center gap-1 font-bold text-xs" data-mode="UPI">
                <span class="material-symbols-outlined text-xl">qr_code_scanner</span>
                <span>UPI / QR</span>
              </button>
              <button type="button" class="btn-pos-mode px-3 py-3 rounded-xl border border-white/10 bg-slate-800 text-slate-300 flex flex-col items-center gap-1 font-semibold text-xs hover:border-white/20" data-mode="Cash">
                <span class="material-symbols-outlined text-xl">payments</span>
                <span>Cash</span>
              </button>
              <button type="button" class="btn-pos-mode px-3 py-3 rounded-xl border border-white/10 bg-slate-800 text-slate-300 flex flex-col items-center gap-1 font-semibold text-xs hover:border-white/20" data-mode="Card">
                <span class="material-symbols-outlined text-xl">credit_card</span>
                <span>Card POS</span>
              </button>
              <button type="button" class="btn-pos-mode px-3 py-3 rounded-xl border border-white/10 bg-slate-800 text-slate-300 flex flex-col items-center gap-1 font-semibold text-xs hover:border-white/20" data-mode="Bank Transfer">
                <span class="material-symbols-outlined text-xl">account_balance</span>
                <span>Bank NEFT</span>
              </button>
            </div>
          </div>

          <!-- Dynamic UPI Box Preview -->
          <div id="dynamic-upi-container" class="p-4 rounded-xl bg-slate-950/80 border border-emerald-500/30 flex items-center gap-4">
            <div class="w-20 h-20 bg-white p-1 rounded-lg flex items-center justify-center shrink-0">
              <img src="https://api.qrserver.com/v1/create-qr-code/?size=100x100&data=upi://pay?pa=ironforge@upi&pn=IronForge&am=16500" alt="UPI QR" class="w-full h-full object-contain"/>
            </div>
            <div>
              <div class="text-xs font-bold text-emerald-400">Scan QR to pay via GPay / PhonePe / Paytm</div>
              <div class="text-xs text-slate-400 mt-1">UPI ID: <span class="text-white font-mono">ironforge@hdfcbank</span></div>
              <input 
                type="text" 
                id="input-pos-reference" 
                placeholder="UPI UTR / Reference ID (e.g. 98402148201)" 
                class="mt-2 px-3 py-1.5 bg-slate-900 border border-white/10 rounded-lg text-xs text-white w-full focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <!-- Notes -->
          <div>
            <label class="block text-xs uppercase tracking-wider text-slate-400 font-bold mb-1">
              Internal Reception Note
            </label>
            <input 
              type="text" 
              id="input-pos-notes" 
              placeholder="e.g. Locker #42 renewed. Member paid full fee."
              class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-xs text-white focus:outline-none focus:border-white/20"
            />
          </div>

          <!-- Confirm Payment Button -->
          <button 
            id="btn-submit-payment" 
            class="w-full py-4 px-6 rounded-xl text-sm font-extrabold text-slate-950 flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 active:scale-98 transition-all hover:brightness-110"
            style="background: ${primaryColor};"
          >
            <span class="material-symbols-outlined text-lg">verified</span>
            <span>CONFIRM PAYMENT & ISSUE TAX INVOICE</span>
          </button>
        </div>

        <!-- Right: Official GST Tax Receipt / Invoice Preview (5 cols) -->
        <div class="lg:col-span-5 flex flex-col gap-4">
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold uppercase tracking-wider text-slate-400">Official Document Preview</span>
            <div class="flex items-center gap-2">
              <button onclick="window.print()" class="text-xs font-semibold text-emerald-400 hover:underline flex items-center gap-1">
                <span class="material-symbols-outlined text-sm">print</span> Print
              </button>
            </div>
          </div>

          <!-- Printable Area (Designed for A4 & Screen) -->
          <div id="printable-receipt-area" class="bg-white text-slate-900 p-6 rounded-2xl shadow-2xl border border-slate-200 flex flex-col justify-between min-h-[460px]">
            <div>
              <!-- Invoice Header -->
              <div class="flex items-start justify-between border-b border-slate-200 pb-4 mb-4">
                <div>
                  <h2 class="text-lg font-black text-slate-950 tracking-tight uppercase">${gym.gymName}</h2>
                  <div class="text-[11px] text-slate-600 font-medium">${gym.legalEntity || gym.gymName}</div>
                  <div class="text-[10px] text-slate-500">${gym.address.street}, ${gym.address.city}</div>
                  <div class="text-[10px] text-slate-500">GSTIN: <strong class="text-slate-800">${gym.branding.gstin || '29ABCDE1234F1Z5'}</strong></div>
                </div>
                <div class="text-right">
                  <span class="px-2 py-0.5 rounded text-[10px] font-black bg-emerald-100 text-emerald-800 uppercase tracking-widest border border-emerald-300">
                    TAX INVOICE
                  </span>
                  <div class="text-[11px] font-mono font-bold text-slate-800 mt-1" id="live-receipt-no">
                    ${gym.branding.receiptPrefix}00414
                  </div>
                  <div class="text-[10px] text-slate-500" id="live-receipt-date">
                    ${new Date().toLocaleDateString('en-GB')}
                  </div>
                </div>
              </div>

              <!-- Bill To Member -->
              <div class="p-3 rounded-lg bg-slate-50 border border-slate-200 mb-4 text-xs">
                <div class="font-bold text-slate-950" id="receipt-member-name">Vikram Malhotra</div>
                <div class="text-slate-600">Member ID: <span class="font-mono font-bold text-slate-800" id="receipt-member-id">IFF-00214</span></div>
                <div class="text-slate-600">Contact: <span id="receipt-member-phone">+91 98765 43210</span></div>
              </div>

              <!-- Itemized Table -->
              <table class="w-full text-left text-xs mb-4">
                <thead>
                  <tr class="border-b border-slate-200 text-slate-500 font-semibold">
                    <th class="py-1">Description</th>
                    <th class="py-1 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  <tr>
                    <td class="py-2">
                      <div class="font-bold text-slate-800" id="receipt-item-name">Annual VIP Athlete Pass Renewal</div>
                      <div class="text-[10px] text-slate-500">Validity: 365 Days</div>
                    </td>
                    <td class="py-2 text-right font-mono font-bold text-slate-900" id="receipt-item-price">
                      ₹18,000.00
                    </td>
                  </tr>
                  <tr>
                    <td class="py-1 text-slate-500">Festival Promo Discount</td>
                    <td class="py-1 text-right font-mono text-emerald-600">-₹1,500.00</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <!-- Total Settlement Card -->
            <div class="pt-3 border-t-2 border-slate-900">
              <div class="flex items-center justify-between text-sm font-extrabold text-slate-950 mb-1">
                <span>Total Amount Paid:</span>
                <span class="font-mono text-base text-emerald-700" id="receipt-total-paid">₹16,500.00</span>
              </div>
              <div class="flex items-center justify-between text-xs text-slate-600 mb-3">
                <span>Payment Mode:</span>
                <span class="font-semibold text-slate-800" id="receipt-payment-mode">UPI (Ref: Direct)</span>
              </div>

              <div class="flex items-center justify-between pt-2 border-t border-slate-200 text-[10px] text-slate-500">
                <span>Verified by: ${store.data.currentUser.fullName}</span>
                <span class="font-bold text-emerald-800">● PAID & VERIFIED</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

export function initBillingEvents() {
  const selectMember = document.getElementById('billing-member-select');
  const inputAmount = document.getElementById('input-pos-amount');
  const btnSubmit = document.getElementById('btn-submit-payment');
  let selectedMode = 'UPI';

  // Mode Buttons
  document.querySelectorAll('.btn-pos-mode').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.btn-pos-mode').forEach(b => {
        b.className = 'btn-pos-mode px-3 py-3 rounded-xl border border-white/10 bg-slate-800 text-slate-300 flex flex-col items-center gap-1 font-semibold text-xs hover:border-white/20';
      });
      btn.className = 'btn-pos-mode px-3 py-3 rounded-xl border border-emerald-500 bg-emerald-500/10 text-emerald-400 flex flex-col items-center gap-1 font-bold text-xs';
      selectedMode = btn.getAttribute('data-mode');

      const receiptMode = document.getElementById('receipt-payment-mode');
      if (receiptMode) receiptMode.textContent = selectedMode;

      const upiBox = document.getElementById('dynamic-upi-container');
      if (upiBox) {
        upiBox.style.display = (selectedMode === 'UPI') ? 'flex' : 'none';
      }
    });
  });

  // Member select changes receipt
  if (selectMember) {
    selectMember.addEventListener('change', (e) => {
      const memberId = e.target.value;
      const member = store.getMembers().find(m => m.memberId === memberId);
      if (member) {
        const rName = document.getElementById('receipt-member-name');
        const rId = document.getElementById('receipt-member-id');
        const rPhone = document.getElementById('receipt-member-phone');
        const planName = document.getElementById('pos-plan-name');
        const basePrice = document.getElementById('pos-base-price');
        const netPayable = document.getElementById('pos-net-payable');
        const rItemName = document.getElementById('receipt-item-name');
        const rItemPrice = document.getElementById('receipt-item-price');
        const rTotal = document.getElementById('receipt-total-paid');
        
        if (rName) rName.textContent = member.fullName;
        if (rId) rId.textContent = member.memberId;
        if (rPhone) rPhone.textContent = member.phone;
        
        let feeRupees = 2500;
        let planTitle = 'Membership Pass';
        if (member.currentSubscription) {
          feeRupees = member.currentSubscription.fee ? Math.round(member.currentSubscription.fee / 100) : 2500;
          planTitle = member.currentSubscription.planName + ' Renewal';
        } else if (member.totalOutstandingBalance > 0) {
          feeRupees = Math.round(member.totalOutstandingBalance / 100);
          planTitle = 'Pending Dues Settlement';
        }

        if (planName) planName.textContent = planTitle;
        if (basePrice) basePrice.textContent = '₹' + feeRupees.toLocaleString('en-IN');
        if (netPayable) netPayable.textContent = '₹' + feeRupees.toLocaleString('en-IN');
        if (inputAmount) inputAmount.value = feeRupees;
        if (rItemName) rItemName.textContent = planTitle;
        if (rItemPrice) rItemPrice.textContent = '₹' + feeRupees.toLocaleString('en-IN') + '.00';
        if (rTotal) rTotal.textContent = '₹' + feeRupees.toLocaleString('en-IN') + '.00';
      }
    });
  }

  // Amount input updates receipt
  if (inputAmount) {
    inputAmount.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value) || 0;
      const receiptTotal = document.getElementById('receipt-total-paid');
      if (receiptTotal) {
        receiptTotal.textContent = `₹${val.toLocaleString('en-IN')}.00`;
      }
    });
  }

  // Submit Payment
  if (btnSubmit) {
    btnSubmit.addEventListener('click', () => {
      const memberId = selectMember.value;
      const amountRupees = parseFloat(inputAmount.value);
      if (!amountRupees || amountRupees <= 0) {
        showToast('Please enter a valid payment amount.', 'warning');
        return;
      }

      const reference = document.getElementById('input-pos-reference')?.value || 'COUNTER-REC';
      const notes = document.getElementById('input-pos-notes')?.value || '';

      try {
        const payment = store.recordPayment({
          memberId,
          amount: Math.round(amountRupees * 100), // convert to paise minor units
          method: selectedMode,
          reference,
          notes
        });

        playCashChime();
        showToast(`Payment Successful! Receipt: ${payment.receiptNo} | ₹${(payment.amount/100).toLocaleString('en-IN')} via ${payment.method}`, 'success');
        window.location.hash = '#/dashboard';
      } catch (err) {
        showToast(`Error: ${err.message}`, 'error');
      }
    });
  }
}
