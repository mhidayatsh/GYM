import { store } from '../services/store.js';
import { auth, ROLES } from '../services/auth.js';

export function renderLogin() {
  const gyms = Object.values(store.data.gyms);
  const activeGym = store.getActiveGym();

  return `
    <div class="min-h-[80vh] flex items-center justify-center py-6 px-4 animate-fadeIn">
      <div class="w-full max-w-md bg-slate-900/90 border border-white/10 rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-xl relative overflow-hidden">
        <!-- Ambient background glow -->
        <div class="absolute -top-24 -right-24 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none"></div>
        <div class="absolute -bottom-24 -left-24 w-64 h-64 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none"></div>

        <!-- Header -->
        <div class="text-center mb-6">
          <div class="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-emerald-500/20 text-emerald-400 mb-3 shadow-lg shadow-emerald-500/10 border border-emerald-500/30">
            <span class="material-symbols-outlined text-3xl">fitness_center</span>
          </div>
          <h1 class="text-2xl font-black text-white tracking-tight">FitPulse SaaS Portal</h1>
          <p class="text-xs text-slate-400 mt-1">Multi-Gym Management & Digital Access Cloud</p>
        </div>

        <!-- Auth Tabs -->
        <div class="flex items-center bg-slate-950/80 p-1 rounded-xl mb-6 border border-white/5 text-xs font-semibold">
          <button type="button" class="tab-login-mode flex-1 py-2 rounded-lg transition-all text-white bg-slate-800 shadow" data-tab="staff">
            Staff & Owner
          </button>
          <button type="button" class="tab-login-mode flex-1 py-2 rounded-lg transition-all text-slate-400 hover:text-white" data-tab="member">
            Member Mobile
          </button>
        </div>

        <!-- Tab 1: Staff / Owner Form -->
        <form id="form-login-staff" class="flex flex-col gap-4 text-xs">
          <div>
            <label class="block text-slate-300 font-semibold mb-1">Select Gym Workspace</label>
            <select id="login-gym-id" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white font-medium focus:outline-none focus:border-emerald-500">
              ${gyms.map(g => `
                <option value="${g.gymId}" ${g.gymId === activeGym.gymId ? 'selected' : ''}>
                  ${g.gymName} (${g.address.city})
                </option>
              `).join('')}
            </select>
          </div>

          <div>
            <label class="block text-slate-300 font-semibold mb-1">Email or Username</label>
            <input 
              type="text" 
              id="login-staff-email" 
              placeholder="e.g. rahul@ironforge.com" 
              value="rahul@ironforge.com"
              required 
              class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <div class="flex items-center justify-between mb-1">
              <label class="text-slate-300 font-semibold">Password</label>
              <a href="javascript:void(0)" id="btn-forgot-password" class="text-emerald-400 hover:underline text-[11px]">Forgot?</a>
            </div>
            <div class="relative">
              <input 
                type="password" 
                id="login-staff-password" 
                value="••••••••••••"
                required 
                class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white focus:outline-none focus:border-emerald-500 pr-10"
              />
              <button type="button" id="btn-toggle-pwd" class="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white">
                <span class="material-symbols-outlined text-base">visibility</span>
              </button>
            </div>
          </div>

          <button 
            type="submit" 
            class="w-full mt-2 py-3 rounded-xl text-sm font-bold text-slate-950 bg-emerald-500 hover:bg-emerald-400 transition-all shadow-lg shadow-emerald-500/20 active:scale-98"
          >
            Sign In to Workspace
          </button>
        </form>

        <!-- Tab 2: Member Quick Mobile Access (Hidden by default) -->
        <form id="form-login-member" class="hidden flex flex-col gap-4 text-xs">
          <div>
            <label class="block text-slate-300 font-semibold mb-1">Registered Mobile Number</label>
            <div class="relative">
              <span class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-xs">+91</span>
              <input 
                type="tel" 
                id="login-member-phone" 
                placeholder="98765 43210" 
                value="9876543210"
                class="w-full pl-12 pr-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>
            <p class="text-[11px] text-slate-500 mt-1">Enter your phone number registered with the gym front desk.</p>
          </div>

          <button 
            type="submit" 
            class="w-full mt-2 py-3 rounded-xl text-sm font-bold text-slate-950 bg-cyan-400 hover:bg-cyan-300 transition-all shadow-lg shadow-cyan-400/20 active:scale-98"
          >
            Access My Digital Gym Pass
          </button>
        </form>

        <!-- Instant Persona Switcher (For Demo & Testing) -->
        <div class="mt-6 pt-5 border-t border-white/5">
          <span class="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2 text-center">
            Instant Demo Logins (1-Click):
          </span>
          <div class="grid grid-cols-2 gap-2 text-[11px]">
            <button type="button" class="btn-quick-login p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors border border-white/5 flex items-center gap-1.5 justify-center" data-role="gym_owner">
              <span>👑 Owner (Indiranagar)</span>
            </button>
            <button type="button" class="btn-quick-login p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors border border-white/5 flex items-center gap-1.5 justify-center" data-role="receptionist">
              <span>📋 Desk Staff (Pooja)</span>
            </button>
            <button type="button" class="btn-quick-login p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors border border-white/5 flex items-center gap-1.5 justify-center" data-role="member">
              <span>📱 Member (Vikram)</span>
            </button>
            <button type="button" class="btn-quick-login p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-indigo-300 hover:text-indigo-200 transition-colors border border-indigo-500/20 flex items-center gap-1.5 justify-center" data-role="super_admin">
              <span>🚀 Founder Super Admin</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  `;
}

