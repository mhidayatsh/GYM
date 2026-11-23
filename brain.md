# 🏋️ FitPulse — Multi-Gym SaaS Management Platform

## Developer Handoff & Architecture Guide

> **Version:** 1.0.0 | **Last Updated:** 23 November 2026
> **Product Brief:** [Gym_Management_Software_Team_Requirements.pdf](./Gym_Management_Software_Team_Requirements.pdf)

---

## 📋 Table of Contents

- [Quick Start](#-quick-start)
- [Project Overview](#-project-overview)
- [Architecture](#-architecture)
- [File Structure](#-file-structure)
- [Data Layer](#-data-layer)
- [Routing & Navigation](#-routing--navigation)
- [Design System](#-design-system)
- [Features Checklist](#-features-checklist-mvp)
- [Role-Based Access Control](#-role-based-access-control)
- [Business Logic Reference](#-business-logic-reference)
- [Known Limitations](#-known-limitations)
- [Phase 2 Roadmap](#-phase-2-roadmap)
- [Deployment Guide](#-deployment-guide)

---

## 🚀 Quick Start

```bash
# 1. Clone & enter the project
cd GYM

# 2. Install dependencies
npm install

# 3. Start dev server
npm run dev
# → Opens at http://localhost:3000 (or next available port)

# 4. Production build
npm run build
# → Output to /dist (10.95 KB HTML + 151 KB JS + 2.77 KB CSS)

# 5. Preview production build
npm run preview
```

> [!IMPORTANT]
> The app uses **Tailwind CSS CDN** (v3 config) in `index.html` for instant styling. Tailwind v4 is in `devDependencies` but NOT actively used for PostCSS pipeline. For production, consider migrating to build-time Tailwind.

---

## 🎯 Project Overview

**FitPulse** is a multi-tenant SaaS gym management platform built with vanilla JavaScript + Vite. It allows a single application instance to serve multiple gym facilities, each with isolated data, branding, and member portals.

### Core Value Propositions

| Feature | Description |
|---------|-------------|
| **Multi-Gym Tenancy** | One app, unlimited gyms. Each gym = isolated workspace with separate data |
| **White-Label Branding** | Paid add-on (₹2,499/mo). Custom logo, colors, receipt prefix, subdomain |
| **Member Self-Service** | PWA-ready member portal for checking subscriptions, attendance, payments |
| **POS Billing Terminal** | Full billing flow with UPI QR, cash, card, bank transfer + GST invoices |
| **SaaS Super Admin** | Founder panel to provision/manage all gym tenants & track MRR |

### Tech Stack

| Layer | Technology |
|-------|------------|
| **Frontend** | Vanilla JS (ES Modules), HTML5, CSS3 |
| **Build Tool** | Vite 8.x |
| **Styling** | Tailwind CSS CDN v3 + Custom CSS (`main.css`) |
| **Icons** | Google Material Symbols (Outlined) |
| **Fonts** | Plus Jakarta Sans (Google Fonts) |
| **Data** | LocalStorage (reactive store with pub/sub) |
| **Auth** | Simulated role-based personas (see Phase 2 for Firebase Auth) |
| **PWA** | Web App Manifest (`manifest.json`) |

---

## 🏗 Architecture

### High-Level Architecture

```mermaid
graph TD
    A["index.html (Shell)"] --> B["main.js (Router + Controller)"]
    B --> C["store.js (Reactive Data Store)"]
    B --> D["auth.js (Role Engine)"]
    B --> E["View Modules (10 views)"]
    
    C --> F["LocalStorage"]
    C --> G["Pub/Sub Listeners"]
    
    E --> H["dashboardView.js"]
    E --> I["checkInView.js"]
    E --> J["membersView.js"]
    E --> K["billingView.js"]
    E --> L["plansView.js"]
    E --> M["expensesView.js"]
    E --> N["reportsView.js"]
    E --> O["whiteLabelView.js"]
    E --> P["memberPortalView.js"]
    E --> Q["superAdminView.js"]
```

### Request Flow

```
User clicks nav link (#/members)
  → window.hashchange event
    → main.js handleNavigation()
      → Role check (auth.js)
        → If blocked → render "Access Restricted" card
        → If allowed → routes['members'].render()
          → membersView.js renderMembers() → returns HTML string
            → Reads data from store.getMembers()
          → appContainer.innerHTML = html
          → routes['members'].init()
            → initMembersEvents() — binds event listeners
          → applyBranding() — updates sidebar, topbar, theme
```

### Data Flow

```
User submits form (e.g., "Enroll New Member")
  → initMembersEvents() catches form 'submit' event
    → Collects form values
    → Calls store.addMember({...})
      → StoreService builds member object with auto-generated ID
      → Pushes to store.data.members[]
      → Calls store.logAudit()
      → Calls store.save()
        → JSON.stringify → localStorage.setItem()
        → store.notify() → all subscribers re-evaluate
    → showToast("Member Registered!", "success")
    → window.location.hash = '#/members' (re-renders view)
```

---

## 📁 File Structure

```
GYM/
├── index.html                    # App shell (sidebar, topbar, layout)
├── package.json                  # NPM config & scripts
├── vite.config.js                # Vite build configuration
├── public/
│   ├── manifest.json             # PWA Web App Manifest
│   └── sw.js                     # Offline Service Worker cache
├── src/
│   ├── main.js                   # Router, toast system, branding, event wiring
│   ├── config/
│   │   └── firebase.js           # Firebase config placeholder
│   ├── services/
│   │   ├── store.js              # Reactive data store (964 lines)
│   │   └── auth.js               # Role-based auth simulation & sessions
│   ├── utils/
│   │   └── audio.js              # Web Audio API synthesizers (chimes/alerts)
│   ├── styles/
│   │   └── main.css              # Custom CSS (animations, toasts, scrollbar)
│   └── views/
│       ├── loginView.js          # Authentication & multi-persona portal
│       ├── dashboardView.js      # KPI dashboard with clickable cards
│       ├── checkInView.js        # Front-desk check-in terminal with audio
│       ├── membersView.js        # Member directory, search, filter, profile modal
│       ├── billingView.js        # POS billing & GST invoice preview
│       ├── plansView.js          # Membership plan management
│       ├── expensesView.js       # Facility expense tracker
│       ├── reportsView.js        # Financial reports & CSV export
│       ├── whiteLabelView.js     # Brand customizer with live mockup
│       ├── memberPortalView.js   # Member self-service portal
│       └── superAdminView.js     # SaaS founder admin panel
└── dist/                         # Production build output (gitignored)
```

---

## 💾 Data Layer

### LocalStorage Keys

| Key | Purpose |
|-----|---------|
| `FITPULSE_GYM_SAAS_STORE_V1` | Main application data (gyms, members, plans, attendance, payments, expenses, audit logs) |
| `FITPULSE_AUTH_SESSION_V1` | Current user session / persona |

### Data Schema

```javascript
{
  activeGymId: "gym_ironforge",          // Currently selected gym workspace
  currentUser: {
    uid, fullName, email, role, gymId, phone
  },
  gyms: {
    "gym_ironforge": {
      gymId, gymName, legalEntity, slug, ownerUid,
      phone, email,
      address: { street, city, state, pincode, country },
      subscriptionTier: { tier, pricePaid, status, expiresAt },
      branding: {
        isWhiteLabelActive,              // Boolean — paid add-on flag
        logoText, subText, logoUrl,
        primaryColor, secondaryColor,
        receiptHeader, gstin,
        memberIdPrefix,                  // e.g. "IFF-"
        receiptPrefix,                   // e.g. "IFF-REC-2026-"
        customDomain
      },
      settings: {
        currency, currencySymbol, timezone,
        expiringAlertDays,               // Days before expiry to show warning (default: 7)
        allowMultipleDailyCheckIns,      // Boolean
        allowExpiredCheckInOverride      // Boolean
      }
    }
  },
  plans: [{
    planId, gymId, name, durationValue, durationUnit,
    price,                               // ⚠️ IN PAISE (minor units) — ₹2,500 = 250000
    description, active
  }],
  members: [{
    memberId,                            // Auto-generated: "{prefix}{00001}"
    gymId, fullName, phone, email, photoUrl, gender,
    dateOfBirth, joiningDate, status,
    currentSubscription: {
      subscriptionId, planId, planName,
      startDate, endDate, fee,
      status,                            // "active" | "expiring_soon" | "expired"
      daysRemaining                      // Auto-calculated on boot
    },
    subscriptionHistory: [],
    totalOutstandingBalance,              // ⚠️ IN PAISE
    emergencyContact: { name, phone, relation },
    notes
  }],
  attendance: [{
    attendanceId, gymId, memberId, memberName,
    checkInTime, dateString, recordedBy,
    overrideUsed, overrideReason, method
  }],
  payments: [{
    paymentId, gymId, receiptNo,         // Auto-generated: "{prefix}{00001}"
    memberId, memberName, subscriptionId,
    amount,                              // ⚠️ IN PAISE
    method, reference, paidAt, receivedBy, notes
  }],
  expenses: [{
    expenseId, gymId, category,
    amount,                              // ⚠️ IN PAISE
    expenseDate, note, createdBy
  }],
  auditLogs: [{
    logId, gymId, actorName, action, timestamp, details
  }]
}
```

> [!WARNING]
> **All monetary values are stored in PAISE (1/100 INR).** `₹2,500` = `250000` paise.
> Always multiply by 100 before storing, divide by 100 before displaying.

### Store API Reference

| Method | Description |
|--------|-------------|
| `store.getActiveGym()` | Returns the currently selected gym object |
| `store.switchGym(gymId)` | Switches active workspace |
| `store.getMembers()` | Returns members for active gym |
| `store.getMemberById(id)` | Finds specific member |
| `store.addMember(data)` | Creates member with auto-ID |
| `store.updateMember(id, updates)` | Patches member fields |
| `store.deactivateMember(id, reason)` | Sets status to 'inactive' |
| `store.getPlans()` | Returns plans for active gym |
| `store.addPlan(data)` | Creates new plan |
| `store.archivePlan(id)` | Soft-deletes plan |
| `store.checkInMember(id, overrideReason?)` | Records attendance, enforces rules |
| `store.recordPayment(data)` | Creates payment receipt, reduces balance |
| `store.renewSubscription(data)` | Full renewal flow with payment |
| `store.getExpenses()` | Returns expenses for active gym |
| `store.addExpense(data)` | Logs new expense |
| `store.deleteExpense(id)` | Removes expense record |
| `store.getFinancialReport()` | Returns aggregated financial KPIs |
| `store.getDashboardKPIs()` | Returns dashboard statistics |
| `store.updateGymBranding(updates)` | Updates branding config |
| `store.exportMembersCSV()` | Downloads members as CSV |
| `store.exportAttendanceCSV()` | Downloads attendance as CSV |
| `store.exportPaymentsCSV()` | Downloads payments as CSV |
| `store.subscribe(listener)` | Registers change listener, returns unsubscribe |
| `store.save()` | Persists to localStorage + notifies listeners |
| `store.resetToDefault()` | Wipes all data, restores seed data |

---

## 🗺 Routing & Navigation

Hash-based SPA routing via `window.hashchange`.

| Route | View | Access | Description |
|-------|------|--------|-------------|
| `#/login` | loginView | Public | Branded authentication, member lookup, quick demo logins |
| `#/dashboard` | dashboardView | All | KPI cards, today's check-ins, quick links |
| `#/checkin` | checkInView | All | Front-desk check-in terminal with search |
| `#/members` | membersView | All | Member directory, search, filter, enroll |
| `#/billing` | billingView | All | POS terminal, payment collection, invoice |
| `#/plans` | plansView | Owner only | Create/archive membership plans |
| `#/expenses` | expensesView | Owner only | Log facility expenses |
| `#/reports` | reportsView | Owner only | Financial reports, CSV export |
| `#/whitelabel` | whiteLabelView | Owner only | Brand customizer + live phone mockup |
| `#/member-portal` | memberPortalView | All (auto for members) | Member self-service PWA view |
| `#/super-admin` | superAdminView | Super Admin | SaaS founder panel, provision gyms |

Unknown routes render a **404 page** with a "Return to Dashboard" link.

---

## 🎨 Design System

### "Iron Forge Kinetic Dark" Theme

| Token | Value | Usage |
|-------|-------|-------|
| Background | `#0b1326` | Page/body background |
| Surface | `#0f172a` (slate-900) | Cards, panels |
| Surface High | `#171f33` | Elevated surface |
| Primary | `#10b981` (Emerald-500) | Buttons, accents, active states |
| Secondary | `#06b6d4` (Cyan-500) | Secondary highlights |
| Danger | `#ef4444` (Rose-500) | Errors, expired status |
| Warning | `#f59e0b` (Amber-500) | Expiring soon, overrides |
| Info | `#6366f1` (Indigo-500) | Super admin, informational |
| Font | Plus Jakarta Sans | All text |
| Font Mono | System monospace | IDs, prices, codes |
| Border | `border-white/5` to `border-white/10` | Subtle separators |
| Radius | `rounded-xl` / `rounded-2xl` | Cards, buttons |

### UI Patterns

- **Toast Notifications:** `showToast(message, type)` — success/error/warning/info. Auto-dismiss after 3.5s
- **Modals:** Backdrop blur, `animate-scaleUp` entrance, click-backdrop-to-close
- **Status Badges:** Color-coded pills (`ACTIVE 🟢`, `EXPIRING ⚠️`, `EXPIRED 🔴`)
- **Filter Buttons:** Active = `bg-emerald-500/10 border-emerald-500/30`, Inactive = `bg-slate-800`

---

## ✅ Features Checklist (MVP)

### Core Operations
- [x] Member registration with auto-generated ID
- [x] Member directory with live search (name, phone, ID)
- [x] Member filter by status (All / Active / Expiring / Expired)
- [x] Membership plan creation & archiving
- [x] Subscription assignment with start/end date calculation
- [x] Front-desk check-in terminal with instant member lookup
- [x] Quick-select member chips for fast check-in
- [x] Duplicate daily check-in prevention
- [x] Expired membership check-in blocking with override option
- [x] POS billing terminal with UPI QR, Cash, Card, Bank modes
- [x] Live GST tax invoice preview (printable)
- [x] Partial payment support with outstanding balance tracking
- [x] Expense logging by category
- [x] Financial reports (Gross, Expenses, Net, Pending Dues)
- [x] Payment method breakdown (UPI/Cash/Card/Bank)
- [x] CSV export for Members, Attendance, Payments

### Multi-Tenancy & Branding
- [x] Multi-gym workspace isolation
- [x] Gym workspace switcher (topbar dropdown)
- [x] White-label brand customizer (logo, colors, prefix)
- [x] 4 color theme presets (Emerald, Gold, Crimson, Cyan)
- [x] Live phone mockup preview of member's digital pass
- [x] Custom receipt number prefix per gym
- [x] Custom GSTIN per gym
- [x] Custom subdomain slug

### Admin & Portal
- [x] SaaS Super Admin founder panel
- [x] Provision new gym tenants (full modal form)
- [x] MRR tracking across all tenants
- [x] White-Label Pro adoption rate
- [x] Member self-service portal (subscription, attendance, digital pass)
- [x] Role-based persona switcher (Owner / Receptionist / Member / Super Admin)
- [x] Access-restricted pages for receptionists

### UX Polish
- [x] Toast notification system (success, error, warning, info)
- [x] 404 page for unknown routes
- [x] Modal backdrop click-to-close
- [x] Mobile responsive sidebar drawer
- [x] Dynamic date in topbar
- [x] Dynamic gym dropdown updates on new tenant creation
- [x] PWA web app manifest
- [x] Animate-fadeIn page transitions
- [x] Print-ready invoice layout

---

## 🔐 Role-Based Access Control

| Feature | 👑 Owner | 📋 Receptionist | 📱 Member | 🚀 Super Admin |
|---------|----------|-----------------|-----------|----------------|
| Dashboard | ✅ | ✅ | ❌ (redirects) | ✅ |
| Check-In Desk | ✅ | ✅ | ❌ | ✅ |
| Members Directory | ✅ | ✅ | ❌ | ✅ |
| POS Billing | ✅ | ✅ | ❌ | ✅ |
| Membership Plans | ✅ | 🔒 Blocked | ❌ | ✅ |
| Expenses | ✅ | 🔒 Blocked | ❌ | ✅ |
| Reports & Export | ✅ | 🔒 Blocked | ❌ | ✅ |
| White-Label Branding | ✅ | 🔒 Blocked | ❌ | ✅ |
| Member Portal | ✅ (preview) | ✅ (preview) | ✅ (auto) | ✅ |
| Super Admin Panel | ✅ | ✅ | ❌ | ✅ |

---

## 💡 Business Logic Reference

### Member ID Generation
```
{gym.branding.memberIdPrefix} + {sequential count padded to 5 digits}
Example: IFF-00001, IFF-00002, MFC-00001
```

### Receipt Number Generation
```
{gym.branding.receiptPrefix} + {sequential count padded to 5 digits}
Example: IFF-REC-2026-00001
```

### Subscription Status State Machine
```
On app boot → recalculateAllMemberStatuses():
  daysRemaining = ceil((endDate - today) / 1 day)
  
  if daysRemaining < 0        → status = "expired"
  if daysRemaining ≤ alertDays → status = "expiring_soon"
  if daysRemaining > alertDays → status = "active"
```

### Check-In Rules
```
1. If allowMultipleDailyCheckIns = false AND already checked in today → BLOCK
2. If subscription status = "expired" AND no overrideReason → BLOCK
3. Otherwise → ALLOW, create attendance record
```

### Payment Balance
```
On payment: member.totalOutstandingBalance -= payment.amount
Minimum balance = 0 (cannot go negative)
```

---

## ⚠️ Known Limitations

| Area | Limitation | Priority |
|------|-----------|----------|
| **Data** | LocalStorage only — no cloud sync, 5-10MB limit | 🔴 Critical (Phase 2) |
| **Auth** | Simulated personas, no real login/signup | 🔴 Critical (Phase 2) |
| **Security** | No data encryption, all client-side | 🔴 Critical (Phase 2) |
| **Styling** | Tailwind CDN (not build-time) — slight FOUC possible | 🟡 Medium |
| **Offline** | No Service Worker yet — PWA manifest only | 🟡 Medium |
| **Testing** | No automated tests | 🟡 Medium |
| **Firebase** | Config placeholder exists but not wired | 🟢 Ready for Phase 2 |

---

## 🗺 Phase 2 Roadmap

### P0 — Must Have Next
- [ ] **Firebase Auth** — Email/password + Google sign-in
- [ ] **Cloud Firestore** — Replace LocalStorage with real-time cloud database
- [ ] **Firestore Security Rules** — Per-gym workspace data isolation
- [ ] **Firebase Hosting** — Deploy to production URL
- [ ] **Build-time Tailwind** — Replace CDN with PostCSS pipeline

### P1 — High Value
- [ ] **Online Payment Gateway** — Razorpay / Stripe integration
- [ ] **WhatsApp / SMS Reminders** — Expiry alerts, payment receipts
- [ ] **QR Code Check-In** — Kiosk mode for member self-check-in
- [ ] **Member Mobile App** — Full PWA with Service Worker + offline support
- [ ] **Dashboard Charts** — Revenue trends, attendance heatmap (Chart.js)
- [ ] **Audit Log Viewer** — Full admin audit trail page

### P2 — Nice to Have
- [ ] **Multi-branch Support** — One gym, multiple locations
- [ ] **Trainer & Schedule Management** — Staff roster, class scheduling
- [ ] **Diet & Workout Plans** — Assign plans to members
- [ ] **Inventory / Equipment Tracking** — Asset management
- [ ] **Advanced Analytics** — Retention, churn, cohort analysis

---

## 🚢 Deployment Guide

### Firebase Hosting (Recommended)

```bash
# 1. Install Firebase CLI
npm install -g firebase-tools

# 2. Login
firebase login

# 3. Initialize (select Hosting → dist folder)
firebase init hosting

# 4. Build
npm run build

# 5. Deploy
firebase deploy --only hosting
```

### Vercel / Netlify

```bash
# Build command: npm run build
# Output directory: dist
# Framework: Vite
```

### Environment Notes

- No environment variables needed for MVP (all client-side)
- For Phase 2 Firebase, create `src/config/firebase.js` with your project config
- Tailwind CDN requires internet — for air-gapped deployments, migrate to build-time

---

## 🧪 Manual Testing Checklist

```
[ ] All 10 routes load without console errors
[ ] Gym workspace switching updates sidebar, topbar, and dropdown
[ ] New gym creation appears in dropdown immediately
[ ] Member search filters by name, phone, and ID
[ ] Member status filter buttons work (All/Active/Expiring/Expired)
[ ] Add Member modal opens, submits, and closes properly
[ ] Check-in flow: search → select → confirm → toast + log entry
[ ] Expired member check-in blocked without override reason
[ ] Override check-in works with reason
[ ] POS billing: select member → enter amount → choose method → submit
[ ] Payment reduces outstanding balance correctly
[ ] Invoice preview updates live as inputs change
[ ] Plans: create new plan, archive existing plan
[ ] Expenses: add new expense, delete existing
[ ] Reports: all 3 CSV exports download correctly
[ ] White-label: change theme, change name, save → reflects everywhere
[ ] Member portal: shows subscription status, attendance count
[ ] Super Admin: provision new gym with modal form
[ ] Role switcher: Receptionist blocked from owner-only pages
[ ] Role switcher: Member auto-redirected to portal
[ ] Mobile: sidebar drawer opens/closes, all pages responsive
[ ] All modals close on backdrop click
[ ] Toast notifications appear for all actions
[ ] 404 page shows for invalid routes
[ ] Print invoice renders correctly (Ctrl+P)
```

---

## 📞 Support & Contact

For questions about this codebase, refer to:
- **Product Brief:** `Gym_Management_Software_Team_Requirements.pdf` (attached)
- **Master Plan:** `gym-management-system-master-plan.md` (in project artifacts)

---

*Built with ❤️ for the Indian fitness industry. Designed to scale from 1 gym to 1,000.*


---

## 🔐 Subscription Tiers & Feature Access Matrix (v2.0)

> Added in commit `7a89724` — Full SaaS developer control system

### Subscription Tiers

| Tier | Price | Max Members | Max Staff | Key Features |
|------|-------|-------------|-----------|--------------|
| **Free Trial** | ₹0 (14 days) | 25 | 1 | Dashboard, Check-In, Members, Billing only |
| **Standard** | ₹999/mo | 150 | 2 | + Plans, Expenses, Basic Reports, Receipt Branding |
| **Professional** | ₹1,999/mo | 500 | 5 | + CSV Export, Advanced Analytics, Member Portal, Multi-Staff, Audit Logs |
| **White-Label Pro** | ₹2,499/mo | Unlimited | Unlimited | + White-Label Branding, Custom Domain, SMS Notifications, Dedicated Manager |

### Feature Access Matrix (src/config/features.js)

```
Feature            | Trial | Standard | Professional | WL Pro
-------------------+-------+----------+--------------+-------
dashboard          |  ✅   |    ✅    |      ✅      |   ✅
checkIn            |  ✅   |    ✅    |      ✅      |   ✅
memberDirectory    |  ✅   |    ✅    |      ✅      |   ✅
billing            |  ✅   |    ✅    |      ✅      |   ✅
memberPlans        |  ❌   |    ✅    |      ✅      |   ✅
expenses           |  ❌   |    ✅    |      ✅      |   ✅
basicReports       |  ❌   |    ✅    |      ✅      |   ✅
csvExport          |  ❌   |    ❌    |      ✅      |   ✅
advancedAnalytics  |  ❌   |    ❌    |      ✅      |   ✅
memberPortal       |  ✅   |    ❌    |      ✅      |   ✅
multiStaff         |  ❌   |    ❌    |      ✅      |   ✅
staffAuditLog      |  ❌   |    ❌    |      ✅      |   ✅
whiteLabel         |  ❌   |    ❌    |      ❌      |   ✅
customDomain       |  ❌   |    ❌    |      ❌      |   ✅
smsNotifications   |  ❌   |    ❌    |      ❌      |   ✅
```

### Role-Based Access Matrix (Updated)

| Action / Route | Super Admin | Gym Owner | Receptionist | Member |
|----------------|:-----------:|:---------:|:------------:|:------:|
| Dashboard | ✅ | ✅ | ✅ | ❌ |
| Fast Check-In | ✅ | ✅ | ✅ | ❌ |
| Members Directory (view) | ✅ | ✅ | ✅ | ❌ |
| Members — See Dues Column | ✅ | ✅ | **Hidden** | ❌ |
| Members — Add/Register | ✅ | ✅ | **Blocked** | ❌ |
| POS Billing | ✅ | ✅ | ✅ | ❌ |
| Membership Plans | ✅ | ✅ (if tier≥Standard) | **Hidden** | ❌ |
| Expenses | ✅ | ✅ (if tier≥Standard) | **Hidden** | ❌ |
| Reports | ✅ | ✅ (if tier≥Standard) | **Hidden** | ❌ |
| CSV Export | ✅ | ✅ (if tier≥Professional) | **Hidden** | ❌ |
| White-Label Customizer | ✅ | ✅ (if WL Pro tier) | **Hidden** | ❌ |
| Member Portal | ❌ | ❌ | ❌ | ✅ |
| Developer Console | **✅ Only** | ❌ | ❌ | ❌ |

### How Feature Gating Works

```javascript
// 1. Route navigation — handleNavigation() in main.js
if (routeConfig.requiredFeature && userRole !== 'super_admin') {
  if (!hasFeature(routeConfig.requiredFeature, gym)) {
    // Shows upgrade card instead of content
    appContainer.innerHTML = renderUpgradeCard(featureName, gym);
  }
}

// 2. Feature check helper — src/config/features.js
export function hasFeature(featureName, gym) {
  const tier = gym.subscriptionTier?.tier;
  // Developer override takes priority
  if (sub.featureOverrides?.[featureName] !== undefined) {
    return sub.featureOverrides[featureName]; // true or false
  }
  return FEATURE_MATRIX[featureName]?.[tier] === true;
}

// 3. Developer override per gym — store.js
store.setFeatureOverride('gym_metrofit', 'csvExport', true);  // Enable
store.removeFeatureOverride('gym_metrofit', 'csvExport');     // Revert to tier default
```

---

## ⚡ Developer Console — Super Admin Features

The **Platform Developer Console** (`#/super-admin`) is only accessible to `super_admin` role.

### Available Developer Controls

| Action | Method | Description |
|--------|--------|-------------|
| **View all gyms** | `store.getAllGyms()` | List all tenants with status, tier, MRR |
| **Provision new gym** | `store.provisionGym({...})` | Create new tenant workspace |
| **Change tier** | `store.updateGymSubscription(gymId, tierData)` | Upgrade/downgrade plan |
| **Suspend gym** | `store.suspendGym(gymId, reason)` | Block all features, read-only |
| **Reactivate gym** | `store.reactivateGym(gymId)` | Restore after suspension |
| **Convert trial** | `store.convertTrialToPaid(gymId, tier, billing)` | Trial → paid plan |
| **Override feature** | `store.setFeatureOverride(gymId, feature, bool)` | Per-gym feature toggle |
| **Remove override** | `store.removeFeatureOverride(gymId, feature)` | Revert to tier default |
| **Platform MRR** | `store.getPlatformMRR()` | Total + per-tier breakdown |

### Subscription Schema (per gym)

```javascript
subscriptionTier: {
  tier: 'trial' | 'standard' | 'professional' | 'white_label_pro',
  pricePaid: 0 | 999 | 1999 | 2499,          // in RUPEES (SaaS fee)
  status: 'active' | 'trial' | 'suspended' | 'cancelled',
  expiresAt: '2027-11-01',
  billingCycle: 'monthly' | 'annual',
  startedAt: '2026-11-01',
  trialEndsAt: null | '2026-12-07',           // Only for trial gyms
  featureOverrides: {                          // Developer per-gym overrides
    'csvExport': true,                         // override enabled
    'whiteLabel': false                        // override disabled
  },
  suspendedReason: null | 'Non-payment...'
}
```

---

## 🏢 Demo Gym Workspaces

| Gym | Tier | Status | City | Owner |
|-----|------|--------|------|-------|
| Iron Forge Fitness (`gym_ironforge`) | White-Label Pro | Active | Bengaluru | Rahul Sharma |
| Metro Fitness Center (`gym_metrofit`) | Standard | Active | Mumbai | Anita Sharma |
| Apex Strength Studio (`gym_apex`) | Trial | Trial (14d) | Hyderabad | Karan (new) |

---

## 🗂 Updated File Structure (v2.0)

```
GYM/
├── index.html                    # App shell with sidebar nav (role-aware visibility)
├── brain.md                      # THIS FILE — developer handoff doc
├── firebase.json                 # Firebase Hosting + Firestore config
├── firestore.rules               # Security rules (gym isolation)
├── public/
│   ├── manifest.json             # PWA manifest
│   └── sw.js                     # Service Worker (offline support)
└── src/
    ├── main.js                   # Router + toast + feature-gated navigation
    ├── config/
    │   ├── features.js           # ★ NEW: Subscription tiers + feature matrix
    │   └── firebase.js           # Firebase placeholder
    ├── services/
    │   ├── store.js              # Reactive multi-tenant store (1150+ lines)
    │   └── auth.js               # Role-based session management
    ├── utils/
    │   └── audio.js              # Web Audio API (success/alert/cash chimes)
    ├── styles/
    │   └── main.css              # Toast CSS, animations, custom scrollbar
    └── views/
        ├── loginView.js          # Login page (staff + member tabs)
        ├── dashboardView.js      # KPI cards + subscription alert banners
        ├── checkInView.js        # Attendance terminal with audio
        ├── membersView.js        # Directory + RBAC (dues hidden from receptionist)
        ├── billingView.js        # POS terminal
        ├── plansView.js          # Plan CRUD (owner-only)
        ├── expensesView.js       # Expense tracking (owner-only)
        ├── reportsView.js        # Reports + tier-gated CSV export
        ├── whiteLabelView.js     # Brand customizer (WL Pro only)
        ├── memberPortalView.js   # Member self-service (member-only)
        └── superAdminView.js     # ★ REWRITTEN: Full SaaS developer console
```

---

## 🚀 Phase 2 Roadmap (Firebase Integration)

When connecting real Firebase, replace these:

```javascript
// auth.js → Replace switchPersona() with:
import { signInWithEmailAndPassword } from 'firebase/auth';
await signInWithEmailAndPassword(auth, email, password);

// store.js → Replace localStorage with:
import { doc, setDoc, getDoc, collection, query, where } from 'firebase/firestore';

// Security is enforced by firestore.rules (already written)
// Rules ensure gym data isolation: request.auth.uid must match ownerUid
```

**Phase 2 Features:**
- Real Firebase Auth (email/password + phone OTP for members)
- Firestore real-time sync (replace localStorage)
- Razorpay/Stripe integration for SaaS billing
- SMS via Twilio / MSG91 (White-Label Pro tier)
- Cloud Functions for subscription expiry cron jobs
- Firebase Storage for gym logos + member photos

---
*Last updated: 23 November 2026 — Commit `7a89724`*
