// ============================================================
// FitPulse SaaS — Subscription Tiers & Feature Access Matrix
// Controlled by: Super Admin (Platform Developer)
// All feature checks MUST go through hasFeature() helper
// ============================================================

export const SUBSCRIPTION_TIERS = {
  trial: {
    id: 'trial',
    label: 'Free Trial',
    shortLabel: 'Trial',
    priceMonthly: 0,
    priceAnnual: 0,
    color: 'amber',
    badgeClass: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    iconClass: 'text-amber-400',
    description: '14-day free trial — no credit card required',
    maxMembers: 25,
    maxStaff: 1,
    highlight: false
  },
  standard: {
    id: 'standard',
    label: 'Standard',
    shortLabel: 'Std',
    priceMonthly: 999,
    priceAnnual: 9990,
    color: 'blue',
    badgeClass: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
    iconClass: 'text-blue-400',
    description: 'Perfect for small single-location gyms',
    maxMembers: 150,
    maxStaff: 2,
    highlight: false
  },
  professional: {
    id: 'professional',
    label: 'Professional',
    shortLabel: 'Pro',
    priceMonthly: 1999,
    priceAnnual: 19990,
    color: 'violet',
    badgeClass: 'bg-violet-500/15 text-violet-400 border-violet-500/30',
    iconClass: 'text-violet-400',
    description: 'Multi-staff management with advanced reporting',
    maxMembers: 500,
    maxStaff: 5,
    highlight: true
  },
  white_label_pro: {
    id: 'white_label_pro',
    label: 'White-Label Pro',
    shortLabel: 'WL Pro',
    priceMonthly: 2499,
    priceAnnual: 24990,
    color: 'emerald',
    badgeClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    iconClass: 'text-emerald-400',
    description: 'Unlimited members, full white-labelling & all features',
    maxMembers: -1, // Unlimited
    maxStaff: -1,  // Unlimited
    highlight: false
  }
};

// ─── Feature Access Matrix ──────────────────────────────────────────────────
// true = feature available, false = locked, 'upgrade_required' = show upgrade prompt
// Receptionist access is separately controlled in auth.js role guards

export const FEATURE_MATRIX = {
  // ─ Core Module Access (all paid tiers) ─────────────────────────────────
  dashboard:              { trial: true,  standard: true,  professional: true,  white_label_pro: true  },
  checkIn:               { trial: true,  standard: true,  professional: true,  white_label_pro: true  },
  memberDirectory:       { trial: true,  standard: true,  professional: true,  white_label_pro: true  },
  billing:               { trial: true,  standard: true,  professional: true,  white_label_pro: true  },
  memberPlans:           { trial: false, standard: true,  professional: true,  white_label_pro: true  },
  expenses:              { trial: false, standard: true,  professional: true,  white_label_pro: true  },

  // ─ Reporting & Analytics ─────────────────────────────────────────────
  basicReports:          { trial: false, standard: true,  professional: true,  white_label_pro: true  },
  csvExport:             { trial: false, standard: false, professional: true,  white_label_pro: true  },
  advancedAnalytics:     { trial: false, standard: false, professional: true,  white_label_pro: true  },

  // ─ Member Experience ─────────────────────────────────────────────────
  memberPortal:          { trial: true,  standard: false, professional: true,  white_label_pro: true  },
  digitalMemberPass:     { trial: false, standard: false, professional: true,  white_label_pro: true  },
  memberSelfCheckIn:     { trial: false, standard: false, professional: true,  white_label_pro: true  },

  // ─ Staff & Multi-Location ────────────────────────────────────────────
  multiStaff:            { trial: false, standard: false, professional: true,  white_label_pro: true  },
  staffAuditLog:         { trial: false, standard: false, professional: true,  white_label_pro: true  },

  // ─ Branding & White-Label ────────────────────────────────────────────
  whiteLabel:            { trial: false, standard: false, professional: false, white_label_pro: true  },
  customBranding:        { trial: false, standard: false, professional: false, white_label_pro: true  },
  customDomain:          { trial: false, standard: false, professional: false, white_label_pro: true  },
  receiptBranding:       { trial: false, standard: true,  professional: true,  white_label_pro: true  },

  // ─ Member Limits ─────────────────────────────────────────────────────
  unlimitedMembers:      { trial: false, standard: false, professional: false, white_label_pro: true  },

  // ─ Communication ─────────────────────────────────────────────────────
  smsNotifications:      { trial: false, standard: false, professional: false, white_label_pro: true  },
  emailNotifications:    { trial: false, standard: false, professional: true,  white_label_pro: true  },

  // ─ Support & SLA ─────────────────────────────────────────────────────
  prioritySupport:       { trial: false, standard: false, professional: true,  white_label_pro: true  },
  dedicatedManager:      { trial: false, standard: false, professional: false, white_label_pro: true  }
};