export function initLoginEvents() {
  const tabs = document.querySelectorAll('.tab-login-mode');
  const formStaff = document.getElementById('form-login-staff');
  const formMember = document.getElementById('form-login-member');
  const togglePwd = document.getElementById('btn-toggle-pwd');
  const pwdInput = document.getElementById('login-staff-password');
  const btnForgot = document.getElementById('btn-forgot-password');

  // Tab switching
  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      tabs.forEach(t => {
        t.className = 'tab-login-mode flex-1 py-2 rounded-lg transition-all text-slate-400 hover:text-white';
      });
      tab.className = 'tab-login-mode flex-1 py-2 rounded-lg transition-all text-white bg-slate-800 shadow';

      const target = tab.getAttribute('data-tab');
      if (target === 'staff') {
        formStaff?.classList.remove('hidden');
        formMember?.classList.add('hidden');
      } else {
        formStaff?.classList.add('hidden');
        formMember?.classList.remove('hidden');
      }
    });
  });

  // Password visibility toggle
  togglePwd?.addEventListener('click', () => {
    if (!pwdInput) return;
    const isPwd = pwdInput.type === 'password';
    pwdInput.type = isPwd ? 'text' : 'password';
    togglePwd.innerHTML = `<span class="material-symbols-outlined text-base">${isPwd ? 'visibility_off' : 'visibility'}</span>`;
  });

  // Forgot password
  btnForgot?.addEventListener('click', () => {
    showToast('Password reset link sent to registered email address.', 'info');
  });

  // Quick 1-click logins
  document.querySelectorAll('.btn-quick-login').forEach(btn => {
    btn.addEventListener('click', () => {
      const role = btn.getAttribute('data-role');
      auth.switchPersona(role);
      showToast(`Welcome back, ${auth.getCurrentUser().fullName}!`, 'success');

      if (role === ROLES.MEMBER) {
        window.location.hash = '#/member-portal';
      } else {
        window.location.hash = '#/dashboard';
      }
    });
  });

  // Staff Form Submit
  formStaff?.addEventListener('submit', (e) => {
    e.preventDefault();
    const gymId = document.getElementById('login-gym-id')?.value;
    const email = document.getElementById('login-staff-email')?.value?.trim() || '';

    if (gymId) store.switchGym(gymId);

    try {
      auth.login({ email, password: 'password123' });
      showToast(`Signed in as ${auth.getCurrentUser().fullName}`, 'success');
      window.location.hash = '#/dashboard';
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Member Form Submit
  formMember?.addEventListener('submit', (e) => {
    e.preventDefault();
    const phone = document.getElementById('login-member-phone')?.value?.trim() || '';

    try {
      auth.login({ phone });
      showToast(`Welcome ${auth.getCurrentUser().fullName}!`, 'success');
      window.location.hash = '#/member-portal';
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}
