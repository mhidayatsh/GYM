import { store } from '../services/store.js';

export function renderWhiteLabel() {
  const gym = store.getActiveGym();
  const branding = gym.branding;

  return `
    <div class="flex flex-col w-full gap-6 pb-12 animate-fadeIn">
      <!-- White-Label Plan Status Hero -->
      <div class="flex flex-col xl:flex-row xl:items-center justify-between gap-4 p-6 rounded-2xl bg-slate-900 border border-white/10 shadow-xl relative overflow-hidden" style="background: radial-gradient(circle at top right, rgba(16,185,129,0.12), transparent 70%), #0f172a;">
        <div class="flex flex-col gap-1 z-10">
          <div class="flex items-center gap-3 flex-wrap">
            <h1 class="text-2xl font-bold text-white tracking-tight">White-Label Branding & Customizer</h1>
            ${branding.isWhiteLabelActive ? `
              <span class="px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5">
                <span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                <span>PRO ADD-ON ACTIVE (₹2,499/mo)</span>
              </span>
            ` : `
              <span class="px-3 py-1 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                STANDARD TIER (Generic Branding)
              </span>
            `}
          </div>
          <p class="text-xs text-slate-400 max-w-2xl">
            Gym owners who pay for the <strong class="text-white">White-Label Pro Add-on</strong> can customize their own gym logo, brand color scheme, custom receipt header, and provide members with a branded mobile app on their phone.
          </p>
        </div>

        <div class="z-10 flex items-center gap-3">
          <button id="btn-toggle-whitelabel-tier" class="px-4 py-2.5 rounded-xl text-xs font-bold ${branding.isWhiteLabelActive ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30 hover:bg-rose-500/30' : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400 shadow-lg shadow-emerald-500/20'} transition-all">
            ${branding.isWhiteLabelActive ? 'Downgrade to Standard' : '⚡ Activate White-Label Pro (+₹2,499/mo)'}
          </button>
        </div>
      </div>

      <!-- Split Layout: Left Controls (7 cols) vs Right Live Mockup (5 cols) -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <!-- Left: Customization Form -->
        <div class="lg:col-span-7 bg-slate-900 border border-white/10 rounded-2xl p-6 shadow-xl flex flex-col gap-6">
          <div class="flex items-center justify-between pb-3 border-b border-white/5">
            <h3 class="text-base font-bold text-white flex items-center gap-2">
              <span class="material-symbols-outlined text-emerald-400">tune</span>
              <span>Brand Assets & Settings</span>
            </h3>
            <span class="text-xs text-slate-400">Instant Live Sync</span>
          </div>

          <!-- Gym Brand Name & Entity -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs uppercase tracking-wider text-slate-400 font-bold mb-1">
                Display Brand Name
              </label>
              <input 
                type="text" 
                id="brand-name-input" 
                value="${gym.gymName}" 
                class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-sm font-bold text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label class="block text-xs uppercase tracking-wider text-slate-400 font-bold mb-1">
                Receipt Number Prefix
              </label>
              <input 
                type="text" 
                id="brand-prefix-input" 
                value="${branding.receiptPrefix}" 
                class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-sm font-mono text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <!-- Logo URL -->
          <div>
            <label class="block text-xs uppercase tracking-wider text-slate-400 font-bold mb-1">
              Custom Gym Logo Image URL (PNG / SVG)
            </label>
            <div class="flex items-center gap-3">
              <input 
                type="text" 
                id="brand-logo-input" 
                value="${branding.logoUrl || ''}" 
                placeholder="https://yourgym.com/logo.png"
                class="flex-1 px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
              />
              <img id="brand-logo-thumb" src="${branding.logoUrl || 'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=150&q=80'}" class="w-10 h-10 rounded-lg object-cover border border-white/10 bg-slate-800" alt="Logo preview"/>
            </div>
          </div>

          <!-- Color Presets -->
          <div>
            <label class="block text-xs uppercase tracking-wider text-slate-400 font-bold mb-2">
              Primary Brand Accent Theme
            </label>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <button type="button" class="btn-theme-preset p-3 rounded-xl border ${branding.primaryColor === '#10b981' ? 'border-emerald-400 bg-emerald-500/10' : 'border-white/10 bg-slate-800'} text-left hover:border-white/30 transition-all" data-color="#10b981" data-sec="#06b6d4">
                <div class="flex items-center gap-2 mb-1">
                  <span class="w-4 h-4 rounded-full bg-emerald-500 shadow-sm shadow-emerald-500"></span>
                  <span class="text-xs font-bold text-white">Emerald</span>
                </div>
                <div class="text-[10px] text-slate-400">Kinetic Athletic</div>
              </button>

              <button type="button" class="btn-theme-preset p-3 rounded-xl border ${branding.primaryColor === '#f59e0b' ? 'border-amber-400 bg-amber-500/10' : 'border-white/10 bg-slate-800'} text-left hover:border-white/30 transition-all" data-color="#f59e0b" data-sec="#d97706">
                <div class="flex items-center gap-2 mb-1">
                  <span class="w-4 h-4 rounded-full bg-amber-500 shadow-sm shadow-amber-500"></span>
                  <span class="text-xs font-bold text-white">Gold</span>
                </div>
                <div class="text-[10px] text-slate-400">Luxury VIP</div>
              </button>

              <button type="button" class="btn-theme-preset p-3 rounded-xl border ${branding.primaryColor === '#ef4444' ? 'border-rose-400 bg-rose-500/10' : 'border-white/10 bg-slate-800'} text-left hover:border-white/30 transition-all" data-color="#ef4444" data-sec="#991b1b">
                <div class="flex items-center gap-2 mb-1">
                  <span class="w-4 h-4 rounded-full bg-rose-500 shadow-sm shadow-rose-500"></span>
                  <span class="text-xs font-bold text-white">Crimson</span>
                </div>
                <div class="text-[10px] text-slate-400">Power Hardcore</div>
              </button>

              <button type="button" class="btn-theme-preset p-3 rounded-xl border ${branding.primaryColor === '#06b6d4' ? 'border-cyan-400 bg-cyan-500/10' : 'border-white/10 bg-slate-800'} text-left hover:border-white/30 transition-all" data-color="#06b6d4" data-sec="#3b82f6">
                <div class="flex items-center gap-2 mb-1">
                  <span class="w-4 h-4 rounded-full bg-cyan-500 shadow-sm shadow-cyan-500"></span>
                  <span class="text-xs font-bold text-white">Cyber Cyan</span>
                </div>
                <div class="text-[10px] text-slate-400">High-Tech Modern</div>
              </button>
            </div>
          </div>

          <!-- Custom Subdomain & Custom GSTIN -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs uppercase tracking-wider text-slate-400 font-bold mb-1">
                Custom Subdomain Link
              </label>
              <div class="flex items-center">
                <input 
                  type="text" 
                  id="brand-slug-input" 
                  value="${gym.slug}" 
                  class="flex-1 px-3 py-2 bg-slate-950 border border-white/10 rounded-l-xl text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
                />
                <span class="px-3 py-2 bg-slate-800 border-y border-r border-white/10 rounded-r-xl text-xs text-slate-400">.fitpulse.app</span>
              </div>
            </div>
            <div>
              <label class="block text-xs uppercase tracking-wider text-slate-400 font-bold mb-1">
                Gym GSTIN / Tax ID
              </label>
              <input 
                type="text" 
                id="brand-gstin-input" 
                value="${branding.gstin || ''}" 
                placeholder="29ABCDE1234F1Z5"
                class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <!-- Save Button -->
          <div class="pt-4 border-t border-white/5 flex items-center justify-between">
            <span class="text-xs text-slate-400">Applies immediately to desk & member portals.</span>
            <button id="btn-save-whitelabel" class="px-6 py-3 rounded-xl text-sm font-bold text-slate-950 bg-emerald-500 hover:bg-emerald-400 shadow-lg shadow-emerald-500/20 active:scale-95 transition-all">
              Save & Deploy Branding
            </button>
          </div>
        </div>

        <!-- Right: Real-time Live Device Mockup Preview (5 cols) -->
        <div class="lg:col-span-5 flex flex-col gap-4">
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold uppercase tracking-wider text-slate-400">
              Live Member Phone Mockup
            </span>
            <span class="text-xs text-emerald-400 font-semibold flex items-center gap-1">
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
              Live Synced
            </span>
          </div>

          <!-- Smartphone Shell Preview -->
          <div class="w-full max-w-sm mx-auto bg-slate-950 border-4 border-slate-800 rounded-[36px] p-4 shadow-2xl shadow-black relative overflow-hidden">
            <!-- Screen Header -->
            <div class="flex items-center justify-between pt-2 pb-4 px-2 border-b border-white/5">
              <div class="flex items-center gap-2">
                <div class="w-6 h-6 rounded-md bg-emerald-500 flex items-center justify-center text-slate-950 font-black text-xs" id="mockup-logo-badge">
                  IF
                </div>
                <span class="text-xs font-bold text-white tracking-tight" id="mockup-gym-title">
                  ${gym.gymName}
                </span>
              </div>
              <span class="text-[10px] text-slate-400 font-mono">09:41 AM</span>
            </div>

            <!-- Digital Pass Card inside Mockup -->
            <div class="mt-4 p-4 rounded-2xl border border-white/10 relative overflow-hidden" style="background: linear-gradient(135deg, #171f33 0%, #0f172a 100%);">
              <div class="flex items-start justify-between mb-3">
                <div>
                  <span class="text-[10px] text-slate-400 uppercase tracking-wider font-bold">DIGITAL PASS</span>
                  <div class="text-base font-bold text-white">Vikram Malhotra</div>
                  <div class="text-[10px] font-mono text-slate-400">ID: IFF-00214</div>
                </div>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30" id="mockup-status-badge">
                  ACTIVE 🟢
                </span>
              </div>

              <div class="p-2.5 rounded-xl bg-slate-950/70 border border-white/5 flex items-center justify-between mb-3">
                <span class="text-[11px] text-slate-300 font-medium">Annual VIP Athlete</span>
                <span class="text-[11px] font-mono font-bold text-emerald-400">40d Left</span>
              </div>

              <!-- Barcode Graphic -->
              <div class="flex flex-col items-center justify-center py-2 px-3 bg-white rounded-xl shadow-inner">
                <div class="w-full h-9 flex items-center justify-between px-1 overflow-hidden gap-[2px]">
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
                <span class="text-[9px] font-mono tracking-widest font-bold text-slate-800 mt-1">IFF-00214-PASS</span>
              </div>
            </div>

            <!-- Action Buttons inside Mockup -->
            <div class="grid grid-cols-2 gap-2 mt-3">
              <div class="p-2.5 rounded-xl bg-slate-900 border border-white/5 text-center">
                <span class="material-symbols-outlined text-sm text-slate-400 block mb-0.5">download</span>
                <span class="text-[10px] text-slate-300 font-semibold">Receipt PDF</span>
              </div>
              <div class="p-2.5 rounded-xl bg-slate-900 border border-white/5 text-center">
                <span class="material-symbols-outlined text-sm text-emerald-400 block mb-0.5">calendar_month</span>
                <span class="text-[10px] text-slate-300 font-semibold">18 Workouts</span>
              </div>
            </div>

            <!-- Home indicator bar -->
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
  let selectedPrimary = store.getActiveGym().branding.primaryColor || '#10b981';
  let selectedSecondary = store.getActiveGym().branding.secondaryColor || '#06b6d4';

  // Preset Buttons
  document.querySelectorAll('.btn-theme-preset').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedPrimary = btn.getAttribute('data-color');
      selectedSecondary = btn.getAttribute('data-sec');

      // Update mockup
      const badge = document.getElementById('mockup-logo-badge');
      if (badge) badge.style.backgroundColor = selectedPrimary;

      // Update root variables dynamically
      document.documentElement.style.setProperty('--primary-accent', selectedPrimary);
      document.documentElement.style.setProperty('--secondary-accent', selectedSecondary);
    });
  });

  const nameInput = document.getElementById('brand-name-input');
  if (nameInput) {
    nameInput.addEventListener('input', (e) => {
      const mockTitle = document.getElementById('mockup-gym-title');
      if (mockTitle) mockTitle.textContent = e.target.value;
    });
  }

  const logoInput = document.getElementById('brand-logo-input');
  if (logoInput) {
    logoInput.addEventListener('input', (e) => {
      const thumb = document.getElementById('brand-logo-thumb');
      if (thumb && e.target.value) {
        thumb.src = e.target.value;
      }
    });
  }

  // Toggle tier
  if (btnToggleTier) {
    btnToggleTier.addEventListener('click', () => {
      const gym = store.getActiveGym();
      const nextState = !gym.branding.isWhiteLabelActive;
      store.updateGymBranding({ isWhiteLabelActive: nextState });
      if (gym.subscriptionTier) {
        gym.subscriptionTier.tier = nextState ? 'white_label_pro' : 'standard';
        store.save();
      }
      showToast(nextState 
        ? 'White-Label Pro Activated! Custom logo, colors, and subdomain are now available.' 
        : 'Downgraded to Standard plan. Default FitPulse branding restored.'
      , nextState ? 'success' : 'info');
      window.location.hash = nextState ? '#/whitelabel' : '#/dashboard';
    });
  }

  // Save branding updates
  if (btnSave) {
    btnSave.addEventListener('click', () => {
      const brandName = document.getElementById('brand-name-input')?.value;
      const logoUrl = document.getElementById('brand-logo-input')?.value;
      const prefix = document.getElementById('brand-prefix-input')?.value;
      const gstin = document.getElementById('brand-gstin-input')?.value;

      store.updateGymBranding({
        primaryColor: selectedPrimary,
        secondaryColor: selectedSecondary,
        logoUrl,
        receiptPrefix: prefix,
        gstin
      });

      if (brandName) {
        store.getActiveGym().gymName = brandName;
        store.save();
      }

      showToast('Branding settings updated and deployed across all portals!', 'success');
      window.location.hash = '#/dashboard';
    });
  }
}
