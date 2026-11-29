import { isLiveFirebaseConfigured } from '../config/firebase.js';
import { store } from '../services/store.js';
import { auth } from '../services/auth.js';
import { hasFeature } from '../config/features.js';
import { escapeHtml, compressImageFileToDataUrl, isValidImageReference } from '../utils/media.js';

let _activeSettingsTab = 'profile';

export function renderSettings() {
  const user = auth.getCurrentUser();
  const isOwner = auth.isOwner();
  const isLive = isLiveFirebaseConfigured();
  const gym = store.getActiveGym();
  const settings = gym.settings || {};
  const address = gym.address || {};

  const hashParts = window.location.hash.split('?');
  if (hashParts[1]) {
    const params = new URLSearchParams(hashParts[1]);
    if (params.get('tab')) _activeSettingsTab = params.get('tab');
  }
  if (!isOwner && _activeSettingsTab === 'gym') {
    _activeSettingsTab = 'profile';
  }

  const isPhoneLocked = isLive && user.authProvider === 'phone' && Boolean(user.phone);
  const avatarUrl = auth.getResolvedAvatarUrl();
  const avatarInitials = (user.fullName || 'FP').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();

  return `
    <div class="flex flex-col w-full gap-6 pb-12 animate-fadeIn">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-slate-900 border border-white/5 shadow-lg">
        <div>
          <h1 class="text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <span class="material-symbols-outlined text-emerald-400">manage_accounts</span>
            <span>Account Profile &amp; Facility Settings</span>
          </h1>
          <p class="text-xs text-slate-400 mt-0.5">
            Update your profile picture, security preferences${isOwner ? ', gym contact details, UPI ID, and check-in rules' : ''}.
          </p>
        </div>

        <div class="flex items-center gap-2 flex-wrap">
          ${auth.isMember() ? `
            <a href="#/member-portal" class="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-950 hover:bg-slate-800 text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5 transition-colors">
              <span class="material-symbols-outlined text-sm">arrow_back</span>
              <span>Back to Member Portal</span>
            </a>
          ` : ''}
          <div class="flex items-center gap-2 bg-slate-950 p-1 rounded-xl border border-white/10">
            <button type="button" class="btn-settings-tab px-4 py-2 rounded-lg text-xs font-bold transition-all ${_activeSettingsTab === 'profile' ? 'bg-emerald-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'}" data-tab="profile">
              My Profile &amp; Photo
            </button>
            ${isOwner && gym.gymId ? `
              <button type="button" class="btn-settings-tab px-4 py-2 rounded-lg text-xs font-bold transition-all ${_activeSettingsTab === 'gym' ? 'bg-emerald-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'}" data-tab="gym">
                Gym Operations &amp; UPI
              </button>
            ` : ''}
          </div>
        </div>
      </div>

      <!-- TAB 1: PERSONAL PROFILE SETTINGS (ALL ROLES) -->
      <div id="settings-panel-profile" class="${_activeSettingsTab === 'profile' ? '' : 'hidden'} grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div class="lg:col-span-7 bg-slate-900 border border-white/10 rounded-2xl p-6 shadow-xl">
          <h3 class="text-base font-bold text-white pb-3 border-b border-white/5 mb-5 flex items-center gap-2">
            <span class="material-symbols-outlined text-emerald-400">account_circle</span>
            <span>Personal Profile &amp; Avatar</span>
          </h3>

          <form id="form-save-user-profile" class="space-y-5 text-xs">
            <!-- Avatar Upload & Preview -->
            <div class="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-2xl bg-slate-950/70 border border-white/5">
              <div class="w-20 h-20 rounded-2xl bg-gradient-to-br from-emerald-500 to-cyan-500 flex items-center justify-center text-slate-950 font-black text-xl overflow-hidden shrink-0 border-2 border-white/10 shadow-lg" id="profile-avatar-preview-wrap">
                ${avatarUrl
                  ? `<img id="profile-avatar-preview-img" src="${escapeHtml(avatarUrl)}" class="w-full h-full object-cover" alt="${escapeHtml(user.fullName)}" />`
                  : `<span id="profile-avatar-preview-initials">${escapeHtml(avatarInitials)}</span>`}
              </div>
              <div class="flex-1 space-y-2">
                <div class="text-xs font-bold text-white">Profile Picture</div>
                <p class="text-[11px] text-slate-400">Upload a JPG/PNG/WebP photo from your device or paste an image URL.</p>
                <div class="flex items-center gap-2 flex-wrap">
                  <label class="px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30 font-bold cursor-pointer transition-colors inline-flex items-center gap-1.5">
                    <span class="material-symbols-outlined text-sm">upload</span>
                    <span>Upload Photo</span>
                    <input type="file" id="input-profile-photo-file" accept="image/png,image/jpeg,image/webp" class="hidden" />
                  </label>
                  <button type="button" id="btn-clear-profile-photo" class="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold border border-white/10">
                    Remove Photo
                  </button>
                </div>
                <input type="text" id="input-profile-photo-url" value="${escapeHtml(avatarUrl)}" placeholder="Or paste https://... image URL" class="w-full px-3 py-2 bg-slate-900 border border-white/10 rounded-xl text-[11px] text-white font-mono focus:outline-none focus:border-emerald-500" />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Full Name *</label>
                <input type="text" id="input-profile-name" required maxlength="100" value="${escapeHtml(user.fullName || '')}" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white font-semibold focus:outline-none focus:border-emerald-500" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">
                  Mobile Number ${isPhoneLocked ? '<span class="text-slate-500 font-normal">(OTP Verified)</span>' : ''}
                </label>
                <input type="tel" id="input-profile-phone" value="${escapeHtml(user.phone || '')}" ${isPhoneLocked ? 'disabled' : ''} placeholder="+91 98765 43210" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white font-mono focus:outline-none focus:border-emerald-500 disabled:opacity-60" />
              </div>
            </div>

            <div>
              <label class="block text-slate-300 font-semibold mb-1">Registered Email Address</label>
              <input type="email" value="${escapeHtml(user.email || 'Phone OTP Login (No Email)')}" disabled class="w-full px-3 py-2.5 bg-slate-950/60 border border-white/5 rounded-xl text-slate-400" />
            </div>

            <div class="pt-3 border-t border-white/5 flex items-center justify-end">
              <button type="submit" id="btn-save-user-profile" class="px-6 py-3 rounded-xl text-xs font-extrabold bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-500/20 transition-all">
                Save Profile Settings
              </button>
            </div>
          </form>
        </div>

        <!-- Account Security Card -->
        <div class="lg:col-span-5 space-y-4">
          <div class="bg-slate-900 border border-white/10 rounded-2xl p-6 shadow-xl space-y-4">
            <h3 class="text-base font-bold text-white flex items-center gap-2">
              <span class="material-symbols-outlined text-cyan-400">verified_user</span>
              <span>Account Security &amp; Session</span>
            </h3>

            <div class="space-y-2.5 text-xs">
              <div class="p-3 rounded-xl bg-slate-950/70 border border-white/5 flex items-center justify-between">
                <span class="text-slate-400">Access Role</span>
                <span class="font-bold text-white uppercase">${escapeHtml(String(user.role || '').replace('_', ' '))}</span>
              </div>
              <div class="p-3 rounded-xl bg-slate-950/70 border border-white/5 flex items-center justify-between">
                <span class="text-slate-400">Workspace</span>
                <span class="font-bold text-emerald-400">${escapeHtml(gym.gymName || user.gymId || 'Platform')}</span>
              </div>
              ${user.memberId ? `
                <div class="p-3 rounded-xl bg-slate-950/70 border border-white/5 flex items-center justify-between">
                  <span class="text-slate-400">Linked Member ID</span>
                  <span class="font-mono font-bold text-cyan-400">${escapeHtml(user.memberId)}</span>
                </div>
              ` : ''}
              ${isLive && user.email ? `
                <div class="p-3 rounded-xl bg-slate-950/70 border border-white/5 flex items-center justify-between">
                  <span class="text-slate-400">Email Verification</span>
                  ${auth.isEmailVerified()
                    ? `<span class="text-emerald-400 font-bold">Verified</span>`
                    : `<button type="button" id="btn-settings-resend-verify" class="text-amber-400 underline font-bold">Unverified — Resend Link</button>`}
                </div>
              ` : ''}
            </div>

            ${user.email ? `
              <div class="pt-3 border-t border-white/5 space-y-3">
                <form id="form-change-own-password" class="space-y-2.5 p-3.5 rounded-xl bg-slate-950/70 border border-white/5">
                  <div class="font-bold text-white flex items-center gap-1.5">
                    <span class="material-symbols-outlined text-sm text-emerald-400">password</span>
                    <span>Change Login Password</span>
                  </div>
                  <input type="password" id="settings-cur-pwd" autocomplete="current-password" placeholder="Current password (required for live password accounts)" class="w-full px-3 py-2 bg-slate-900 border border-white/10 rounded-lg text-xs text-white focus:outline-none focus:border-emerald-500" />
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input type="password" id="settings-new-pwd" required minlength="8" autocomplete="new-password" placeholder="New password (min 8 chars)" class="w-full px-3 py-2 bg-slate-900 border border-white/10 rounded-lg text-xs text-white focus:outline-none focus:border-emerald-500" />
                    <input type="password" id="settings-confirm-pwd" required minlength="8" autocomplete="new-password" placeholder="Confirm new password" class="w-full px-3 py-2 bg-slate-900 border border-white/10 rounded-lg text-xs text-white focus:outline-none focus:border-emerald-500" />
                  </div>
                  <button type="submit" id="btn-settings-change-pwd" class="w-full py-2 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-colors">
                    Update Password Now
                  </button>
                </form>

                <p class="text-[11px] text-slate-400">
                  Forgot your current password? We can send a secure reset link to <strong class="text-white">${escapeHtml(user.email)}</strong>.
                </p>
                <button type="button" id="btn-settings-password-reset" class="w-full py-2.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-white/10 transition-colors flex items-center justify-center gap-2">
                  <span class="material-symbols-outlined text-base text-cyan-400">lock_reset</span>
                  <span>Send Password Reset Email</span>
                </button>
              </div>
            ` : ''}
          </div>
        </div>
      </div>

      <!-- TAB 2: GYM OPERATIONS, TIMINGS & UPI SETTINGS (OWNER & SUPER ADMIN) -->
      ${isOwner && gym.gymId ? `
        <div id="settings-panel-gym" class="${_activeSettingsTab === 'gym' ? '' : 'hidden'} bg-slate-900 border border-white/10 rounded-2xl p-6 shadow-xl">
          <div class="flex items-center justify-between pb-3 border-b border-white/5 mb-5 flex-wrap gap-2">
            <div>
              <h3 class="text-base font-bold text-white flex items-center gap-2">
                <span class="material-symbols-outlined text-emerald-400">storefront</span>
                <span>Facility Info, Member Timings &amp; UPI Payment Settings</span>
              </h3>
              <p class="text-[11px] text-slate-400 mt-0.5">Available on all plans — changes reflect live in Member Portal, Receipts, and POS Terminal.</p>
            </div>
            <a href="#/whitelabel" class="px-3 py-1.5 rounded-xl text-xs font-bold bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
              Open White-Label Theme &rarr;
            </a>
          </div>

          <form id="form-save-gym-settings" class="space-y-5 text-xs">
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Gym Display Name *</label>
                <input type="text" id="gym-set-name" required maxlength="120" value="${escapeHtml(gym.gymName || '')}" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white font-bold focus:outline-none focus:border-emerald-500" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Legal Business / Tax Name</label>
                <input type="text" id="gym-set-legal" maxlength="150" value="${escapeHtml(gym.legalEntity || '')}" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white focus:outline-none focus:border-emerald-500" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Official UPI VPA ID (POS QR)</label>
                <input type="text" id="gym-set-upi" maxlength="100" value="${escapeHtml(settings.upiId || '')}" placeholder="${escapeHtml((gym.slug || 'fitpulse').replace(/[^a-z0-9]/gi, '').toLowerCase())}@upi" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-emerald-400 font-mono focus:outline-none focus:border-emerald-500" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Desk Contact Phone</label>
                <input type="tel" id="gym-set-phone" maxlength="25" value="${escapeHtml(gym.phone || '')}" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white font-mono focus:outline-none focus:border-emerald-500" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Facility Contact Email</label>
                <input type="email" id="gym-set-email" maxlength="120" value="${escapeHtml(gym.email || '')}" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white focus:outline-none focus:border-emerald-500" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">GSTIN / Tax Registration No.</label>
                <input type="text" id="gym-set-gstin" maxlength="30" value="${escapeHtml(gym.branding?.gstin || '')}" placeholder="29ABCDE1234F1Z5" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white font-mono focus:outline-none focus:border-emerald-500" />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div class="sm:col-span-2">
                <label class="block text-slate-300 font-semibold mb-1">Street Address</label>
                <input type="text" id="gym-set-street" maxlength="200" value="${escapeHtml(address.street || '')}" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white focus:outline-none focus:border-emerald-500" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">City</label>
                <input type="text" id="gym-set-city" maxlength="80" value="${escapeHtml(address.city || '')}" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white focus:outline-none focus:border-emerald-500" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">State &amp; Pincode</label>
                <div class="flex gap-2">
                  <input type="text" id="gym-set-state" maxlength="80" placeholder="State" value="${escapeHtml(address.state || '')}" class="w-1/2 px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white focus:outline-none focus:border-emerald-500" />
                  <input type="text" id="gym-set-pincode" maxlength="20" placeholder="PIN" value="${escapeHtml(address.pincode || '')}" class="w-1/2 px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white font-mono focus:outline-none focus:border-emerald-500" />
                </div>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div class="sm:col-span-2">
                <label class="block text-slate-300 font-semibold mb-1">Gym Operating Hours (Visible to Members)</label>
                <input type="text" id="gym-set-hours" maxlength="120" value="${escapeHtml(settings.operatingHours || 'Morning: 06:00 AM – 11:30 AM • Evening: 04:30 PM – 10:30 PM')}" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white focus:outline-none focus:border-emerald-500" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Expiring Alert Threshold (Days)</label>
                <input type="number" id="gym-set-alert-days" min="1" max="60" value="${settings.expiringAlertDays ?? 7}" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white font-mono focus:outline-none focus:border-emerald-500" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1" title="Maximum manual discount % a receptionist can apply without a promo code">Front-Desk Max Discount (%)</label>
                <input type="number" id="gym-set-max-discount" min="0" max="100" value="${settings.staffMaxDiscountPercent ?? 15}" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white font-mono focus:outline-none focus:border-emerald-500" />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label class="block text-slate-300 font-semibold mb-1" title="Tax-inclusive CGST + SGST breakup printed on Tax Invoices">GST / Tax Rate (%)</label>
                <input type="number" id="gym-set-tax-rate" min="0" max="50" step="0.5" value="${settings.taxRatePercent ?? 0}" placeholder="e.g. 18 (0 to hide tax split)" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white font-mono focus:outline-none focus:border-emerald-500" />
              </div>
              <div class="sm:col-span-2">
                <label class="block text-slate-300 font-semibold mb-1">Invoice Footer Message</label>
                <input type="text" id="gym-set-footer" maxlength="300" value="${escapeHtml(settings.invoiceFooter || 'Thank you for training with us!')}" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white focus:outline-none focus:border-emerald-500" />
              </div>
            </div>

            <!-- Live Floor Occupancy, Stay Timer & Self Check-In Settings -->
            <div class="p-4 rounded-2xl bg-slate-950/60 border border-emerald-500/20 space-y-4">
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <div class="font-bold text-white flex items-center gap-1.5">
                    <span class="material-symbols-outlined text-base text-emerald-400">timer</span>
                    <span>Workout Stay Timer, Floor Occupancy &amp; Self Check-In</span>
                  </div>
                  <div class="text-[11px] text-slate-400 mt-0.5">Track how long members work out, enforce optional batch limits, and prevent ghost occupancy with auto check-out.</div>
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div class="sm:col-span-2 lg:col-span-2">
                  <label class="block text-slate-300 font-semibold mb-1">Session &amp; Timer Mode</label>
                  <select id="gym-set-session-mode" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white focus:outline-none focus:border-emerald-500">
                    <option value="stopwatch" ${(settings.sessionTrackingMode || 'stopwatch') === 'stopwatch' ? 'selected' : ''}>Live Stopwatch + Occupancy (No Time Limit)</option>
                    <option value="timed" ${settings.sessionTrackingMode === 'timed' ? 'selected' : ''}>Timed Batch Slots (Countdown + Pre-End Alert)</option>
                    <option value="off" ${settings.sessionTrackingMode === 'off' ? 'selected' : ''}>Off (Entry Check-In Log Only)</option>
                  </select>
                </div>
                <div>
                  <label class="block text-slate-300 font-semibold mb-1">Default Slot (Mins)</label>
                  <input type="number" id="gym-set-session-mins" min="15" max="480" value="${settings.defaultSessionMinutes ?? 60}" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white font-mono focus:outline-none focus:border-emerald-500" />
                </div>
                <div>
                  <label class="block text-slate-300 font-semibold mb-1">Warn Before (Mins)</label>
                  <input type="number" id="gym-set-session-lead" min="1" max="60" value="${settings.sessionAlertLeadMinutes ?? 10}" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white font-mono focus:outline-none focus:border-emerald-500" />
                </div>
                <div>
                  <label class="block text-slate-300 font-semibold mb-1">Floor Capacity / Auto-Out</label>
                  <div class="flex gap-2">
                    <input type="number" id="gym-set-max-capacity" min="0" max="5000" title="Max gym floor capacity (0 = unlimited)" value="${settings.gymMaxCapacity ?? 60}" class="w-1/2 px-2.5 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white font-mono focus:outline-none focus:border-emerald-500" />
                    <input type="number" id="gym-set-auto-hours" min="1" max="24" title="Auto check-out timeout in hours" value="${settings.autoCheckoutHours ?? 4}" class="w-1/2 px-2.5 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-cyan-300 font-mono focus:outline-none focus:border-emerald-500" />
                  </div>
                </div>
              </div>

              <label class="flex items-start gap-2.5 p-3 rounded-xl bg-slate-900/70 border border-white/5 ${hasFeature('memberSelfCheckIn', gym) ? 'cursor-pointer' : 'opacity-60'}">
                <input type="checkbox" id="gym-set-self-checkin" ${settings.allowMemberSelfCheckIn && hasFeature('memberSelfCheckIn', gym) ? 'checked' : ''} ${hasFeature('memberSelfCheckIn', gym) ? '' : 'disabled'} class="mt-0.5" />
                <div>
                  <div class="font-bold text-white flex items-center gap-2 flex-wrap">
                    <span>Enable Gate QR Self Check-In &amp; Portal Entry</span>
                    ${!hasFeature('memberSelfCheckIn', gym) ? '<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">Professional Plan</span>' : ''}
                  </div>
                  <div class="text-[11px] text-slate-400">Print a reception Gate QR poster so active members can scan and clock themselves in &amp; out directly from their portal.</div>
                </div>
              </label>

              <div>
                <label class="block text-slate-300 font-semibold mb-1">Group Classes &amp; Daily Batch Schedule (Visible in Member Portal)</label>
                <textarea id="gym-set-class-schedule" rows="3" maxlength="1200" placeholder="One batch per line: Time | Class Name | Coach | Capacity&#10;06:30 AM | Morning HIIT | Coach Arjun | 20 slots&#10;06:00 PM | Powerlifting Club | Rahul | 15 slots" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-white font-mono text-[11px] focus:outline-none focus:border-emerald-500">${escapeHtml(settings.classSchedule || '')}</textarea>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <label class="flex items-center gap-2.5 p-3 rounded-xl bg-slate-950/70 border border-white/5 cursor-pointer">
                <input type="checkbox" id="gym-set-multi-checkin" ${settings.allowMultipleDailyCheckIns ? 'checked' : ''} />
                <div>
                  <div class="font-bold text-white">Allow Multiple Daily Check-Ins</div>
                  <div class="text-[11px] text-slate-400">Let members check in for both morning &amp; evening workouts same day.</div>
                </div>
              </label>
              <label class="flex items-center gap-2.5 p-3 rounded-xl bg-slate-950/70 border border-white/5 cursor-pointer">
                <input type="checkbox" id="gym-set-override-rule" ${settings.allowExpiredCheckInOverride !== false ? 'checked' : ''} />
                <div>
                  <div class="font-bold text-white">Allow Desk Expiry Override</div>
                  <div class="text-[11px] text-slate-400">Receptionists can log one-time grace entry with override reason.</div>
                </div>
              </label>
            </div>

            <div class="pt-4 border-t border-white/5 flex justify-end">
              <button type="submit" class="px-6 py-3 rounded-xl text-xs font-extrabold bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-500/20 transition-all">
                Save Facility Settings
              </button>
            </div>
          </form>
        </div>
      ` : ''}
    </div>
  `;
}

