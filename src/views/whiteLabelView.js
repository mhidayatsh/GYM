import { isLiveFirebaseConfigured } from '../config/firebase.js';
import { store } from '../services/store.js';
import { auth } from '../services/auth.js';
import { hasFeature } from '../config/features.js';
import { escapeHtml, compressImageFileToDataUrl, isValidImageReference, sanitizeHexColor, getContrastTextColor } from '../utils/media.js';

export function renderWhiteLabel() {
  const gym = store.getActiveGym();
  const branding = gym.branding || {};
  const isWhiteLabelEffective = hasFeature('whiteLabel', gym) || Boolean(branding.isWhiteLabelActive);
  const sampleMember = store.getMembers()[0] || null;
  const sampleNotice = store.getAnnouncements()[0] || null;
  const gymInitials = (gym.gymName || 'FP').substring(0, 2).toUpperCase();
  const canTogglePlanHere = !isLiveFirebaseConfigured() || auth.isSuperAdmin();
  const primary = sanitizeHexColor(branding.primaryColor, '#10b981');

  return `
    <div class="flex flex-col w-full gap-6 pb-12 animate-fadeIn">
      <!-- White-Label Plan Status Hero -->
      <div class="dashboard-hero-banner flex flex-col xl:flex-row xl:items-center justify-between gap-4 p-6 rounded-2xl bg-slate-900 border border-white/10 shadow-xl relative overflow-hidden">
        <div class="flex flex-col gap-1 z-10">
          <div class="flex items-center gap-3 flex-wrap">
            <h1 class="text-2xl font-bold text-white tracking-tight">White-Label Branding &amp; Customizer</h1>
            ${isWhiteLabelEffective ? `
              <span class="px-2.5 py-0.5 rounded-md text-xs font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 inline-flex items-center gap-1.5">
                <span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                <span>WHITE-LABEL PRO ACTIVE</span>
              </span>
            ` : `
              <span class="px-2.5 py-0.5 rounded-md text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                STANDARD TIER
              </span>
            `}
          </div>
          <p class="text-xs text-slate-400 max-w-2xl">
            Customize your gym's live app logo, global theme color palette, white-labeled topbar &amp; browser title, receipt header, member ID prefixes, and branded Member Portal experience.
          </p>
        </div>

        <div class="z-10 flex items-center gap-3">
          ${canTogglePlanHere ? `
            <button id="btn-toggle-whitelabel-tier" class="px-4 py-2 rounded-lg text-xs font-semibold ${isWhiteLabelEffective ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30 hover:bg-rose-500/25' : 'brand-accent-btn hover:brightness-105'} transition-all">
              ${isWhiteLabelEffective ? 'Downgrade to Standard' : 'Activate White-Label Pro (+₹2,499/mo)'}
            </button>
          ` : `
            <span class="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
              Active on ${escapeHtml(gym.gymName)}
            </span>
          `}
        </div>
      </div>

      <!-- Split Layout: Left Controls (7 cols) vs Right Live Mockup (5 cols) -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <!-- Left: Customization Form -->
        <div class="lg:col-span-7 bg-slate-900 border border-white/10 rounded-2xl p-6 shadow-xl flex flex-col gap-5">
          <div class="flex items-center justify-between pb-3 border-b border-white/5">
            <h3 class="text-base font-bold text-white flex items-center gap-2">
              <span class="material-symbols-outlined text-emerald-400">tune</span>
              <span>Brand Identity, Theme &amp; Tax Assets</span>
            </h3>
            <span class="text-xs text-emerald-400 font-semibold">Live Global Theme Sync</span>
          </div>

          <!-- Gym Brand Name & Tagline -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs uppercase tracking-wider text-slate-400 font-bold mb-1">Display Brand Name *</label>
              <input type="text" id="brand-name-input" maxlength="120" value="${escapeHtml(gym.gymName)}" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-sm font-bold text-white focus:outline-none focus:border-emerald-500" />
            </div>
            <div>
              <label class="block text-xs uppercase tracking-wider text-slate-400 font-bold mb-1">App Tagline / Subtext</label>
              <input type="text" id="brand-subtext-input" maxlength="60" value="${escapeHtml(branding.subText || 'Fitness Center')}" placeholder="e.g. ATHLETIC CLUB" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-xs font-semibold text-white focus:outline-none focus:border-emerald-500" />
            </div>
          </div>

          <!-- Logo Upload or URL -->
          <div class="p-4 rounded-2xl bg-slate-950/60 border border-white/5 space-y-2.5">
            <label class="block text-xs uppercase tracking-wider text-slate-400 font-bold">
              Custom Gym Logo (Upload PNG / JPG / WebP or URL)
            </label>
            <div class="flex items-center gap-3 flex-wrap">
              <div class="w-12 h-12 rounded-xl border border-white/10 bg-slate-900 overflow-hidden flex items-center justify-center shrink-0" id="brand-logo-thumb-wrap" style="background:${primary}">
                ${branding.logoUrl
                  ? `<img id="brand-logo-thumb" src="${escapeHtml(branding.logoUrl)}" class="w-full h-full object-cover" alt="Logo"/>`
                  : `<span class="text-slate-950 font-black text-sm">${escapeHtml(gymInitials)}</span>`}
              </div>
              <label class="px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30 cursor-pointer flex items-center gap-1.5">
                <span class="material-symbols-outlined text-sm">upload</span>
                <span>Upload Logo File</span>
                <input type="file" id="brand-logo-file" accept="image/png,image/jpeg,image/webp" class="hidden" />
              </label>
              <button type="button" id="btn-clear-brand-logo" class="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-white/10">
                Use Monogram
              </button>
            </div>
            <input type="text" id="brand-logo-input" value="${escapeHtml(branding.logoUrl || '')}" placeholder="https://yourgym.com/logo.png (or upload above)" class="w-full px-3 py-2 bg-slate-900 border border-white/10 rounded-xl text-xs text-white font-mono focus:outline-none focus:border-emerald-500" />
          </div>

          <!-- Color Presets + Custom Picker -->
          <div>
            <div class="flex items-center justify-between mb-2">
              <label class="block text-xs uppercase tracking-wider text-slate-400 font-bold">Primary Brand Accent Theme</label>
              <label class="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <span>Custom Color:</span>
                <input type="color" id="brand-color-picker" value="${escapeHtml(primary)}" class="w-7 h-7 rounded border-0 bg-transparent cursor-pointer" />
              </label>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <button type="button" class="btn-theme-preset p-3 rounded-xl border ${primary === '#10b981' ? 'border-emerald-400 bg-emerald-500/10' : 'border-white/10 bg-slate-800'} text-left hover:border-white/30 transition-all" data-color="#10b981" data-sec="#06b6d4">
                <div class="flex items-center gap-2 mb-1">
                  <span class="w-4 h-4 rounded-full bg-emerald-500 shadow-sm shadow-emerald-500"></span>
                  <span class="text-xs font-bold text-white">Emerald</span>
                </div>
                <div class="text-[10px] text-slate-400">Kinetic Athletic</div>
              </button>

              <button type="button" class="btn-theme-preset p-3 rounded-xl border ${primary === '#f59e0b' ? 'border-amber-400 bg-amber-500/10' : 'border-white/10 bg-slate-800'} text-left hover:border-white/30 transition-all" data-color="#f59e0b" data-sec="#d97706">
                <div class="flex items-center gap-2 mb-1">
                  <span class="w-4 h-4 rounded-full bg-amber-500 shadow-sm shadow-amber-500"></span>
                  <span class="text-xs font-bold text-white">Gold</span>
                </div>
                <div class="text-[10px] text-slate-400">Luxury VIP</div>
              </button>

              <button type="button" class="btn-theme-preset p-3 rounded-xl border ${primary === '#ef4444' ? 'border-rose-400 bg-rose-500/10' : 'border-white/10 bg-slate-800'} text-left hover:border-white/30 transition-all" data-color="#ef4444" data-sec="#991b1b">
                <div class="flex items-center gap-2 mb-1">
                  <span class="w-4 h-4 rounded-full bg-rose-500 shadow-sm shadow-rose-500"></span>
                  <span class="text-xs font-bold text-white">Crimson</span>
                </div>
                <div class="text-[10px] text-slate-400">Power Hardcore</div>
              </button>

              <button type="button" class="btn-theme-preset p-3 rounded-xl border ${primary === '#06b6d4' ? 'border-cyan-400 bg-cyan-500/10' : 'border-white/10 bg-slate-800'} text-left hover:border-white/30 transition-all" data-color="#06b6d4" data-sec="#3b82f6">
                <div class="flex items-center gap-2 mb-1">
                  <span class="w-4 h-4 rounded-full bg-cyan-500 shadow-sm shadow-cyan-500"></span>
                  <span class="text-xs font-bold text-white">Cyber Cyan</span>
                </div>
                <div class="text-[10px] text-slate-400">High-Tech Modern</div>
              </button>
            </div>
          </div>

          <!-- Prefixes & Receipt Header -->
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label class="block text-xs uppercase tracking-wider text-slate-400 font-bold mb-1">Member ID Prefix</label>
              <input type="text" id="brand-mem-prefix-input" maxlength="20" value="${escapeHtml(branding.memberIdPrefix || 'FP-')}" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-xs font-mono text-white focus:outline-none focus:border-emerald-500" />
            </div>
            <div>
              <label class="block text-xs uppercase tracking-wider text-slate-400 font-bold mb-1">Receipt Prefix</label>
              <input type="text" id="brand-prefix-input" maxlength="30" value="${escapeHtml(branding.receiptPrefix || 'FP-REC-')}" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-xs font-mono text-white focus:outline-none focus:border-emerald-500" />
            </div>
            <div>
              <label class="block text-xs uppercase tracking-wider text-slate-400 font-bold mb-1">GSTIN / Tax ID</label>
              <input type="text" id="brand-gstin-input" maxlength="30" value="${escapeHtml(branding.gstin || '')}" placeholder="29ABCDE1234F1Z5" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-xs font-mono text-white focus:outline-none focus:border-emerald-500" />
            </div>
          </div>

          <div>
            <label class="block text-xs uppercase tracking-wider text-slate-400 font-bold mb-1">Official Invoice / Receipt Header Title</label>
            <input type="text" id="brand-receipt-header-input" maxlength="150" value="${escapeHtml(branding.receiptHeader || gym.gymName)}" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500" />
          </div>

          <!-- Custom Subdomain & Domain -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs uppercase tracking-wider text-slate-400 font-bold mb-1">Subdomain Slug</label>
              <div class="flex items-center">
                <input type="text" id="brand-slug-input" maxlength="80" value="${escapeHtml(gym.slug)}" class="flex-1 px-3 py-2 bg-slate-950 border border-white/10 rounded-l-xl text-xs text-white font-mono focus:outline-none focus:border-emerald-500" />
                <span class="px-3 py-2 bg-slate-800 border-y border-r border-white/10 rounded-r-xl text-xs text-slate-400">.fitpulse.app</span>
              </div>
            </div>
            <div>
              <label class="block text-xs uppercase tracking-wider text-slate-400 font-bold mb-1">Custom Portal Domain</label>
              <input type="text" id="brand-domain-input" maxlength="120" value="${escapeHtml(branding.customDomain || '')}" placeholder="portal.yourgym.com" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-xs font-mono text-white focus:outline-none focus:border-emerald-500" />
            </div>
          </div>

          <!-- Save Button -->
          <div class="pt-4 border-t border-white/5 flex items-center justify-between flex-wrap gap-3">
            <span class="text-xs text-slate-400">Updates sidebar, topbar, receipts, and Member Portal immediately.</span>
            <button id="btn-save-whitelabel" class="px-6 py-3 rounded-xl text-sm font-bold brand-accent-btn shadow-sm active:scale-95 transition-all">
              Save &amp; Deploy Branding
            </button>
          </div>
        </div>

        <!-- Right: Real-time Live Device Mockup Preview (5 cols) -->
        <div class="lg:col-span-5 flex flex-col gap-4">
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold uppercase tracking-wider text-slate-400">Live Member Phone Mockup</span>
            <span class="text-xs text-emerald-400 font-semibold flex items-center gap-1.5">
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
              Live Synced
            </span>
          </div>

          <!-- Smartphone Shell Preview -->
          <div class="w-full max-w-sm mx-auto bg-slate-950 border-4 border-slate-800 rounded-[36px] p-4 shadow-2xl shadow-black relative overflow-hidden">
            <div class="flex items-center justify-between pt-2 pb-4 px-2 border-b border-white/5">
              <div class="flex items-center gap-2 min-w-0">
                <div class="w-7 h-7 rounded-lg flex items-center justify-center text-slate-950 font-black text-xs overflow-hidden shrink-0" style="background-color:${primary}" id="mockup-logo-badge">
                  ${branding.logoUrl
                    ? `<img src="${escapeHtml(branding.logoUrl)}" class="w-full h-full object-cover" alt="" />`
                    : escapeHtml(gymInitials)}
                </div>
                <div class="min-w-0">
                  <div class="text-xs font-bold text-white tracking-tight truncate" id="mockup-gym-title">${escapeHtml(gym.gymName)}</div>
                  <div class="text-[9px] text-slate-400 truncate" id="mockup-gym-sub">${escapeHtml(branding.subText || 'Fitness Center')}</div>
                </div>
              </div>
              <span class="text-[10px] text-slate-400 font-mono">09:41 AM</span>
            </div>

            <!-- Digital Pass Card inside Mockup -->
            <div class="member-pass-hero-card mt-4 p-4 rounded-2xl border border-white/10 relative overflow-hidden">
              <div class="flex items-start justify-between mb-3">
                <div>
                  <span class="text-[10px] text-slate-400 uppercase tracking-wider font-bold">DIGITAL PASS</span>
                  <div class="text-base font-bold text-white">${escapeHtml(sampleMember?.fullName || 'Gym Athlete')}</div>
                  <div class="text-[10px] font-mono text-slate-400">ID: ${escapeHtml(sampleMember?.memberId || `${branding.memberIdPrefix || 'FP-'}00001`)}</div>
                </div>
                <span class="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">ACTIVE</span>
              </div>

              <div class="p-2.5 rounded-xl bg-slate-950/75 border border-white/5 flex items-center justify-between mb-3">
                <span class="text-[11px] text-slate-200 font-medium">${escapeHtml(sampleMember?.currentSubscription?.planName || 'Annual VIP Athlete')}</span>
                <span class="text-[11px] font-mono font-bold" style="color:${primary}" id="mockup-plan-days">${sampleMember?.currentSubscription ? `${sampleMember.currentSubscription.daysRemaining}d Left` : 'Active'}</span>
              </div>

              <!-- Live QR Gate Pass Strip (matches real Member Portal) -->
              <div class="flex items-center justify-between gap-2.5 py-2.5 px-3 bg-white text-slate-900 rounded-xl shadow-inner">
                <div class="flex items-center gap-2 min-w-0">
                  <span class="material-symbols-outlined text-xl shrink-0" style="color:${primary}">qr_code_2</span>
                  <div class="min-w-0 text-left">
                    <div class="text-[10px] font-black uppercase tracking-wider text-slate-900 truncate">Dynamic QR Gate Pass</div>
                    <div class="text-[9px] font-mono text-slate-500 truncate">ID: ${escapeHtml(sampleMember?.memberId || `${branding.memberIdPrefix || 'FP-'}00001`)}</div>
                  </div>
                </div>
                <span class="px-2 py-1 rounded-lg text-[9px] font-extrabold text-slate-950 shrink-0" style="background:${primary}">SCAN</span>
              </div>
            </div>

            ${sampleNotice ? `
              <div class="mt-3 p-2.5 rounded-xl bg-slate-900 border border-white/10 text-left">
                <div class="text-[9px] uppercase font-bold" style="color:${primary}">LIVE CLUB NOTICE</div>
                <div class="text-[11px] font-bold text-white truncate">${escapeHtml(sampleNotice.title)}</div>
              </div>
            ` : ''}

            <div class="w-24 h-1 bg-slate-700 rounded-full mx-auto mt-6"></div>
          </div>
        </div>
      </div>
    </div>
  `;
}

