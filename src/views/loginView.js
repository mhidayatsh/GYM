import { isLiveFirebaseConfigured, firebaseConfig } from '../config/firebase.js';
import { store } from '../services/store.js';
import { auth, ROLES } from '../services/auth.js';
import { escapeHtml, validatePasswordStrength } from '../utils/media.js';

function getPostLoginRoute(role) {
  return role === ROLES.MEMBER ? '#/member-portal' : '#/dashboard';
}

function setButtonLoading(btn, isLoading, loadingText = 'Please wait...') {
  if (!btn) return;
  if (isLoading) {
    btn.dataset.originalHtml = btn.innerHTML;
    btn.disabled = true;
    btn.classList.add('opacity-70', 'cursor-not-allowed');
    btn.innerHTML = `<span class="inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin"></span><span>${escapeHtml(loadingText)}</span>`;
  } else {
    btn.disabled = false;
    btn.classList.remove('opacity-70', 'cursor-not-allowed');
    if (btn.dataset.originalHtml) {
      btn.innerHTML = btn.dataset.originalHtml;
    }
  }
}

function showLoginError(message) {
  const banner = document.getElementById('login-error-banner');
  const text = document.getElementById('login-error-text');
  if (!banner || !text) return;
  if (!message) {
    banner.classList.add('hidden');
    text.innerHTML = '';
    return;
  }
  const safeMsg = escapeHtml(message);
  if (message.includes('firestore.rules') && firebaseConfig.projectId) {
    text.innerHTML = `${safeMsg} <a href="https://console.firebase.google.com/project/${encodeURIComponent(firebaseConfig.projectId)}/firestore/rules" target="_blank" rel="noopener noreferrer" class="underline font-bold text-amber-300 hover:text-amber-200 inline-block mt-1">Open Firebase Firestore Rules →</a>`;
  } else {
    text.textContent = message;
  }
  banner.classList.remove('hidden');
}

const GOOGLE_G_ICON_SVG = `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
  <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"/>
  <path fill="#34A853" d="M12 24c3.3 0 6.08-1.09 8.11-2.96l-3.88-3.05c-1.09.73-2.49 1.16-4.23 1.16-3.25 0-6.01-2.19-7-5.15H.98v3.14C3.03 21.21 7.19 24 12 24Z"/>
  <path fill="#FBBC05" d="M5 14c-.25-.73-.39-1.51-.39-2.32 0-.81.14-1.59.39-2.32V6.22H.98A11.96 11.96 0 0 0 0 11.68c0 1.93.46 3.76 1.28 5.46L5 14Z"/>
  <path fill="#EA4335" d="M12 4.75c1.79 0 3.4.62 4.67 1.82l3.5-3.5C18.07 1.19 15.3 0 12 0 7.19 0 3.03 2.79.98 6.22L5 9.36C5.99 6.94 8.75 4.75 12 4.75Z"/>
</svg>`;