export function initSettingsEvents() {
  document.querySelectorAll('.btn-settings-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      _activeSettingsTab = btn.dataset.tab || 'profile';
      window.fitpulseRefreshView?.();
    });
  });

  const photoUrlInput = document.getElementById('input-profile-photo-url');
  const photoFileInput = document.getElementById('input-profile-photo-file');
  const previewWrap = document.getElementById('profile-avatar-preview-wrap');

  const renderAvatarPreview = (src) => {
    if (!previewWrap) return;
    const nameVal = document.getElementById('input-profile-name')?.value || 'FP';
    const initials = nameVal.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() || 'FP';
    if (src && isValidImageReference(src)) {
      previewWrap.innerHTML = `<img src="${escapeHtml(src)}" class="w-full h-full object-cover" alt="Avatar Preview" />`;
    } else {
      previewWrap.innerHTML = `<span>${escapeHtml(initials)}</span>`;
    }
  };

  photoFileInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file, { maxSize: 200, quality: 0.82 });
      if (photoUrlInput) photoUrlInput.value = dataUrl;
      renderAvatarPreview(dataUrl);
      showToast('Photo compressed & ready — click "Save Profile Settings" to apply.', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      e.target.value = '';
    }
  });

  photoUrlInput?.addEventListener('input', (e) => {
    renderAvatarPreview(e.target.value.trim());
  });

  document.getElementById('btn-clear-profile-photo')?.addEventListener('click', () => {
    if (photoUrlInput) photoUrlInput.value = '';
    renderAvatarPreview('');
  });

  document.getElementById('form-save-user-profile')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-save-user-profile');
    const fullName = document.getElementById('input-profile-name')?.value?.trim();
    const phoneInput = document.getElementById('input-profile-phone');
    const phone = phoneInput && !phoneInput.disabled ? phoneInput.value?.trim() : undefined;
    const photoUrl = document.getElementById('input-profile-photo-url')?.value?.trim() || '';

    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Saving...';
    }
    try {
      await auth.updateOwnProfile({ fullName, phone, photoUrl });
      showToast('Profile settings saved successfully!', 'success');
      window.fitpulseRefreshView?.();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Save Profile Settings';
      }
    }
  });

  document.getElementById('btn-settings-resend-verify')?.addEventListener('click', async () => {
    try {
      await auth.resendVerificationEmail();
      showToast('Verification link sent to your email!', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('form-change-own-password')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const curPwd = document.getElementById('settings-cur-pwd')?.value || '';
    const newPwd = document.getElementById('settings-new-pwd')?.value || '';
    const confPwd = document.getElementById('settings-confirm-pwd')?.value || '';
    const btn = document.getElementById('btn-settings-change-pwd');

    if (newPwd.length < 8) {
      showToast('New password must be at least 8 characters long.', 'warning');
      return;
    }
    if (newPwd !== confPwd) {
      showToast('New password and confirmation do not match.', 'warning');
      return;
    }

    const origText = btn?.textContent;
    if (btn) { btn.disabled = true; btn.textContent = 'Updating Password...'; }
    try {
      await auth.changeOwnPassword({ currentPassword: curPwd, newPassword: newPwd });
      showToast('Login password updated successfully!', 'success');
      e.currentTarget?.reset?.();
    } catch (err) {
      showToast(err.message || 'Could not update password.', 'error');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = origText; }
    }
  });

  document.getElementById('btn-settings-password-reset')?.addEventListener('click', async () => {
    const email = auth.getCurrentUser()?.email;
    if (!email) return;
    try {
      await auth.sendPasswordReset(email);
      showToast(`Password reset link sent to ${email}!`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Facility Settings Save
  document.getElementById('form-save-gym-settings')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    const submitBtn = formEl?.querySelector('button[type="submit"]');
    const gymName = document.getElementById('gym-set-name')?.value?.trim();
    const legalEntity = document.getElementById('gym-set-legal')?.value?.trim();
    const phone = document.getElementById('gym-set-phone')?.value?.trim();
    const email = document.getElementById('gym-set-email')?.value?.trim();
    const street = document.getElementById('gym-set-street')?.value?.trim() || '';
    const city = document.getElementById('gym-set-city')?.value?.trim() || '';
    const state = document.getElementById('gym-set-state')?.value?.trim() || '';
    const pincode = document.getElementById('gym-set-pincode')?.value?.trim() || '';
    const upiId = document.getElementById('gym-set-upi')?.value?.trim() || '';
    const gstin = document.getElementById('gym-set-gstin')?.value?.trim() || '';
    const operatingHours = document.getElementById('gym-set-hours')?.value?.trim() || '';
    const expiringAlertDays = Math.max(1, Math.min(60, parseInt(document.getElementById('gym-set-alert-days')?.value, 10) || 7));
    const maxDiscInput = document.getElementById('gym-set-max-discount')?.value;
    const staffMaxDiscountPercent = maxDiscInput !== undefined && maxDiscInput !== ''
      ? Math.max(0, Math.min(100, parseInt(maxDiscInput, 10) || 0))
      : 15;
    const rawTax = parseFloat(document.getElementById('gym-set-tax-rate')?.value || '0');
    const taxRatePercent = Number.isFinite(rawTax) ? Math.max(0, Math.min(50, rawTax)) : 0;
    const invoiceFooter = document.getElementById('gym-set-footer')?.value?.trim() || '';
    const sessionTrackingMode = document.getElementById('gym-set-session-mode')?.value || 'stopwatch';
    const defaultSessionMinutes = Math.max(15, Math.min(480, parseInt(document.getElementById('gym-set-session-mins')?.value, 10) || 60));
    const sessionAlertLeadMinutes = Math.max(1, Math.min(60, parseInt(document.getElementById('gym-set-session-lead')?.value, 10) || 10));
    const rawCap = document.getElementById('gym-set-max-capacity')?.value;
    const gymMaxCapacity = rawCap !== undefined && rawCap !== '' ? Math.max(0, Math.min(5000, parseInt(rawCap, 10) || 0)) : 60;
    const autoCheckoutHours = Math.max(1, Math.min(24, parseInt(document.getElementById('gym-set-auto-hours')?.value, 10) || 4));
    const allowMemberSelfCheckIn = Boolean(document.getElementById('gym-set-self-checkin')?.checked);
    const classSchedule = document.getElementById('gym-set-class-schedule')?.value?.trim() || '';
    const allowMultipleDailyCheckIns = Boolean(document.getElementById('gym-set-multi-checkin')?.checked);
    const allowExpiredCheckInOverride = Boolean(document.getElementById('gym-set-override-rule')?.checked);

    if (!gymName) {
      showToast('Gym Display Name is required.', 'warning');
      return;
    }

    const origText = submitBtn?.textContent;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Saving...';
    }

    try {
      await store.updateGymSettings({
        gymUpdates: {
          gymName,
          legalEntity: legalEntity || gymName,
          phone: phone || '',
          email: email || ''
        },
        addressUpdates: { street, city, state, pincode },
        settingsUpdates: {
          upiId,
          operatingHours,
          expiringAlertDays,
          staffMaxDiscountPercent,
          taxRatePercent,
          invoiceFooter,
          sessionTrackingMode,
          defaultSessionMinutes,
          sessionAlertLeadMinutes,
          gymMaxCapacity,
          autoCheckoutHours,
          allowMemberSelfCheckIn,
          classSchedule,
          allowMultipleDailyCheckIns,
          allowExpiredCheckInOverride
        },
        brandingUpdates: { gstin }
      });

      showToast('Facility & UPI settings updated successfully!', 'success');
      window.fitpulseRefreshView?.();
    } catch (err) {
      showToast(err.message || 'Could not save settings.', 'error');
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = origText;
      }
    }
  });
}