export function initWhiteLabelEvents() {
  const btnToggleTier = document.getElementById('btn-toggle-whitelabel-tier');
  const btnSave = document.getElementById('btn-save-whitelabel');
  let selectedPrimary = store.getActiveGym().branding?.primaryColor || '#10b981';
  let selectedSecondary = store.getActiveGym().branding?.secondaryColor || '#06b6d4';

  const applyLiveColorPreview = (primary, secondary) => {
    selectedPrimary = primary;
    selectedSecondary = secondary || primary;
    const badge = document.getElementById('mockup-logo-badge');
    const thumbWrap = document.getElementById('brand-logo-thumb-wrap');
    const daysEl = document.getElementById('mockup-plan-days');
    const colorPicker = document.getElementById('brand-color-picker');
    const safePrimary = sanitizeHexColor(primary, '#10b981');
    const safeFg = getContrastTextColor(safePrimary, '#09090b');
    const r = parseInt(safePrimary.slice(1, 3), 16) || 16;
    const g = parseInt(safePrimary.slice(3, 5), 16) || 185;
    const b = parseInt(safePrimary.slice(5, 7), 16) || 129;
    if (badge) { badge.style.backgroundColor = safePrimary; badge.style.color = safeFg; }
    if (thumbWrap) { thumbWrap.style.backgroundColor = safePrimary; thumbWrap.style.color = safeFg; }
    if (daysEl) daysEl.style.color = safePrimary;
    if (colorPicker && colorPicker.value !== safePrimary) colorPicker.value = safePrimary;
    document.documentElement.style.setProperty('--primary-accent', safePrimary);
    document.documentElement.style.setProperty('--primary-accent-fg', safeFg);
    document.documentElement.style.setProperty('--primary-accent-rgb', `${r}, ${g}, ${b}`);
    document.documentElement.style.setProperty('--secondary-accent', selectedSecondary);
  };

  document.querySelectorAll('.btn-theme-preset').forEach(btn => {
    btn.addEventListener('click', () => {
      applyLiveColorPreview(btn.getAttribute('data-color'), btn.getAttribute('data-sec'));
    });
  });

  document.getElementById('brand-color-picker')?.addEventListener('input', (e) => {
    applyLiveColorPreview(e.target.value, e.target.value);
  });

  document.getElementById('brand-name-input')?.addEventListener('input', (e) => {
    const mockTitle = document.getElementById('mockup-gym-title');
    if (mockTitle) mockTitle.textContent = e.target.value;
  });

  document.getElementById('brand-subtext-input')?.addEventListener('input', (e) => {
    const mockSub = document.getElementById('mockup-gym-sub');
    if (mockSub) mockSub.textContent = e.target.value || 'Fitness Center';
  });

  const renderLogoPreview = (url) => {
    const thumbWrap = document.getElementById('brand-logo-thumb-wrap');
    const mockBadge = document.getElementById('mockup-logo-badge');
    const initials = (document.getElementById('brand-name-input')?.value || 'FP').substring(0, 2).toUpperCase();
    if (url && isValidImageReference(url)) {
      if (thumbWrap) thumbWrap.innerHTML = `<img src="${escapeHtml(url)}" class="w-full h-full object-cover" alt="Logo" />`;
      if (mockBadge) mockBadge.innerHTML = `<img src="${escapeHtml(url)}" class="w-full h-full object-cover" alt="Logo" />`;
    } else {
      if (thumbWrap) thumbWrap.innerHTML = `<span class="text-slate-950 font-black text-sm">${escapeHtml(initials)}</span>`;
      if (mockBadge) mockBadge.textContent = initials;
    }
  };

  document.getElementById('brand-logo-file')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file, { maxSize: 180, quality: 0.78 });
      const logoInput = document.getElementById('brand-logo-input');
      if (logoInput) logoInput.value = dataUrl;
      renderLogoPreview(dataUrl);
      showToast('Logo compressed & ready — click "Save & Deploy Branding"!', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      e.target.value = '';
    }
  });

  document.getElementById('brand-logo-input')?.addEventListener('input', (e) => {
    renderLogoPreview(e.target.value.trim());
  });

  document.getElementById('btn-clear-brand-logo')?.addEventListener('click', () => {
    const logoInput = document.getElementById('brand-logo-input');
    if (logoInput) logoInput.value = '';
    renderLogoPreview('');
  });

  // Toggle tier (Super Admin or Demo Mode only)
  btnToggleTier?.addEventListener('click', async () => {
    if (isLiveFirebaseConfigured() && !auth.isSuperAdmin()) {
      showToast('Subscription tier upgrades/downgrades are managed by FitPulse Platform Support.', 'info');
      return;
    }
    const gym = store.getActiveGym();
    const nextState = !gym.branding?.isWhiteLabelActive;
    btnToggleTier.disabled = true;
    try {
      await store.updateGymBranding({ isWhiteLabelActive: nextState });
      if (gym.subscriptionTier) {
        await store.updateGymSubscription(gym.gymId, { tier: nextState ? 'white_label_pro' : 'standard' });
      }
      showToast(nextState
        ? 'White-Label Pro Activated! Custom logo, colors, and subdomain are now active.'
        : 'Downgraded to Standard plan.'
      , nextState ? 'success' : 'info');
      if (nextState) {
        window.fitpulseRefreshView?.();
      } else {
        window.location.hash = '#/dashboard';
      }
    } catch (err) {
      showToast(err.message || 'Failed to switch tier.', 'error');
      btnToggleTier.disabled = false;
    }
  });

  // Save branding updates
  btnSave?.addEventListener('click', async () => {
    const brandName = document.getElementById('brand-name-input')?.value?.trim();
    const subText = document.getElementById('brand-subtext-input')?.value?.trim() || 'Fitness Center';
    const logoUrl = (document.getElementById('brand-logo-input')?.value || '').trim();
    const slug = (document.getElementById('brand-slug-input')?.value || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
    const customDomain = (document.getElementById('brand-domain-input')?.value || '').trim().toLowerCase();
    const memberIdPrefix = document.getElementById('brand-mem-prefix-input')?.value?.trim() || 'FP-';
    const prefix = document.getElementById('brand-prefix-input')?.value?.trim() || 'FP-REC-';
    const receiptHeader = document.getElementById('brand-receipt-header-input')?.value?.trim() || brandName || 'Gym Tax Invoice';
    const gstin = document.getElementById('brand-gstin-input')?.value?.trim() || '';

    if (!isValidImageReference(logoUrl)) {
      showToast('Logo must be an uploaded JPG/PNG/WebP image or https:// URL.', 'warning');
      return;
    }

    const extraGymUpdates = {};
    if (brandName) extraGymUpdates.gymName = brandName;
    if (slug) extraGymUpdates.slug = slug;

    const origLabel = btnSave.innerHTML;
    btnSave.disabled = true;
    btnSave.innerHTML = 'Deploying...';

    try {
      await store.updateGymBranding({
        isWhiteLabelActive: hasFeature('whiteLabel', store.getActiveGym()) || Boolean(store.getActiveGym().branding?.isWhiteLabelActive),
        primaryColor: selectedPrimary,
        secondaryColor: selectedSecondary,
        subText,
        logoUrl,
        memberIdPrefix,
        receiptPrefix: prefix,
        receiptHeader,
        customDomain,
        gstin
      }, extraGymUpdates);

      showToast('White-Label branding deployed across Desk, Receipts & Member Portal!', 'success');
      window.fitpulseRefreshView?.();
    } catch (err) {
      showToast(err.message || 'Could not save branding to Firestore.', 'error');
      btnSave.disabled = false;
      btnSave.innerHTML = origLabel;
    }
  });
}