// ─── Feature Display Metadata (for upgrade prompts) ────────────────────────
export const FEATURE_META = {
  memberPlans:       { label: 'Membership Plans',      icon: 'card_membership',    minTier: 'standard'      },
  expenses:          { label: 'Expense Tracking',       icon: 'receipt_long',       minTier: 'standard'      },
  basicReports:      { label: 'Business Reports',       icon: 'bar_chart',          minTier: 'standard'      },
  csvExport:         { label: 'CSV Data Export',        icon: 'download',           minTier: 'professional'  },
  advancedAnalytics: { label: 'Advanced Analytics',     icon: 'analytics',          minTier: 'professional'  },
  memberPortal:      { label: 'Member Self-Service Portal', icon: 'person_pin',     minTier: 'professional'  },
  multiStaff:        { label: 'Multi-Staff Accounts',   icon: 'group',              minTier: 'professional'  },
  staffAuditLog:     { label: 'Staff Audit Logs',       icon: 'policy',             minTier: 'professional'  },
  whiteLabel:        { label: 'White-Label Branding',   icon: 'palette',            minTier: 'white_label_pro' },
  customDomain:      { label: 'Custom Domain',          icon: 'language',           minTier: 'white_label_pro' },
  smsNotifications:  { label: 'SMS Notifications',      icon: 'sms',                minTier: 'white_label_pro' },
  dedicatedManager:  { label: 'Dedicated Account Manager', icon: 'support_agent',   minTier: 'white_label_pro' }
};

// ─── Core Feature Access Checker ────────────────────────────────────────────
// Usage: hasFeature('whiteLabel', gym)  → true | false
export function hasFeature(featureName, gym) {
  if (!gym) return false;
  const sub = gym.subscriptionTier;
  if (!sub) return false;

  const tier = sub.tier || 'standard';

  // Suspended gym = no features (read-only view)
  if (sub.status === 'suspended') return false;

  // Developer can override individual features per gym
  if (sub.featureOverrides && featureName in sub.featureOverrides) {
    return sub.featureOverrides[featureName];
  }

  const matrix = FEATURE_MATRIX[featureName];
  if (!matrix) return true; // Unknown feature = allow (safe default for new features)

  return matrix[tier] === true;
}

// ─── Upgrade Required Check ─────────────────────────────────────────────────
export function getUpgradePrompt(featureName, currentTier) {
  const meta = FEATURE_META[featureName];
  const tierKeys = ['trial', 'standard', 'professional', 'white_label_pro'];
  const minTierKey = meta?.minTier || 'professional';
  const minTierInfo = SUBSCRIPTION_TIERS[minTierKey];
  const currentTierInfo = SUBSCRIPTION_TIERS[currentTier] || SUBSCRIPTION_TIERS['standard'];

  return {
    featureLabel: meta?.label || featureName,
    featureIcon: meta?.icon || 'lock',
    currentTier: currentTierInfo.label,
    requiredTier: minTierInfo.label,
    requiredTierPrice: `₹${minTierInfo.priceMonthly}/mo`,
    currentTierPrice: currentTierInfo.priceMonthly === 0 ? 'Free Trial' : `₹${currentTierInfo.priceMonthly}/mo`
  };
}

// ─── Tier-Based Member Limit Check ──────────────────────────────────────────
export function isAtMemberLimit(gym, currentMemberCount) {
  const tier = gym?.subscriptionTier?.tier || 'standard';
  const tierInfo = SUBSCRIPTION_TIERS[tier];
  if (!tierInfo) return false;
  if (tierInfo.maxMembers === -1) return false; // Unlimited
  return currentMemberCount >= tierInfo.maxMembers;
}

// ─── Tier Order for Comparisons ─────────────────────────────────────────────
const TIER_ORDER = { trial: 0, standard: 1, professional: 2, white_label_pro: 3 };
export function compareTiers(tierA, tierB) {
  return (TIER_ORDER[tierA] || 0) - (TIER_ORDER[tierB] || 0);
}

export function getTierLabel(tierId) {
  return SUBSCRIPTION_TIERS[tierId]?.label || tierId || 'Unknown';
}

export function getTierBadge(tierId) {
  return SUBSCRIPTION_TIERS[tierId]?.badgeClass || 'bg-slate-700 text-slate-400 border-slate-600';
}