export function renderLogin() {
  const isLive = isLiveFirebaseConfigured();
  const gyms = Object.values(store.data.gyms || {});
  const activeGym = store.getActiveGym();
  const hashQuery = window.location.hash.split('?')[1];
  const loginParams = hashQuery ? new URLSearchParams(hashQuery) : null;
  const clubIdParam = String(loginParams?.get('clubId') || '').trim().slice(0, 64);
  const clubNameParam = String(loginParams?.get('clubName') || '').trim().slice(0, 120);
  if (clubIdParam || clubNameParam) {
    auth.setPendingClubHint({ clubId: clubIdParam, clubName: clubNameParam });
  }
  const clubHint = clubNameParam ? { clubId: clubIdParam, clubName: clubNameParam } : auth.getPendingClubHint();
  const defaultMemberTab = loginParams?.get('tab') === 'member' || Boolean(clubIdParam || clubNameParam);

  return `
    <div class="min-h-[88vh] flex items-center justify-center py-4 px-4 animate-fadeIn">
      <div class="w-full max-w-md bg-slate-900 border border-white/10 rounded-2xl p-5 sm:p-7 shadow-xl relative overflow-hidden">
        <!-- Theme Toggle Button -->
        <button type="button" class="btn-theme-toggle absolute top-4 right-4 z-20 flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-white/10 text-slate-300 hover:text-white text-[11px] font-medium transition-colors" title="Switch Dark / Light Theme">
          <span class="material-symbols-outlined text-sm theme-toggle-icon text-slate-400">light_mode</span>
          <span class="theme-toggle-label">Light</span>
        </button>

        <!-- Header -->
        <div class="text-center mb-5 relative z-10">
          <div class="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-slate-800 text-emerald-400 mb-2.5 border border-white/10">
            <span class="material-symbols-outlined text-2xl">fitness_center</span>
          </div>
          <h1 class="text-2xl font-bold text-white tracking-tight">${clubHint?.clubName ? escapeHtml(clubHint.clubName) : 'FitPulse Portal'}</h1>
          <p class="text-xs text-slate-400 mt-0.5">${clubHint?.clubName ? 'Member Digital Pass &amp; Club Portal' : 'Multi-Gym Management &amp; Member Access'}</p>
          <div class="mt-2.5 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[10px] font-semibold border ${
            isLive
              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
              : 'bg-amber-500/10 text-amber-400 border-amber-500/25'
          }">
            <span class="material-symbols-outlined text-xs">${isLive ? 'verified_user' : 'science'}</span>
            <span>${isLive ? 'Secured Cloud Access' : 'Local Demo Workspace'}</span>
          </div>
        </div>

        <!-- Inline Error / Alert Banner -->
        <div id="login-error-banner" class="hidden mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2 relative z-10">
          <span class="material-symbols-outlined text-base text-rose-400 shrink-0 mt-0.5">error</span>
          <span id="login-error-text" class="leading-relaxed"></span>
        </div>

        <!-- Auth Tabs -->
        <div class="flex items-center bg-slate-950/80 p-1 rounded-xl mb-5 border border-white/5 text-xs font-semibold relative z-10">
          <button type="button" class="tab-login-mode flex-1 py-2 rounded-lg transition-all ${defaultMemberTab ? 'text-slate-400 hover:text-white' : 'text-white bg-slate-800 shadow'}" data-tab="staff">
            Staff &amp; Owner
          </button>
          <button type="button" class="tab-login-mode flex-1 py-2 rounded-lg transition-all ${defaultMemberTab ? 'text-white bg-slate-800 shadow' : 'text-slate-400 hover:text-white'}" data-tab="member">
            Member Access
          </button>
        </div>

        <!-- TAB 1: Staff / Owner / Super Admin -->
        <div id="panel-login-staff" class="${defaultMemberTab ? 'hidden ' : ''}flex flex-col gap-4 text-xs relative z-10">
          <form id="form-login-staff" class="flex flex-col gap-4">
            ${!isLive && gyms.length > 0 ? `
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Select Gym Workspace</label>
                <select id="login-gym-id" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white font-medium focus:outline-none focus:border-emerald-500">
                  ${gyms.map((g) => `
                    <option value="${escapeHtml(g.gymId)}" ${g.gymId === activeGym.gymId ? 'selected' : ''}>
                      ${escapeHtml(g.gymName)} (${escapeHtml(g.address?.city || '')})
                    </option>
                  `).join('')}
                </select>
              </div>
            ` : ''}

            <div>
              <label class="block text-slate-300 font-semibold mb-1">Work Email Address</label>
              <input
                type="email"
                id="login-staff-email"
                placeholder="${isLive ? 'owner@yourgym.com' : 'rahul@ironforge.com'}"
                value="${isLive ? '' : 'rahul@ironforge.com'}"
                autocomplete="email"
                required
                class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <div class="flex items-center justify-between mb-1">
                <label class="text-slate-300 font-semibold">Password</label>
                <button type="button" id="btn-forgot-password" class="text-emerald-400 hover:underline text-[11px] font-semibold">
                  Forgot Password?
                </button>
              </div>
              <div class="relative">
                <input
                  type="password"
                  id="login-staff-password"
                  placeholder="Enter your password"
                  value="${isLive ? '' : 'password123'}"
                  autocomplete="current-password"
                  required
                  class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white focus:outline-none focus:border-emerald-500 pr-10"
                />
                <button type="button" id="btn-toggle-pwd" class="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white" aria-label="Toggle password visibility">
                  <span class="material-symbols-outlined text-base">visibility</span>
                </button>
              </div>
            </div>

            <button
              type="submit"
              id="btn-staff-submit"
              class="w-full mt-1 py-3 rounded-xl text-sm font-bold text-slate-950 bg-emerald-500 hover:bg-emerald-400 transition-all shadow-sm flex items-center justify-center gap-2"
            >
              <span>Sign In to Workspace</span>
              <span class="material-symbols-outlined text-base">arrow_forward</span>
            </button>
          </form>

          ${isLive ? `
            <div class="relative flex items-center py-1">
              <div class="flex-grow border-t border-white/10"></div>
              <span class="px-3 text-[10px] uppercase tracking-wider text-slate-500 font-bold">or continue with</span>
              <div class="flex-grow border-t border-white/10"></div>
            </div>

            <button
              type="button"
              id="btn-google-signin-staff"
              class="w-full py-2.5 px-4 rounded-xl text-xs font-bold bg-white hover:bg-slate-50 text-slate-900 border border-slate-200 transition-all flex items-center justify-center gap-2.5 shadow-sm"
            >
              ${GOOGLE_G_ICON_SVG}
              <span>Sign in with Google</span>
            </button>

            <p class="text-[11px] text-slate-500 text-center leading-relaxed">
              Staff &amp; Gym Owners use accounts provisioned by your Admin or Gym Owner.
            </p>
          ` : ''}
        </div>

        <!-- TAB 2: Member Access (Phone OTP + Email/Google Fallback) -->
        <div id="panel-login-member" class="${defaultMemberTab ? '' : 'hidden '}flex flex-col gap-3.5 text-xs relative z-10">
          ${isLive ? `
            <div class="flex items-center justify-center gap-1.5 bg-slate-950/60 p-1 rounded-xl border border-white/5 text-[11px]">
              <button type="button" id="btn-member-mode-email" class="flex-1 py-1.5 px-2 rounded-lg font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 whitespace-nowrap flex items-center justify-center gap-1.5">
                <span class="material-symbols-outlined text-sm">mail</span>
                <span>Email / Google</span>
              </button>
              <button type="button" id="btn-member-mode-otp" class="flex-1 py-1.5 px-2 rounded-lg font-semibold text-slate-400 hover:text-white whitespace-nowrap flex items-center justify-center gap-1.5">
                <span class="material-symbols-outlined text-sm">smartphone</span>
                <span>Phone OTP</span>
              </button>
            </div>
          ` : ''}

          <!-- Sub-panel A: Phone OTP -->
          <form id="form-login-member-otp" class="${isLive ? 'hidden ' : ''}flex flex-col gap-3.5">
            <div id="member-otp-step1" class="flex flex-col gap-3">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Registered Mobile Number</label>
                <div class="relative">
                  <span class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-xs">+91</span>
                  <input
                    type="tel"
                    id="login-member-phone"
                    placeholder="98765 43210"
                    value="${isLive ? '' : '9876543210'}"
                    autocomplete="tel"
                    class="w-full pl-12 pr-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white font-mono focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <p class="text-[11px] text-slate-500 mt-1.5">
                  ${isLive ? 'Sign in with your gym-registered mobile OTP, or switch to Email / Google above.' : 'Enter phone number registered with gym front desk.'}
                </p>
              </div>

              <div id="recaptcha-container"></div>

              <button
                type="submit"
                id="btn-send-otp"
                class="w-full py-3 rounded-xl text-sm font-bold text-slate-950 bg-cyan-400 hover:bg-cyan-300 transition-all shadow-lg shadow-cyan-400/20 flex items-center justify-center gap-2"
              >
                <span>${isLive ? 'Send OTP Code' : 'Access My Digital Gym Pass'}</span>
                <span class="material-symbols-outlined text-base">${isLive ? 'sms' : 'qr_code_2'}</span>
              </button>
            </div>

            <!-- Step 2: 6-digit OTP Entry -->
            <div id="member-otp-step2" class="hidden flex flex-col gap-3">
              <div class="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-300 text-[11px] flex items-center justify-between">
                <span>OTP sent to <strong id="otp-target-phone" class="font-mono text-white"></strong></span>
                <button type="button" id="btn-change-otp-phone" class="underline text-cyan-200 hover:text-white font-semibold">Edit</button>
              </div>

              <div>
                <label class="block text-slate-300 font-semibold mb-1">Enter 6-Digit OTP</label>
                <input
                  type="text"
                  id="login-member-otp-code"
                  inputmode="numeric"
                  maxlength="6"
                  autocomplete="one-time-code"
                  placeholder="• • • • • •"
                  class="w-full px-4 py-3 bg-slate-950 border border-white/10 rounded-xl text-center text-lg tracking-[0.5em] font-mono text-white focus:outline-none focus:border-cyan-400"
                />
              </div>

              <button
                type="button"
                id="btn-verify-otp"
                class="w-full py-3 rounded-xl text-sm font-bold text-slate-950 bg-emerald-400 hover:bg-emerald-300 transition-all shadow-lg shadow-emerald-400/20 flex items-center justify-center gap-2"
              >
                <span>Verify &amp; Open Gym Pass</span>
                <span class="material-symbols-outlined text-base">verified</span>
              </button>
            </div>
          </form>

          <!-- Sub-panel B: Member Email / Activate Portal / Google -->
          ${isLive ? `
            <div id="member-email-fallback" class="flex flex-col gap-2.5">
              <div id="member-portal-mode-banner" class="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/25 text-[11px] text-cyan-300 leading-relaxed">
                <span id="member-portal-mode-banner-text">
                  ${clubHint?.clubName
                    ? `Enrolled at <strong class="text-white">${escapeHtml(clubHint.clubName)}</strong>? Sign in below, tap <strong class="text-white">Activate Portal</strong> on first visit, or Continue with Google.`
                    : `Enrolled at a FitPulse partner gym? Sign in below, tap <strong class="text-white">First time? Activate Portal</strong> on your initial visit, or Continue with Google.`}
                </span>
              </div>
              <form id="form-login-member-email" class="flex flex-col gap-2.5">
                <div class="flex items-center justify-between text-[11px] mb-0.5">
                  <span class="text-slate-400 font-semibold" id="member-email-mode-title">Sign in to Member Portal</span>
                  <button type="button" id="btn-toggle-member-signup" class="text-cyan-400 hover:underline font-bold">
                    First time? Activate Portal
                  </button>
                </div>

                <div id="member-signup-extra" class="hidden flex flex-col gap-2.5">
                  <div class="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[10px] text-amber-300 leading-relaxed">
                    <strong>Requires existing gym registration:</strong> Enter the <strong>exact email address</strong> your gym front desk saved for you. After verifying your email, your profile links automatically to your gym.
                  </div>
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label class="block text-slate-300 font-semibold mb-1">Full Name</label>
                      <input type="text" id="member-reg-name" placeholder="Vikram Malhotra" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-white focus:outline-none focus:border-cyan-400" />
                    </div>
                    <div>
                      <label class="block text-slate-300 font-semibold mb-1">Mobile <span class="text-slate-500 font-normal">(optional)</span></label>
                      <input type="tel" id="member-reg-phone" placeholder="9876543210" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-white font-mono focus:outline-none focus:border-cyan-400" />
                    </div>
                  </div>
                </div>

                <div>
                  <label class="block text-slate-300 font-semibold mb-1">Registered Email Address</label>
                  <input type="email" id="member-login-email" required placeholder="member@email.com" autocomplete="email" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white focus:outline-none focus:border-cyan-400" />
                </div>

                <div>
                  <div class="flex items-center justify-between mb-1">
                    <label class="text-slate-300 font-semibold">Password</label>
                    <button type="button" id="btn-member-forgot-password" class="text-cyan-400 hover:underline text-[11px] font-semibold">
                      Forgot / Set Password?
                    </button>
                  </div>
                  <div class="relative">
                    <input type="password" id="member-login-password" required minlength="1" autocomplete="current-password" placeholder="Enter your password" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white focus:outline-none focus:border-cyan-400 pr-10" />
                    <button type="button" id="btn-toggle-member-pwd" class="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white" aria-label="Toggle password visibility">
                      <span class="material-symbols-outlined text-base">visibility</span>
                    </button>
                  </div>
                </div>

                <button type="submit" id="btn-member-email-submit" class="w-full py-2.5 rounded-xl text-sm font-bold text-slate-950 bg-cyan-400 hover:bg-cyan-300 transition-all shadow-lg shadow-cyan-400/20 flex items-center justify-center gap-2">
                  <span id="member-email-submit-label">Sign In with Email</span>
                </button>
              </form>

              <div class="relative flex items-center py-0.5">
                <div class="flex-grow border-t border-white/10"></div>
                <span class="px-3 text-[10px] uppercase tracking-wider text-slate-500 font-bold">or continue with</span>
                <div class="flex-grow border-t border-white/10"></div>
              </div>

              <button type="button" id="btn-google-signin-member" class="w-full py-2.5 px-4 rounded-xl text-xs font-bold bg-white hover:bg-slate-50 text-slate-900 border border-slate-200 transition-all flex items-center justify-center gap-2.5 shadow-sm">
                ${GOOGLE_G_ICON_SVG}
                <span>Continue with Google</span>
              </button>
            </div>
          ` : ''}
        </div>

        <div class="mt-5 pt-3.5 border-t border-white/5 text-center text-[10px] text-slate-500 relative z-10">
          Role-Based Multi-Tenant Security &bull; FitPulse Cloud
        </div>

        <!-- Demo-Only 1-Click Logins (Hidden automatically when Live Firebase is active) -->
        ${!isLive ? `
          <div class="mt-6 pt-5 border-t border-white/5 relative z-10">
            <span class="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2 text-center">
              Instant Demo Logins (1-Click):
            </span>
            <div class="grid grid-cols-2 gap-2 text-[11px]">
              <button type="button" class="btn-quick-login p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 transition-colors flex items-center gap-1.5 justify-center font-medium" data-role="gym_owner">
                <span class="material-symbols-outlined text-sm text-slate-400">admin_panel_settings</span>
                <span>Owner (Indiranagar)</span>
              </button>
              <button type="button" class="btn-quick-login p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 transition-colors flex items-center gap-1.5 justify-center font-medium" data-role="receptionist">
                <span class="material-symbols-outlined text-sm text-slate-400">desk</span>
                <span>Desk Staff (Pooja)</span>
              </button>
              <button type="button" class="btn-quick-login p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 transition-colors flex items-center gap-1.5 justify-center font-medium" data-role="trainer">
                <span class="material-symbols-outlined text-sm text-slate-400">fitness_center</span>
                <span>Coach (Arjun)</span>
              </button>
              <button type="button" class="btn-quick-login p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 transition-colors flex items-center gap-1.5 justify-center font-medium" data-role="member">
                <span class="material-symbols-outlined text-sm text-slate-400">badge</span>
                <span>Member (Vikram)</span>
              </button>
              <button type="button" class="col-span-2 btn-quick-login p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 transition-colors flex items-center gap-1.5 justify-center font-medium" data-role="super_admin">
                <span class="material-symbols-outlined text-sm text-slate-400">shield_person</span>
                <span>Founder Super Admin</span>
              </button>
            </div>
          </div>
        ` : ''}
      </div>
    </div>
  `;
}

export function initLoginEvents() {
  const isLive = isLiveFirebaseConfigured();
  const tabs = document.querySelectorAll('.tab-login-mode');
  const panelStaff = document.getElementById('panel-login-staff');
  const panelMember = document.getElementById('panel-login-member');
  const formStaff = document.getElementById('form-login-staff');
  const togglePwd = document.getElementById('btn-toggle-pwd');
  const pwdInput = document.getElementById('login-staff-password');
  const btnForgot = document.getElementById('btn-forgot-password');

  showLoginError(auth.lastAuthError || '');

  // Top-level Tab Switching (Staff vs Member)
  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      showLoginError('');
      tabs.forEach((t) => {
        t.className = 'tab-login-mode flex-1 py-2 rounded-lg transition-all text-slate-400 hover:text-white';
      });
      tab.className = 'tab-login-mode flex-1 py-2 rounded-lg transition-all text-white bg-slate-800 shadow';

      const target = tab.getAttribute('data-tab');
      if (target === 'staff') {
        panelStaff?.classList.remove('hidden');
        panelMember?.classList.add('hidden');
      } else {
        panelStaff?.classList.add('hidden');
        panelMember?.classList.remove('hidden');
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

  // Forgot Password
  btnForgot?.addEventListener('click', async () => {
    showLoginError('');
    const email = document.getElementById('login-staff-email')?.value?.trim() || '';
    if (!email || !email.includes('@')) {
      showLoginError('Enter your registered email address first, then click Forgot Password.');
      return;
    }
    if (!isLive) {
      showToast('Demo Mode: password reset simulated.', 'info');
      return;
    }
    try {
      await auth.sendPasswordReset(email);
      showToast(`Password reset link sent to ${email}`, 'success');
    } catch (err) {
      showLoginError(err.message);
    }
  });

  // Staff Email/Password Submit
  formStaff?.addEventListener('submit', async (e) => {
    e.preventDefault();
    showLoginError('');

    const gymId = document.getElementById('login-gym-id')?.value;
    const email = document.getElementById('login-staff-email')?.value?.trim() || '';
    const password = document.getElementById('login-staff-password')?.value || '';
    const submitBtn = document.getElementById('btn-staff-submit');

    if (!isLive && gymId) store.switchGym(gymId);

    setButtonLoading(submitBtn, true, 'Signing in...');
    try {
      const user = await auth.loginWithEmailPassword(email, password);
      showToast(`Welcome back, ${user.fullName}!`, 'success');
      window.location.hash = getPostLoginRoute(user.role);
    } catch (err) {
      showLoginError(err.message);
      showToast(err.message, 'error');
    } finally {
      setButtonLoading(submitBtn, false);
    }
  });

  // Google Sign-In (Staff & Member)
  const handleGoogleClick = async (btn) => {
    showLoginError('');
    setButtonLoading(btn, true, 'Connecting to Google...');
    try {
      const user = await auth.loginWithGoogle();
      showToast(`Signed in as ${user.fullName} (${user.role.replace('_', ' ')})`, 'success');
      window.location.hash = getPostLoginRoute(user.role);
    } catch (err) {
      showLoginError(err.message);
      showToast(err.message, 'error');
    } finally {
      setButtonLoading(btn, false);
    }
  };

  document.getElementById('btn-google-signin-staff')?.addEventListener('click', (e) => {
    handleGoogleClick(e.currentTarget);
  });
  document.getElementById('btn-google-signin-member')?.addEventListener('click', (e) => {
    handleGoogleClick(e.currentTarget);
  });

  // Member Sub-mode Toggle (Phone OTP vs Email/Google)
  const btnModeOtp = document.getElementById('btn-member-mode-otp');
  const btnModeEmail = document.getElementById('btn-member-mode-email');
  const formOtp = document.getElementById('form-login-member-otp');
  const emailFallback = document.getElementById('member-email-fallback');

  btnModeOtp?.addEventListener('click', () => {
    showLoginError('');
    btnModeOtp.className = 'flex-1 py-1.5 px-2 rounded-lg font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 whitespace-nowrap flex items-center justify-center gap-1.5';
    if (btnModeEmail) btnModeEmail.className = 'flex-1 py-1.5 px-2 rounded-lg font-semibold text-slate-400 hover:text-white whitespace-nowrap flex items-center justify-center gap-1.5';
    formOtp?.classList.remove('hidden');
    emailFallback?.classList.add('hidden');
  });

  btnModeEmail?.addEventListener('click', () => {
    showLoginError('');
    btnModeEmail.className = 'flex-1 py-1.5 px-2 rounded-lg font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 whitespace-nowrap flex items-center justify-center gap-1.5';
    if (btnModeOtp) btnModeOtp.className = 'flex-1 py-1.5 px-2 rounded-lg font-semibold text-slate-400 hover:text-white whitespace-nowrap flex items-center justify-center gap-1.5';
    formOtp?.classList.add('hidden');
    emailFallback?.classList.remove('hidden');
  });

  // Member Phone OTP Submit (Step 1)
  const otpStep1 = document.getElementById('member-otp-step1');
  const otpStep2 = document.getElementById('member-otp-step2');

  formOtp?.addEventListener('submit', async (e) => {
    e.preventDefault();
    showLoginError('');
    const phone = document.getElementById('login-member-phone')?.value?.trim() || '';
    const sendBtn = document.getElementById('btn-send-otp');

    if (!isLive) {
      try {
        const user = auth.login({ phone });
        showToast(`Welcome ${user.fullName}!`, 'success');
        window.location.hash = '#/member-portal';
      } catch (err) {
        showLoginError(err.message);
      }
      return;
    }

    setButtonLoading(sendBtn, true, 'Sending OTP...');
    try {
      const normalized = await auth.sendPhoneOtp(phone, 'recaptcha-container');
      const targetEl = document.getElementById('otp-target-phone');
      if (targetEl) targetEl.textContent = normalized;
      otpStep1?.classList.add('hidden');
      otpStep2?.classList.remove('hidden');
      document.getElementById('login-member-otp-code')?.focus();
      showToast(`OTP sent to ${normalized}`, 'success');
    } catch (err) {
      showLoginError(err.message);
      showToast(err.message, 'error');
    } finally {
      setButtonLoading(sendBtn, false);
    }
  });

  // Verify 6-digit OTP (Step 2)
  document.getElementById('btn-verify-otp')?.addEventListener('click', async (e) => {
    showLoginError('');
    const btn = e.currentTarget;
    const code = document.getElementById('login-member-otp-code')?.value?.trim() || '';
    setButtonLoading(btn, true, 'Verifying OTP...');
    try {
      const user = await auth.verifyPhoneOtp(code);
      showToast(`Welcome, ${user.fullName}!`, 'success');
      window.location.hash = getPostLoginRoute(user.role);
    } catch (err) {
      showLoginError(err.message);
      showToast(err.message, 'error');
    } finally {
      setButtonLoading(btn, false);
    }
  });

  // Change / Edit Phone Number
  document.getElementById('btn-change-otp-phone')?.addEventListener('click', () => {
    showLoginError('');
    auth.clearRecaptcha();
    otpStep2?.classList.add('hidden');
    otpStep1?.classList.remove('hidden');
  });

  // Member Password Visibility Toggle + Forgot/Set Password
  const memPwdInput = document.getElementById('member-login-password');
  const toggleMemPwd = document.getElementById('btn-toggle-member-pwd');
  toggleMemPwd?.addEventListener('click', () => {
    if (!memPwdInput) return;
    const isPwd = memPwdInput.type === 'password';
    memPwdInput.type = isPwd ? 'text' : 'password';
    toggleMemPwd.innerHTML = `<span class="material-symbols-outlined text-base">${isPwd ? 'visibility_off' : 'visibility'}</span>`;
  });

  document.getElementById('btn-member-forgot-password')?.addEventListener('click', async () => {
    showLoginError('');
    const email = document.getElementById('member-login-email')?.value?.trim() || '';
    if (!email || !email.includes('@')) {
      showLoginError('Enter your registered member email first, then click Forgot / Set Password.');
      return;
    }
    try {
      await auth.sendPasswordReset(email);
      showToast(`Password reset / setup email sent to ${email}! Check your inbox/spam.`, 'success');
    } catch (err) {
      showLoginError(err.message);
    }
  });

  // Member Email Sign-In / Sign-Up Toggle & Submit
  let memberSignupMode = false;
  const btnToggleSignup = document.getElementById('btn-toggle-member-signup');
  const extraSignupFields = document.getElementById('member-signup-extra');
  const memberModeTitle = document.getElementById('member-email-mode-title');
  const memberSubmitLabel = document.getElementById('member-email-submit-label');

  btnToggleSignup?.addEventListener('click', () => {
    showLoginError('');
    memberSignupMode = !memberSignupMode;
    extraSignupFields?.classList.toggle('hidden', !memberSignupMode);
    if (memberModeTitle) {
      memberModeTitle.textContent = memberSignupMode ? 'Activate Gym Member Portal' : 'Sign in to Member Portal';
    }
    if (memberSubmitLabel) {
      memberSubmitLabel.textContent = memberSignupMode ? 'Create Portal Login & Link' : 'Sign In with Email';
    }
    if (memPwdInput) {
      memPwdInput.minLength = memberSignupMode ? 8 : 1;
      memPwdInput.placeholder = memberSignupMode ? 'Min. 8 chars (letter + number)' : 'Enter your password';
      memPwdInput.autocomplete = memberSignupMode ? 'new-password' : 'current-password';
    }
    btnToggleSignup.textContent = memberSignupMode ? 'Already active? Sign In' : 'First time? Activate Portal';
  });

  document.getElementById('form-login-member-email')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    showLoginError('');
    const email = document.getElementById('member-login-email')?.value?.trim() || '';
    const password = document.getElementById('member-login-password')?.value || '';
    const fullName = document.getElementById('member-reg-name')?.value?.trim() || '';
    const phone = document.getElementById('member-reg-phone')?.value?.trim() || '';
    const btn = document.getElementById('btn-member-email-submit');

    if (memberSignupMode) {
      const pwdCheck = validatePasswordStrength(password);
      if (!pwdCheck.valid) {
        showLoginError(pwdCheck.error);
        return;
      }
    }

    setButtonLoading(btn, true, memberSignupMode ? 'Creating login...' : 'Signing in...');
    try {
      const user = memberSignupMode
        ? await auth.registerMemberWithEmail({ fullName: fullName || email.split('@')[0], email, password, phone })
        : await auth.loginWithEmailPassword(email, password);
      showToast(
        memberSignupMode && !auth.isEmailVerified()
          ? 'Portal login created! Check your inbox to verify your email and link your gym pass.'
          : `Welcome, ${user.fullName}!`,
        'success',
        4500
      );
      window.location.hash = getPostLoginRoute(user.role);
    } catch (err) {
      showLoginError(err.message);
      showToast(err.message, 'error');
    } finally {
      setButtonLoading(btn, false);
    }
  });

  // Demo Mode Only: Quick 1-click logins
  if (!isLive) {
    document.querySelectorAll('.btn-quick-login').forEach((btn) => {
      btn.addEventListener('click', () => {
        const role = btn.getAttribute('data-role');
        auth.switchPersona(role);
        showToast(`Welcome back, ${auth.getCurrentUser().fullName}!`, 'success');
        window.location.hash = getPostLoginRoute(role);
      });
    });
  }
}
