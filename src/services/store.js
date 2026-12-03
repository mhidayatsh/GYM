// Reactive Multi-Tenant Store & Business Logic Engine
// Supports Live Firebase Firestore sync + LocalStorage fallback in Demo Mode

import { firebaseAuth, db, isLiveFirebaseConfigured } from '../config/firebase.js';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  increment,
  query,
  where,
  onSnapshot,
  runTransaction
} from 'firebase/firestore';
import { normalizePhoneE164, normalizeEmail } from '../utils/phone.js';
import { sanitizeCsvCell, isValidImageReference, generateRandomHexSecret } from '../utils/media.js';
import { hasFeature, isAtMemberLimit } from '../config/features.js';
import {
  normalizeSessionTrackingMode,
  resolvePlanSessionLimitMinutes
} from '../utils/sessionTimer.js';
import {
  BLOOD_GROUPS,
  normalizeAndMaskGovtId,
  validateMemberDob,
  normalizeMemberAddress,
  formatMemberAddress
} from '../utils/kyc.js';

const STORAGE_KEY = 'FITPULSE_GYM_SAAS_STORE_V1';

const GUEST_USER = {
  uid: '',
  fullName: 'Guest User',
  email: '',
  role: 'guest',
  gymId: '',
  phone: ''
};

const EMPTY_GYM_FALLBACK = {
  gymId: '',
  gymName: 'FitPulse Workspace',
  legalEntity: 'FitPulse Cloud',
  slug: 'workspace',
  ownerUid: '',
  phone: '',
  email: '',
  address: { street: '', city: 'Not configured', state: '', pincode: '', country: 'India' },
  subscriptionTier: {
    tier: 'trial',
    pricePaid: 0,
    status: 'trial',
    expiresAt: null,
    billingCycle: 'monthly',
    startedAt: null,
    trialEndsAt: null,
    featureOverrides: {},
    suspendedReason: null
  },
  branding: {
    isWhiteLabelActive: false,
    logoText: 'FITPULSE',
    subText: 'Cloud SaaS',
    logoUrl: '',
    primaryColor: '#10b981',
    secondaryColor: '#06b6d4',
    receiptHeader: 'FitPulse Fitness',
    gstin: '',
    memberIdPrefix: 'FP-',
    receiptPrefix: 'FP-REC-',
    customDomain: ''
  },
  settings: {
    currency: 'INR',
    currencySymbol: '₹',
    timezone: 'Asia/Kolkata',
    expiringAlertDays: 7,
    allowMultipleDailyCheckIns: false,
    allowExpiredCheckInOverride: false,
    upiId: '',
    operatingHours: 'Morning: 06:00 AM – 11:30 AM • Evening: 04:30 PM – 10:30 PM',
    taxRatePercent: 0,
    staffMaxDiscountPercent: 15,
    invoiceFooter: 'Thank you for training with us!',
    sessionTrackingMode: 'stopwatch',
    defaultSessionMinutes: 60,
    sessionAlertLeadMinutes: 10,
    gymMaxCapacity: 60,
    autoCheckoutHours: 4,
    allowMemberSelfCheckIn: false,
    classSchedule: ''
  }
};

const defaultSeedData = {
  activeGymId: 'gym_ironforge',
  currentUser: {
    uid: 'user_rahul_01',
    fullName: 'Rahul Sharma',
    email: 'rahul@ironforge.com',
    role: 'gym_owner',
    gymId: 'gym_ironforge',
    phone: '+91 98765 00001'
  },
  gyms: {
    'gym_ironforge': {
      gymId: 'gym_ironforge',
      gymName: 'Iron Forge Fitness',
      legalEntity: 'Iron Forge Athletic Systems Pvt. Ltd.',
      slug: 'ironforge',
      ownerUid: 'user_rahul_01',
      phone: '+91 80 4920 1100',
      email: 'contact@ironforgegym.com',
      address: {
        street: '108, 100ft Road, Indiranagar Flagship',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560038',
        country: 'India'
      },
      subscriptionTier: {
        tier: 'white_label_pro',
        pricePaid: 2499,
        status: 'active',
        expiresAt: '2027-11-01',
        billingCycle: 'annual',
        startedAt: '2026-11-01',
        trialEndsAt: null,
        featureOverrides: {},
        suspendedReason: null
      },
      branding: {
        isWhiteLabelActive: true,
        logoText: 'IRON FORGE',
        subText: 'ATHLETIC CLUB',
        logoUrl: 'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=150&q=80',
        primaryColor: '#10b981',
        secondaryColor: '#06b6d4',
        receiptHeader: 'Iron Forge Elite Strength & Conditioning',
        gstin: '29ABCDE1234F1Z5',
        memberIdPrefix: 'IFF-',
        receiptPrefix: 'IFF-REC-2026-',
        customDomain: 'portal.ironforgegym.com'
      },
      settings: {
        currency: 'INR',
        currencySymbol: '₹',
        timezone: 'Asia/Kolkata',
        expiringAlertDays: 7,
        allowMultipleDailyCheckIns: false,
        allowExpiredCheckInOverride: true,
        sessionTrackingMode: 'timed',
        defaultSessionMinutes: 60,
        sessionAlertLeadMinutes: 10,
        gymMaxCapacity: 60,
        autoCheckoutHours: 4,
        allowMemberSelfCheckIn: true,
        classSchedule: '06:30 AM | Morning HIIT & Conditioning | Coach Arjun | 20 slots\n08:00 AM | Strength Foundations | Coach Arjun | 15 slots\n06:00 PM | Powerlifting & Core | Rahul Sharma | 18 slots\n07:30 PM | Mobility & Core Flow | Coach Arjun | 25 slots'
      }
    },
    'gym_metrofit': {
      gymId: 'gym_metrofit',
      gymName: 'Metro Fitness Center',
      legalEntity: 'Metro Fitness Pvt. Ltd.',
      slug: 'metrofit',
      ownerUid: 'user_anita_02',
      phone: '+91 22 2600 3300',
      email: 'info@metrofit.com',
      address: {
        street: '42 Link Road, Bandra West',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400050',
        country: 'India'
      },
      subscriptionTier: {
        tier: 'standard',
        pricePaid: 999,
        status: 'active',
        expiresAt: '2027-05-15',
        billingCycle: 'monthly',
        startedAt: '2026-05-15',
        trialEndsAt: null,
        featureOverrides: {},
        suspendedReason: null
      },
      branding: {
        isWhiteLabelActive: false,
        logoText: 'MetroFit',
        subText: 'Standard Gym',
        logoUrl: '',
        primaryColor: '#3b82f6',
        secondaryColor: '#6366f1',
        receiptHeader: 'Metro Fitness Center',
        gstin: '27AABCM9988P1Z0',
        memberIdPrefix: 'MFC-',
        receiptPrefix: 'MFC-REC-',
        customDomain: ''
      },
      settings: {
        currency: 'INR',
        currencySymbol: '₹',
        timezone: 'Asia/Kolkata',
        expiringAlertDays: 7,
        allowMultipleDailyCheckIns: false,
        allowExpiredCheckInOverride: true
      }
    },
    'gym_apex': {
      gymId: 'gym_apex',
      gymName: 'Apex Strength Studio',
      legalEntity: 'Apex Fitness LLP',
      slug: 'apex',
      ownerUid: 'user_karan_03',
      phone: '+91 40 2900 7788',
      email: 'hello@apexstrength.in',
      address: {
        street: '7 Jubilee Hills, Road No. 36',
        city: 'Hyderabad',
        state: 'Telangana',
        pincode: '500033',
        country: 'India'
      },
      subscriptionTier: {
        tier: 'trial',
        pricePaid: 0,
        status: 'trial',
        expiresAt: '2026-12-07',
        billingCycle: 'monthly',
        startedAt: '2026-11-23',
        trialEndsAt: '2026-12-07',
        featureOverrides: {},
        suspendedReason: null
      },
      branding: {
        isWhiteLabelActive: false,
        logoText: 'APEX',
        subText: 'Strength Studio',
        logoUrl: '',
        primaryColor: '#f59e0b',
        secondaryColor: '#f97316',
        receiptHeader: 'Apex Strength Studio',
        gstin: '36AABCA1234X1Z3',
        memberIdPrefix: 'APX-',
        receiptPrefix: 'APX-REC-',
        customDomain: ''
      },
      settings: {
        currency: 'INR',
        currencySymbol: '₹',
        timezone: 'Asia/Kolkata',
        expiringAlertDays: 7,
        allowMultipleDailyCheckIns: false,
        allowExpiredCheckInOverride: false
      }
    }
  },
  plans: [
    {
      planId: 'plan_1m',
      gymId: 'gym_ironforge',
      name: 'Monthly Standard',
      durationValue: 1,
      durationUnit: 'months',
      price: 250000, // ₹2,500
      description: 'Full access to gym floor and cardio equipment',
      active: true
    },
    {
      planId: 'plan_3m',
      gymId: 'gym_ironforge',
      name: 'Quarterly Pro Athlete',
      durationValue: 3,
      durationUnit: 'months',
      price: 650000, // ₹6,500
      description: 'Includes locker access and 2 personal trainer sessions',
      active: true
    },
    {
      planId: 'plan_6m',
      gymId: 'gym_ironforge',
      name: 'Half-Yearly Elite',
      durationValue: 6,
      durationUnit: 'months',
      price: 1100000, // ₹11,000
      description: 'Includes sauna, steam room, and personal diet consultation',
      active: true
    },
    {
      planId: 'plan_12m',
      gymId: 'gym_ironforge',
      name: 'Annual VIP Athlete',
      durationValue: 12,
      durationUnit: 'months',
      price: 1800000, // ₹18,000
      sessionLimitMinutes: 0, // Unlimited VIP workout time
      description: 'All-inclusive VIP access + permanent locker + unlimited sauna',
      active: true
    }
  ],
  members: [
    {
      memberId: 'IFF-00214',
      gymId: 'gym_ironforge',
      fullName: 'Vikram Malhotra',
      phone: '+91 98765 43210',
      email: 'vikram.m@example.com',
      photoUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80',
      gender: 'male',
      dateOfBirth: '1992-05-14',
      joiningDate: '2025-12-28',
      status: 'active',
      currentSubscription: {
        subscriptionId: 'sub_001',
        planId: 'plan_12m',
        planName: 'Annual VIP Athlete',
        startDate: '2025-12-28',
        endDate: '2026-12-28',
        fee: 1800000,
        status: 'active',
        daysRemaining: 40
      },
      subscriptionHistory: [],
      totalOutstandingBalance: 0,
      emergencyContact: {
        name: 'Pooja Malhotra',
        phone: '+91 98765 43219',
        relation: 'Spouse'
      },
      lockerNumber: '#42',
      ptSessionsTotal: 12,
      ptSessionsRemaining: 8,
      notes: 'Prefers evening workouts.'
    },
    {
      memberId: 'IFF-00215',
      gymId: 'gym_ironforge',
      fullName: 'Sneha Patel',
      phone: '+91 98200 11223',
      email: 'sneha.p@example.com',
      photoUrl: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=150&q=80',
      gender: 'female',
      dateOfBirth: '1996-08-21',
      joiningDate: '2026-08-20',
      status: 'active',
      currentSubscription: {
        subscriptionId: 'sub_002',
        planId: 'plan_3m',
        planName: 'Quarterly Pro Athlete',
        startDate: '2026-08-20',
        endDate: '2026-11-20',
        fee: 650000,
        status: 'expiring_soon',
        daysRemaining: 2
      },
      subscriptionHistory: [],
      totalOutstandingBalance: 0,
      emergencyContact: {
        name: 'Ketan Patel',
        phone: '+91 98200 11229',
        relation: 'Brother'
      },
      notes: 'Morning shift yoga + strength'
    },
    {
      memberId: 'IFF-00216',
      gymId: 'gym_ironforge',
      fullName: 'Amit Kumar',
      phone: '+91 97110 55443',
      email: 'amit.k@example.com',
      photoUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80',
      gender: 'male',
      dateOfBirth: '1990-11-03',
      joiningDate: '2026-05-10',
      status: 'active',
      currentSubscription: {
        subscriptionId: 'sub_003',
        planId: 'plan_6m',
        planName: 'Half-Yearly Elite',
        startDate: '2026-05-10',
        endDate: '2026-11-22',
        fee: 1100000,
        status: 'expiring_soon',
        daysRemaining: 4
      },
      subscriptionHistory: [],
      totalOutstandingBalance: 150000, // ₹1,500 pending
      emergencyContact: {
        name: 'Sunita Kumar',
        phone: '+91 97110 55440',
        relation: 'Mother'
      },
      notes: 'Pending fee balance ₹1,500'
    },
    {
      memberId: 'IFF-00217',
      gymId: 'gym_ironforge',
      fullName: 'Rohan Verma',
      phone: '+91 99887 76655',
      email: 'rohan.v@example.com',
      photoUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=150&q=80',
      gender: 'male',
      dateOfBirth: '1994-02-17',
      joiningDate: '2026-02-14',
      status: 'active',
      currentSubscription: {
        subscriptionId: 'sub_004',
        planId: 'plan_3m',
        planName: 'Quarterly Pro Athlete',
        startDate: '2026-08-14',
        endDate: '2026-11-14',
        fee: 650000,
        status: 'expired',
        daysRemaining: 0
      },
      subscriptionHistory: [],
      totalOutstandingBalance: 150000,
      emergencyContact: {
        name: 'Rajesh Verma',
        phone: '+91 99887 76600',
        relation: 'Father'
      },
      notes: 'Expired 4 days ago. Needs renewal.'
    },
    {
      memberId: 'IFF-00218',
      gymId: 'gym_ironforge',
      fullName: 'Priya Nair',
      phone: '+91 98450 33441',
      email: 'priya.nair@example.com',
      photoUrl: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=150&q=80',
      gender: 'female',
      dateOfBirth: '1998-09-30',
      joiningDate: '2026-10-01',
      status: 'active',
      currentSubscription: {
        subscriptionId: 'sub_005',
        planId: 'plan_1m',
        planName: 'Monthly Standard',
        startDate: '2026-11-01',
        endDate: '2026-12-01',
        fee: 250000,
        status: 'active',
        daysRemaining: 13
      },
      subscriptionHistory: [],
      totalOutstandingBalance: 0,
      emergencyContact: {
        name: 'Anand Nair',
        phone: '+91 98450 33449',
        relation: 'Spouse'
      },
      notes: 'Evening cardio and strength'
    }
  ],
  attendance: [
    {
      attendanceId: 'att_01',
      gymId: 'gym_ironforge',
      memberId: 'IFF-00214',
      memberName: 'Vikram Malhotra',
      checkInTime: '07:15 AM',
      checkInTimestamp: new Date('2026-11-18T07:15:00+05:30').getTime(),
      dateString: '2026-11-18',
      recordedBy: 'Rahul Sharma',
      overrideUsed: false,
      method: 'RFID Tap / Check-in',
      status: 'checked_out',
      checkOutTime: '08:25 AM',
      checkOutTimestamp: new Date('2026-11-18T08:25:00+05:30').getTime(),
      durationMinutes: 70,
      plannedDurationMinutes: 0,
      extendedMinutes: 0,
      checkedOutBy: 'Vikram Malhotra',
      autoClosed: false
    },
    {
      attendanceId: 'att_02',
      gymId: 'gym_ironforge',
      memberId: 'IFF-00215',
      memberName: 'Sneha Patel',
      checkInTime: '08:30 AM',
      checkInTimestamp: new Date('2026-11-18T08:30:00+05:30').getTime(),
      dateString: '2026-11-18',
      recordedBy: 'Rahul Sharma',
      overrideUsed: false,
      method: 'Manual Staff Check',
      status: 'checked_out',
      checkOutTime: '09:25 AM',
      checkOutTimestamp: new Date('2026-11-18T09:25:00+05:30').getTime(),
      durationMinutes: 55,
      plannedDurationMinutes: 60,
      extendedMinutes: 0,
      checkedOutBy: 'Rahul Sharma',
      autoClosed: false
    },
    {
      attendanceId: 'att_03',
      gymId: 'gym_ironforge',
      memberId: 'IFF-00218',
      memberName: 'Priya Nair',
      checkInTime: '10:05 AM',
      checkInTimestamp: new Date('2026-11-18T10:05:00+05:30').getTime(),
      dateString: '2026-11-18',
      recordedBy: 'Rahul Sharma',
      overrideUsed: false,
      method: 'Mobile QR Kiosk',
      status: 'checked_out',
      checkOutTime: '11:00 AM',
      checkOutTimestamp: new Date('2026-11-18T11:00:00+05:30').getTime(),
      durationMinutes: 55,
      plannedDurationMinutes: 60,
      extendedMinutes: 0,
      checkedOutBy: 'Priya Nair',
      autoClosed: false
    }
  ],
  payments: [
    {
      paymentId: 'pay_01',
      gymId: 'gym_ironforge',
      receiptNo: 'IFF-REC-2026-00411',
      memberId: 'IFF-00214',
      memberName: 'Vikram Malhotra',
      amount: 1800000, // ₹18,000 in paise
      method: 'UPI',
      reference: 'UPI-98402148201',
      paidAt: '2025-12-28 11:30 AM',
      receivedBy: 'Rahul Sharma',
      notes: 'Annual Membership full payment'
    },
    {
      paymentId: 'pay_02',
      gymId: 'gym_ironforge',
      receiptNo: 'IFF-REC-2026-00412',
      memberId: 'IFF-00215',
      memberName: 'Sneha Patel',
      amount: 650000, // ₹6,500
      method: 'Cash',
      reference: 'CASH-REC',
      paidAt: '2026-08-20 09:15 AM',
      receivedBy: 'Rahul Sharma',
      notes: 'Quarterly Gold payment'
    },
    {
      paymentId: 'pay_03',
      gymId: 'gym_ironforge',
      receiptNo: 'IFF-REC-2026-00413',
      memberId: 'IFF-00218',
      memberName: 'Priya Nair',
      amount: 250000, // ₹2,500
      method: 'Card',
      reference: 'TXN-9021884',
      paidAt: '2026-11-01 05:40 PM',
      receivedBy: 'Rahul Sharma',
      notes: 'Monthly pass'
    }
  ],
  expenses: [
    {
      expenseId: 'exp_01',
      gymId: 'gym_ironforge',
      category: 'Rent',
      amount: 6500000, // ₹65,000
      expenseDate: '2026-11-01',
      note: 'November Facility Rent - Indiranagar',
      createdBy: 'Rahul Sharma'
    },
    {
      expenseId: 'exp_02',
      gymId: 'gym_ironforge',
      category: 'Utilities',
      amount: 1850000, // ₹18,500
      expenseDate: '2026-11-05',
      note: 'Electricity and Air Conditioning Bill',
      createdBy: 'Rahul Sharma'
    },
    {
      expenseId: 'exp_03',
      gymId: 'gym_ironforge',
      category: 'Maintenance',
      amount: 820000, // ₹8,200
      expenseDate: '2026-11-12',
      note: 'Treadmill belt replacement & dumbbell rack repair',
      createdBy: 'Rahul Sharma'
    }
  ],
  auditLogs: [
    {
      logId: 'log_01',
      gymId: 'gym_ironforge',
      actorName: 'Rahul Sharma',
      action: 'SYSTEM_BOOT',
      timestamp: '2026-11-18 06:00 AM',
      details: 'Terminal #01 initialized with active White-Label Pro tier'
    }
  ],
  announcements: [
    {
      annId: 'ann_01',
      gymId: 'gym_ironforge',
      title: '24/7 Weekend Access for VIP Pass Holders',
      message: 'All Annual VIP Athlete members now have extended weekend open-gym hours from 05:30 AM to 11:30 PM. Keep your QR gate pass ready at reception.',
      category: 'Schedule',
      priority: 'important',
      audience: 'all',
      pinned: true,
      active: true,
      expiresAt: '',
      createdBy: 'Rahul Sharma',
      createdAt: '2026-11-18 08:00 AM',
      createdAtMs: 1795000000000
    },
    {
      annId: 'ann_02',
      gymId: 'gym_ironforge',
      title: 'Winter Transformation Challenge Registrations Open',
      message: 'Enroll at the front desk or reply in Direct Messages to book your complimentary InBody assessment before Dec 5.',
      category: 'Offer',
      priority: 'info',
      audience: 'all',
      pinned: false,
      active: true,
      expiresAt: '',
      createdBy: 'Rahul Sharma',
      createdAt: '2026-11-20 06:30 PM',
      createdAtMs: 1795100000000
    }
  ],
  messages: [
    {
      msgId: 'msg_01',
      gymId: 'gym_ironforge',
      memberId: 'IFF-00214',
      memberName: 'Vikram Malhotra',
      senderUid: 'user_rahul_01',
      senderName: 'Rahul Sharma',
      senderRole: 'gym_owner',
      body: 'Hi Vikram! Hope your strength block is going well. Let us know anytime you need a locker or coach check-in.',
      createdAt: '2026-11-20 09:30 AM',
      createdAtMs: 1795050000000,
      readByStaff: true,
      readByMember: true
    },
    {
      msgId: 'msg_02',
      gymId: 'gym_ironforge',
      memberId: 'IFF-00214',
      memberName: 'Vikram Malhotra',
      senderUid: 'user_mem_IFF-00214',
      senderName: 'Vikram Malhotra',
      senderRole: 'member',
      body: 'Thanks coach! Will drop by at 6 PM today.',
      createdAt: '2026-11-20 10:15 AM',
      createdAtMs: 1795053000000,
      readByStaff: false,
      readByMember: true
    }
  ],
  leads: [
    {
      leadId: 'lead_01',
      gymId: 'gym_ironforge',
      fullName: 'Rohan Kulkarni',
      phone: '+91 98220 44110',
      email: 'rohan.k@example.com',
      goal: 'Strength & Muscle Gain',
      source: 'Walk-In',
      status: 'trial',
      followUpDate: '2026-11-28',
      trialDate: '2026-11-27',
      notes: 'Interested in Quarterly Pro Athlete plan after 1-day trial.',
      assignedTo: 'Rahul Sharma',
      createdBy: 'Rahul Sharma',
      createdAt: '2026-11-26 05:15 PM',
      createdAtMs: 1795600000000,
      convertedMemberId: null
    },
    {
      leadId: 'lead_02',
      gymId: 'gym_ironforge',
      fullName: 'Ananya Nair',
      phone: '+91 98111 77220',
      email: '',
      goal: 'Fat Loss & Conditioning',
      source: 'Instagram',
      status: 'new',
      followUpDate: '2026-11-28',
      trialDate: '',
      notes: 'Requested evening batch timings & PT availability.',
      assignedTo: 'Rahul Sharma',
      createdBy: 'Rahul Sharma',
      createdAt: '2026-11-27 10:30 AM',
      createdAtMs: 1795650000000,
      convertedMemberId: null
    }
  ],
  assessments: [
    {
      assessmentId: 'asm_01',
      gymId: 'gym_ironforge',
      memberId: 'IFF-00214',
      memberName: 'Vikram Malhotra',
      recordedDate: '2026-11-20',
      weightKg: 76.5,
      heightCm: 177,
      bmi: 24.4,
      bodyFatPct: 16.2,
      chestCm: 102,
      waistCm: 81,
      armCm: 38,
      notes: 'Baseline strength block assessment — target lean 78kg.',
      recordedBy: 'Rahul Sharma',
      createdAtMs: 1795100000000
    }
  ],
  promos: [
    {
      promoId: 'promo_welcome10',
      gymId: 'gym_ironforge',
      code: 'WELCOME10',
      title: '10% Off All Memberships (Max ₹1,500)',
      discountType: 'percent',
      discountValue: 10,
      maxDiscount: 150000,
      minOrderAmount: 200000,
      planId: '',
      validFrom: '2026-01-01',
      validUntil: '2027-12-31',
      maxUses: 100,
      usedCount: 4,
      showOnPortal: true,
      active: true,
      createdBy: 'Rahul Sharma',
      createdAtMs: 1795100000000
    },
    {
      promoId: 'promo_vip1000',
      gymId: 'gym_ironforge',
      code: 'ANNUAL1000',
      title: 'Flat ₹1,000 Off Annual VIP Athlete',
      discountType: 'flat',
      discountValue: 100000,
      maxDiscount: 0,
      minOrderAmount: 1000000,
      planId: 'plan_12m',
      validFrom: '',
      validUntil: '',
      maxUses: 0,
      usedCount: 1,
      showOnPortal: false,
      active: true,
      createdBy: 'Rahul Sharma',
      createdAtMs: 1795100000001
    }
  ],
  workoutLogs: [
    {
      logId: 'wlog_01',
      gymId: 'gym_ironforge',
      memberId: 'IFF-00214',
      memberName: 'Vikram Malhotra',
      exercise: 'Bench Press',
      weightKg: 85,
      sets: 4,
      reps: 8,
      dateString: '2026-11-26',
      notes: 'Clean pause reps on last set',
      recordedBy: 'Coach Arjun',
      createdAtMs: 1795550000000
    },
    {
      logId: 'wlog_02',
      gymId: 'gym_ironforge',
      memberId: 'IFF-00214',
      memberName: 'Vikram Malhotra',
      exercise: 'Squat',
      weightKg: 110,
      sets: 4,
      reps: 6,
      dateString: '2026-11-24',
      notes: 'Depth locked in with belt',
      recordedBy: 'Vikram Malhotra',
      createdAtMs: 1795380000000
    },
    {
      logId: 'wlog_03',
      gymId: 'gym_ironforge',
      memberId: 'IFF-00214',
      memberName: 'Vikram Malhotra',
      exercise: 'Deadlift',
      weightKg: 130,
      sets: 3,
      reps: 5,
      dateString: '2026-11-21',
      notes: 'New PR pull',
      recordedBy: 'Coach Arjun',
      createdAtMs: 1795120000000
    }
  ]
};

class StoreService {
  constructor() {
    this.listeners = new Set();
    this._unsubscribers = [];
    this._gymScopedUnsubs = [];
    this.staffDirectory = [];
    this.pendingInvites = [];
    this.platformAdmins = [];
    this.platformInvites = [];
    this.liveHydrated = false;
    this.data = isLiveFirebaseConfigured() ? this._createEmptyState() : this.load();
    this.recalculateAllMemberStatuses();

    if (!isLiveFirebaseConfigured() && typeof window !== 'undefined') {
      window.addEventListener('storage', (e) => {
        if (e.key !== STORAGE_KEY) return;
        const currentUser = this.data?.currentUser;
        const loaded = this.load();
        if (currentUser && currentUser.uid) {
          loaded.currentUser = currentUser;
        }
        this.data = loaded;
        this.recalculateAllMemberStatuses();
        this.notify();
      });
    }
  }

  _createEmptyState() {
    return {
      activeGymId: '',
      currentUser: { ...GUEST_USER },
      gyms: {},
      plans: [],
      members: [],
      attendance: [],
      payments: [],
      expenses: [],
      auditLogs: [],
      announcements: [],
      messages: [],
      leads: [],
      assessments: [],
      promos: [],
      workoutLogs: []
    };
  }

  load() {
    if (isLiveFirebaseConfigured()) {
      return this._createEmptyState();
    }
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (!Array.isArray(parsed.announcements)) {
          parsed.announcements = JSON.parse(JSON.stringify(defaultSeedData.announcements));
        }
        if (!Array.isArray(parsed.messages)) {
          parsed.messages = JSON.parse(JSON.stringify(defaultSeedData.messages));
        }
        if (!Array.isArray(parsed.leads)) {
          parsed.leads = JSON.parse(JSON.stringify(defaultSeedData.leads));
        }
        if (!Array.isArray(parsed.assessments)) {
          parsed.assessments = JSON.parse(JSON.stringify(defaultSeedData.assessments));
        }
        if (!Array.isArray(parsed.promos)) {
          parsed.promos = JSON.parse(JSON.stringify(defaultSeedData.promos));
        }
        if (!Array.isArray(parsed.workoutLogs)) {
          parsed.workoutLogs = JSON.parse(JSON.stringify(defaultSeedData.workoutLogs));
        }
        return parsed;
      }
    } catch (e) {
      console.warn('Could not load from localStorage, using seed data', e);
    }
    return JSON.parse(JSON.stringify(defaultSeedData));
  }

  save() {
    if (!isLiveFirebaseConfigured()) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
      } catch (e) {
        console.error('Failed to save to localStorage', e);
      }
    }
    this.notify();
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify() {
    for (const listener of this.listeners) {
      listener(this.data);
    }
  }

  setCurrentUser(user) {
    this.data.currentUser = user || { ...GUEST_USER };
    if (isLiveFirebaseConfigured() && user && user.role !== 'super_admin' && user.gymId && user.gymId !== 'platform') {
      this.data.activeGymId = user.gymId;
    }
    this.notify();
  }

  _makeId(prefix, gymId = '') {
    const cleanGym = String(gymId || '').replace(/[^a-z0-9]/gi, '').slice(-6);
    const rand = (typeof crypto !== 'undefined' && crypto.randomUUID)
      ? crypto.randomUUID().slice(0, 6)
      : Math.random().toString(36).slice(2, 8);
    return `${prefix}_${cleanGym ? `${cleanGym}_` : ''}${Date.now().toString(36)}_${rand}`;
  }

  _sanitizeForFirestore(value) {
    if (value === undefined) return null;
    if (value === null || typeof value !== 'object') return value;
    if (Array.isArray(value)) {
      return value.filter((item) => item !== undefined).map((item) => this._sanitizeForFirestore(item));
    }
    const clean = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        clean[k] = this._sanitizeForFirestore(v);
      }
    }
    return clean;
  }

  _formatFirestoreError(err, fallback = 'Database rejected the save request.') {
    const code = err?.code || '';
    if (code === 'permission-denied') {
      const detail = err?.diagSummary ? ` Reason: ${err.diagSummary}.` : '';
      const staleHint = err?.diagReport?.reasons?.length === 0
        ? ' Client validation passed — if local rules changed, run "firebase deploy --only firestore:rules" and refresh (or inspect DevTools Console [Firestore Diagnostic]).'
        : ' Check DevTools Console ([Firestore Diagnostic]) if needed.';
      return `Permission denied by Firestore security rules.${detail}${staleHint}`;
    }
    if (code === 'unavailable' || code === 'deadline-exceeded') {
      return 'Network/Firestore temporarily unavailable. Please retry.';
    }
    if (code === 'invalid-argument') {
      return 'Uploaded asset or field exceeded Firestore limits. Please use a smaller image or shorter text.';
    }
    return err?.message || fallback;
  }

  _normalizeGymAddress(addr = {}) {
    return {
      street: String(addr?.street || '').trim().slice(0, 200),
      city: String(addr?.city || '').trim().slice(0, 80),
      state: String(addr?.state || '').trim().slice(0, 80),
      pincode: String(addr?.pincode || '').trim().slice(0, 20),
      country: String(addr?.country || 'India').trim().slice(0, 80) || 'India'
    };
  }

  _normalizeGymBranding(b = {}, gym = {}) {
    const validHex = (val, def) => (/^#[0-9a-fA-F]{3,8}$/.test(String(val || '').trim()) ? String(val).trim() : def);
    const rawLogoUrl = String(b?.logoUrl ?? '').trim();
    const out = {
      isWhiteLabelActive: Boolean(b?.isWhiteLabelActive),
      logoText: String(b?.logoText ?? gym?.gymName ?? 'FP').trim().slice(0, 40),
      subText: String(b?.subText ?? 'Fitness Center').trim().slice(0, 60),
      logoUrl: isValidImageReference(rawLogoUrl) ? rawLogoUrl : '',
      primaryColor: validHex(b?.primaryColor, '#10b981'),
      secondaryColor: validHex(b?.secondaryColor, '#06b6d4'),
      receiptHeader: String(b?.receiptHeader ?? gym?.gymName ?? 'Gym Tax Invoice').trim().slice(0, 150),
      gstin: String(b?.gstin ?? '').trim().slice(0, 30),
      memberIdPrefix: String(b?.memberIdPrefix ?? 'FP-').trim().slice(0, 20) || 'FP-',
      receiptPrefix: String(b?.receiptPrefix ?? 'FP-REC-').trim().slice(0, 30) || 'FP-REC-',
      customDomain: String(b?.customDomain ?? '').trim().slice(0, 120)
    };
    if (b?.upiId !== undefined) {
      out.upiId = String(b.upiId || '').trim().slice(0, 100);
    }
    return out;
  }

  _normalizeGymSettings(s = {}) {
    const alertDays = parseInt(s?.expiringAlertDays, 10);
    const taxRate = Number(s?.taxRatePercent ?? 0);
    const maxDiscPct = parseInt(s?.staffMaxDiscountPercent, 10);
    const defSess = parseInt(s?.defaultSessionMinutes, 10);
    const leadMins = parseInt(s?.sessionAlertLeadMinutes, 10);
    const maxCap = parseInt(s?.gymMaxCapacity, 10);
    const autoOutHrs = parseInt(s?.autoCheckoutHours, 10);
    return {
      currency: String(s?.currency || 'INR').trim().slice(0, 10) || 'INR',
      currencySymbol: String(s?.currencySymbol || '₹').trim().slice(0, 5) || '₹',
      timezone: String(s?.timezone || 'Asia/Kolkata').trim().slice(0, 60) || 'Asia/Kolkata',
      expiringAlertDays: Number.isFinite(alertDays) ? Math.max(0, Math.min(90, alertDays)) : 7,
      allowMultipleDailyCheckIns: Boolean(s?.allowMultipleDailyCheckIns),
      allowExpiredCheckInOverride: Boolean(s?.allowExpiredCheckInOverride),
      upiId: String(s?.upiId ?? '').trim().slice(0, 100),
      operatingHours: String(s?.operatingHours ?? 'Morning: 06:00 AM – 11:30 AM • Evening: 04:30 PM – 10:30 PM').trim().slice(0, 120),
      taxRatePercent: Number.isFinite(taxRate) ? Math.max(0, Math.min(50, taxRate)) : 0,
      staffMaxDiscountPercent: Number.isFinite(maxDiscPct) ? Math.max(0, Math.min(100, maxDiscPct)) : 15,
      invoiceFooter: String(s?.invoiceFooter ?? 'Thank you for training with us!').trim().slice(0, 300),
      sessionTrackingMode: normalizeSessionTrackingMode(s?.sessionTrackingMode),
      defaultSessionMinutes: Number.isFinite(defSess) ? Math.max(15, Math.min(480, defSess)) : 60,
      sessionAlertLeadMinutes: Number.isFinite(leadMins) ? Math.max(1, Math.min(60, leadMins)) : 10,
      gymMaxCapacity: Number.isFinite(maxCap) ? Math.max(0, Math.min(5000, maxCap)) : 60,
      autoCheckoutHours: Number.isFinite(autoOutHrs) ? Math.max(1, Math.min(24, autoOutHrs)) : 4,
      allowMemberSelfCheckIn: Boolean(s?.allowMemberSelfCheckIn),
      classSchedule: String(s?.classSchedule ?? '').trim().slice(0, 1200)
    };
  }

  _normalizeGymSubscriptionTier(sub = {}) {
    const validTiers = ['trial', 'standard', 'professional', 'white_label_pro'];
    const validStatuses = ['active', 'trial', 'suspended', 'cancelled'];
    const validCycles = ['monthly', 'annual'];
    const tier = validTiers.includes(sub?.tier) ? sub.tier : 'trial';
    const status = validStatuses.includes(sub?.status) ? sub.status : (tier === 'trial' ? 'trial' : 'active');
    const rawPrice = Number(sub?.pricePaid ?? 0);
    const pricePaid = Number.isFinite(rawPrice) ? Math.max(0, Math.min(10000000, rawPrice)) : 0;
    const billingCycle = validCycles.includes(sub?.billingCycle) ? sub.billingCycle : 'monthly';
    const out = {
      tier,
      pricePaid,
      status,
      billingCycle,
      suspendedReason: sub?.suspendedReason == null ? null : String(sub.suspendedReason).slice(0, 300)
    };
    if (sub?.expiresAt !== undefined) {
      out.expiresAt = sub.expiresAt == null ? null : String(sub.expiresAt).trim().slice(0, 60);
    }
    if (sub?.startedAt !== undefined) {
      out.startedAt = sub.startedAt == null ? null : String(sub.startedAt).trim().slice(0, 60);
    }
    if (sub?.trialEndsAt !== undefined) {
      out.trialEndsAt = sub.trialEndsAt == null ? null : String(sub.trialEndsAt).trim().slice(0, 60);
    }
    if (sub?.featureOverrides !== undefined) {
      if (sub.featureOverrides && typeof sub.featureOverrides === 'object' && !Array.isArray(sub.featureOverrides)) {
        const cleanOverrides = {};
        Object.entries(sub.featureOverrides).slice(0, 50).forEach(([k, v]) => {
          cleanOverrides[String(k).slice(0, 64)] = Boolean(v);
        });
        out.featureOverrides = cleanOverrides;
      } else {
        out.featureOverrides = null;
      }
    }
    return out;
  }

  _buildCleanGymDocument(gym, prevSnapshot = null) {
    const src = gym || prevSnapshot || {};
    const rawEmail = String(src.email || '').trim().slice(0, 120);
    const emailOk = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(rawEmail);
    return {
      gymId: String(src.gymId || prevSnapshot?.gymId || '').trim().slice(0, 64),
      gymName: String(src.gymName || prevSnapshot?.gymName || 'FitPulse Gym').trim().slice(0, 120) || 'FitPulse Gym',
      legalEntity: String(src.legalEntity || '').trim().slice(0, 150),
      slug: String(src.slug || src.gymId || 'workspace').trim().toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 80) || 'workspace',
      ownerUid: String(src.ownerUid || prevSnapshot?.ownerUid || '').trim().slice(0, 128),
      phone: String(src.phone || '').trim().slice(0, 25),
      email: emailOk ? rawEmail : '',
      address: this._normalizeGymAddress(src.address || {}),
      subscriptionTier: this._normalizeGymSubscriptionTier(src.subscriptionTier || prevSnapshot?.subscriptionTier || {}),
      branding: this._normalizeGymBranding(src.branding || {}, src),
      settings: this._normalizeGymSettings(src.settings || {})
    };
  }

  _normalizeSubscriptionMap(sub, gymId = '') {
    if (!sub || typeof sub !== 'object') return null;
    const todayStr = new Date().toISOString().split('T')[0];
    const startDate = this.parseDateYMD(sub.startDate) || todayStr;
    const endDate = this.parseDateYMD(sub.endDate) || startDate;
    const validStatus = ['active', 'expiring_soon', 'expired', 'frozen', 'scheduled', 'cancelled'].includes(sub.status)
      ? sub.status
      : 'active';
    const fee = Math.max(0, Math.min(100000000, Math.round(Number(sub.fee || 0))));
    const discount = Math.max(0, Math.min(100000000, Math.round(Number(sub.discount || 0))));
    const daysRemaining = Math.max(0, Math.min(36500, Math.round(Number(sub.daysRemaining || 0))));
    const promoCode = sub.promoCode ? this._normalizePromoCodeStr(sub.promoCode) : '';
    const out = {
      subscriptionId: String(sub.subscriptionId || this._makeId('sub', gymId)).slice(0, 64),
      planId: sub.planId ? String(sub.planId).slice(0, 64) : null,
      planName: String(sub.planName || 'Membership Plan').trim().slice(0, 100) || 'Membership Plan',
      startDate,
      endDate,
      fee,
      discount,
      status: validStatus,
      daysRemaining
    };
    if (promoCode) out.promoCode = promoCode;
    if (sub.frozenAt !== undefined && sub.frozenAt !== null) out.frozenAt = String(sub.frozenAt).slice(0, 30);
    if (sub.frozenUntil !== undefined && sub.frozenUntil !== null) out.frozenUntil = String(sub.frozenUntil).slice(0, 30);
    if (sub.freezeDays !== undefined && sub.freezeDays !== null) {
      out.freezeDays = Math.max(0, Math.min(365, Math.round(Number(sub.freezeDays || 0))));
    }
    if (sub.freezeReason !== undefined && sub.freezeReason !== null) {
      out.freezeReason = String(sub.freezeReason).slice(0, 200);
    }
    if (sub.cancelledAt !== undefined && sub.cancelledAt !== null) {
      out.cancelledAt = String(sub.cancelledAt).slice(0, 60);
    }
    if (sub.cancelledBy !== undefined && sub.cancelledBy !== null) {
      out.cancelledBy = String(sub.cancelledBy).slice(0, 100);
    }
    if (sub.cancelReason !== undefined && sub.cancelReason !== null) {
      out.cancelReason = String(sub.cancelReason).slice(0, 300);
    }
    return out;
  }

  _normalizePromoCodeStr(raw = '') {
    return String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
  }

  _normalizeMemberForWrite(member, fallbackGymId = '') {
    const gymId = String(member?.gymId || fallbackGymId || this.data.activeGymId || '').trim().slice(0, 64);
    const todayStr = new Date().toISOString().split('T')[0];
    const rawPhone = String(member?.phone || '').trim().slice(0, 25);
    let phoneE164 = String(member?.phoneE164 ?? normalizePhoneE164(rawPhone)).trim();
    if (phoneE164 && (phoneE164.length < 8 || phoneE164.length > 20)) phoneE164 = '';
    const emailRaw = String(member?.email || '').trim().slice(0, 120);
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    const validEmail = emailRaw && emailRegex.test(emailRaw) ? emailRaw : '';
    const emailNormalized = validEmail ? validEmail.toLowerCase() : '';
    const dob = member?.dateOfBirth ? (this.parseDateYMD(member.dateOfBirth) || '') : '';
    const rawJoin = String(member?.joiningDate || '').trim();
    const joiningDate = /^\d{4}-\d{2}-\d{2}$/.test(rawJoin)
      ? rawJoin
      : (this.parseDateYMD(rawJoin) || todayStr);
    const gender = ['male', 'female', 'other'].includes(member?.gender) ? member.gender : 'male';
    const status = ['active', 'inactive'].includes(member?.status) ? member.status : 'active';
    const bloodGroup = BLOOD_GROUPS.includes(member?.bloodGroup) ? member.bloodGroup : '';
    const kycRes = normalizeAndMaskGovtId(member?.idProofType || '', member?.idProofNumber ?? member?.idProofMasked ?? '');
    const address = normalizeMemberAddress(member?.address);
    const ec = member?.emergencyContact && typeof member.emergencyContact === 'object'
      ? {
          name: String(member.emergencyContact.name || '').trim().slice(0, 100),
          phone: String(member.emergencyContact.phone || '').trim().slice(0, 25),
          relation: String(member.emergencyContact.relation || 'Contact').trim().slice(0, 50) || 'Contact'
        }
      : { name: '', phone: '', relation: 'Contact' };
    const history = Array.isArray(member?.subscriptionHistory)
      ? member.subscriptionHistory.slice(0, 50).map((h) => this._normalizeSubscriptionMap(h, gymId)).filter(Boolean)
      : [];
    const upcoming = Array.isArray(member?.upcomingSubscriptions)
      ? member.upcomingSubscriptions.slice(0, 5).map((u) => this._normalizeSubscriptionMap(u, gymId)).filter(Boolean)
      : [];
    const rawPhotoUrl = String(member?.photoUrl || '').trim();
    const passSecret = String(member?.passSecret || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);

    return {
      memberId: String(member.memberId).trim().slice(0, 64),
      gymId,
      fullName: String(member.fullName || 'Member').trim().slice(0, 100) || 'Member',
      phone: rawPhone || '0000000000',
      phoneE164,
      email: validEmail,
      emailNormalized,
      photoUrl: isValidImageReference(rawPhotoUrl) ? rawPhotoUrl : '',
      gender,
      dateOfBirth: dob,
      bloodGroup,
      idProofType: kycRes.valid ? kycRes.idProofType : '',
      idProofMasked: kycRes.valid ? kycRes.idProofMasked : '',
      address,
      joiningDate,
      status,
      currentSubscription: this._normalizeSubscriptionMap(member?.currentSubscription, gymId),
      upcomingSubscriptions: upcoming,
      subscriptionHistory: history,
      totalOutstandingBalance: Math.max(0, Math.min(100000000, Math.round(Number(member?.totalOutstandingBalance || 0)))),
      emergencyContact: ec,
      lockerNumber: String(member?.lockerNumber || '').trim().slice(0, 20),
      ptSessionsTotal: Math.max(0, Math.min(1000, Math.round(Number(member?.ptSessionsTotal || 0)))),
      ptSessionsRemaining: Math.max(0, Math.min(1000, Math.round(Number(member?.ptSessionsRemaining || 0)))),
      notes: String(member?.notes || '').slice(0, 500),
      trainerName: String(member?.trainerName || '').slice(0, 100),
      goal: String(member?.goal || '').slice(0, 150),
      workoutPlan: String(member?.workoutPlan || '').slice(0, 2000),
      dietPlan: String(member?.dietPlan || '').slice(0, 2000),
      ...(passSecret ? { passSecret } : {})
    };
  }

  _summarizeForDiag(val, depth = 0) {
    if (val === null || val === undefined) return val;
    if (typeof val === 'string') {
      return val.length > 140 ? `${val.slice(0, 60)}... [len=${val.length}]` : val;
    }
    if (typeof val !== 'object') return val;
    if (typeof val.toDate === 'function') {
      try { return `Timestamp(${val.toDate().toISOString()})`; } catch (_) { return 'Timestamp(...)'; }
    }
    if (depth >= 3) return Array.isArray(val) ? `[Array(${val.length})]` : '[Object]';
    if (Array.isArray(val)) {
      return val.slice(0, 3).map((item) => this._summarizeForDiag(item, depth + 1));
    }
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = this._summarizeForDiag(v, depth + 1);
    }
    return out;
  }

  async _logPermissionDiag(op, collectionName, docId, payload, err) {
    if (err?.code !== 'permission-denied') return;
    const reasons = [];
    const cu = this.data.currentUser || {};
    const fbUser = firebaseAuth?.currentUser || null;
    const activeGym = this.getActiveGym();
    const targetGymId = payload?.gymId || (collectionName === 'gyms' ? docId : '') || activeGym?.gymId || '';

    const safeRead = async (col, id) => {
      if (!db || !id) return { status: 'skipped' };
      try {
        const snap = await getDoc(doc(db, col, id));
        return snap.exists() ? { status: 'exists', data: snap.data() } : { status: 'missing' };
      } catch (readErr) {
        return { status: `read-error:${readErr?.code || readErr?.message || 'unknown'}` };
      }
    };

    const [userRes, gymRes, targetRes] = await Promise.all([
      fbUser?.uid ? safeRead('users', fbUser.uid) : Promise.resolve({ status: 'no-auth-uid' }),
      targetGymId ? safeRead('gyms', targetGymId) : Promise.resolve({ status: 'no-gym-id' }),
      docId ? safeRead(collectionName, docId) : Promise.resolve({ status: 'no-doc-id' })
    ]);

    if (!fbUser) {
      reasons.push('No signed-in Firebase Auth user (firebaseAuth.currentUser is null)');
    }

    const userDoc = userRes.data || null;
    if (userRes.status !== 'exists') {
      reasons.push(`users/${fbUser?.uid || '?'} ${userRes.status}`);
    } else {
      if (userDoc.status && userDoc.status !== 'active') {
        reasons.push(`users/${fbUser.uid}.status="${userDoc.status}" (expected "active")`);
      }
      if (!['super_admin', 'gym_owner', 'receptionist', 'trainer', 'member'].includes(userDoc.role)) {
        reasons.push(`users/${fbUser.uid}.role="${userDoc.role}" invalid`);
      } else if (userDoc.role !== 'super_admin') {
        if (!userDoc.gymId || userDoc.gymId === 'platform') {
          reasons.push(`users/${fbUser.uid}.gymId="${userDoc.gymId}" missing/platform`);
        } else if (targetGymId && userDoc.gymId !== targetGymId) {
          reasons.push(`users/${fbUser.uid}.gymId="${userDoc.gymId}" != target gymId="${targetGymId}"`);
        }
        if (collectionName === 'gyms' && userDoc.role !== 'gym_owner') {
          reasons.push(`gyms update requires gym_owner or super_admin, got role="${userDoc.role}"`);
        }
      }
    }

    const liveGym = gymRes.data || null;
    if (gymRes.status !== 'exists') {
      reasons.push(`gyms/${targetGymId || '?'} ${gymRes.status}`);
    } else if (liveGym?.subscriptionTier?.status === 'suspended' && userDoc?.role !== 'super_admin') {
      reasons.push(`gyms/${targetGymId}.subscriptionTier.status="suspended"`);
    }

    const existingDoc = targetRes.data || null;
    const cleanPayload = this._sanitizeForFirestore(payload || {});
    const effective = (op === 'updateDoc' && existingDoc)
      ? { ...existingDoc, ...cleanPayload }
      : cleanPayload;

    const checkImageRef = (val, label) => {
      if (val === undefined || val === null || val === '') return;
      if (typeof val !== 'string') { reasons.push(`${label} not string`); return; }
      const isHttps = /^https:\/\/[^<>\"'\s]+$/.test(val);
      if (isHttps) {
        if (val.length < 8 || val.length > 1500) reasons.push(`${label} URL length ${val.length} out of [8..1500]`);
        return;
      }
      const isValidBase64 = val.length <= 120000 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(val);
      if (!isValidBase64) {
        reasons.push(`${label} invalid image ref or oversize payload (len=${val.length})`);
      }
    };

    const isDateOnly = (s) => typeof s === 'string' && s.length === 10 && /^\d{4}-\d{2}-\d{2}$/.test(s);
    const isValidEmail = (s) => typeof s === 'string' && s.length >= 5 && s.length <= 120 && /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(s);
    const isPlainMap = (v) => Boolean(v && typeof v === 'object' && !Array.isArray(v));
    const isTimestampLike = (v) => Boolean(v && typeof v === 'object' && typeof v.toDate === 'function');
    const stableJson = (v) => {
      if (v === null || typeof v !== 'object' || Array.isArray(v)) return JSON.stringify(v);
      return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stableJson(v[k])}`).join(',')}}`;
    };
    const checkOptStr = (obj, field, maxLen, minLen = 0, label = field) => {
      if (!(field in obj) || (minLen === 0 && obj[field] === null)) return;
      if (typeof obj[field] !== 'string' || obj[field].length < minLen || obj[field].length > maxLen) {
        reasons.push(`${label} invalid (type=${typeof obj[field]}, len=${typeof obj[field] === 'string' ? obj[field].length : 'na'}, range=${minLen}..${maxLen})`);
      }
    };
    const checkOptInt = (obj, field, maxVal, label = field, allowNull = true) => {
      const val = field in obj ? obj[field] : (allowNull ? 0 : undefined);
      if (allowNull && val === null) return;
      if (!Number.isInteger(val) || val < 0 || val > maxVal) {
        reasons.push(`${label}=${val} invalid int (expected 0..${maxVal}${allowNull ? ' or null' : ''})`);
      }
    };
    const checkOptNum = (obj, field, minVal, maxVal, label = field, allowNull = true) => {
      if (allowNull && (!(field in obj) || obj[field] === null)) return;
      const val = obj[field];
      if (typeof val !== 'number' || !Number.isFinite(val) || val < minVal || val > maxVal) {
        reasons.push(`${label}=${val} invalid number (expected ${minVal}..${maxVal})`);
      }
    };
    const checkOptBool = (obj, field, label = field, allowNull = true) => {
      const val = field in obj ? obj[field] : (allowNull ? false : undefined);
      if (typeof val === 'boolean' || (allowNull && val === null)) return;
      reasons.push(`${label}=${val} invalid bool`);
    };

    if (collectionName === 'members') {
      const req = ['memberId', 'gymId', 'fullName', 'phone', 'joiningDate', 'status', 'totalOutstandingBalance'];
      const allowed = ['memberId', 'gymId', 'fullName', 'phone', 'phoneE164', 'email', 'emailNormalized', 'photoUrl', 'gender', 'dateOfBirth', 'bloodGroup', 'idProofType', 'idProofMasked', 'address', 'joiningDate', 'status', 'currentSubscription', 'upcomingSubscriptions', 'subscriptionHistory', 'totalOutstandingBalance', 'emergencyContact', 'lockerNumber', 'ptSessionsTotal', 'ptSessionsRemaining', 'notes', 'trainerName', 'goal', 'workoutPlan', 'dietPlan', 'passSecret'];
      const missing = req.filter((k) => !(k in effective));
      const extra = Object.keys(effective).filter((k) => !allowed.includes(k));
      if (missing.length) reasons.push(`members missing keys: ${missing.join(',')}`);
      if (extra.length) reasons.push(`members disallowed keys: ${extra.join(',')}`);
      if (typeof effective.memberId !== 'string' || effective.memberId.length < 1 || effective.memberId.length > 64) {
        reasons.push(`memberId="${effective.memberId}" invalid`);
      }
      if (typeof effective.gymId !== 'string' || effective.gymId.length < 1 || effective.gymId.length > 64 || effective.gymId === 'platform') {
        reasons.push(`gymId="${effective.gymId}" invalid`);
      }
      if (docId !== `${effective.gymId}_${effective.memberId}`) {
        reasons.push(`memberDocId "${docId}" != "${effective.gymId}_${effective.memberId}"`);
      }
      if (typeof effective.fullName !== 'string' || effective.fullName.length < 1 || effective.fullName.length > 100) {
        reasons.push(`fullName invalid (len=${String(effective.fullName || '').length})`);
      }
      if (typeof effective.phone !== 'string' || effective.phone.length < 1 || effective.phone.length > 25) {
        reasons.push(`phone="${effective.phone}" invalid`);
      }
      if (effective.phoneE164 !== undefined && effective.phoneE164 !== null) {
        if (typeof effective.phoneE164 !== 'string' || (effective.phoneE164 !== '' && (effective.phoneE164.length < 8 || effective.phoneE164.length > 25))) {
          reasons.push(`phoneE164="${effective.phoneE164}" (len=${String(effective.phoneE164).length}) invalid`);
        }
      }
      if (effective.email !== undefined && effective.email !== null && effective.email !== '' && !isValidEmail(effective.email)) {
        reasons.push(`email="${effective.email}" invalid`);
      }
      if (effective.emailNormalized !== undefined && effective.emailNormalized !== null && effective.emailNormalized !== '') {
        if (typeof effective.emailNormalized !== 'string' || effective.emailNormalized !== effective.emailNormalized.toLowerCase() || !isValidEmail(effective.emailNormalized)) {
          reasons.push(`emailNormalized="${effective.emailNormalized}" invalid`);
        }
      }
      checkImageRef(effective.photoUrl, 'member.photoUrl');
      if (effective.gender !== undefined && effective.gender !== null && effective.gender !== '' && !['male', 'female', 'other'].includes(effective.gender)) {
        reasons.push(`gender="${effective.gender}" invalid`);
      }
      if (effective.dateOfBirth !== undefined && effective.dateOfBirth !== null && effective.dateOfBirth !== '' && !isDateOnly(effective.dateOfBirth)) {
        reasons.push(`dateOfBirth="${effective.dateOfBirth}" invalid`);
      }
      if (!isDateOnly(effective.joiningDate)) reasons.push(`joiningDate="${effective.joiningDate}" invalid`);
      if (!['active', 'inactive'].includes(effective.status)) reasons.push(`status="${effective.status}" invalid`);
      if (existingDoc) {
        if (effective.memberId !== existingDoc.memberId) reasons.push(`immutable memberId changed`);
        if (effective.gymId !== existingDoc.gymId) reasons.push(`immutable gymId changed`);
        if (isDateOnly(existingDoc.joiningDate) && effective.joiningDate !== existingDoc.joiningDate) {
          reasons.push(`joiningDate changed "${existingDoc.joiningDate}" -> "${effective.joiningDate}"`);
        }
        if (userDoc?.role === 'member') {
          const diffKeys = Object.keys(cleanPayload).filter((k) => JSON.stringify(cleanPayload[k]) !== JSON.stringify(existingDoc[k]));
          if (diffKeys.some((k) => k !== 'photoUrl')) reasons.push(`member self-update touched ${diffKeys.join(',')}`);
        }
      }
      if (!Number.isInteger(effective.totalOutstandingBalance) || effective.totalOutstandingBalance < 0 || effective.totalOutstandingBalance > 100000000) {
        reasons.push(`totalOutstandingBalance=${effective.totalOutstandingBalance} invalid int`);
      }
      if (effective.emergencyContact !== undefined && effective.emergencyContact !== null) {
        if (!isPlainMap(effective.emergencyContact)) {
          reasons.push('emergencyContact not map');
        } else {
          const ecAllowed = ['name', 'phone', 'relation'];
          const ecExtra = Object.keys(effective.emergencyContact).filter((k) => !ecAllowed.includes(k));
          if (ecExtra.length) reasons.push(`emergencyContact extra keys: ${ecExtra.join(',')}`);
          checkOptStr(effective.emergencyContact, 'name', 100, 0, 'emergencyContact.name');
          checkOptStr(effective.emergencyContact, 'phone', 25, 0, 'emergencyContact.phone');
          checkOptStr(effective.emergencyContact, 'relation', 50, 0, 'emergencyContact.relation');
        }
      }
      checkOptStr(effective, 'notes', 500, 0, 'member.notes');
      checkOptStr(effective, 'trainerName', 100, 0, 'member.trainerName');
      checkOptStr(effective, 'goal', 150, 0, 'member.goal');
      checkOptStr(effective, 'workoutPlan', 2000, 0, 'member.workoutPlan');
      checkOptStr(effective, 'dietPlan', 2000, 0, 'member.dietPlan');

      const checkSub = (sub, label) => {
        if (sub === undefined || sub === null) return;
        if (!isPlainMap(sub)) { reasons.push(`${label} not map`); return; }
        const sReq = ['subscriptionId', 'planName', 'startDate', 'endDate', 'fee', 'status', 'daysRemaining'];
        const sAllowed = ['subscriptionId', 'planId', 'planName', 'startDate', 'endDate', 'fee', 'discount', 'promoCode', 'status', 'daysRemaining', 'frozenAt', 'frozenUntil', 'freezeDays', 'freezeReason', 'cancelledAt', 'cancelledBy', 'cancelReason'];
        const sMiss = sReq.filter((k) => !(k in sub));
        const sExtra = Object.keys(sub).filter((k) => !sAllowed.includes(k));
        if (sMiss.length) reasons.push(`${label} missing: ${sMiss.join(',')}`);
        if (sExtra.length) reasons.push(`${label} extra: ${sExtra.join(',')}`);
        if (typeof sub.subscriptionId !== 'string' || sub.subscriptionId.length < 1 || sub.subscriptionId.length > 64) {
          reasons.push(`${label}.subscriptionId="${sub.subscriptionId}" invalid`);
        }
        checkOptStr(sub, 'planId', 64, 0, `${label}.planId`);
        if (typeof sub.planName !== 'string' || sub.planName.length < 1 || sub.planName.length > 100) {
          reasons.push(`${label}.planName="${sub.planName}" invalid`);
        }
        if (!isDateOnly(sub.startDate)) reasons.push(`${label}.startDate="${sub.startDate}"`);
        if (!isDateOnly(sub.endDate)) reasons.push(`${label}.endDate="${sub.endDate}"`);
        if (!Number.isInteger(sub.fee) || sub.fee < 0 || sub.fee > 100000000) reasons.push(`${label}.fee=${sub.fee} invalid int`);
        if (sub.discount !== undefined && sub.discount !== null && (!Number.isInteger(sub.discount) || sub.discount < 0 || sub.discount > 100000000)) {
          reasons.push(`${label}.discount=${sub.discount} invalid int`);
        }
        if (!Number.isInteger(sub.daysRemaining) || sub.daysRemaining < 0 || sub.daysRemaining > 36500) {
          reasons.push(`${label}.daysRemaining=${sub.daysRemaining} invalid int`);
        }
        if (!['active', 'expiring_soon', 'expired', 'frozen', 'scheduled', 'cancelled'].includes(sub.status)) reasons.push(`${label}.status="${sub.status}"`);
        checkOptStr(sub, 'frozenAt', 30, 0, `${label}.frozenAt`);
        checkOptStr(sub, 'frozenUntil', 30, 0, `${label}.frozenUntil`);
        if (sub.freezeDays !== undefined && sub.freezeDays !== null && (!Number.isInteger(sub.freezeDays) || sub.freezeDays < 0 || sub.freezeDays > 365)) {
          reasons.push(`${label}.freezeDays=${sub.freezeDays} invalid`);
        }
        checkOptStr(sub, 'freezeReason', 200, 0, `${label}.freezeReason`);
        checkOptStr(sub, 'cancelledAt', 60, 0, `${label}.cancelledAt`);
        checkOptStr(sub, 'cancelledBy', 100, 0, `${label}.cancelledBy`);
        checkOptStr(sub, 'cancelReason', 300, 0, `${label}.cancelReason`);
      };
      if (effective.currentSubscription !== undefined && effective.currentSubscription !== null) {
        checkSub(effective.currentSubscription, 'currentSubscription');
      }
      if (effective.upcomingSubscriptions !== undefined && effective.upcomingSubscriptions !== null) {
        if (!Array.isArray(effective.upcomingSubscriptions) || effective.upcomingSubscriptions.length > 5) {
          reasons.push(`upcomingSubscriptions invalid (len=${Array.isArray(effective.upcomingSubscriptions) ? effective.upcomingSubscriptions.length : typeof effective.upcomingSubscriptions})`);
        } else if (effective.upcomingSubscriptions[0] !== undefined) {
          checkSub(effective.upcomingSubscriptions[0], 'upcomingSubscriptions[0]');
        }
      }
      if (effective.subscriptionHistory !== undefined && effective.subscriptionHistory !== null) {
        if (!Array.isArray(effective.subscriptionHistory) || effective.subscriptionHistory.length > 50) {
          reasons.push(`subscriptionHistory invalid (len=${Array.isArray(effective.subscriptionHistory) ? effective.subscriptionHistory.length : typeof effective.subscriptionHistory})`);
        } else if (effective.subscriptionHistory[0] !== undefined) {
          checkSub(effective.subscriptionHistory[0], 'subscriptionHistory[0]');
        }
      }
    } else if (collectionName === 'gyms') {
      const gReq = ['gymId', 'gymName', 'ownerUid', 'subscriptionTier'];
      const gAllowed = ['gymId', 'gymName', 'legalEntity', 'slug', 'ownerUid', 'phone', 'email', 'address', 'subscriptionTier', 'branding', 'settings'];
      const missing = gReq.filter((k) => !(k in effective));
      const extra = Object.keys(effective).filter((k) => !gAllowed.includes(k));
      if (missing.length) reasons.push(`gyms missing keys: ${missing.join(',')}`);
      if (extra.length) reasons.push(`gyms disallowed keys: ${extra.join(',')}`);
      if (effective.gymId !== docId || docId.length > 64 || docId === 'platform') {
        reasons.push(`gyms.gymId="${effective.gymId}" mismatch with docId="${docId}"`);
      }
      if (typeof effective.gymName !== 'string' || effective.gymName.length < 1 || effective.gymName.length > 120) {
        reasons.push(`gyms.gymName invalid (len=${String(effective.gymName || '').length})`);
      }
      if (typeof effective.ownerUid !== 'string' || effective.ownerUid.length < 1 || effective.ownerUid.length > 128) {
        reasons.push(`gyms.ownerUid invalid`);
      }
      if (existingDoc && userDoc?.role !== 'super_admin') {
        if (effective.gymId !== existingDoc.gymId) reasons.push('gyms.gymId changed');
        if (effective.ownerUid !== existingDoc.ownerUid) reasons.push(`gyms.ownerUid changed "${existingDoc.ownerUid}" -> "${effective.ownerUid}"`);
        if (stableJson(effective.subscriptionTier) !== stableJson(existingDoc.subscriptionTier)) {
          reasons.push('gyms.subscriptionTier differs from Firestore resource.data');
        }
      }
      const le = effective.legalEntity ?? '';
      const sl = effective.slug ?? '';
      const ph = effective.phone ?? '';
      if (!existingDoc || le !== (existingDoc.legalEntity ?? '') || sl !== (existingDoc.slug ?? '') || ph !== (existingDoc.phone ?? '')) {
        if (typeof le !== 'string' || typeof sl !== 'string' || typeof ph !== 'string' || (le.length + sl.length + ph.length) > 255) {
          reasons.push(`gyms legalEntity+slug+phone invalid (sum=${typeof le === 'string' && typeof sl === 'string' && typeof ph === 'string' ? le.length + sl.length + ph.length : 'non-str'})`);
        }
      }
      if (!existingDoc || (effective.email ?? '') !== (existingDoc.email ?? '')) {
        const em = effective.email ?? '';
        if (em !== null && em !== '' && !isValidEmail(em)) reasons.push(`gyms.email="${effective.email}" invalid`);
      }
      if (effective.address !== undefined && effective.address !== null && (!existingDoc || stableJson(effective.address) !== stableJson(existingDoc.address ?? null))) {
        const addr = effective.address;
        if (!isPlainMap(addr)) {
          reasons.push('gyms.address not map');
        } else {
          const aKeys = ['street', 'city', 'state', 'pincode', 'country'];
          const aExtra = Object.keys(addr).filter((k) => !aKeys.includes(k));
          if (aExtra.length) reasons.push(`gyms.address extra keys: ${aExtra.join(',')}`);
          if (aKeys.every((k) => k in addr)) {
            if (aKeys.some((k) => typeof addr[k] !== 'string')) {
              reasons.push('gyms.address contains non-string fields');
            } else {
              const sum = aKeys.reduce((acc, k) => acc + addr[k].length, 0);
              if (sum > 460) reasons.push(`gyms.address combined length ${sum} > 460`);
            }
          } else {
            checkOptStr(addr, 'street', 200, 0, 'address.street');
            checkOptStr(addr, 'city', 80, 0, 'address.city');
            checkOptStr(addr, 'state', 80, 0, 'address.state');
            checkOptStr(addr, 'pincode', 20, 0, 'address.pincode');
            checkOptStr(addr, 'country', 80, 0, 'address.country');
          }
        }
      }
      if (effective.subscriptionTier && (!existingDoc || stableJson(effective.subscriptionTier) !== stableJson(existingDoc.subscriptionTier ?? null))) {
        const sub = effective.subscriptionTier;
        if (!isPlainMap(sub)) {
          reasons.push('gyms.subscriptionTier not map');
        } else {
          const stReq = ['tier', 'status'];
          const stAllowed = ['tier', 'pricePaid', 'status', 'expiresAt', 'billingCycle', 'startedAt', 'trialEndsAt', 'featureOverrides', 'suspendedReason'];
          const stMiss = stReq.filter((k) => !(k in sub));
          const stExtra = Object.keys(sub).filter((k) => !stAllowed.includes(k));
          if (stMiss.length) reasons.push(`gyms.subscriptionTier missing: ${stMiss.join(',')}`);
          if (stExtra.length) reasons.push(`gyms.subscriptionTier extra keys: ${stExtra.join(',')}`);
          if (!['trial', 'standard', 'professional', 'white_label_pro'].includes(sub.tier)) {
            reasons.push(`gyms.subscriptionTier.tier="${sub.tier}" invalid`);
          }
          if (!['active', 'trial', 'suspended', 'cancelled'].includes(sub.status)) {
            reasons.push(`gyms.subscriptionTier.status="${sub.status}" invalid`);
          }
          checkOptNum(sub, 'pricePaid', 0, 10000000, 'subscriptionTier.pricePaid');
          if ('billingCycle' in sub && !['monthly', 'annual', null].includes(sub.billingCycle)) {
            reasons.push(`gyms.subscriptionTier.billingCycle="${sub.billingCycle}" invalid`);
          }
          for (const df of ['expiresAt', 'startedAt', 'trialEndsAt']) {
            if (df in sub && sub[df] !== null && !isTimestampLike(sub[df]) && (typeof sub[df] !== 'string' || sub[df].length > 60)) {
              reasons.push(`gyms.subscriptionTier.${df} invalid`);
            }
          }
          checkOptStr(sub, 'suspendedReason', 300, 0, 'subscriptionTier.suspendedReason');
          if ('featureOverrides' in sub && sub.featureOverrides !== null && (!isPlainMap(sub.featureOverrides) || Object.keys(sub.featureOverrides).length > 50)) {
            reasons.push('gyms.subscriptionTier.featureOverrides invalid');
          }
        }
      }
      if (effective.branding !== undefined && effective.branding !== null && (!existingDoc || stableJson(effective.branding) !== stableJson(existingDoc.branding ?? null))) {
        const br = effective.branding;
        if (!isPlainMap(br)) {
          reasons.push('gyms.branding not map');
        } else {
          const bCore = ['isWhiteLabelActive', 'logoText', 'subText', 'logoUrl', 'primaryColor', 'secondaryColor', 'receiptHeader', 'gstin', 'memberIdPrefix', 'receiptPrefix', 'customDomain'];
          const bAllowed = [...bCore, 'upiId'];
          const bExtra = Object.keys(br).filter((k) => !bAllowed.includes(k));
          if (bExtra.length) reasons.push(`gyms.branding extra keys: ${bExtra.join(',')}`);
          const isFullBr = bCore.every((k) => k in br);
          checkOptBool(br, 'isWhiteLabelActive', 'branding.isWhiteLabelActive', !isFullBr);
          if (isFullBr) {
            const bStrs = ['logoText', 'subText', 'receiptHeader', 'gstin', 'memberIdPrefix', 'receiptPrefix', 'customDomain'];
            if (bStrs.some((k) => typeof br[k] !== 'string')) {
              reasons.push('gyms.branding core string field is non-string');
            } else {
              const sum = bStrs.reduce((acc, k) => acc + br[k].length, 0);
              if (sum > 454) reasons.push(`gyms.branding text combined length ${sum} > 454`);
            }
            if (typeof br.primaryColor !== 'string' || typeof br.secondaryColor !== 'string' || (br.primaryColor.length + br.secondaryColor.length) > 18 || !/^((#[0-9a-fA-F]{3,8})?\|(#[0-9a-fA-F]{3,8})?)$/.test(`${br.primaryColor}|${br.secondaryColor}`)) {
              reasons.push(`gyms.branding colors "${br.primaryColor}|${br.secondaryColor}" invalid hex`);
            }
          } else {
            checkOptStr(br, 'logoText', 40, 0, 'branding.logoText');
            checkOptStr(br, 'subText', 60, 0, 'branding.subText');
            checkOptStr(br, 'receiptHeader', 150, 0, 'branding.receiptHeader');
            checkOptStr(br, 'gstin', 32, 0, 'branding.gstin');
            checkOptStr(br, 'memberIdPrefix', 20, 0, 'branding.memberIdPrefix');
            checkOptStr(br, 'receiptPrefix', 32, 0, 'branding.receiptPrefix');
            checkOptStr(br, 'customDomain', 120, 0, 'branding.customDomain');
            if (br.primaryColor !== undefined && br.primaryColor !== null && br.primaryColor !== '' && !/^#[0-9a-fA-F]{3,8}$/.test(String(br.primaryColor))) {
              reasons.push(`branding.primaryColor="${br.primaryColor}" invalid hex`);
            }
            if (br.secondaryColor !== undefined && br.secondaryColor !== null && br.secondaryColor !== '' && !/^#[0-9a-fA-F]{3,8}$/.test(String(br.secondaryColor))) {
              reasons.push(`branding.secondaryColor="${br.secondaryColor}" invalid hex`);
            }
          }
          checkOptStr(br, 'upiId', 100, 0, 'branding.upiId');
          checkImageRef(br.logoUrl, 'branding.logoUrl');
        }
      }
      if (effective.settings !== undefined && effective.settings !== null && (!existingDoc || stableJson(effective.settings) !== stableJson(existingDoc.settings ?? null))) {
        const gs = effective.settings;
        if (!isPlainMap(gs)) {
          reasons.push('gyms.settings not map');
        } else {
          const gsCore = [
            'currency', 'currencySymbol', 'timezone', 'expiringAlertDays',
            'allowMultipleDailyCheckIns', 'allowExpiredCheckInOverride', 'upiId',
            'operatingHours', 'taxRatePercent', 'invoiceFooter',
            'sessionTrackingMode', 'defaultSessionMinutes', 'sessionAlertLeadMinutes',
            'gymMaxCapacity', 'autoCheckoutHours', 'allowMemberSelfCheckIn', 'classSchedule'
          ];
          const gsAllowed = [...gsCore, 'staffMaxDiscountPercent'];
          const gsExtra = Object.keys(gs).filter((k) => !gsAllowed.includes(k));
          if (gsExtra.length) reasons.push(`gyms.settings extra keys: ${gsExtra.join(',')}`);
          const isFullGs = gsCore.every((k) => k in gs);
          if (isFullGs) {
            const gsStrs = ['currency', 'currencySymbol', 'timezone', 'upiId', 'operatingHours', 'invoiceFooter', 'classSchedule'];
            if (gsStrs.some((k) => typeof gs[k] !== 'string')) {
              reasons.push('gyms.settings string field is non-string');
            } else {
              const sum = gsStrs.reduce((acc, k) => acc + gs[k].length, 0);
              if (sum > 1828) reasons.push(`gyms.settings strings combined length ${sum} > 1828`);
            }
          } else {
            checkOptStr(gs, 'currency', 10, 0, 'settings.currency');
            checkOptStr(gs, 'currencySymbol', 8, 0, 'settings.currencySymbol');
            checkOptStr(gs, 'timezone', 60, 0, 'settings.timezone');
            checkOptStr(gs, 'upiId', 100, 0, 'settings.upiId');
            checkOptStr(gs, 'operatingHours', 150, 0, 'settings.operatingHours');
            checkOptStr(gs, 'invoiceFooter', 300, 0, 'settings.invoiceFooter');
            checkOptStr(gs, 'classSchedule', 1200, 0, 'settings.classSchedule');
          }
          checkOptBool(gs, 'allowMultipleDailyCheckIns', 'settings.allowMultipleDailyCheckIns', !isFullGs);
          checkOptBool(gs, 'allowExpiredCheckInOverride', 'settings.allowExpiredCheckInOverride', !isFullGs);
          checkOptBool(gs, 'allowMemberSelfCheckIn', 'settings.allowMemberSelfCheckIn', !isFullGs);
          checkOptInt(gs, 'expiringAlertDays', 90, 'settings.expiringAlertDays', !isFullGs);
          checkOptInt(gs, 'staffMaxDiscountPercent', 100, 'settings.staffMaxDiscountPercent', true);
          checkOptInt(gs, 'defaultSessionMinutes', 480, 'settings.defaultSessionMinutes', !isFullGs);
          checkOptInt(gs, 'sessionAlertLeadMinutes', 60, 'settings.sessionAlertLeadMinutes', !isFullGs);
          checkOptInt(gs, 'gymMaxCapacity', 5000, 'settings.gymMaxCapacity', !isFullGs);
          checkOptInt(gs, 'autoCheckoutHours', 24, 'settings.autoCheckoutHours', !isFullGs);
          checkOptNum(gs, 'taxRatePercent', 0, 50, 'settings.taxRatePercent', !isFullGs);
          const stm = 'sessionTrackingMode' in gs ? gs.sessionTrackingMode : 'stopwatch';
          const allowedStm = isFullGs ? ['off', 'stopwatch', 'timed'] : ['off', 'stopwatch', 'timed', null];
          if (!allowedStm.includes(stm)) reasons.push(`gyms.settings.sessionTrackingMode="${stm}" invalid`);
        }
      }
    } else if (collectionName === 'attendance') {
      const aAllowed = ['attendanceId', 'gymId', 'memberId', 'memberName', 'checkInTime', 'checkInTimestamp', 'dateString', 'recordedBy', 'overrideUsed', 'overrideReason', 'method', 'status', 'checkOutTime', 'checkOutTimestamp', 'durationMinutes', 'plannedDurationMinutes', 'extendedMinutes', 'checkedOutBy', 'autoClosed'];
      const aExtra = Object.keys(effective).filter((k) => !aAllowed.includes(k));
      if (aExtra.length) reasons.push(`attendance extra keys: ${aExtra.join(',')}`);
    } else if (collectionName === 'plans') {
      const pAllowed = ['planId', 'gymId', 'name', 'durationValue', 'durationUnit', 'price', 'compareAtPrice', 'offerBadge', 'sessionLimitMinutes', 'description', 'active'];
      const pExtra = Object.keys(effective).filter((k) => !pAllowed.includes(k));
      if (pExtra.length) reasons.push(`plans extra keys: ${pExtra.join(',')}`);
    } else if (collectionName === 'workoutLogs') {
      const wAllowed = ['logId', 'gymId', 'memberId', 'memberName', 'exercise', 'weightKg', 'sets', 'reps', 'dateString', 'notes', 'recordedBy', 'createdAtMs'];
      const wExtra = Object.keys(effective).filter((k) => !wAllowed.includes(k));
      if (wExtra.length) reasons.push(`workoutLogs extra keys: ${wExtra.join(',')}`);
    } else if (collectionName === 'auditLogs') {
      const alAllowed = ['logId', 'gymId', 'actorUid', 'actorName', 'action', 'details', 'timestamp'];
      const alExtra = Object.keys(effective).filter((k) => !alAllowed.includes(k));
      if (alExtra.length) reasons.push(`auditLogs extra keys: ${alExtra.join(',')}`);
      if (!effective.actorUid || effective.actorUid !== fbUser?.uid) {
        reasons.push(`auditLogs.actorUid="${effective.actorUid}" != uid`);
      }
    }

    const diffSummary = existingDoc
      ? (() => {
          const keys = Array.from(new Set([...Object.keys(existingDoc), ...Object.keys(effective)]));
          const changed = keys.filter((k) => stableJson(existingDoc[k]) !== stableJson(effective[k]));
          const before = {};
          const after = {};
          for (const k of changed) {
            before[k] = this._summarizeForDiag(existingDoc[k]);
            after[k] = this._summarizeForDiag(effective[k]);
          }
          return { changedKeys: changed, before, after };
        })()
      : null;

    const diag = {
      op,
      path: `${collectionName}/${docId}`,
      reasons,
      userCheck: userDoc ? { uid: userDoc.uid, role: userDoc.role, gymId: userDoc.gymId, status: userDoc.status } : userRes.status,
      gymCheck: liveGym ? { gymId: liveGym.gymId, ownerUid: liveGym.ownerUid, topKeys: Object.keys(liveGym), subscriptionTier: liveGym.subscriptionTier } : gymRes.status,
      diffWithExisting: diffSummary,
      existingMeta: existingDoc ? { exists: true, topKeys: Object.keys(existingDoc), gymId: existingDoc.gymId, memberId: existingDoc.memberId, joiningDate: existingDoc.joiningDate, photoUrl: this._summarizeForDiag(existingDoc.photoUrl) } : targetRes.status,
      effectivePayload: this._summarizeForDiag(effective),
      sessionUser: { uid: cu.uid, role: cu.role, gymId: cu.gymId, status: cu.status },
      authUid: fbUser?.uid || null
    };

    err.diagReport = diag;
    err.diagSummary = reasons.length > 0
      ? reasons.slice(0, 2).join('; ')
      : `${op} on ${collectionName}/${docId} (userDoc=${userRes.status}, gymDoc=${gymRes.status}, targetDoc=${targetRes.status}, changed=${diffSummary?.changedKeys?.join(',') || 'new'})`;

    if (import.meta.env?.DEV) {
      console.warn(`[Firestore Diagnostic] ${op} denied on ${collectionName}/${docId}\n${JSON.stringify(diag, null, 2)}`);
    } else {
      console.warn(`[Firestore] ${op} denied on ${collectionName}/${docId}`);
    }
  }

  async _fsSet(collectionName, docId, payload, merge = true, throwOnError = false) {
    if (!isLiveFirebaseConfigured() || !db || !firebaseAuth?.currentUser) return;
    try {
      const clean = this._sanitizeForFirestore(payload);
      await setDoc(doc(db, collectionName, docId), clean, merge ? { merge: true } : undefined);
    } catch (err) {
      console.error(`Firestore sync error (${collectionName}/${docId}):`, err);
      await this._logPermissionDiag('setDoc', collectionName, docId, payload, err);
      if (throwOnError) throw err;
    }
  }

  async _fsUpdate(collectionName, docId, fields, throwOnError = true) {
    if (!isLiveFirebaseConfigured() || !db || !firebaseAuth?.currentUser) return;
    try {
      const clean = this._sanitizeForFirestore(fields);
      await updateDoc(doc(db, collectionName, docId), clean);
    } catch (err) {
      console.error(`Firestore update error (${collectionName}/${docId}):`, err);
      await this._logPermissionDiag('updateDoc', collectionName, docId, fields, err);
      if (throwOnError) throw err;
    }
  }

  async _fsDelete(collectionName, docId, throwOnError = false) {
    if (!isLiveFirebaseConfigured() || !db || !firebaseAuth?.currentUser) return;
    try {
      await deleteDoc(doc(db, collectionName, docId));
    } catch (err) {
      console.error(`Firestore delete error (${collectionName}/${docId}):`, err);
      await this._logPermissionDiag('deleteDoc', collectionName, docId, null, err);
      if (throwOnError) throw err;
    }
  }

  cleanupFirestoreSync() {
    this._unsubscribers.forEach((unsub) => { try { unsub(); } catch (_) {} });
    this._gymScopedUnsubs.forEach((unsub) => { try { unsub(); } catch (_) {} });
    this._unsubscribers = [];
    this._gymScopedUnsubs = [];
    this.staffDirectory = [];
    this.pendingInvites = [];
    this.platformAdmins = [];
    this.platformInvites = [];
    this.liveHydrated = false;
  }

  resetLiveState() {
    this.cleanupFirestoreSync();
    this.data = this._createEmptyState();
    this.notify();
  }

  _replaceCollectionItems(key, gymId, items, sortFn = null) {
    const others = (this.data[key] || []).filter((item) => item.gymId !== gymId);
    const merged = [...items, ...others];
    if (sortFn) merged.sort(sortFn);
    this.data[key] = merged;
  }

  _subscribeGymScopedCollections(gymId, user) {
    this._gymScopedUnsubs.forEach((unsub) => { try { unsub(); } catch (_) {} });
    this._gymScopedUnsubs = [];

    if (!isLiveFirebaseConfigured() || !db || !gymId || gymId === 'platform') {
      this.staffDirectory = [];
      this.pendingInvites = [];
      return Promise.resolve();
    }

    const role = user?.role || 'member';
    const initialSyncPromises = [];

    const trackInitial = (subscribeFn) => {
      initialSyncPromises.push(new Promise((resolve) => {
        let settled = false;
        const done = () => {
          if (!settled) {
            settled = true;
            resolve();
          }
        };
        subscribeFn(done);
        // Safety fallback so offline/restricted listeners never stall app boot
        setTimeout(done, 4000);
      }));
    };

    if (role === 'member') {
      // Plans for member's gym (for renewal modal)
      const qPlans = query(collection(db, 'plans'), where('gymId', '==', gymId));
      trackInitial((done) => {
        this._gymScopedUnsubs.push(onSnapshot(qPlans, (snap) => {
          this._replaceCollectionItems('plans', gymId, snap.docs.map((d) => d.data()));
          this.notify();
          done();
        }, (e) => {
          console.warn('Plans listener error:', e.code);
          done();
        }));
      });

      // Announcements for member's gym
      const qAnn = query(collection(db, 'announcements'), where('gymId', '==', gymId));
      trackInitial((done) => {
        this._gymScopedUnsubs.push(onSnapshot(qAnn, (snap) => {
          const list = snap.docs.map((d) => d.data());
          list.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.createdAtMs || 0) - (a.createdAtMs || 0));
          this._replaceCollectionItems('announcements', gymId, list);
          this.notify();
          done();
        }, (e) => {
          console.warn('Announcements listener error:', e.code);
          done();
        }));
      });

      if (user.memberId) {
        const memberDocId = `${gymId}_${user.memberId}`;
        trackInitial((done) => {
          this._gymScopedUnsubs.push(onSnapshot(doc(db, 'members', memberDocId), (snap) => {
            const list = snap.exists() ? [snap.data()] : [];
            this._replaceCollectionItems('members', gymId, list);
            this.recalculateAllMemberStatuses();
            this.notify();
            done();
          }, (e) => {
            console.warn('Member listener error:', e.code);
            done();
          }));
        });

        const qAtt = query(collection(db, 'attendance'), where('gymId', '==', gymId), where('memberId', '==', user.memberId));
        trackInitial((done) => {
          this._gymScopedUnsubs.push(onSnapshot(qAtt, (snap) => {
            const list = snap.docs.map((d) => d.data());
            list.sort((a, b) => {
              const dCmp = String(b.dateString || '').localeCompare(String(a.dateString || ''));
              if (dCmp !== 0) return dCmp;
              return (Number(b.checkInTimestamp || 0)) - (Number(a.checkInTimestamp || 0));
            });
            this._replaceCollectionItems('attendance', gymId, list);
            this.notify();
            done();
          }, (e) => {
            console.warn('Attendance listener error:', e.code);
            done();
          }));
        });

        const qPay = query(collection(db, 'payments'), where('gymId', '==', gymId), where('memberId', '==', user.memberId));
        trackInitial((done) => {
          this._gymScopedUnsubs.push(onSnapshot(qPay, (snap) => {
            const list = snap.docs.map((d) => d.data());
            this._replaceCollectionItems('payments', gymId, list);
            this.notify();
            done();
          }, (e) => {
            console.warn('Payments listener error:', e.code);
            done();
          }));
        });

        const qMsg = query(collection(db, 'messages'), where('gymId', '==', gymId), where('memberId', '==', user.memberId));
        trackInitial((done) => {
          this._gymScopedUnsubs.push(onSnapshot(qMsg, (snap) => {
            const list = snap.docs.map((d) => d.data());
            list.sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
            this._replaceCollectionItems('messages', gymId, list);
            this.notify();
            done();
          }, (e) => {
            console.warn('Messages listener error:', e.code);
            done();
          }));
        });

        const qAssess = query(collection(db, 'assessments'), where('gymId', '==', gymId), where('memberId', '==', user.memberId));
        trackInitial((done) => {
          this._gymScopedUnsubs.push(onSnapshot(qAssess, (snap) => {
            const list = snap.docs.map((d) => d.data());
            list.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
            this._replaceCollectionItems('assessments', gymId, list);
            this.notify();
            done();
          }, (e) => {
            console.warn('Assessments listener error:', e.code);
            done();
          }));
        });

        const qWorkoutLogs = query(collection(db, 'workoutLogs'), where('gymId', '==', gymId), where('memberId', '==', user.memberId));
        trackInitial((done) => {
          this._gymScopedUnsubs.push(onSnapshot(qWorkoutLogs, (snap) => {
            const list = snap.docs.map((d) => d.data());
            list.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
            this._replaceCollectionItems('workoutLogs', gymId, list);
            this.notify();
            done();
          }, (e) => {
            console.warn('WorkoutLogs listener error:', e.code);
            done();
          }));
        });
      }

      const qPromos = query(collection(db, 'promos'), where('gymId', '==', gymId), where('showOnPortal', '==', true));
      trackInitial((done) => {
        this._gymScopedUnsubs.push(onSnapshot(qPromos, (snap) => {
          this._replaceCollectionItems('promos', gymId, snap.docs.map((d) => d.data()));
          this.notify();
          done();
        }, (e) => {
          console.warn('Promos listener error:', e.code);
          done();
        }));
      });

      return Promise.all(initialSyncPromises);
    }

    // Staff / Gym Owner / Super Admin scoped listeners
    const scopedCols = [
      { key: 'plans', col: 'plans' },
      { key: 'members', col: 'members' },
      { key: 'attendance', col: 'attendance' },
      { key: 'announcements', col: 'announcements' },
      { key: 'messages', col: 'messages' },
      { key: 'leads', col: 'leads' },
      { key: 'assessments', col: 'assessments' },
      { key: 'promos', col: 'promos' },
      { key: 'workoutLogs', col: 'workoutLogs' }
    ];

    // Trainers do not access POS Billing / financial receipts
    if (role !== 'trainer') {
      scopedCols.push({ key: 'payments', col: 'payments' });
    }

    if (role === 'gym_owner' || role === 'super_admin') {
      scopedCols.push({ key: 'expenses', col: 'expenses' });
      scopedCols.push({ key: 'auditLogs', col: 'auditLogs' });
    }

    scopedCols.forEach(({ key, col }) => {
      const q = query(collection(db, col), where('gymId', '==', gymId));
      trackInitial((done) => {
        this._gymScopedUnsubs.push(onSnapshot(q, (snap) => {
          const items = snap.docs.map((d) => d.data());
          if (key === 'attendance') {
            items.sort((a, b) => {
              const dCmp = String(b.dateString || '').localeCompare(String(a.dateString || ''));
              if (dCmp !== 0) return dCmp;
              return (Number(b.checkInTimestamp || 0)) - (Number(a.checkInTimestamp || 0));
            });
          }
          this._replaceCollectionItems(key, gymId, items);
          if (key === 'members') this.recalculateAllMemberStatuses();
          this.notify();
          done();
        }, (e) => {
          console.warn(`${col} listener error:`, e.code);
          done();
        }));
      });
    });

    if (role === 'gym_owner' || role === 'super_admin') {
      const qUsers = query(collection(db, 'users'), where('gymId', '==', gymId));
      trackInitial((done) => {
        this._gymScopedUnsubs.push(onSnapshot(qUsers, (snap) => {
          this.staffDirectory = snap.docs.map((d) => d.data()).filter((u) => u.role !== 'member');
          this.notify();
          done();
        }, (e) => {
          console.warn('Users listener error:', e.code);
          done();
        }));
      });

      const qInvites = query(collection(db, 'invites'), where('gymId', '==', gymId));
      trackInitial((done) => {
        this._gymScopedUnsubs.push(onSnapshot(qInvites, (snap) => {
          this.pendingInvites = snap.docs.map((d) => d.data()).filter((i) => !i.used);
          this.notify();
          done();
        }, (e) => {
          console.warn('Invites listener error:', e.code);
          done();
        }));
      });
    }

    return Promise.all(initialSyncPromises);
  }

  async hydrateFromFirestore(user) {
    if (!isLiveFirebaseConfigured() || !db || !user) return;
    this.cleanupFirestoreSync();
    this.data = this._createEmptyState();
    this.data.currentUser = user;

    if (user.role === 'super_admin') {
      try {
        const gymsSnap = await getDocs(collection(db, 'gyms'));
        const gymsMap = {};
        gymsSnap.forEach((d) => { gymsMap[d.id] = d.data(); });
        this.data.gyms = gymsMap;
        const firstGymId = Object.keys(gymsMap)[0] || '';
        this.data.activeGymId = firstGymId;
      } catch (e) {
        console.warn('Initial super_admin gyms fetch failed:', e.code || e.message);
      }

      const unsubGyms = onSnapshot(collection(db, 'gyms'), (snap) => {
        const gymsMap = {};
        snap.forEach((d) => { gymsMap[d.id] = d.data(); });
        this.data.gyms = gymsMap;
        if (!this.data.activeGymId || !gymsMap[this.data.activeGymId]) {
          const nextId = Object.keys(gymsMap)[0] || '';
          if (nextId !== this.data.activeGymId) {
            this.data.activeGymId = nextId;
            this._subscribeGymScopedCollections(nextId, this.data.currentUser);
          }
        }
        this.notify();
      }, (e) => console.warn('Gyms listener error:', e.code));
      this._unsubscribers.push(unsubGyms);

      const unsubAdmins = onSnapshot(query(collection(db, 'users'), where('role', '==', 'super_admin')), (snap) => {
        this.platformAdmins = snap.docs.map((d) => d.data());
        this.notify();
      }, (e) => console.warn('Platform admins listener error:', e.code));
      this._unsubscribers.push(unsubAdmins);

      const unsubPlatformInvites = onSnapshot(query(collection(db, 'invites'), where('gymId', '==', 'platform')), (snap) => {
        this.platformInvites = snap.docs.map((d) => d.data()).filter((i) => !i.used);
        this.notify();
      }, (e) => console.warn('Platform invites listener error:', e.code));
      this._unsubscribers.push(unsubPlatformInvites);

      if (this.data.activeGymId) {
        await this._subscribeGymScopedCollections(this.data.activeGymId, user);
      }
      this.liveHydrated = true;
      this.notify();
      return;
    }

    // Tenant-locked users (gym_owner, receptionist, member)
    const gymId = user.gymId;
    if (!gymId || gymId === 'platform') {
      this.liveHydrated = true;
      this.notify();
      return;
    }

    this.data.activeGymId = gymId;
    try {
      const gymSnap = await getDoc(doc(db, 'gyms', gymId));
      if (gymSnap.exists()) {
        this.data.gyms[gymId] = gymSnap.data();
      }
    } catch (e) {
      console.warn('Initial gym fetch failed:', e.code || e.message);
    }

    const unsubGym = onSnapshot(doc(db, 'gyms', gymId), (snap) => {
      if (snap.exists()) {
        this.data.gyms[gymId] = snap.data();
        this.notify();
      }
    }, (e) => console.warn('Gym doc listener error:', e.code));
    this._unsubscribers.push(unsubGym);

    await this._subscribeGymScopedCollections(gymId, user);
    this.liveHydrated = true;
    this.notify();
  }

  async seedSampleGymsToFirestore() {
    if (!isLiveFirebaseConfigured() || !db || !firebaseAuth?.currentUser) return 0;
    const seed = JSON.parse(JSON.stringify(defaultSeedData));
    let count = 0;
    for (const gym of Object.values(seed.gyms)) {
      await this._fsSet('gyms', gym.gymId, gym, true, true);
      count++;
    }
    for (const plan of seed.plans) {
      await this._fsSet('plans', plan.planId, plan, true, true);
    }
    for (const m of seed.members) {
      const enriched = {
        ...m,
        phoneE164: normalizePhoneE164(m.phone),
        emailNormalized: normalizeEmail(m.email)
      };
      await this._fsSet('members', `${m.gymId}_${m.memberId}`, enriched, true, true);
    }
    for (const att of seed.attendance) {
      await this._fsSet('attendance', att.attendanceId, att, true, true);
    }
    for (const pay of seed.payments) {
      await this._fsSet('payments', pay.paymentId, pay, true, true);
    }
    for (const exp of seed.expenses) {
      await this._fsSet('expenses', exp.expenseId, exp, true, true);
    }
    for (const ann of seed.announcements || []) {
      await this._fsSet('announcements', ann.annId, ann, true, true);
    }
    for (const msg of seed.messages || []) {
      await this._fsSet('messages', msg.msgId, msg, true, true);
    }
    for (const lead of seed.leads || []) {
      await this._fsSet('leads', lead.leadId, lead, true, true);
    }
    for (const asm of seed.assessments || []) {
      await this._fsSet('assessments', asm.assessmentId, asm, true, true);
    }
    for (const wl of seed.workoutLogs || []) {
      await this._fsSet('workoutLogs', wl.logId, wl, true, true);
    }
    for (const log of seed.auditLogs) {
      const existing = await getDoc(doc(db, 'auditLogs', log.logId));
      if (!existing.exists()) {
        const actorUid = String(firebaseAuth?.currentUser?.uid || log.actorUid || '').slice(0, 128);
        await this._fsSet('auditLogs', log.logId, actorUid ? { ...log, actorUid } : log, false, true);
      }
    }
    return count;
  }

  getGymStaff() {
    return this.staffDirectory || [];
  }

  getGymInvites() {
    return this.pendingInvites || [];
  }

  getPlatformAdmins() {
    return this.platformAdmins || [];
  }

  getPlatformInvites() {
    return this.platformInvites || [];
  }

  async seedStarterNoticesForActiveGym() {
    const gym = this.getActiveGym();
    if (!gym || !gym.gymId) return 0;
    const starter = [
      {
        title: `Welcome to ${gym.gymName}`,
        message: 'Check in smoothly using your digital QR pass in the Member Portal and check announcements here for holiday schedules or special events.',
        category: 'General',
        priority: 'important',
        audience: 'all',
        pinned: true
      },
      {
        title: 'Facility Timings & Locker Reminder',
        message: `${gym.settings?.operatingHours || 'Morning: 06:00 AM – 11:30 AM • Evening: 04:30 PM – 10:30 PM'}. Carry a clean pair of training shoes and towel on the floor.`,
        category: 'Schedule',
        priority: 'info',
        audience: 'all',
        pinned: false
      }
    ];
    for (const s of starter) {
      await this.addAnnouncement(s);
    }
    return starter.length;
  }

  // Active Gym Tenant (strict tenant boundary in Live Mode)
  getActiveGym() {
    if (isLiveFirebaseConfigured()) {
      const target = this.data.gyms[this.data.activeGymId];
      if (target) return target;
      if (this.data.currentUser?.role === 'super_admin') {
        return Object.values(this.data.gyms)[0] || EMPTY_GYM_FALLBACK;
      }
      return EMPTY_GYM_FALLBACK;
    }
    return (
      this.data.gyms[this.data.activeGymId] ||
      this.data.gyms['gym_ironforge'] ||
      Object.values(this.data.gyms)[0] ||
      EMPTY_GYM_FALLBACK
    );
  }

  async switchGym(gymId) {
    if (this.data.gyms[gymId]) {
      this.data.activeGymId = gymId;
      if (isLiveFirebaseConfigured() && this.data.currentUser?.role === 'super_admin') {
        await this._subscribeGymScopedCollections(gymId, this.data.currentUser);
      }
      this.save();
    }
  }

  _getLocalTodayYMD() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  calculateEndDateByUnit(startDateStr, durationValue = 1, durationUnit = 'months') {
    const val = parseInt(durationValue, 10) || 1;
    if (durationUnit === 'days') {
      return this.calculateEndDate(startDateStr, 0, val);
    }
    if (durationUnit === 'years') {
      return this.calculateEndDate(startDateStr, val * 12, 0);
    }
    return this.calculateEndDate(startDateStr, val, 0);
  }

  // Calendar Arithmetic: Calculates accurate end date handling leap years and month ends (Jan 31 -> Feb 28)
  calculateEndDate(startDateStr, durationMonths = 1, durationDays = 0) {
    const clean = this.parseDateYMD(startDateStr) || this._getLocalTodayYMD();
    const [y, m, d] = clean.split('-').map(Number);
    const start = new Date(Date.UTC(y, m - 1, d));
    if (durationMonths > 0) {
      const targetMonth = start.getUTCMonth() + durationMonths;
      start.setUTCMonth(targetMonth);
      if (start.getUTCMonth() !== (targetMonth % 12)) {
        start.setUTCDate(0);
      }
    }
    if (durationDays > 0) {
      start.setUTCDate(start.getUTCDate() + durationDays);
    }
    return start.toISOString().split('T')[0];
  }

  // Member Status State Machine
  recalculateAllMemberStatuses() {
    const todayStr = this._getLocalTodayYMD();
    const [ty, tm, td] = todayStr.split('-').map(Number);
    const todayUtc = new Date(Date.UTC(ty, tm - 1, td));

    for (const member of this.data.members) {
      if (!Array.isArray(member.upcomingSubscriptions)) member.upcomingSubscriptions = [];
      member.upcomingSubscriptions.sort((a, b) => String(a.startDate || '').localeCompare(String(b.startDate || '')));

      // Auto-promote upcoming queued subscription when current plan naturally finishes
      while (member.upcomingSubscriptions.length > 0) {
        const cur = member.currentSubscription;
        const curNaturallyEnded = Boolean(cur && cur.endDate && cur.status !== 'frozen' && cur.status !== 'cancelled' && cur.endDate < todayStr);
        const canStartFirst = member.upcomingSubscriptions[0].startDate <= todayStr;
        if ((curNaturallyEnded && canStartFirst) || (!cur && canStartFirst)) {
          const next = member.upcomingSubscriptions.shift();
          if (cur) {
            if (!Array.isArray(member.subscriptionHistory)) member.subscriptionHistory = [];
            const archived = this._normalizeSubscriptionMap({ ...cur, status: 'expired', daysRemaining: 0 }, member.gymId);
            if (archived) member.subscriptionHistory.unshift(archived);
          }
          member.currentSubscription = { ...next, status: 'active' };
        } else {
          break;
        }
      }

      member.upcomingSubscriptions.forEach((u) => {
        u.status = 'scheduled';
        const sYmd = this.parseDateYMD(u.startDate) || todayStr;
        const eYmd = this.parseDateYMD(u.endDate) || sYmd;
        const [sy, sm, sd] = sYmd.split('-').map(Number);
        const [ey, em, ed] = eYmd.split('-').map(Number);
        u.daysRemaining = Math.max(0, Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86400000));
      });

      const sub = member.currentSubscription;
      if (sub && sub.endDate) {
        if (sub.status === 'cancelled') {
          sub.daysRemaining = 0;
          continue;
        }
        if (sub.status === 'frozen') {
          if (sub.frozenUntil && sub.frozenUntil > todayStr) {
            const [ey, em, ed] = sub.endDate.split('-').map(Number);
            sub.daysRemaining = Math.max(0, Math.ceil((Date.UTC(ey, em - 1, ed) - todayUtc.getTime()) / 86400000));
            continue;
          }
          // Auto-resume when freeze window completes
          sub.frozenAt = '';
          sub.frozenUntil = '';
          sub.freezeDays = 0;
          sub.freezeReason = '';
        }

        const [ey, em, ed] = sub.endDate.split('-').map(Number);
        const diffDays = Math.ceil((Date.UTC(ey, em - 1, ed) - todayUtc.getTime()) / 86400000);
        sub.daysRemaining = Math.max(0, diffDays);

        if (diffDays < 0) {
          sub.status = 'expired';
        } else if (diffDays <= (this.getActiveGym()?.settings?.expiringAlertDays || 7)) {
          sub.status = 'expiring_soon';
        } else {
          sub.status = 'active';
        }
      }
    }
  }

  // Plans CRUD
  getPlans() {
    const gymId = this.data.activeGymId;
    return this.data.plans.filter(p => p.gymId === gymId);
  }

  async addPlan(plan) {
    const gym = this.getActiveGym();
    if (!gym || !gym.gymId) throw new Error('Active gym workspace not loaded yet.');
    const pricePaise = Math.max(0, Math.min(100000000, Math.round(Number(plan.price || 0))));
    const rawCompare = Math.max(0, Math.min(100000000, Math.round(Number(plan.compareAtPrice || 0))));
    const compareAtPrice = rawCompare > pricePaise ? rawCompare : 0;
    const offerBadge = String(plan.offerBadge || '').trim().slice(0, 40);
    const rawLimit = parseInt(plan.sessionLimitMinutes, 10);
    const sessionLimitMinutes = Number.isFinite(rawLimit) ? Math.max(-1, Math.min(480, rawLimit)) : -1;
    const newPlan = {
      planId: this._makeId('plan', gym.gymId),
      gymId: gym.gymId,
      name: String(plan.name || '').trim().slice(0, 100),
      durationValue: Math.max(1, Math.min(3650, parseInt(plan.durationValue, 10) || 1)),
      durationUnit: ['days', 'months', 'years'].includes(plan.durationUnit) ? plan.durationUnit : 'months',
      price: pricePaise,
      compareAtPrice,
      offerBadge,
      sessionLimitMinutes,
      description: String(plan.description || '').trim().slice(0, 300),
      active: true
    };
    this.data.plans.push(newPlan);
    try {
      await this._fsSet('plans', newPlan.planId, newPlan, false, true);
    } catch (err) {
      this.data.plans = this.data.plans.filter(pl => pl.planId !== newPlan.planId);
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to create plan.'));
    }
    this.logAudit('PLAN_CREATED', `Added plan: ${newPlan.name} (₹${newPlan.price / 100})`);
    this.save();
    return newPlan;
  }

  async updatePlan(planId, updates) {
    const p = this.data.plans.find(pl => pl.planId === planId && pl.gymId === this.data.activeGymId);
    if (!p) return null;
    const prevSnapshot = JSON.parse(JSON.stringify(p));
    Object.assign(p, updates);
    p.name = String(p.name || '').trim().slice(0, 100);
    p.durationValue = Math.max(1, Math.min(3650, parseInt(p.durationValue, 10) || 1));
    p.durationUnit = ['days', 'months', 'years'].includes(p.durationUnit) ? p.durationUnit : 'months';
    p.price = Math.max(0, Math.min(100000000, Math.round(Number(p.price || 0))));
    const rawCompare = Math.max(0, Math.min(100000000, Math.round(Number(p.compareAtPrice || 0))));
    p.compareAtPrice = rawCompare > p.price ? rawCompare : 0;
    p.offerBadge = String(p.offerBadge || '').trim().slice(0, 40);
    const rawLimit = parseInt(p.sessionLimitMinutes, 10);
    p.sessionLimitMinutes = Number.isFinite(rawLimit) ? Math.max(-1, Math.min(480, rawLimit)) : -1;
    p.description = String(p.description || '').trim().slice(0, 300);
    p.active = Boolean(p.active);
    const cleanPlan = {
      planId: p.planId,
      gymId: p.gymId,
      name: p.name,
      durationValue: p.durationValue,
      durationUnit: p.durationUnit,
      price: p.price,
      compareAtPrice: p.compareAtPrice,
      offerBadge: p.offerBadge,
      sessionLimitMinutes: p.sessionLimitMinutes,
      description: p.description,
      active: p.active
    };
    try {
      await this._fsSet('plans', p.planId, cleanPlan, false, true);
    } catch (err) {
      Object.assign(p, prevSnapshot);
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to update plan.'));
    }
    this.logAudit('PLAN_UPDATED', `Updated plan: ${p.name}`);
    this.save();
    return p;
  }

  async archivePlan(planId) {
    const p = this.data.plans.find(pl => pl.planId === planId && pl.gymId === this.data.activeGymId);
    if (!p) return false;
    const prevActive = p.active;
    p.active = false;
    try {
      await this._fsUpdate('plans', p.planId, { active: false }, true);
    } catch (err) {
      p.active = prevActive;
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to archive plan.'));
    }
    this.logAudit('PLAN_ARCHIVED', `Archived plan: ${p.name}`);
    this.save();
    return true;
  }

  // Promo Codes & Discount Governance
  getMaxManualDiscountPercent() {
    const role = this.data.currentUser?.role || 'guest';
    if (role === 'gym_owner' || role === 'super_admin') return 100;
    const gym = this.getActiveGym();
    const val = parseInt(gym?.settings?.staffMaxDiscountPercent, 10);
    return Number.isFinite(val) ? Math.max(0, Math.min(100, val)) : 15;
  }

  _assertManualDiscountAllowed(manualDiscountPaise, basePricePaise) {
    const disc = Math.max(0, Math.round(Number(manualDiscountPaise || 0)));
    if (disc <= 0) return 0;
    const maxPct = this.getMaxManualDiscountPercent();
    if (maxPct >= 100) return Math.min(Math.max(0, basePricePaise), disc);
    const maxAllowedPaise = Math.floor((Math.max(0, basePricePaise) * maxPct) / 100);
    if (disc > maxAllowedPaise) {
      throw new Error(`Your role is capped at ${maxPct}% manual discount (₹${Math.round(maxAllowedPaise / 100).toLocaleString('en-IN')}). Use an owner-approved Promo Code or ask the Gym Owner.`);
    }
    return disc;
  }

  getPromos({ includeInactive = true, portalOnly = false } = {}) {
    const gymId = this.data.activeGymId;
    const todayStr = new Date().toISOString().split('T')[0];
    let list = (this.data.promos || []).filter(p => p.gymId === gymId);
    if (!includeInactive) {
      list = list.filter(p =>
        p.active !== false &&
        (!p.validFrom || p.validFrom <= todayStr) &&
        (!p.validUntil || p.validUntil >= todayStr) &&
        (!p.maxUses || (p.usedCount || 0) < p.maxUses)
      );
    }
    if (portalOnly) {
      list = list.filter(p => p.showOnPortal === true);
    }
    return [...list].sort((a, b) => (b.active ? 1 : 0) - (a.active ? 1 : 0) || (b.createdAtMs || 0) - (a.createdAtMs || 0));
  }

  _normalizePromoForWrite(input, fallbackGymId, existing = null) {
    const code = this._normalizePromoCodeStr(input.code ?? existing?.code);
    if (!/^[A-Z0-9_-]{2,24}$/.test(code)) {
      throw new Error('Promo code must be 2–24 characters using A–Z, 0–9, - or _.');
    }
    const discountType = input.discountType === 'flat' ? 'flat' : 'percent';
    const rawVal = Math.round(Number(input.discountValue ?? existing?.discountValue ?? 0));
    const discountValue = discountType === 'percent'
      ? Math.max(1, Math.min(100, rawVal))
      : Math.max(1, Math.min(100000000, rawVal));
    const maxDiscount = discountType === 'percent'
      ? Math.max(0, Math.min(100000000, Math.round(Number(input.maxDiscount ?? existing?.maxDiscount ?? 0))))
      : 0;
    const minOrderAmount = Math.max(0, Math.min(100000000, Math.round(Number(input.minOrderAmount ?? existing?.minOrderAmount ?? 0))));
    const validFrom = this.parseDateYMD(input.validFrom ?? existing?.validFrom ?? '') || '';
    const validUntil = this.parseDateYMD(input.validUntil ?? existing?.validUntil ?? '') || '';
    if (validFrom && validUntil && validUntil < validFrom) {
      throw new Error('Promo expiry date cannot be earlier than start date.');
    }
    const maxUses = Math.max(0, Math.min(1000000, parseInt(input.maxUses ?? existing?.maxUses ?? 0, 10) || 0));
    const usedCount = Math.max(0, Math.min(1000000, parseInt(input.usedCount ?? existing?.usedCount ?? 0, 10) || 0));
    return {
      promoId: existing?.promoId || input.promoId,
      gymId: existing?.gymId || fallbackGymId,
      code,
      title: String(input.title ?? existing?.title ?? '').trim().slice(0, 80),
      discountType,
      discountValue,
      maxDiscount,
      minOrderAmount,
      planId: String(input.planId ?? existing?.planId ?? '').trim().slice(0, 64),
      validFrom,
      validUntil,
      maxUses,
      usedCount: maxUses > 0 ? Math.min(usedCount, maxUses) : usedCount,
      showOnPortal: Boolean(input.showOnPortal ?? existing?.showOnPortal ?? true),
      active: Boolean(input.active ?? existing?.active ?? true),
      createdBy: String(existing?.createdBy || this.data.currentUser?.fullName || 'Owner').trim().slice(0, 100) || 'Owner',
      createdAtMs: Number.isFinite(existing?.createdAtMs) ? existing.createdAtMs : Date.now()
    };
  }

  async addPromo(promoInput) {
    const gym = this.getActiveGym();
    if (!gym || !gym.gymId) throw new Error('Active gym workspace not loaded yet.');
    const codeCheck = this._normalizePromoCodeStr(promoInput.code);
    if ((this.data.promos || []).some(p => p.gymId === gym.gymId && this._normalizePromoCodeStr(p.code) === codeCheck)) {
      throw new Error(`Promo code "${codeCheck}" already exists in this gym.`);
    }
    const newPromo = this._normalizePromoForWrite({
      ...promoInput,
      promoId: this._makeId('promo', gym.gymId),
      usedCount: 0,
      active: true
    }, gym.gymId);

    if (!this.data.promos) this.data.promos = [];
    this.data.promos.unshift(newPromo);
    try {
      await this._fsSet('promos', newPromo.promoId, newPromo, false, true);
    } catch (err) {
      this.data.promos = this.data.promos.filter(p => p.promoId !== newPromo.promoId);
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to create promo code.'));
    }
    this.logAudit('PROMO_CREATED', `Created promo ${newPromo.code} (${newPromo.discountType === 'percent' ? `${newPromo.discountValue}%` : `₹${newPromo.discountValue / 100}`})`);
    this.save();
    return newPromo;
  }

  async updatePromo(promoId, updates) {
    const p = (this.data.promos || []).find(pr => pr.promoId === promoId && pr.gymId === this.data.activeGymId);
    if (!p) return null;
    const nextCode = this._normalizePromoCodeStr(updates.code ?? p.code);
    if ((this.data.promos || []).some(pr => pr.gymId === p.gymId && pr.promoId !== promoId && this._normalizePromoCodeStr(pr.code) === nextCode)) {
      throw new Error(`Another promo already uses code "${nextCode}".`);
    }
    const prevSnapshot = JSON.parse(JSON.stringify(p));
    const cleanPromo = this._normalizePromoForWrite(updates, p.gymId, p);
    Object.assign(p, cleanPromo);
    try {
      await this._fsSet('promos', p.promoId, cleanPromo, false, true);
    } catch (err) {
      Object.assign(p, prevSnapshot);
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to update promo code.'));
    }
    this.logAudit('PROMO_UPDATED', `Updated promo ${p.code}`);
    this.save();
    return p;
  }

  async togglePromoActive(promoId) {
    const p = (this.data.promos || []).find(pr => pr.promoId === promoId && pr.gymId === this.data.activeGymId);
    if (!p) return null;
    return this.updatePromo(promoId, { active: !p.active });
  }

  async deletePromo(promoId) {
    const idx = (this.data.promos || []).findIndex(pr => pr.promoId === promoId && pr.gymId === this.data.activeGymId);
    if (idx === -1) return false;
    const removed = this.data.promos[idx];
    this.data.promos.splice(idx, 1);
    try {
      await this._fsDelete('promos', promoId, true);
    } catch (err) {
      this.data.promos.splice(idx, 0, removed);
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to delete promo code.'));
    }
    this.logAudit('PROMO_DELETED', `Deleted promo ${removed.code}`);
    this.save();
    return true;
  }

  evaluatePromoCode({ code, planId = '', amountPaise = 0 }) {
    const normalized = this._normalizePromoCodeStr(code);
    if (!normalized) return { valid: false, reason: 'Enter a promo code.', discountPaise: 0 };
    const gymId = this.data.activeGymId;
    const promo = (this.data.promos || []).find(p => p.gymId === gymId && this._normalizePromoCodeStr(p.code) === normalized);
    if (!promo) return { valid: false, reason: `Promo code "${normalized}" not found.`, discountPaise: 0 };
    if (!promo.active) return { valid: false, reason: `Promo "${normalized}" is currently paused.`, discountPaise: 0 };
    const todayStr = new Date().toISOString().split('T')[0];
    if (promo.validFrom && todayStr < promo.validFrom) {
      return { valid: false, reason: `Promo "${normalized}" starts on ${promo.validFrom}.`, discountPaise: 0 };
    }
    if (promo.validUntil && todayStr > promo.validUntil) {
      return { valid: false, reason: `Promo "${normalized}" expired on ${promo.validUntil}.`, discountPaise: 0 };
    }
    if (promo.maxUses > 0 && (promo.usedCount || 0) >= promo.maxUses) {
      return { valid: false, reason: `Promo "${normalized}" usage limit (${promo.maxUses}) reached.`, discountPaise: 0 };
    }
    if (promo.planId && promo.planId !== planId) {
      const reqPlan = (this.data.plans || []).find(pl => pl.planId === promo.planId && pl.gymId === gymId);
      return { valid: false, reason: `Code "${normalized}" applies only to ${reqPlan ? reqPlan.name : 'a specific plan'}.`, discountPaise: 0 };
    }
    const basePaise = Math.max(0, Math.round(Number(amountPaise || 0)));
    if (promo.minOrderAmount > 0 && basePaise < promo.minOrderAmount) {
      return {
        valid: false,
        reason: `Minimum plan fee of ₹${Math.round(promo.minOrderAmount / 100).toLocaleString('en-IN')} required for "${normalized}".`,
        discountPaise: 0
      };
    }
    let rawDisc = promo.discountType === 'percent'
      ? Math.round((basePaise * Number(promo.discountValue || 0)) / 100)
      : Math.round(Number(promo.discountValue || 0));
    if (promo.discountType === 'percent' && promo.maxDiscount > 0) {
      rawDisc = Math.min(rawDisc, promo.maxDiscount);
    }
    const discountPaise = Math.max(0, Math.min(basePaise, rawDisc));
    return {
      valid: true,
      promo,
      discountPaise,
      finalAmountPaise: Math.max(0, basePaise - discountPaise)
    };
  }

  async _consumePromoUsage(promo) {
    if (!promo || !promo.promoId) return;
    const livePromo = (this.data.promos || []).find(p => p.promoId === promo.promoId && p.gymId === this.data.activeGymId);
    if (!livePromo) return;
    const prevCount = livePromo.usedCount || 0;
    const nextCount = prevCount + 1;
    if (livePromo.maxUses > 0 && nextCount > livePromo.maxUses) return;
    livePromo.usedCount = nextCount;
    try {
      if (isLiveFirebaseConfigured() && db && firebaseAuth?.currentUser) {
        await updateDoc(doc(db, 'promos', livePromo.promoId), { usedCount: increment(1) });
      }
    } catch (err) {
      console.warn('Promo usage counter update skipped:', err.message);
      livePromo.usedCount = prevCount;
    }
    this.save();
  }

  _resolveCheckoutDiscount({ basePricePaise = 0, planId = '', promoCode = '', manualDiscountPaise = 0 }) {
    const basePaise = Math.max(0, Math.round(Number(basePricePaise || 0)));
    let promoDiscountPaise = 0;
    let appliedPromo = null;
    let cleanCode = '';
    const trimmedCode = this._normalizePromoCodeStr(promoCode);
    if (trimmedCode) {
      const check = this.evaluatePromoCode({ code: trimmedCode, planId, amountPaise: basePaise });
      if (!check.valid) throw new Error(check.reason);
      promoDiscountPaise = check.discountPaise;
      appliedPromo = check.promo;
      cleanCode = check.promo.code;
    }
    const validatedManual = this._assertManualDiscountAllowed(manualDiscountPaise, basePaise);
    const totalDiscountPaise = Math.max(0, Math.min(basePaise, promoDiscountPaise + validatedManual));
    return {
      totalDiscountPaise,
      promoDiscountPaise,
      manualDiscountPaise: validatedManual,
      cleanCode,
      appliedPromo,
      finalPricePaise: Math.max(0, basePaise - totalDiscountPaise)
    };
  }

  // Member Operations
  getMembers() {
    const gymId = this.data.activeGymId;
    return this.data.members.filter(m => m.gymId === gymId);
  }

  getMemberById(memberId) {
    return this.data.members.find(m => m.memberId === memberId && m.gymId === this.data.activeGymId);
  }

  async addMember(memberData) {
    this._assertDeskFinancialAuthority('enroll new members');
    const gym = this.getActiveGym();
    if (!gym || !gym.gymId) throw new Error('Active gym workspace not loaded yet.');
    if (isAtMemberLimit(gym, this.getMembers().length)) {
      throw new Error('Subscription tier member limit reached. Upgrade your plan before enrolling more members.');
    }
    const rawEmail = String(memberData.email || '').trim();
    if (rawEmail && !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(rawEmail)) {
      throw new Error('Please enter a valid member email address or leave email blank.');
    }
    const dobCheck = validateMemberDob(memberData.dateOfBirth || '');
    if (!dobCheck.valid) {
      throw new Error(dobCheck.error);
    }
    const kycCheck = normalizeAndMaskGovtId(memberData.idProofType || '', memberData.idProofNumber ?? memberData.idProofMasked ?? '');
    if (!kycCheck.valid) {
      throw new Error(kycCheck.error);
    }

    const existingNums = this.getMembers().map((m) => {
      const mDigits = String(m.memberId || '').replace(/\D/g, '');
      return mDigits ? parseInt(mDigits, 10) : 0;
    });
    const nextNum = Math.max(0, ...existingNums) + 1;
    const idPrefix = gym.branding?.memberIdPrefix || 'FP-';
    let memberId = `${idPrefix}${String(nextNum).padStart(5, '0')}`;

    const initialPaidPaise = Math.max(0, Math.round(Number(memberData.initialPaidPaise || 0)));
    const listFeePaise = Math.max(0, Math.round(Number(memberData.listFeePaise || memberData.totalFeePaise || memberData.currentSubscription?.fee || 0)));
    const resolvedDiscount = (memberData.promoCode || Number(memberData.manualDiscountPaise || 0) > 0)
      ? this._resolveCheckoutDiscount({
          basePricePaise: listFeePaise,
          planId: memberData.currentSubscription?.planId || '',
          promoCode: memberData.promoCode || '',
          manualDiscountPaise: Number(memberData.manualDiscountPaise || 0)
        })
      : {
          totalDiscountPaise: Math.max(0, Math.min(listFeePaise, Math.round(Number(memberData.currentSubscription?.discount || 0)))),
          cleanCode: this._normalizePromoCodeStr(memberData.currentSubscription?.promoCode || ''),
          appliedPromo: null,
          finalPricePaise: Math.max(0, listFeePaise - Math.max(0, Math.min(listFeePaise, Math.round(Number(memberData.currentSubscription?.discount || 0)))))
        };

    const totalFeePaise = memberData.currentSubscription
      ? resolvedDiscount.finalPricePaise
      : Math.max(0, Math.round(Number(memberData.totalFeePaise || 0)));

    const subPayload = memberData.currentSubscription
      ? {
          ...memberData.currentSubscription,
          fee: totalFeePaise,
          discount: resolvedDiscount.totalDiscountPaise,
          ...(resolvedDiscount.cleanCode ? { promoCode: resolvedDiscount.cleanCode } : {})
        }
      : null;

    const startingBalance = memberData.initialPaidPaise !== undefined
      ? Math.max(0, totalFeePaise - initialPaidPaise)
      : Math.max(0, Math.round(Number(memberData.totalOutstandingBalance || 0)));

    const rawMember = {
      fullName: memberData.fullName,
      phone: memberData.phone,
      email: rawEmail,
      gender: memberData.gender || 'male',
      dateOfBirth: dobCheck.dob,
      bloodGroup: BLOOD_GROUPS.includes(memberData.bloodGroup) ? memberData.bloodGroup : '',
      idProofType: kycCheck.idProofType,
      idProofMasked: kycCheck.idProofMasked,
      address: normalizeMemberAddress(memberData.address),
      photoUrl: memberData.photoUrl || '',
      notes: String(memberData.notes || '').slice(0, 500),
      trainerName: String(memberData.trainerName || '').slice(0, 100),
      goal: String(memberData.goal || '').slice(0, 150),
      lockerNumber: String(memberData.lockerNumber || '').trim().slice(0, 20),
      ptSessionsTotal: Math.max(0, Math.min(1000, Math.round(Number(memberData.ptSessionsTotal || 0)))),
      ptSessionsRemaining: Math.max(0, Math.min(1000, Math.round(Number(memberData.ptSessionsRemaining ?? memberData.ptSessionsTotal ?? 0)))),
      workoutPlan: String(memberData.workoutPlan || '').slice(0, 2000),
      dietPlan: String(memberData.dietPlan || '').slice(0, 2000),
      memberId,
      gymId: gym.gymId,
      phoneE164: normalizePhoneE164(memberData.phone),
      emailNormalized: normalizeEmail(rawEmail),
      joiningDate: memberData.joiningDate || new Date().toISOString().split('T')[0],
      status: 'active',
      currentSubscription: subPayload,
      upcomingSubscriptions: [],
      subscriptionHistory: [],
      totalOutstandingBalance: startingBalance,
      emergencyContact: memberData.emergencyContact || { name: '', phone: '', relation: 'Contact' },
      passSecret: memberData.passSecret
        ? String(memberData.passSecret).trim().slice(0, 64)
        : generateRandomHexSecret(16)
    };

    const newMember = this._normalizeMemberForWrite(rawMember, gym.gymId);
    this.data.members.unshift(newMember);
    this.recalculateAllMemberStatuses();
    let cleanMember = this._normalizeMemberForWrite(newMember, gym.gymId);
    Object.assign(newMember, cleanMember);

    try {
      if (isLiveFirebaseConfigured() && db && firebaseAuth?.currentUser) {
        const allocatedId = await runTransaction(db, async (tx) => {
          let candidateNum = nextNum;
          for (let attempt = 0; attempt < 20; attempt++) {
            const candidateId = `${idPrefix}${String(candidateNum).padStart(5, '0')}`;
            const memberDocRef = doc(db, 'members', `${gym.gymId}_${candidateId}`);
            const snap = await tx.get(memberDocRef);
            if (!snap.exists()) {
              cleanMember = this._normalizeMemberForWrite({ ...newMember, memberId: candidateId }, gym.gymId);
              tx.set(memberDocRef, this._sanitizeForFirestore(cleanMember));
              return candidateId;
            }
            candidateNum += 1;
          }
          throw new Error('Could not allocate a unique Member ID after multiple retries. Please retry.');
        });
        if (allocatedId !== memberId) {
          memberId = allocatedId;
          Object.assign(newMember, cleanMember);
        }
      } else {
        await this._fsSet('members', `${gym.gymId}_${memberId}`, cleanMember, false, true);
      }
    } catch (err) {
      if (isLiveFirebaseConfigured() && db && firebaseAuth?.currentUser) {
        await this._logPermissionDiag('setDoc', 'members', `${gym.gymId}_${memberId}`, cleanMember, err);
      }
      this.data.members = this.data.members.filter(m => !(m.memberId === memberId && m.gymId === gym.gymId));
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to enroll member in database.'));
    }

    const discAuditNote = resolvedDiscount.totalDiscountPaise > 0
      ? ` (Discount ₹${(resolvedDiscount.totalDiscountPaise / 100).toLocaleString('en-IN')}${resolvedDiscount.cleanCode ? ` via ${resolvedDiscount.cleanCode}` : ''})`
      : '';
    this.logAudit('MEMBER_CREATED', `Registered member ${newMember.fullName} (${memberId})${discAuditNote}`);

    if (resolvedDiscount.appliedPromo) {
      await this._consumePromoUsage(resolvedDiscount.appliedPromo);
    }

    if (initialPaidPaise > 0) {
      await this.recordPayment({
        memberId,
        amount: initialPaidPaise,
        method: memberData.initialPaymentMethod || 'Cash',
        reference: String(memberData.initialPaymentRef || 'ENROLLMENT').trim().slice(0, 100) || 'ENROLLMENT',
        notes: `Initial enrollment fee (${newMember.currentSubscription?.planName || 'Membership'})${discAuditNote}`,
        subscriptionId: newMember.currentSubscription?.subscriptionId || null,
        promoCode: resolvedDiscount.cleanCode,
        discountAmount: resolvedDiscount.totalDiscountPaise,
        adjustDues: false,
        skipMemberSync: true
      });
    } else {
      this.save();
    }

    return newMember;
  }

  async updateMember(memberId, updates) {
    const member = this.getMemberById(memberId);
    if (!member) return null;
    const curRole = this.data.currentUser?.role || 'guest';
    const trainerAllowed = ['lockerNumber', 'trainerName', 'goal', 'workoutPlan', 'dietPlan', 'notes', 'ptSessionsRemaining', 'emergencyContact', 'address'];

    let scopedUpdates = updates || {};
    if (curRole === 'member') {
      if (member.memberId !== this.data.currentUser?.memberId) {
        throw new Error('Permission denied: members can only update their own profile.');
      }
      const keys = Object.keys(scopedUpdates);
      if (keys.some((k) => k !== 'photoUrl')) {
        throw new Error('Permission denied: members can only update their own profile photo.');
      }
      scopedUpdates = { photoUrl: scopedUpdates.photoUrl };
    } else if (curRole === 'trainer') {
      if ('ptSessionsTotal' in scopedUpdates && Number(scopedUpdates.ptSessionsTotal) !== Number(member.ptSessionsTotal || 0)) {
        throw new Error('Permission denied: trainers cannot modify total PT session allocations.');
      }
      scopedUpdates = Object.fromEntries(
        trainerAllowed.filter((k) => k in scopedUpdates).map((k) => [k, scopedUpdates[k]])
      );
    } else if (!['super_admin', 'gym_owner', 'receptionist'].includes(curRole)) {
      throw new Error('Permission denied: unauthorized role for member update.');
    }

    if (scopedUpdates.email !== undefined) {
      const em = String(scopedUpdates.email || '').trim();
      if (em && !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(em)) {
        throw new Error('Please enter a valid email address or leave email blank.');
      }
    }
    if (scopedUpdates.dateOfBirth !== undefined) {
      const dobCheck = validateMemberDob(scopedUpdates.dateOfBirth);
      if (!dobCheck.valid) throw new Error(dobCheck.error);
      scopedUpdates.dateOfBirth = dobCheck.dob;
    }
    if (scopedUpdates.idProofType !== undefined || scopedUpdates.idProofNumber !== undefined || scopedUpdates.idProofMasked !== undefined) {
      const nextType = scopedUpdates.idProofType ?? member.idProofType ?? '';
      const rawIdVal = scopedUpdates.idProofNumber !== undefined
        ? scopedUpdates.idProofNumber
        : (scopedUpdates.idProofMasked ?? member.idProofMasked ?? '');
      const kycCheck = normalizeAndMaskGovtId(nextType, rawIdVal);
      if (!kycCheck.valid) throw new Error(kycCheck.error);
      scopedUpdates.idProofType = kycCheck.idProofType;
      scopedUpdates.idProofMasked = kycCheck.idProofMasked;
      delete scopedUpdates.idProofNumber;
    }
    if (scopedUpdates.address !== undefined) {
      scopedUpdates.address = normalizeMemberAddress(scopedUpdates.address);
    }
    if (scopedUpdates.bloodGroup !== undefined) {
      scopedUpdates.bloodGroup = BLOOD_GROUPS.includes(scopedUpdates.bloodGroup) ? scopedUpdates.bloodGroup : '';
    }
    const prevSnapshot = JSON.parse(JSON.stringify(member));
    Object.assign(member, scopedUpdates);
    if (scopedUpdates.phone !== undefined) member.phoneE164 = normalizePhoneE164(scopedUpdates.phone);
    if (scopedUpdates.email !== undefined) member.emailNormalized = normalizeEmail(scopedUpdates.email);
    const cleanMember = this._normalizeMemberForWrite(member, member.gymId);
    Object.assign(member, cleanMember);
    try {
      if (curRole === 'member') {
        await this._fsUpdate('members', `${member.gymId}_${member.memberId}`, { photoUrl: cleanMember.photoUrl }, true);
      } else if (curRole === 'trainer') {
        const trainerPatch = {};
        trainerAllowed.forEach((k) => {
          if (k in scopedUpdates) trainerPatch[k] = cleanMember[k];
        });
        if (Object.keys(trainerPatch).length > 0) {
          await this._fsUpdate('members', `${member.gymId}_${member.memberId}`, trainerPatch, true);
        }
      } else {
        await this._fsSet('members', `${member.gymId}_${member.memberId}`, cleanMember, false, true);
      }
    } catch (err) {
      Object.keys(member).forEach((k) => { if (!(k in prevSnapshot)) delete member[k]; });
      Object.assign(member, prevSnapshot);
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to save member profile.'));
    }
    this.logAudit('MEMBER_UPDATED', `Updated member ${member.fullName} (${memberId})`);
    this.save();
    return member;
  }

  findLockerConflicts(lockerNumber, excludeMemberId = '') {
    const clean = String(lockerNumber || '').trim().replace(/^#/, '').toLowerCase();
    if (!clean) return [];
    return this.getMembers().filter(m =>
      m.memberId !== excludeMemberId &&
      m.status !== 'inactive' &&
      String(m.lockerNumber || '').trim().replace(/^#/, '').toLowerCase() === clean
    );
  }

  async consumePtSession(memberId, note = '') {
    const role = this.data.currentUser?.role || 'guest';
    if (!['super_admin', 'gym_owner', 'receptionist', 'trainer'].includes(role)) {
      throw new Error('Only coaches or front-desk staff can log a PT session.');
    }
    const member = this.getMemberById(memberId);
    if (!member) throw new Error('Member not found');
    const rem = Math.max(0, Math.round(Number(member.ptSessionsRemaining || 0)));
    const tot = Math.max(rem, Math.round(Number(member.ptSessionsTotal || 0)));
    if (rem <= 0) {
      throw new Error(`${member.fullName} has 0 PT sessions remaining. Sell a PT Pack in POS Billing first.`);
    }
    const nextRem = rem - 1;
    member.ptSessionsRemaining = nextRem;
    try {
      await this._fsUpdate('members', `${member.gymId}_${member.memberId}`, { ptSessionsRemaining: nextRem }, true);
    } catch (err) {
      member.ptSessionsRemaining = rem;
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to deduct PT session.'));
    }
    await this._sendAutoDeskMessage(
      member.memberId,
      `PT Session Completed (${nextRem}/${tot} sessions remaining)${note ? ` — ${note}` : ''}`,
      member.fullName
    );
    this.logAudit('PT_SESSION_LOGGED', `Logged 1 PT session for ${member.fullName} (${nextRem}/${tot} left)`);
    this.save();
    return { ptSessionsRemaining: nextRem, ptSessionsTotal: tot };
  }

  async deactivateMember(memberId, reason = 'Deactivated by staff') {
    const member = this.getMemberById(memberId);
    if (!member) return false;
    const prevSnapshot = JSON.parse(JSON.stringify(member));
    member.status = 'inactive';
    const cleanMember = this._normalizeMemberForWrite(member, member.gymId);
    Object.assign(member, cleanMember);
    try {
      await this._fsSet('members', `${member.gymId}_${member.memberId}`, cleanMember, false, true);
    } catch (err) {
      Object.assign(member, prevSnapshot);
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to deactivate member.'));
    }
    this.logAudit('MEMBER_DEACTIVATED', `Deactivated ${member.fullName} (${memberId}): ${reason}`);
    this.save();
    return true;
  }

  async reactivateMember(memberId) {
    const member = this.getMemberById(memberId);
    if (!member) return false;
    const prevSnapshot = JSON.parse(JSON.stringify(member));
    member.status = 'active';
    const cleanMember = this._normalizeMemberForWrite(member, member.gymId);
    Object.assign(member, cleanMember);
    try {
      await this._fsSet('members', `${member.gymId}_${member.memberId}`, cleanMember, false, true);
    } catch (err) {
      Object.assign(member, prevSnapshot);
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to reactivate member.'));
    }
    this.logAudit('MEMBER_REACTIVATED', `Reactivated ${member.fullName} (${memberId})`);
    this.save();
    return true;
  }

  // Subscriptions & Renewal Flow
  async _sendAutoDeskMessage(memberId, body, memberName = '') {
    if (!memberId || !body) return null;
    try {
      return await this.sendMessage({ memberId, body, memberName });
    } catch (err) {
      console.warn('Auto desk confirmation message skipped:', err?.message || err);
      return null;
    }
  }

  async renewSubscription({ memberId, planId, discountPaise = 0, promoCode = '', paidPaise = 0, paymentMode = 'UPI', reference = '', notes = '', activationMode = 'queue' }) {
    this._assertDeskFinancialAuthority('renew subscriptions');
    const member = this.getMemberById(memberId);
    if (!member) throw new Error('Member not found');
    const plan = this.data.plans.find(p => p.planId === planId && p.gymId === member.gymId);
    if (!plan) throw new Error('Plan not found for this gym');

    const prevSnapshot = JSON.parse(JSON.stringify(member));
    const todayStr = this._getLocalTodayYMD();
    const curSub = member.currentSubscription;
    const hasUnexpiredCurrent = Boolean(
      curSub &&
      curSub.endDate &&
      curSub.status !== 'expired' &&
      curSub.status !== 'cancelled' &&
      curSub.endDate >= todayStr
    );
    const shouldQueue = activationMode === 'queue' && hasUnexpiredCurrent;

    let newStart = todayStr;
    if (shouldQueue) {
      const existingUpcoming = Array.isArray(member.upcomingSubscriptions) ? member.upcomingSubscriptions : [];
      const latestEnd = [curSub, ...existingUpcoming]
        .filter(s => s && s.endDate && s.endDate >= todayStr)
        .reduce((max, s) => (s.endDate > max ? s.endDate : max), curSub.endDate);
      newStart = this.calculateEndDate(latestEnd, 0, 1);
    }

    const newEnd = this.calculateEndDateByUnit(newStart, plan.durationValue, plan.durationUnit);
    const planPrice = Math.max(0, Math.round(Number(plan.price || 0)));
    const resolvedDiscount = this._resolveCheckoutDiscount({
      basePricePaise: planPrice,
      planId: plan.planId,
      promoCode,
      manualDiscountPaise: discountPaise
    });
    const discount = resolvedDiscount.totalDiscountPaise;
    const paid = Math.max(0, Math.round(Number(paidPaise || 0)));
    const finalFee = resolvedDiscount.finalPricePaise;

    const [sy, sm, sd] = newStart.split('-').map(Number);
    const [ey, em, ed] = newEnd.split('-').map(Number);
    const daysRemaining = Math.max(0, Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86400000));

    const newSubEntry = {
      subscriptionId: this._makeId('sub', member.gymId),
      planId: plan.planId,
      planName: plan.name,
      startDate: newStart,
      endDate: newEnd,
      fee: finalFee,
      discount,
      ...(resolvedDiscount.cleanCode ? { promoCode: resolvedDiscount.cleanCode } : {}),
      status: shouldQueue ? 'scheduled' : 'active',
      daysRemaining
    };

    member.status = 'active';
    if (!Array.isArray(member.upcomingSubscriptions)) member.upcomingSubscriptions = [];
    if (!Array.isArray(member.subscriptionHistory)) member.subscriptionHistory = [];

    if (shouldQueue) {
      member.upcomingSubscriptions.push(newSubEntry);
      member.upcomingSubscriptions.sort((a, b) => String(a.startDate || '').localeCompare(String(b.startDate || '')));
    } else {
      if (member.currentSubscription) {
        const archived = this._normalizeSubscriptionMap(member.currentSubscription, member.gymId);
        if (archived) member.subscriptionHistory.unshift(archived);
      }
      member.currentSubscription = newSubEntry;
    }

    const existingBalance = Math.max(0, Math.round(Number(member.totalOutstandingBalance || 0)));
    if (paid <= finalFee) {
      member.totalOutstandingBalance = existingBalance + (finalFee - paid);
    } else {
      // Excess collected above renewal fee settles prior pending dues cleanly
      member.totalOutstandingBalance = Math.max(0, existingBalance - (paid - finalFee));
    }

    this.recalculateAllMemberStatuses();
    const cleanMember = this._normalizeMemberForWrite(member, member.gymId);
    Object.assign(member, cleanMember);

    // Commit member document FIRST so no phantom receipt is created if member update rejects
    try {
      await this._fsSet('members', `${member.gymId}_${member.memberId}`, cleanMember, false, true);
    } catch (err) {
      Object.keys(member).forEach((k) => { if (!(k in prevSnapshot)) delete member[k]; });
      Object.assign(member, prevSnapshot);
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to renew member subscription in database.'));
    }

    if (resolvedDiscount.appliedPromo) {
      await this._consumePromoUsage(resolvedDiscount.appliedPromo);
    }

    const discNote = discount > 0
      ? ` • Discount ₹${(discount / 100).toLocaleString('en-IN')}${resolvedDiscount.cleanCode ? ` (${resolvedDiscount.cleanCode})` : ''}`
      : '';
    const customNote = String(notes || '').trim();
    const receiptNotes = customNote
      ? `${customNote}${discNote}`
      : `${shouldQueue ? 'Queued renewal' : 'Plan activated'}: ${plan.name} (${newStart} to ${newEnd})${discNote}`;

    // Record payment without overwriting dues or racing member write
    let receipt = null;
    if (paid > 0) {
      try {
        receipt = await this.recordPayment({
          memberId: member.memberId,
          amount: paid,
          method: paymentMode,
          reference: reference || 'RENEWAL-DIRECT',
          notes: receiptNotes,
          subscriptionId: newSubEntry.subscriptionId,
          promoCode: resolvedDiscount.cleanCode,
          discountAmount: discount,
          adjustDues: false,
          skipMemberSync: true,
          suppressChatConfirm: true
        });
      } catch (payErr) {
        // Attempt best-effort rollback of member so ledger & membership stay consistent
        Object.keys(member).forEach((k) => { if (!(k in prevSnapshot)) delete member[k]; });
        Object.assign(member, prevSnapshot);
        await this._fsSet('members', `${member.gymId}_${member.memberId}`, this._normalizeMemberForWrite(prevSnapshot, member.gymId), false, false);
        this.save();
        throw payErr;
      }
    }

    const recParams = new URLSearchParams({
      type: shouldQueue ? 'queued' : 'activated',
      plan: plan.name,
      start: newStart,
      end: newEnd,
      amt: String(paid)
    });
    if (receipt?.receiptNo) recParams.set('rec', receipt.receiptNo);

    const statusLine = shouldQueue
      ? `Scheduled After Current Plan: ${newStart} → ${newEnd} (will continue automatically when current plan ends)`
      : `Active Validity: ${newStart} → ${newEnd}`;
    const payLine = receipt
      ? `Paid: ₹${(paid / 100).toLocaleString('en-IN')} (${paymentMode}) • Receipt: ${receipt.receiptNo}`
      : `Recorded without immediate payment (Dues balance: ₹${(member.totalOutstandingBalance / 100).toLocaleString('en-IN')})`;

    await this._sendAutoDeskMessage(
      member.memberId,
      `${shouldQueue ? 'Renewal Scheduled' : 'Plan Activated'}: ${plan.name}\n${statusLine}\n${payLine}\n[POS_REC:${recParams.toString()}]`,
      member.fullName
    );

    this.logAudit(
      shouldQueue ? 'PLAN_QUEUED' : 'PLAN_RENEWED',
      `${shouldQueue ? 'Queued' : 'Renewed'} ${plan.name} for ${member.fullName} (${newStart} to ${newEnd})${discNote}`
    );
    this.save();
    return { subscription: newSubEntry, receipt, queued: shouldQueue };
  }

  async freezeSubscription(memberId, { days = 14, reason = 'Travel / Medical freeze' } = {}) {
    const member = this.getMemberById(memberId);
    if (!member || !member.currentSubscription) {
      throw new Error('Member has no subscription to freeze.');
    }
    const sub = member.currentSubscription;
    if (sub.status === 'expired') {
      throw new Error('Cannot freeze an expired membership.');
    }
    if (sub.status === 'frozen') {
      throw new Error('Membership is already frozen.');
    }
    const prevSnapshot = JSON.parse(JSON.stringify(member));
    const freezeDays = Math.max(1, Math.min(365, parseInt(days, 10) || 14));
    const todayStr = new Date().toISOString().split('T')[0];
    const frozenUntil = this.calculateEndDate(todayStr, 0, freezeDays);
    const extendedEnd = this.calculateEndDate(sub.endDate, 0, freezeDays);

    sub.status = 'frozen';
    sub.frozenAt = todayStr;
    sub.frozenUntil = frozenUntil;
    sub.freezeDays = freezeDays;
    sub.freezeReason = String(reason || '').trim().slice(0, 200) || 'Requested freeze';
    sub.endDate = extendedEnd;

    this.recalculateAllMemberStatuses();
    const cleanMember = this._normalizeMemberForWrite(member, member.gymId);
    Object.assign(member, cleanMember);
    try {
      await this._fsSet('members', `${member.gymId}_${member.memberId}`, cleanMember, false, true);
    } catch (err) {
      Object.assign(member, prevSnapshot);
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to freeze membership.'));
    }
    this.logAudit('PLAN_FROZEN', `Froze ${member.fullName} (${memberId}) for ${freezeDays}d until ${frozenUntil}`);
    this.save();
    return member;
  }

  async resumeSubscription(memberId) {
    const member = this.getMemberById(memberId);
    if (!member || !member.currentSubscription || member.currentSubscription.status !== 'frozen') {
      throw new Error('Membership is not currently frozen.');
    }
    const prevSnapshot = JSON.parse(JSON.stringify(member));
    const sub = member.currentSubscription;
    // If resumed early, reclaim unused frozen days cleanly
    if (sub.frozenAt) {
      const startFrozen = new Date(`${sub.frozenAt}T00:00:00`);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const usedDays = Math.max(0, Math.round((today - startFrozen) / 86400000));
      const plannedDays = Number(sub.freezeDays || 0);
      const unusedDays = Math.max(0, plannedDays - usedDays);
      if (unusedDays > 0 && sub.endDate) {
        const adjEnd = new Date(`${sub.endDate}T00:00:00`);
        adjEnd.setDate(adjEnd.getDate() - unusedDays);
        sub.endDate = adjEnd.toISOString().split('T')[0];
      }
    }
    sub.status = 'active';
    sub.frozenAt = '';
    sub.frozenUntil = '';
    sub.freezeDays = 0;
    sub.freezeReason = '';

    this.recalculateAllMemberStatuses();
    const cleanMember = this._normalizeMemberForWrite(member, member.gymId);
    Object.assign(member, cleanMember);
    try {
      await this._fsSet('members', `${member.gymId}_${member.memberId}`, cleanMember, false, true);
    } catch (err) {
      Object.assign(member, prevSnapshot);
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to resume membership.'));
    }
    this.logAudit('PLAN_RESUMED', `Resumed membership for ${member.fullName} (${memberId})`);
    this.save();
    return member;
  }

  // Attendance Check-In, Stay Timer & Check-Out
  async checkInMember(memberId, overrideReason = '', options = {}) {
    const member = this.getMemberById(memberId);
    if (!member) throw new Error('Member not found');
    if (member.status === 'inactive') {
      throw new Error(`Member ${member.fullName} is deactivated. Reactivate profile in Members Directory first.`);
    }
    if (member.currentSubscription?.status === 'frozen') {
      throw new Error(`Membership is frozen until ${member.currentSubscription.frozenUntil || 'resume'}. Resume plan in Members Directory first.`);
    }

    const selfService = Boolean(options?.selfService);
    const gym = this.getActiveGym();
    if (selfService) {
      if (!hasFeature('memberSelfCheckIn', gym) || !gym.settings?.allowMemberSelfCheckIn) {
        throw new Error('Member Self Check-In is disabled in Gym Settings.');
      }
      if (overrideReason) {
        throw new Error('Members cannot authorize supervisor overrides.');
      }
      const maxCap = Number(gym.settings?.gymMaxCapacity ?? 0);
      if (maxCap > 0) {
        const activeFloorCount = this.data.attendance.filter(
          a => a.gymId === gym.gymId && a.status === 'active'
        ).length;
        if (activeFloorCount >= maxCap) {
          throw new Error(`Gym floor is at full capacity (${activeFloorCount}/${maxCap}). Check in at the front desk.`);
        }
      }
    }

    const nowMs = Date.now();
    const todayStr = this._getLocalTodayYMD();

    // Prevent opening a second simultaneous floor session
    const activeOpenSession = this.data.attendance.find(
      a => a.gymId === gym.gymId && a.memberId === memberId && a.status === 'active'
    );
    if (activeOpenSession) {
      throw new Error(`${member.fullName} is already on the gym floor (in since ${activeOpenSession.checkInTime}). Please Check Out first.`);
    }

    // Prevent duplicate check-in today when multi-visit is off
    if (!gym.settings?.allowMultipleDailyCheckIns) {
      const alreadyCheckedIn = this.data.attendance.some(
        a => a.gymId === gym.gymId && a.memberId === memberId && a.dateString === todayStr
      );
      if (alreadyCheckedIn) {
        throw new Error(`Member ${member.fullName} has already checked in today!`);
      }
    }

    // Check expiry or cancelled plan
    const subStatus = member.currentSubscription?.status;
    if (overrideReason && member.currentSubscription && (subStatus === 'active' || subStatus === 'expiring_soon')) {
      throw new Error(`Override is not needed: ${member.fullName}'s membership is already active.`);
    }
    if (!member.currentSubscription || subStatus === 'expired' || subStatus === 'cancelled') {
      if (selfService) {
        throw new Error('Active membership required for gate entry. Renew in Plans or ask reception.');
      }
      if (gym.settings?.allowExpiredCheckInOverride === false && !['gym_owner', 'super_admin'].includes(this.data.currentUser?.role || '')) {
        throw new Error('Desk expiry overrides are disabled in Gym Settings. Ask the Gym Owner or renew membership.');
      }
      if (!overrideReason) {
        throw new Error('Membership expired or inactive. Front-desk supervisor override reason required.');
      }
    }

    const memberPlan = member.currentSubscription?.planId
      ? this.getPlans().find(pl => pl.planId === member.currentSubscription.planId)
      : null;
    const mode = normalizeSessionTrackingMode(gym.settings?.sessionTrackingMode);
    const plannedDurationMinutes = resolvePlanSessionLimitMinutes(memberPlan, gym);
    const cleanOverride = selfService ? '' : String(overrideReason || '').slice(0, 300);
    const timeLabel = new Date(nowMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const methodLabel = selfService
      ? (options?.method || 'Self Check-In QR')
      : (cleanOverride ? 'Staff Override' : (options?.method || 'Front Desk Terminal'));

    const checkInRecord = {
      attendanceId: this._makeId('att', gym.gymId),
      gymId: gym.gymId,
      memberId: member.memberId,
      memberName: String(member.fullName || 'Member').slice(0, 100),
      checkInTime: timeLabel,
      checkInTimestamp: nowMs,
      dateString: todayStr,
      recordedBy: String(selfService ? member.fullName : (this.data.currentUser?.fullName || 'Reception')).slice(0, 100),
      overrideUsed: Boolean(cleanOverride),
      overrideReason: cleanOverride,
      method: String(methodLabel).slice(0, 60),
      status: (mode === 'off' && !selfService) ? 'checked_out' : 'active',
      checkOutTime: (mode === 'off' && !selfService) ? timeLabel : '',
      checkOutTimestamp: (mode === 'off' && !selfService) ? nowMs : 0,
      durationMinutes: 0,
      plannedDurationMinutes,
      extendedMinutes: 0,
      checkedOutBy: '',
      autoClosed: false
    };

    this.data.attendance.unshift(checkInRecord);
    try {
      await this._fsSet('attendance', checkInRecord.attendanceId, checkInRecord, false, true);
    } catch (err) {
      this.data.attendance = this.data.attendance.filter(a => a.attendanceId !== checkInRecord.attendanceId);
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to log attendance check-in.'));
    }
    this.logAudit('CHECK_IN', `${selfService ? 'Self check-in' : 'Check-in'} for ${member.fullName}${cleanOverride ? ` (Override: ${cleanOverride})` : ''}`);
    this.save();
    return checkInRecord;
  }

  async checkOutMember(attendanceIdOrMemberId, { auto = false, checkedOutBy = '' } = {}) {
    const gym = this.getActiveGym();
    if (!gym || !gym.gymId) throw new Error('Active gym workspace not loaded.');

    const att = this.data.attendance.find(
      a => a.gymId === gym.gymId && a.attendanceId === attendanceIdOrMemberId
    ) || this.data.attendance.find(
      a => a.gymId === gym.gymId && a.memberId === attendanceIdOrMemberId && a.status === 'active'
    );
    if (!att) throw new Error('No active floor session found to check out.');
    if (att.status !== 'active') return att;

    const prevSnapshot = JSON.parse(JSON.stringify(att));
    const nowMs = Date.now();
    const todayStr = this._getLocalTodayYMD();
    const checkInTs = Number(att.checkInTimestamp || 0);
    const plannedMins = Math.max(0, Math.round(Number(att.plannedDurationMinutes || 0)));
    const extMins = Math.max(0, Math.round(Number(att.extendedMinutes || 0)));
    const autoHoursMins = Math.max(60, Math.round(Number(gym.settings?.autoCheckoutHours ?? 4) * 60));

    let durationMinutes = 1;
    let checkOutTs = nowMs;
    if (checkInTs > 0) {
      const rawMins = Math.max(1, Math.round((nowMs - checkInTs) / 60000));
      if (auto && att.dateString && att.dateString < todayStr) {
        durationMinutes = plannedMins > 0 ? (plannedMins + extMins) : Math.min(120, autoHoursMins);
        checkOutTs = checkInTs + durationMinutes * 60000;
      } else {
        durationMinutes = Math.min(1440, rawMins);
      }
    }

    const patch = {
      status: auto ? 'auto_closed' : 'checked_out',
      checkOutTime: new Date(checkOutTs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      checkOutTimestamp: checkOutTs,
      durationMinutes,
      checkedOutBy: String(checkedOutBy || (auto ? 'System Auto-Close' : (this.data.currentUser?.fullName || 'Member'))).slice(0, 100),
      autoClosed: Boolean(auto)
    };
    Object.assign(att, patch);

    try {
      await this._fsUpdate('attendance', att.attendanceId, patch, true);
    } catch (err) {
      Object.assign(att, prevSnapshot);
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to log member check-out.'));
    }

    this.logAudit(
      auto ? 'AUTO_CHECK_OUT' : 'CHECK_OUT',
      `${auto ? 'Auto closed' : 'Checked out'} ${att.memberName} after ${durationMinutes}m`
    );
    this.save();
    return att;
  }

  async extendAttendanceSession(attendanceId, extraMinutes = 30) {
    const role = this.data.currentUser?.role || 'guest';
    if (!['super_admin', 'gym_owner', 'receptionist', 'trainer'].includes(role)) {
      throw new Error('Only gym staff or coach can extend an active session.');
    }
    const gym = this.getActiveGym();
    const att = this.data.attendance.find(a => a.gymId === gym.gymId && a.attendanceId === attendanceId);
    if (!att || att.status !== 'active') throw new Error('Active floor session not found.');

    const addMins = Math.max(5, Math.min(120, Math.round(Number(extraMinutes) || 30)));
    const nextExt = Math.min(240, Math.max(0, Math.round(Number(att.extendedMinutes || 0))) + addMins);
    const prevExt = att.extendedMinutes || 0;
    att.extendedMinutes = nextExt;

    try {
      await this._fsUpdate('attendance', att.attendanceId, { extendedMinutes: nextExt }, true);
    } catch (err) {
      att.extendedMinutes = prevExt;
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to extend workout session.'));
    }

    this.logAudit('SESSION_EXTENDED', `Extended ${att.memberName}'s gym slot by +${addMins}m`);
    this.save();
    return att;
  }

  getActiveFloorAttendance(gymId = this.data.activeGymId) {
    return this.data.attendance.filter(a => a.gymId === gymId && a.status === 'active');
  }

  async reconcileStaleAttendanceSessions() {
    const role = this.data.currentUser?.role || 'guest';
    if (!['super_admin', 'gym_owner', 'receptionist', 'trainer'].includes(role)) return 0;
    const nowMs = Date.now();
    if (this._lastAttendanceReconcileAt && (nowMs - this._lastAttendanceReconcileAt) < 60000) return 0;
    this._lastAttendanceReconcileAt = nowMs;

    const gym = this.getActiveGym();
    if (!gym || !gym.gymId) return 0;
    const todayStr = this._getLocalTodayYMD();
    const fallbackAutoMins = Math.max(60, Math.min(1440, Math.round(Number(gym.settings?.autoCheckoutHours ?? 4) * 60)));

    const stale = this.data.attendance.filter(att => {
      if (att.gymId !== gym.gymId || att.status !== 'active') return false;
      if (att.dateString && att.dateString < todayStr) return true;
      const checkInTs = Number(att.checkInTimestamp || 0);
      if (checkInTs <= 0) return false;
      const planned = Math.max(0, Math.round(Number(att.plannedDurationMinutes || 0)));
      const ext = Math.max(0, Math.round(Number(att.extendedMinutes || 0)));
      const cutoffMins = planned > 0 ? Math.max(planned + ext + 45, fallbackAutoMins) : fallbackAutoMins;
      return (nowMs - checkInTs) >= cutoffMins * 60000;
    });

    let closedCount = 0;
    for (const att of stale) {
      try {
        await this.checkOutMember(att.attendanceId, { auto: true, checkedOutBy: 'System Auto-Close' });
        closedCount++;
      } catch (_) {
        // Ignore transient offline/rule failures during background cleanup
      }
    }
    return closedCount;
  }

  getTodayAttendance() {
    const todayStr = this._getLocalTodayYMD();
    const gymId = this.data.activeGymId;
    return this.data.attendance.filter(a => a.gymId === gymId && a.dateString === todayStr);
  }

  getAttendanceHistory(filterMemberId = null, dateRange = null) {
    let list = this.data.attendance.filter(a => a.gymId === this.data.activeGymId);
    if (filterMemberId) list = list.filter(a => a.memberId === filterMemberId);
    if (dateRange && dateRange.start) list = list.filter(a => a.dateString >= dateRange.start);
    if (dateRange && dateRange.end) list = list.filter(a => a.dateString <= dateRange.end);
    return list;
  }

  getAtRiskMembers(daysThreshold = 14) {
    const gymId = this.data.activeGymId;
    const todayStr = this._getLocalTodayYMD();
    const todayMs = Date.parse(`${todayStr}T00:00:00Z`);
    const latestVisitByMember = new Map();
    for (const att of this.data.attendance) {
      if (att.gymId !== gymId || !att.dateString) continue;
      const prev = latestVisitByMember.get(att.memberId);
      if (!prev || att.dateString > prev) latestVisitByMember.set(att.memberId, att.dateString);
    }

    const atRisk = [];
    for (const m of this.getMembers()) {
      const subSt = m.currentSubscription?.status;
      if (m.status !== 'active' || (subSt !== 'active' && subSt !== 'expiring_soon')) continue;
      const lastVisitDate = latestVisitByMember.get(m.memberId) || '';
      const anchorDate = lastVisitDate || this.parseDateYMD(m.joiningDate) || '';
      if (!anchorDate) continue;
      const anchorMs = Date.parse(`${anchorDate}T00:00:00Z`);
      if (!Number.isFinite(anchorMs)) continue;
      const daysAbsent = Math.floor((todayMs - anchorMs) / 86400000);
      if (daysAbsent >= daysThreshold) {
        atRisk.push({ member: m, daysAbsent, lastVisitDate });
      }
    }
    return atRisk.sort((a, b) => b.daysAbsent - a.daysAbsent);
  }

  getAttendanceAnalytics(dateRange = null) {
    const records = this.getAttendanceHistory(null, dateRange);
    const completed = records.filter(a => a.status === 'checked_out' && Number(a.durationMinutes || 0) > 0);
    const autoClosed = records.filter(a => a.status === 'auto_closed');
    const activeNow = records.filter(a => a.status === 'active');
    const totalDur = completed.reduce((sum, a) => sum + Number(a.durationMinutes || 0), 0);
    const avgDurationMinutes = completed.length > 0 ? Math.round(totalDur / completed.length) : 0;

    const bucketDefs = [
      { id: 'early', label: '05–08 AM', min: 5, max: 7 },
      { id: 'morning', label: '08–12 PM', min: 8, max: 11 },
      { id: 'afternoon', label: '12–04 PM', min: 12, max: 15 },
      { id: 'evening', label: '04–08 PM', min: 16, max: 19 },
      { id: 'night', label: '08–11 PM', min: 20, max: 23 }
    ].map(b => ({ ...b, count: 0 }));

    for (const att of records) {
      let hr = -1;
      if (Number(att.checkInTimestamp || 0) > 0) {
        hr = new Date(Number(att.checkInTimestamp)).getHours();
      } else if (att.checkInTime) {
        const m = String(att.checkInTime).match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
        if (m) {
          hr = parseInt(m[1], 10);
          const mer = (m[3] || '').toUpperCase();
          if (mer === 'PM' && hr < 12) hr += 12;
          if (mer === 'AM' && hr === 12) hr = 0;
        }
      }
      if (hr >= 0) {
        const bucket = bucketDefs.find(b => hr >= b.min && hr <= b.max) || bucketDefs[bucketDefs.length - 1];
        bucket.count += 1;
      }
    }

    const peak = bucketDefs.reduce((best, cur) => (cur.count > best.count ? cur : best), bucketDefs[0]);
    return {
      totalVisits: records.length,
      completedSessions: completed.length,
      autoClosedCount: autoClosed.length,
      activeNowCount: activeNow.length,
      avgDurationMinutes,
      hourlyBuckets: bucketDefs,
      peakHourLabel: peak && peak.count > 0 ? peak.label : '—',
      peakHourCount: peak ? peak.count : 0
    };
  }

  // Helper: parse ISO YYYY-MM-DD, "2025-12-28 11:30 AM", DD/MM/YYYY, or MM/DD/YYYY into YYYY-MM-DD
  parseDateYMD(dateStr) {
    const raw = String(dateStr || '').trim();
    if (!raw) return '';
    const isoMatch = raw.match(/^(\d{4}-\d{2}-\d{2})/);
    if (isoMatch) return isoMatch[1];
    const slashMatch = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (slashMatch) {
      const a = parseInt(slashMatch[1], 10);
      const b = parseInt(slashMatch[2], 10);
      const y = slashMatch[3];
      // Disambiguate MM/DD/YYYY (e.g. 11/27/2026) vs DD/MM/YYYY (e.g. 27/11/2026)
      const month = b > 12 && a <= 12 ? a : b;
      const day = b > 12 && a <= 12 ? b : a;
      if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      }
    }
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().split('T')[0];
    }
    return '';
  }

  async recordAddOnSale({ memberId, itemName, amountPaise, method = 'UPI', reference = '', notes = '', ptCredits = 0, lockerNumber = '' }) {
    this._assertDeskFinancialAuthority('process retail & add-on sales');
    const gym = this.getActiveGym();
    if (!gym || !gym.gymId) throw new Error('Active gym workspace not loaded yet.');
    const member = this.getMemberById(memberId);
    if (!member) throw new Error('Member not found');

    const credits = Math.max(0, Math.min(500, Math.round(Number(ptCredits || 0))));
    const cleanLocker = String(lockerNumber || '').trim().slice(0, 20);
    const label = String(itemName || 'Add-On / Retail').trim().slice(0, 120);
    const receiptNotes = `${label} (Add-On)${credits > 0 ? ` (+${credits} PT Sessions)` : ''}${cleanLocker ? ` (Locker ${cleanLocker})` : ''}${notes ? ` • ${notes}` : ''}`;

    const receipt = await this.recordPayment({
      memberId,
      amount: amountPaise,
      method,
      reference,
      notes: receiptNotes,
      subscriptionId: null,
      adjustDues: false,
      skipMemberSync: true,
      suppressChatConfirm: true
    });

    if (credits > 0 || cleanLocker) {
      const nextTot = Math.min(1000, Math.max(0, Math.round(Number(member.ptSessionsTotal || 0))) + credits);
      const nextRem = Math.min(1000, Math.max(0, Math.round(Number(member.ptSessionsRemaining || 0))) + credits);
      const patch = {};
      if (credits > 0) {
        patch.ptSessionsTotal = nextTot;
        patch.ptSessionsRemaining = nextRem;
      }
      if (cleanLocker) {
        patch.lockerNumber = cleanLocker;
      }
      await this.updateMember(member.memberId, patch);
    }

    await this._sendAutoDeskMessage(
      member.memberId,
      `Add-On Confirmed: ${label} — ₹${(receipt.amount / 100).toLocaleString('en-IN')} (${receipt.method})\nReceipt: ${receipt.receiptNo}${credits > 0 ? `\nUpdated PT Balance: ${member.ptSessionsRemaining}/${member.ptSessionsTotal} sessions` : ''}${cleanLocker ? `\nAssigned Locker: ${cleanLocker}` : ''}`,
      member.fullName
    );
    this.logAudit('ADDON_SOLD', `Sold "${label}" (₹${(receipt.amount / 100).toLocaleString('en-IN')}) to ${member.fullName}`);
    return receipt;
  }

  // Payments & Invoicing
  _assertOwnerFinancialAuthority(actionLabel = 'perform this financial action') {
    const role = this.data.currentUser?.role || 'guest';
    if (role !== 'gym_owner' && role !== 'super_admin') {
      throw new Error(`Permission denied: only the Gym Owner or Super Admin can ${actionLabel}.`);
    }
  }

  _assertDeskFinancialAuthority(actionLabel = 'record billing payments') {
    const role = this.data.currentUser?.role || 'guest';
    if (!['gym_owner', 'receptionist', 'super_admin'].includes(role)) {
      throw new Error(`Permission denied: only Front-Desk, Gym Owner, or Super Admin can ${actionLabel}.`);
    }
  }

  _normalizePaymentRef(rawRef = '') {
    const clean = String(rawRef || '').replace(/[\[\]\r\n]/g, '').trim().slice(0, 100);
    const refUpper = clean.toUpperCase();
    const SENTINELS = new Set(['DIRECT', 'COUNTER-REC', 'ENROLLMENT', 'RENEWAL-DIRECT', 'DUES', 'CASH']);
    return {
      cleanRef: clean || 'DIRECT',
      refUpper: refUpper || 'DIRECT',
      isSentinel: !clean || SENTINELS.has(refUpper)
    };
  }

  findDuplicatePaymentByRef(rawRef = '') {
    const gymId = this.data.activeGymId;
    const { refUpper, isSentinel } = this._normalizePaymentRef(rawRef);
    if (isSentinel || refUpper.length < 6) return null;
    return (this.data.payments || []).find(p =>
      p.gymId === gymId &&
      p.status !== 'void' &&
      String(p.reference || '').trim().toUpperCase() === refUpper
    ) || null;
  }

  getNetCollectedAmount(payment) {
    if (!payment || payment.status === 'void' || payment.status === 'refunded') return 0;
    const paid = Math.max(0, Math.round(Number(payment.amount || 0)));
    const refunded = Math.max(0, Math.min(paid, Math.round(Number(payment.refundedAmount || 0))));
    return Math.max(0, paid - refunded);
  }

  async recordPayment({ memberId, amount, method, reference, notes, subscriptionId, promoCode = '', discountAmount = 0, adjustDues = true, skipMemberSync = false, suppressChatConfirm = false }) {
    this._assertDeskFinancialAuthority('record billing payments');
    const gym = this.getActiveGym();
    if (!gym || !gym.gymId) throw new Error('Active gym workspace not loaded yet.');
    const member = this.getMemberById(memberId);
    if (!member) throw new Error('Member not found');

    const amountInt = Math.max(1, Math.min(100000000, Math.round(Number(amount || 0))));
    const discInt = Math.max(0, Math.min(100000000, Math.round(Number(discountAmount || 0))));
    const cleanPromo = this._normalizePromoCodeStr(promoCode);
    const cleanMethod = ['UPI', 'Cash', 'Card', 'Bank Transfer', 'Other'].includes(method) ? method : 'UPI';
    const { cleanRef, refUpper, isSentinel } = this._normalizePaymentRef(reference);

    if ((cleanMethod === 'UPI' || cleanMethod === 'Bank Transfer') && !isSentinel && refUpper.length >= 6) {
      const duplicate = this.findDuplicatePaymentByRef(cleanRef);
      if (duplicate) {
        throw new Error(`Duplicate ${cleanMethod} UTR/Ref "${cleanRef}" already used on receipt ${duplicate.receiptNo} (${duplicate.memberName}). Void old receipt first if that entry was incorrect.`);
      }
    }

    const prevMemberSnapshot = JSON.parse(JSON.stringify(member));

    // Compute strictly monotonic receipt sequence (avoids duplicates after voiding)
    const maxSeq = this.data.payments
      .filter(p => p.gymId === gym.gymId)
      .reduce((max, p) => {
        const match = String(p.receiptNo || '').match(/(\d+)$/);
        const seq = match ? parseInt(match[1], 10) : 0;
        return seq > max ? seq : max;
      }, 0);
    const receiptNo = `${gym.branding?.receiptPrefix || 'FP-REC-'}${String(maxSeq + 1).padStart(5, '0')}`;
    const now = new Date();
    const paidAt = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${now.toTimeString().slice(0, 5)}`;

    const paymentRecord = {
      paymentId: this._makeId('pay', gym.gymId),
      gymId: gym.gymId,
      receiptNo: String(receiptNo).slice(0, 64),
      memberId: member.memberId,
      memberName: String(member.fullName || 'Member').slice(0, 100),
      subscriptionId: subscriptionId || null,
      amount: amountInt,
      promoCode: cleanPromo,
      discountAmount: discInt,
      method: cleanMethod,
      reference: cleanRef,
      paidAt,
      receivedBy: String(this.data.currentUser?.fullName || 'Desk').slice(0, 100),
      notes: String(notes || '').slice(0, 300),
      status: 'paid'
    };

    if (!skipMemberSync && adjustDues && member.totalOutstandingBalance > 0) {
      member.totalOutstandingBalance = Math.max(0, Math.round(Number(member.totalOutstandingBalance || 0)) - amountInt);
      const cleanMember = this._normalizeMemberForWrite(member, member.gymId);
      Object.assign(member, cleanMember);
      try {
        await this._fsSet('members', `${member.gymId}_${member.memberId}`, cleanMember, false, true);
      } catch (err) {
        Object.assign(member, prevMemberSnapshot);
        this.save();
        throw new Error(this._formatFirestoreError(err, 'Failed to settle dues on member profile.'));
      }
    }

    this.data.payments.unshift(paymentRecord);
    try {
      await this._fsSet('payments', paymentRecord.paymentId, paymentRecord, false, true);
    } catch (err) {
      this.data.payments = this.data.payments.filter(p => p.paymentId !== paymentRecord.paymentId);
      if (!skipMemberSync && adjustDues) {
        Object.assign(member, prevMemberSnapshot);
        await this._fsSet('members', `${member.gymId}_${member.memberId}`, this._normalizeMemberForWrite(prevMemberSnapshot, member.gymId), false, false);
      }
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to save payment receipt.'));
    }

    if (!suppressChatConfirm) {
      const recParams = new URLSearchParams({
        type: 'payment',
        plan: String(notes || 'Dues Settlement').slice(0, 60),
        amt: String(paymentRecord.amount),
        rec: paymentRecord.receiptNo
      });
      await this._sendAutoDeskMessage(
        member.memberId,
        `Payment Confirmed: ₹${(paymentRecord.amount / 100).toLocaleString('en-IN')} (${paymentRecord.method})\nReceipt: ${paymentRecord.receiptNo} • Ref: ${paymentRecord.reference}\nRemaining Balance: ₹${((member.totalOutstandingBalance || 0) / 100).toLocaleString('en-IN')}\n[POS_REC:${recParams.toString()}]`,
        member.fullName
      );
    }

    this.logAudit('PAYMENT_RECORDED', `Payment of ₹${(paymentRecord.amount / 100).toLocaleString('en-IN')} for ${member.fullName} (${receiptNo})`);
    this.save();
    return paymentRecord;
  }

  async _applyPaymentRefundWrite(payment, { refundAmountPaise, refundMethod = 'UPI', refundReference = '', refundReason = 'Refunded by Gym Owner' }) {
    const paidAmount = Math.max(0, Math.round(Number(payment.amount || 0)));
    const alreadyRefunded = Math.max(0, Math.round(Number(payment.refundedAmount || 0)));
    const remainingRefundable = Math.max(0, paidAmount - alreadyRefunded);
    const reqRefund = Math.max(0, Math.round(Number(refundAmountPaise || 0)));
    if (reqRefund <= 0 || remainingRefundable <= 0) return null;

    const addRefund = Math.min(remainingRefundable, reqRefund);
    const nextTotalRefunded = Math.min(paidAmount, alreadyRefunded + addRefund);
    const nextStatus = nextTotalRefunded >= paidAmount ? 'refunded' : 'partially_refunded';
    const now = new Date();
    const refundedAt = `${this._getLocalTodayYMD()} ${now.toTimeString().slice(0, 5)}`;
    const refundedBy = String(this.data.currentUser?.fullName || 'Owner').slice(0, 100);
    const cleanMethod = ['UPI', 'Cash', 'Card', 'Bank Transfer', 'Other'].includes(refundMethod) ? refundMethod : 'UPI';
    const cleanRef = String(refundReference || '').trim().slice(0, 100);
    const cleanReason = String(refundReason || 'Refunded by Gym Owner').trim().slice(0, 300);

    const patch = {
      status: nextStatus,
      refundedAmount: nextTotalRefunded,
      refundedAt,
      refundedBy,
      refundMethod: cleanMethod,
      refundReference: cleanRef,
      refundReason: cleanReason
    };
    Object.assign(payment, patch);
    await this._fsUpdate('payments', payment.paymentId, patch, true);
    return { addRefund, nextTotalRefunded, nextStatus, refundedAt, refundedBy, cleanMethod, cleanRef, cleanReason };
  }

  async refundPayment({ paymentId, refundAmountPaise = 0, refundMethod = 'UPI', refundReference = '', refundReason = 'Refunded by Gym Owner', cancelLinkedSub = false }) {
    this._assertOwnerFinancialAuthority('refund payment receipts');
    const payment = this.data.payments.find(p => p.paymentId === paymentId && p.gymId === this.data.activeGymId);
    if (!payment || payment.status === 'void' || payment.status === 'refunded') {
      throw new Error('Receipt cannot be refunded (already voided or fully refunded).');
    }
    const maxRefundable = Math.max(0, (payment.amount || 0) - (payment.refundedAmount || 0));
    const finalRefundPaise = Math.max(1, Math.min(maxRefundable, Math.round(Number(refundAmountPaise || maxRefundable))));

    const member = this.getMemberById(payment.memberId);
    if (cancelLinkedSub && payment.subscriptionId && member) {
      const isUpcoming = (member.upcomingSubscriptions || []).some(u => u.subscriptionId === payment.subscriptionId);
      const isCurrent = member.currentSubscription?.subscriptionId === payment.subscriptionId;
      if (isUpcoming || isCurrent) {
        return this.cancelOrRefundSubscription({
          memberId: member.memberId,
          subscriptionId: payment.subscriptionId,
          isUpcoming,
          restorePrevious: isCurrent,
          refundAmountPaise: finalRefundPaise,
          refundMethod,
          refundReference,
          reason: refundReason,
          targetPaymentId: payment.paymentId
        });
      }
    }

    const prevPayment = JSON.parse(JSON.stringify(payment));
    let res;
    try {
      res = await this._applyPaymentRefundWrite(payment, { refundAmountPaise: finalRefundPaise, refundMethod, refundReference, refundReason });
    } catch (err) {
      Object.assign(payment, prevPayment);
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to process refund in database.'));
    }

    if (res && member) {
      const recParams = new URLSearchParams({
        type: 'refund',
        plan: payment.receiptNo,
        amt: String(res.addRefund),
        rec: payment.receiptNo
      });
      await this._sendAutoDeskMessage(
        member.memberId,
        `Refund Processed: ₹${(res.addRefund / 100).toLocaleString('en-IN')} (${res.cleanMethod}${res.cleanRef ? ` • Ref: ${res.cleanRef}` : ''})\nReceipt: ${payment.receiptNo} • Reason: ${res.cleanReason}\n[POS_REC:${recParams.toString()}]`,
        member.fullName
      );
    }

    this.logAudit('PAYMENT_REFUNDED', `Refunded ₹${(finalRefundPaise / 100).toLocaleString('en-IN')} on receipt ${payment.receiptNo} (${payment.memberName})`);
    this.save();
    return { payment, refundedAmountPaise: finalRefundPaise };
  }

  async cancelOrRefundSubscription({ memberId, subscriptionId = '', isUpcoming = false, restorePrevious = true, refundAmountPaise = 0, refundMethod = 'UPI', refundReference = '', reason = 'Cancelled by Gym Owner', targetPaymentId = '' }) {
    this._assertOwnerFinancialAuthority('cancel or refund subscriptions');
    const member = this.getMemberById(memberId);
    if (!member) throw new Error('Member not found');

    const prevMember = JSON.parse(JSON.stringify(member));
    if (!Array.isArray(member.upcomingSubscriptions)) member.upcomingSubscriptions = [];
    if (!Array.isArray(member.subscriptionHistory)) member.subscriptionHistory = [];

    let targetSub = null;
    let upcomingIdx = -1;
    if (isUpcoming || (subscriptionId && member.upcomingSubscriptions.some(u => u.subscriptionId === subscriptionId))) {
      upcomingIdx = subscriptionId
        ? member.upcomingSubscriptions.findIndex(u => u.subscriptionId === subscriptionId)
        : 0;
      if (upcomingIdx >= 0) {
        targetSub = member.upcomingSubscriptions[upcomingIdx];
        isUpcoming = true;
      }
    } else if (member.currentSubscription && (!subscriptionId || member.currentSubscription.subscriptionId === subscriptionId)) {
      targetSub = member.currentSubscription;
      isUpcoming = false;
    }

    if (!targetSub) throw new Error('Matching subscription not found.');

    const now = new Date();
    const todayStr = this._getLocalTodayYMD();
    const cancelledAt = `${todayStr} ${now.toTimeString().slice(0, 5)}`;
    const cancelledBy = String(this.data.currentUser?.fullName || 'Owner').slice(0, 100);
    const cleanReason = String(reason || 'Cancelled by Gym Owner').trim().slice(0, 300);

    // Find linked active/partially refunded payment if any
    const linkedPayment = targetPaymentId
      ? this.data.payments.find(p => p.paymentId === targetPaymentId && p.gymId === member.gymId)
      : this.data.payments.find(p =>
          p.gymId === member.gymId &&
          p.memberId === member.memberId &&
          p.subscriptionId === targetSub.subscriptionId &&
          p.status !== 'void' &&
          p.status !== 'refunded'
        );
    const prevPayment = linkedPayment ? JSON.parse(JSON.stringify(linkedPayment)) : null;
    const netCollectedOnSub = linkedPayment ? this.getNetCollectedAmount(linkedPayment) : 0;

    // Reverse any unpaid balance that belonged to the cancelled subscription itself
    const unpaidSubPortion = Math.max(0, Number(targetSub.fee || 0) - netCollectedOnSub);
    if (unpaidSubPortion > 0 && member.totalOutstandingBalance > 0) {
      member.totalOutstandingBalance = Math.max(0, Number(member.totalOutstandingBalance || 0) - unpaidSubPortion);
    }

    const archivedCancelled = this._normalizeSubscriptionMap({
      ...targetSub,
      status: 'cancelled',
      daysRemaining: 0,
      cancelledAt,
      cancelledBy,
      cancelReason: cleanReason
    }, member.gymId);

    if (isUpcoming) {
      member.upcomingSubscriptions.splice(upcomingIdx, 1);
      // Re-chain any remaining queued plans seamlessly from latest valid end date
      let chainAnchor = (member.currentSubscription && member.currentSubscription.endDate && member.currentSubscription.endDate >= todayStr && member.currentSubscription.status !== 'cancelled')
        ? member.currentSubscription.endDate
        : null;
      member.upcomingSubscriptions.forEach(u => {
        if (chainAnchor && u.startDate > chainAnchor) {
          const [sy, sm, sd] = u.startDate.split('-').map(Number);
          const [ey, em, ed] = u.endDate.split('-').map(Number);
          const spanDays = Math.max(1, Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86400000));
          u.startDate = this.calculateEndDate(chainAnchor, 0, 1);
          u.endDate = this.calculateEndDate(u.startDate, 0, spanDays);
          chainAnchor = u.endDate;
        } else if (!chainAnchor || u.endDate >= todayStr) {
          chainAnchor = u.endDate;
        }
      });
    } else {
      let restoredSub = null;
      if (restorePrevious) {
        const restoreIdx = member.subscriptionHistory.findIndex(
          h => h && h.status !== 'cancelled' && h.endDate && h.endDate >= todayStr
        );
        if (restoreIdx >= 0) {
          const prevSub = member.subscriptionHistory.splice(restoreIdx, 1)[0];
          restoredSub = { ...prevSub, status: 'active' };
        }
      }
      member.currentSubscription = restoredSub;
    }

    if (archivedCancelled) {
      member.subscriptionHistory.unshift(archivedCancelled);
    }

    this.recalculateAllMemberStatuses();
    const cleanMember = this._normalizeMemberForWrite(member, member.gymId);
    Object.assign(member, cleanMember);

    let refundRes = null;
    try {
      await this._fsSet('members', `${member.gymId}_${member.memberId}`, cleanMember, false, true);
      if (linkedPayment && Number(refundAmountPaise || 0) > 0) {
        refundRes = await this._applyPaymentRefundWrite(linkedPayment, {
          refundAmountPaise,
          refundMethod,
          refundReference,
          refundReason: cleanReason
        });
      }
    } catch (err) {
      Object.keys(member).forEach((k) => { if (!(k in prevMember)) delete member[k]; });
      Object.assign(member, prevMember);
      if (linkedPayment && prevPayment) Object.assign(linkedPayment, prevPayment);
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to cancel subscription / process refund.'));
    }

    const recParams = new URLSearchParams({
      type: 'cancelled',
      plan: targetSub.planName,
      amt: String(refundRes?.addRefund || 0)
    });
    if (linkedPayment?.receiptNo) recParams.set('rec', linkedPayment.receiptNo);

    const activeKeepLine = member.currentSubscription
      ? `\nActive Plan: ${member.currentSubscription.planName} continues until ${member.currentSubscription.endDate}.`
      : '\nNo active plan currently attached.';
    const refundLine = refundRes
      ? `\nRefund: ₹${(refundRes.addRefund / 100).toLocaleString('en-IN')} via ${refundRes.cleanMethod}${refundRes.cleanRef ? ` (Ref: ${refundRes.cleanRef})` : ''} • Receipt: ${linkedPayment.receiptNo}`
      : '';

    await this._sendAutoDeskMessage(
      member.memberId,
      `Plan Cancelled${refundRes ? ' & Refund Processed' : ''}: ${targetSub.planName} (${targetSub.startDate} → ${targetSub.endDate})\nReason: ${cleanReason}${refundLine}${activeKeepLine}\n[POS_REC:${recParams.toString()}]`,
      member.fullName
    );

    this.logAudit(
      'PLAN_CANCELLED',
      `Cancelled ${isUpcoming ? 'upcoming' : 'current'} plan ${targetSub.planName} for ${member.fullName}${refundRes ? ` + refunded ₹${(refundRes.addRefund / 100).toLocaleString('en-IN')}` : ''}`
    );
    this.save();
    return { cancelledSubscription: archivedCancelled, refund: refundRes, member };
  }

  async voidPayment(paymentId, restoreDues = true) {
    this._assertOwnerFinancialAuthority('void payment receipts');
    const payment = this.data.payments.find(p => p.paymentId === paymentId && p.gymId === this.data.activeGymId);
    if (!payment || payment.status === 'void') return false;

    const isAddOnReceipt = !payment.subscriptionId && /\(Add-On\)/i.test(payment.notes || '');
    const shouldRestoreDues = restoreDues && !isAddOnReceipt;
    const prevPayment = JSON.parse(JSON.stringify(payment));
    const member = shouldRestoreDues ? this.getMemberById(payment.memberId) : null;
    const prevMember = member ? JSON.parse(JSON.stringify(member)) : null;

    const now = new Date();
    payment.status = 'void';
    payment.voidedAt = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${now.toTimeString().slice(0, 5)}`;
    payment.voidedBy = String(this.data.currentUser?.fullName || 'Owner').slice(0, 100);

    try {
      await this._fsUpdate('payments', payment.paymentId, {
        status: payment.status,
        voidedAt: payment.voidedAt,
        voidedBy: payment.voidedBy
      }, true);

      if (shouldRestoreDues && member) {
        member.totalOutstandingBalance = Math.max(0, Math.round(Number(member.totalOutstandingBalance || 0)) + Math.round(Number(payment.amount || 0)));
        const cleanMember = this._normalizeMemberForWrite(member, member.gymId);
        Object.assign(member, cleanMember);
        await this._fsSet('members', `${member.gymId}_${member.memberId}`, cleanMember, false, true);
      }
    } catch (err) {
      Object.assign(payment, prevPayment);
      if (member && prevMember) Object.assign(member, prevMember);
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to void receipt in database.'));
    }

    this.logAudit('PAYMENT_VOIDED', `Voided receipt ${payment.receiptNo} (₹${((payment.amount || 0) / 100).toLocaleString('en-IN')}) for ${payment.memberName}`);
    this.save();
    return true;
  }

  getPayments(memberId = null, dateRange = null, { includeVoided = false } = {}) {
    const gymId = this.data.activeGymId;
    let list = this.data.payments.filter(p => p.gymId === gymId);
    if (!includeVoided) list = list.filter(p => p.status !== 'void' && p.status !== 'refunded');
    if (memberId) list = list.filter(p => p.memberId === memberId);
    if (dateRange && (dateRange.start || dateRange.end)) {
      list = list.filter(p => {
        const ymd = this.parseDateYMD(p.paidAt);
        if (!ymd) return true;
        if (dateRange.start && ymd < dateRange.start) return false;
        if (dateRange.end && ymd > dateRange.end) return false;
        return true;
      });
    }
    return [...list].sort((a, b) => {
      const da = this.parseDateYMD(a.paidAt);
      const dbStr = this.parseDateYMD(b.paidAt);
      if (dbStr !== da) return String(dbStr).localeCompare(String(da));
      const tCmp = String(b.paidAt || '').localeCompare(String(a.paidAt || ''));
      if (tCmp !== 0) return tCmp;
      return String(b.receiptNo || '').localeCompare(String(a.receiptNo || ''));
    });
  }

  // Expenses CRUD
  getExpenses(dateRange = null) {
    const gymId = this.data.activeGymId;
    let list = this.data.expenses.filter(e => e.gymId === gymId);
    if (dateRange && (dateRange.start || dateRange.end)) {
      list = list.filter(e => {
        const ymd = this.parseDateYMD(e.expenseDate);
        if (!ymd) return true;
        if (dateRange.start && ymd < dateRange.start) return false;
        if (dateRange.end && ymd > dateRange.end) return false;
        return true;
      });
    }
    return [...list].sort((a, b) => String(b.expenseDate || '').localeCompare(String(a.expenseDate || '')));
  }

  async addExpense({ category, amount, note, expenseDate }) {
    const role = this.data.currentUser?.role || 'guest';
    if (!['gym_owner', 'super_admin'].includes(role)) {
      throw new Error('Permission denied: only Gym Owner or Super Admin can record expenses.');
    }
    const gym = this.getActiveGym();
    if (!gym || !gym.gymId) throw new Error('Active gym workspace not loaded yet.');
    if (!hasFeature('expenses', gym)) {
      throw new Error('Expense Ledger requires Standard plan or higher.');
    }
    const newExpense = {
      expenseId: this._makeId('exp', gym.gymId),
      gymId: gym.gymId,
      category: String(category || 'Other').slice(0, 60),
      amount: Math.max(1, Math.min(100000000, Math.round(Number(amount || 0)))),
      note: ((note || '').trim() || `${category} expense`).slice(0, 300),
      expenseDate: this.parseDateYMD(expenseDate) || new Date().toISOString().split('T')[0],
      createdBy: String(this.data.currentUser?.fullName || 'Owner').slice(0, 100)
    };
    this.data.expenses.unshift(newExpense);
    try {
      await this._fsSet('expenses', newExpense.expenseId, newExpense, false, true);
    } catch (err) {
      this.data.expenses = this.data.expenses.filter(e => e.expenseId !== newExpense.expenseId);
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to save expense voucher.'));
    }
    this.logAudit('EXPENSE_LOGGED', `Expense of ₹${(newExpense.amount / 100).toLocaleString('en-IN')} (${category})`);
    this.save();
    return newExpense;
  }

  async updateExpense(expenseId, updates) {
    const role = this.data.currentUser?.role || 'guest';
    if (!['gym_owner', 'super_admin'].includes(role)) {
      throw new Error('Permission denied: only Gym Owner or Super Admin can modify expenses.');
    }
    const gym = this.getActiveGym();
    if (!hasFeature('expenses', gym)) {
      throw new Error('Expense Ledger requires Standard plan or higher.');
    }
    const exp = this.data.expenses.find(e => e.expenseId === expenseId && e.gymId === this.data.activeGymId);
    if (!exp) return null;
    const prevSnapshot = JSON.parse(JSON.stringify(exp));
    Object.assign(exp, updates);
    exp.category = String(exp.category || 'Other').slice(0, 60);
    exp.amount = Math.max(1, Math.min(100000000, Math.round(Number(exp.amount || 0))));
    exp.note = ((exp.note || '').trim() || `${exp.category} expense`).slice(0, 300);
    exp.expenseDate = this.parseDateYMD(exp.expenseDate) || prevSnapshot.expenseDate;
    const cleanExp = {
      expenseId: exp.expenseId,
      gymId: exp.gymId,
      category: exp.category,
      amount: exp.amount,
      note: exp.note,
      expenseDate: exp.expenseDate,
      createdBy: String(exp.createdBy || 'Owner').slice(0, 100)
    };
    try {
      await this._fsSet('expenses', exp.expenseId, cleanExp, false, true);
    } catch (err) {
      Object.assign(exp, prevSnapshot);
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to update expense voucher.'));
    }
    this.logAudit('EXPENSE_UPDATED', `Updated expense ${exp.category} (₹${(exp.amount / 100).toLocaleString('en-IN')})`);
    this.save();
    return exp;
  }

  async deleteExpense(expenseId) {
    const role = this.data.currentUser?.role || 'guest';
    if (!['gym_owner', 'super_admin'].includes(role)) {
      throw new Error('Permission denied: only Gym Owner or Super Admin can delete expenses.');
    }
    const gym = this.getActiveGym();
    if (!hasFeature('expenses', gym)) {
      throw new Error('Expense Ledger requires Standard plan or higher.');
    }
    const idx = this.data.expenses.findIndex(e => e.expenseId === expenseId && e.gymId === this.data.activeGymId);
    if (idx === -1) return false;
    const removed = this.data.expenses[idx];
    this.data.expenses.splice(idx, 1);
    try {
      await this._fsDelete('expenses', expenseId, true);
    } catch (err) {
      this.data.expenses.splice(idx, 0, removed);
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to delete expense voucher.'));
    }
    this.save();
    return true;
  }

  // Facility Settings & Profile (All Gym Owners)
  async updateGymSettings({ gymUpdates = {}, addressUpdates = {}, settingsUpdates = {}, brandingUpdates = {} }) {
    const role = this.data.currentUser?.role || 'guest';
    if (!['gym_owner', 'super_admin'].includes(role)) {
      throw new Error('Permission denied: only Gym Owner or Super Admin can update facility settings.');
    }
    const gym = this.getActiveGym();
    if (!gym || !gym.gymId) throw new Error('Active gym workspace not loaded yet.');
    if (settingsUpdates?.allowMemberSelfCheckIn && !hasFeature('memberSelfCheckIn', gym)) {
      throw new Error('Self Check-In QR requires Professional plan or higher.');
    }
    const rawEmail = String(gymUpdates.email ?? gym.email ?? '').trim().slice(0, 120);
    if (rawEmail && !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(rawEmail)) {
      throw new Error('Please enter a valid facility contact email or leave it blank.');
    }
    const prevSnapshot = JSON.parse(JSON.stringify(gym));

    const cleanAddress = this._normalizeGymAddress({ ...(gym.address || {}), ...addressUpdates });
    const cleanSettings = this._normalizeGymSettings({ ...(gym.settings || {}), ...settingsUpdates });
    if (!hasFeature('memberSelfCheckIn', gym)) {
      cleanSettings.allowMemberSelfCheckIn = false;
    }
    const cleanBranding = this._normalizeGymBranding({ ...(gym.branding || {}), ...brandingUpdates }, { ...gym, ...gymUpdates });
    if (!hasFeature('whiteLabel', gym)) {
      cleanBranding.isWhiteLabelActive = false;
      cleanBranding.customDomain = '';
    }

    const patch = {
      gymName: String(gymUpdates.gymName ?? gym.gymName ?? '').trim().slice(0, 120) || gym.gymName,
      legalEntity: String(gymUpdates.legalEntity ?? gym.legalEntity ?? '').trim().slice(0, 150),
      slug: String(gym.slug || gym.gymId || 'workspace').trim().toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 80) || 'workspace',
      phone: String(gymUpdates.phone ?? gym.phone ?? '').trim().slice(0, 25),
      email: rawEmail,
      address: cleanAddress,
      settings: cleanSettings,
      branding: cleanBranding
    };

    Object.assign(gym, patch);

    try {
      await this._fsUpdate('gyms', gym.gymId, patch, true);
    } catch (err) {
      if (err?.code === 'permission-denied') {
        // Fallback: if legacy doc in Firestore carries unrecognized extra keys, replace cleanly while keeping immutable keys untouched
        try {
          const fullCleanGym = {
            gymId: prevSnapshot.gymId,
            ownerUid: prevSnapshot.ownerUid,
            subscriptionTier: prevSnapshot.subscriptionTier,
            ...patch
          };
          await this._fsSet('gyms', gym.gymId, fullCleanGym, false, true);
          this.logAudit('GYM_SETTINGS_UPDATED', `Updated facility & payment settings for ${gym.gymName}`);
          this.save();
          return gym;
        } catch (fallbackErr) {
          Object.assign(gym, prevSnapshot);
          this.save();
          throw new Error(this._formatFirestoreError(fallbackErr, 'Failed to save facility settings to database.'));
        }
      }
      Object.assign(gym, prevSnapshot);
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to save facility settings to database.'));
    }

    this.logAudit('GYM_SETTINGS_UPDATED', `Updated facility & payment settings for ${gym.gymName}`);
    this.save();
    return gym;
  }

  // White-Label Customizer
  async updateGymBranding(brandingUpdates, extraGymUpdates = {}) {
    const role = this.data.currentUser?.role || 'guest';
    if (!['gym_owner', 'super_admin'].includes(role)) {
      throw new Error('Permission denied: only Gym Owner or Super Admin can update White-Label branding.');
    }
    const gym = this.getActiveGym();
    if (!gym || !gym.gymId) throw new Error('Active gym workspace not loaded yet.');
    if (!hasFeature('whiteLabel', gym)) {
      throw new Error('White-Label Studio requires White-Label Pro tier.');
    }
    const prevSnapshot = JSON.parse(JSON.stringify(gym));

    const { subscriptionTier: _ignoredTier, ownerUid: _ignoredOwner, gymId: _ignoredId, ...safeExtraGymUpdates } = extraGymUpdates || {};
    const mergedGym = { ...gym, ...safeExtraGymUpdates };
    const cleanBranding = this._normalizeGymBranding({ ...(gym.branding || {}), ...brandingUpdates }, mergedGym);
    const cleanAddress = this._normalizeGymAddress(gym.address || {});
    const cleanSettings = this._normalizeGymSettings(gym.settings || {});
    const cleanEmail = String(gym.email || '').trim().slice(0, 120);
    const patch = {
      gymName: String(extraGymUpdates.gymName ?? gym.gymName ?? '').trim().slice(0, 120) || gym.gymName || 'FitPulse Gym',
      legalEntity: String(gym.legalEntity || gym.gymName || '').trim().slice(0, 150),
      slug: String(extraGymUpdates.slug ?? gym.slug ?? gym.gymId ?? 'workspace').trim().toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 80) || 'workspace',
      phone: String(gym.phone || '').trim().slice(0, 25),
      email: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(cleanEmail) ? cleanEmail : '',
      address: cleanAddress,
      settings: cleanSettings,
      branding: cleanBranding
    };

    Object.assign(gym, patch);

    try {
      await this._fsUpdate('gyms', gym.gymId, patch, true);
    } catch (err) {
      if (err?.code === 'permission-denied') {
        try {
          const fullCleanGym = {
            gymId: prevSnapshot.gymId,
            ownerUid: prevSnapshot.ownerUid,
            subscriptionTier: prevSnapshot.subscriptionTier,
            ...patch
          };
          await this._fsSet('gyms', gym.gymId, fullCleanGym, false, true);
          this.logAudit('BRANDING_UPDATED', `Branding updated for ${gym.gymName}`);
          this.save();
          return gym;
        } catch (fallbackErr) {
          Object.assign(gym, prevSnapshot);
          this.save();
          throw new Error(this._formatFirestoreError(fallbackErr, 'Failed to deploy white-label branding to database.'));
        }
      }
      Object.assign(gym, prevSnapshot);
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to deploy white-label branding to database.'));
    }

    this.logAudit('BRANDING_UPDATED', `Branding updated for ${gym.gymName}`);
    this.save();
    return gym;
  }

  // ─── Gym Announcements / Member Broadcasts ──────────────────────────────────
  getAnnouncements({ includeInactive = false, member = null } = {}) {
    const gymId = this.data.activeGymId;
    const todayStr = new Date().toISOString().split('T')[0];
    let list = (this.data.announcements || []).filter(a => a.gymId === gymId);
    if (!includeInactive) {
      list = list.filter(a => a.active !== false && (!a.expiresAt || a.expiresAt >= todayStr));
    }
    if (member) {
      const subStatus = member.currentSubscription?.status || 'expired';
      list = list.filter(a => {
        if (a.audience === 'active') return subStatus === 'active' || subStatus === 'expiring_soon';
        if (a.audience === 'expiring') return subStatus === 'expiring_soon' || subStatus === 'expired';
        return true;
      });
    }
    return [...list].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.createdAtMs || 0) - (a.createdAtMs || 0));
  }

  async addAnnouncement({ title, message, category = 'General', priority = 'info', audience = 'all', pinned = false, expiresAt = '' }) {
    const gym = this.getActiveGym();
    if (!gym || !gym.gymId) throw new Error('Active gym workspace not loaded yet.');
    const now = new Date();
    const ann = {
      annId: this._makeId('ann', gym.gymId),
      gymId: gym.gymId,
      title: String(title || '').trim().slice(0, 120),
      message: String(message || '').trim().slice(0, 1500),
      category: ['General', 'Schedule', 'Offer', 'Maintenance', 'Holiday'].includes(category) ? category : 'General',
      priority: ['info', 'important', 'urgent'].includes(priority) ? priority : 'info',
      audience: ['all', 'active', 'expiring'].includes(audience) ? audience : 'all',
      pinned: Boolean(pinned),
      active: true,
      expiresAt: expiresAt ? (this.parseDateYMD(expiresAt) || '') : '',
      createdBy: String(this.data.currentUser?.fullName || 'Gym Owner').slice(0, 100),
      createdAt: `${now.toISOString().split('T')[0]} ${now.toTimeString().slice(0, 5)}`,
      createdAtMs: Date.now()
    };
    if (!this.data.announcements) this.data.announcements = [];
    this.data.announcements.unshift(ann);
    try {
      await this._fsSet('announcements', ann.annId, ann, false, true);
    } catch (err) {
      this.data.announcements = this.data.announcements.filter(a => a.annId !== ann.annId);
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to publish announcement.'));
    }
    this.logAudit('NOTICE_PUBLISHED', `Published notice: "${ann.title}" (${ann.audience})`);
    this.save();
    return ann;
  }

  async updateAnnouncement(annId, updates) {
    const ann = (this.data.announcements || []).find(a => a.annId === annId && a.gymId === this.data.activeGymId);
    if (!ann) return null;
    const prevSnapshot = JSON.parse(JSON.stringify(ann));
    Object.assign(ann, updates);
    ann.title = String(ann.title || '').trim().slice(0, 120);
    ann.message = String(ann.message || '').trim().slice(0, 1500);
    ann.expiresAt = ann.expiresAt ? (this.parseDateYMD(ann.expiresAt) || '') : '';
    const cleanAnn = {
      annId: ann.annId,
      gymId: ann.gymId,
      title: ann.title,
      message: ann.message,
      category: ['General', 'Schedule', 'Offer', 'Maintenance', 'Holiday'].includes(ann.category) ? ann.category : 'General',
      priority: ['info', 'important', 'urgent'].includes(ann.priority) ? ann.priority : 'info',
      audience: ['all', 'active', 'expiring'].includes(ann.audience) ? ann.audience : 'all',
      pinned: Boolean(ann.pinned),
      active: ann.active !== false,
      expiresAt: ann.expiresAt,
      createdBy: String(ann.createdBy || 'Gym Owner').slice(0, 100),
      createdAt: String(ann.createdAt || '').slice(0, 60),
      createdAtMs: Math.round(Number(ann.createdAtMs || Date.now()))
    };
    try {
      await this._fsSet('announcements', ann.annId, cleanAnn, false, true);
    } catch (err) {
      Object.assign(ann, prevSnapshot);
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to update announcement.'));
    }
    this.save();
    return ann;
  }

  async deleteAnnouncement(annId) {
    if (!this.data.announcements) return false;
    const idx = this.data.announcements.findIndex(a => a.annId === annId && a.gymId === this.data.activeGymId);
    if (idx === -1) return false;
    const removed = this.data.announcements[idx];
    this.data.announcements.splice(idx, 1);
    try {
      await this._fsDelete('announcements', annId, true);
    } catch (err) {
      this.data.announcements.splice(idx, 0, removed);
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to delete announcement.'));
    }
    this.save();
    return true;
  }

  // ─── Direct 1-on-1 Staff <-> Member Messaging ───────────────────────────────
  getMessages(memberId = null) {
    const gymId = this.data.activeGymId;
    let list = (this.data.messages || []).filter(m => m.gymId === gymId);
    if (memberId) list = list.filter(m => m.memberId === memberId);
    return [...list].sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
  }

  getUnreadMessagesCount(role, memberId = null) {
    const gymId = this.data.activeGymId;
    const list = (this.data.messages || []).filter(m => m.gymId === gymId);
    if (role === 'member') {
      if (!memberId) return 0;
      return list.filter(m => m.memberId === memberId && !m.readByMember).length;
    }
    return list.filter(m => !m.readByStaff).length;
  }

  async sendMessage({ memberId, body, memberName = '' }) {
    const gym = this.getActiveGym();
    if (!gym || !gym.gymId) throw new Error('Active gym workspace not loaded yet.');
    const user = this.data.currentUser || {};
    const member = this.getMemberById(memberId);
    const resolvedMemberName = String(member?.fullName || memberName || memberId).slice(0, 100);
    const role = user.role || 'gym_owner';
    const now = new Date();
    const senderUid = isLiveFirebaseConfigured() && firebaseAuth?.currentUser?.uid
      ? firebaseAuth.currentUser.uid
      : (user.uid || (role === 'member' ? `user_mem_${memberId}` : 'staff_local'));
    const msg = {
      msgId: this._makeId('msg', gym.gymId),
      gymId: gym.gymId,
      memberId,
      memberName: resolvedMemberName,
      senderUid,
      senderName: String(user.fullName || (role === 'member' ? resolvedMemberName : 'Front Desk')).slice(0, 100),
      senderRole: role,
      body: String(body || '').trim().slice(0, 1500),
      createdAt: `${now.toISOString().split('T')[0]} ${now.toTimeString().slice(0, 5)}`,
      createdAtMs: Date.now(),
      readByStaff: role !== 'member',
      readByMember: role === 'member'
    };
    if (!this.data.messages) this.data.messages = [];
    this.data.messages.push(msg);
    try {
      await this._fsSet('messages', msg.msgId, msg, false, true);
    } catch (err) {
      this.data.messages = this.data.messages.filter(m => m.msgId !== msg.msgId);
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to send message.'));
    }
    this.save();
    return msg;
  }

  async markConversationRead(memberId, readerRole) {
    if (!memberId) return;
    const gymId = this.data.activeGymId;
    const isMemReader = readerRole === 'member';
    const unread = (this.data.messages || []).filter(m =>
      m.gymId === gymId &&
      m.memberId === memberId &&
      (isMemReader ? !m.readByMember : !m.readByStaff)
    );
    if (unread.length === 0) return;

    const field = isMemReader ? 'readByMember' : 'readByStaff';
    for (const msg of unread) {
      msg[field] = true;
      if (isLiveFirebaseConfigured() && db && firebaseAuth?.currentUser) {
        try {
          await updateDoc(doc(db, 'messages', msg.msgId), { [field]: true });
        } catch (err) {
          console.warn('Mark read error:', err.code || err.message);
        }
      }
    }
    this.save();
  }

  // Reports & Financial Calculations
  getFinancialReport(dateRange = null) {
    const payments = this.getPayments(null, dateRange);
    const allPayments = this.getPayments(null, dateRange, { includeVoided: true });
    const expenses = this.getExpenses(dateRange);
    const members = this.getMembers();

    const grossCollectionsPaise = payments.reduce((acc, p) => acc + this.getNetCollectedAmount(p), 0);
    const totalRefundsPaise = allPayments.reduce((acc, p) => acc + Math.max(0, Number(p.refundedAmount || 0)), 0);
    const totalDiscountsPaise = payments.reduce((acc, p) => acc + (p.discountAmount || 0), 0);
    const totalExpensesPaise = expenses.reduce((acc, e) => acc + (e.amount || 0), 0);
    const netCollectionsPaise = grossCollectionsPaise - totalExpensesPaise;
    const totalPendingDuesPaise = members.reduce((acc, m) => acc + (m.totalOutstandingBalance || 0), 0);

    // Method Breakdown
    const methodBreakdown = { UPI: 0, Cash: 0, Card: 0, 'Bank Transfer': 0 };
    for (const p of payments) {
      const mode = p.method || 'Other';
      methodBreakdown[mode] = (methodBreakdown[mode] || 0) + this.getNetCollectedAmount(p);
    }

    return {
      grossCollectionsRupees: grossCollectionsPaise / 100,
      totalRefundsRupees: totalRefundsPaise / 100,
      totalDiscountsRupees: totalDiscountsPaise / 100,
      totalExpensesRupees: totalExpensesPaise / 100,
      netCollectionsRupees: netCollectionsPaise / 100,
      pendingDuesRupees: totalPendingDuesPaise / 100,
      methodBreakdown
    };
  }

  // ─── Leads / Walk-In Enquiry CRM ───────────────────────────────────────────
  getLeads() {
    const gymId = this.data.activeGymId;
    return (this.data.leads || [])
      .filter(l => l.gymId === gymId)
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  }

  async addLead({ fullName, phone, email = '', goal = '', source = 'Walk-In', status = 'new', followUpDate = '', trialDate = '', notes = '', assignedTo = '' }) {
    const gym = this.getActiveGym();
    if (!gym || !gym.gymId) throw new Error('Active gym workspace not loaded yet.');
    const now = new Date();
    const cleanPhone = String(phone || '').trim();
    const cleanName = String(fullName || '').trim();
    if (!cleanName || !cleanPhone) throw new Error('Lead Name and Phone are required.');
    const cleanEmail = normalizeEmail(email).slice(0, 120);
    if (cleanEmail && !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(cleanEmail)) {
      throw new Error('Please enter a valid email address or leave email blank.');
    }

    const lead = {
      leadId: this._makeId('lead', gym.gymId),
      gymId: gym.gymId,
      fullName: cleanName.slice(0, 100),
      phone: cleanPhone.slice(0, 25),
      email: cleanEmail,
      goal: String(goal || '').trim().slice(0, 150),
      source: ['Walk-In', 'Instagram', 'Referral', 'Website', 'Phone Call', 'Other'].includes(source) ? source : 'Walk-In',
      status: ['new', 'contacted', 'trial', 'converted', 'lost'].includes(status) ? status : 'new',
      followUpDate: followUpDate ? (this.parseDateYMD(followUpDate) || '') : '',
      trialDate: trialDate ? (this.parseDateYMD(trialDate) || '') : '',
      notes: String(notes || '').trim().slice(0, 600),
      assignedTo: String(assignedTo || this.data.currentUser?.fullName || 'Desk').trim().slice(0, 100),
      createdBy: (this.data.currentUser?.fullName || 'Desk').slice(0, 100),
      createdAt: `${now.toISOString().split('T')[0]} ${now.toTimeString().slice(0, 5)}`,
      createdAtMs: Date.now(),
      convertedMemberId: null
    };

    if (!this.data.leads) this.data.leads = [];
    this.data.leads.unshift(lead);
    try {
      await this._fsSet('leads', lead.leadId, lead, false, true);
    } catch (err) {
      this.data.leads = this.data.leads.filter(l => l.leadId !== lead.leadId);
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to save enquiry.'));
    }
    this.logAudit('LEAD_ADDED', `Logged enquiry: ${lead.fullName} (${lead.source})`);
    this.save();
    return lead;
  }

  async updateLead(leadId, updates) {
    const lead = (this.data.leads || []).find(l => l.leadId === leadId && l.gymId === this.data.activeGymId);
    if (!lead) return null;
    const prevSnapshot = JSON.parse(JSON.stringify(lead));
    const allowedUpdates = {};
    if (updates.fullName !== undefined) allowedUpdates.fullName = String(updates.fullName || '').trim().slice(0, 100) || lead.fullName;
    if (updates.phone !== undefined) allowedUpdates.phone = String(updates.phone || '').trim().slice(0, 25) || lead.phone;
    if (updates.goal !== undefined) allowedUpdates.goal = String(updates.goal || '').trim().slice(0, 150);
    if (updates.source !== undefined && ['Walk-In', 'Instagram', 'Referral', 'Website', 'Phone Call', 'Other'].includes(updates.source)) {
      allowedUpdates.source = updates.source;
    }
    if (updates.status !== undefined && ['new', 'contacted', 'trial', 'converted', 'lost'].includes(updates.status)) {
      allowedUpdates.status = updates.status;
    }
    if (updates.notes !== undefined) allowedUpdates.notes = String(updates.notes || '').trim().slice(0, 600);
    if (updates.assignedTo !== undefined) allowedUpdates.assignedTo = String(updates.assignedTo || '').trim().slice(0, 100);
    if (updates.convertedMemberId !== undefined) {
      allowedUpdates.convertedMemberId = updates.convertedMemberId ? String(updates.convertedMemberId).slice(0, 64) : null;
    }
    if (updates.email !== undefined) {
      const cleanEmail = normalizeEmail(updates.email).slice(0, 120);
      if (cleanEmail && !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(cleanEmail)) {
        throw new Error('Please enter a valid email address or leave email blank.');
      }
      allowedUpdates.email = cleanEmail;
    }
    if (updates.followUpDate !== undefined) {
      allowedUpdates.followUpDate = updates.followUpDate ? (this.parseDateYMD(updates.followUpDate) || '') : '';
    }
    if (updates.trialDate !== undefined) {
      allowedUpdates.trialDate = updates.trialDate ? (this.parseDateYMD(updates.trialDate) || '') : '';
    }
    Object.assign(lead, allowedUpdates);
    try {
      await this._fsSet('leads', lead.leadId, lead, true, true);
    } catch (err) {
      Object.assign(lead, prevSnapshot);
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to update enquiry.'));
    }
    this.save();
    return lead;
  }

  async deleteLead(leadId) {
    if (!this.data.leads) return false;
    const idx = this.data.leads.findIndex(l => l.leadId === leadId && l.gymId === this.data.activeGymId);
    if (idx === -1) return false;
    const removed = this.data.leads[idx];
    this.data.leads.splice(idx, 1);
    try {
      await this._fsDelete('leads', leadId, true);
    } catch (err) {
      this.data.leads.splice(idx, 0, removed);
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to delete enquiry.'));
    }
    this.save();
    return true;
  }

  async convertLeadToMember(leadId, { planId = '', paidPaise = 0, paymentMethod = 'UPI', gender = 'male' } = {}) {
    const lead = (this.data.leads || []).find(l => l.leadId === leadId && l.gymId === this.data.activeGymId);
    if (!lead) throw new Error('Lead not found.');

    const plan = planId ? this.data.plans.find(p => p.planId === planId && p.gymId === this.data.activeGymId) : null;
    const startDate = new Date().toISOString().split('T')[0];
    let currentSubscription = null;
    let totalFeePaise = 0;

    if (plan) {
      const endDate = this.calculateEndDateByUnit(startDate, plan.durationValue, plan.durationUnit);
      const startDt = new Date(startDate);
      const endDt = new Date(endDate);
      const daysRemaining = Math.max(0, Math.round(Math.ceil((endDt - startDt) / 86400000)));
      totalFeePaise = plan.price;
      currentSubscription = {
        subscriptionId: this._makeId('sub', this.data.activeGymId),
        planId: plan.planId,
        planName: plan.name,
        startDate,
        endDate,
        fee: plan.price,
        discount: 0,
        status: 'active',
        daysRemaining
      };
    }

    const newMember = await this.addMember({
      fullName: lead.fullName,
      phone: lead.phone,
      email: lead.email || '',
      gender,
      goal: lead.goal || '',
      notes: lead.notes || `Converted from ${lead.source} lead`,
      currentSubscription,
      totalFeePaise,
      initialPaidPaise: paidPaise,
      initialPaymentMethod: paymentMethod
    });

    await this.updateLead(leadId, {
      status: 'converted',
      convertedMemberId: newMember.memberId
    });
    this.logAudit('LEAD_CONVERTED', `Converted lead ${lead.fullName} into member ${newMember.memberId}`);
    return newMember;
  }

  // ─── Body Metrics & BMI Progress Assessments ────────────────────────────────
  getAssessments(memberId = null) {
    const gymId = this.data.activeGymId;
    let list = (this.data.assessments || []).filter(a => a.gymId === gymId);
    if (memberId) list = list.filter(a => a.memberId === memberId);
    return [...list].sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  }

  async addAssessment({ memberId, weightKg, heightCm, bodyFatPct = null, chestCm = null, waistCm = null, armCm = null, notes = '', recordedDate = '' }) {
    const member = this.getMemberById(memberId);
    if (!member) throw new Error('Member not found');
    const w = parseFloat(weightKg);
    const h = parseFloat(heightCm);
    if (Number.isNaN(w) || w < 10 || w > 400) throw new Error('Weight must be between 10 and 400 kg.');
    if (Number.isNaN(h) || h < 50 || h > 280) throw new Error('Height must be between 50 and 280 cm.');
    const bmi = Number((w / ((h / 100) ** 2)).toFixed(1));
    const numOrNull = (val, min, max) => {
      if (val === '' || val === null || val === undefined) return null;
      const n = parseFloat(val);
      return (!Number.isNaN(n) && n >= min && n <= max) ? n : null;
    };

    const record = {
      assessmentId: this._makeId('asm', member.gymId),
      gymId: member.gymId,
      memberId: member.memberId,
      memberName: String(member.fullName || 'Member').slice(0, 100),
      recordedDate: this.parseDateYMD(recordedDate) || new Date().toISOString().split('T')[0],
      weightKg: w,
      heightCm: h,
      bmi,
      bodyFatPct: numOrNull(bodyFatPct, 2, 80),
      chestCm: numOrNull(chestCm, 10, 300),
      waistCm: numOrNull(waistCm, 10, 300),
      armCm: numOrNull(armCm, 10, 300),
      notes: String(notes || '').trim().slice(0, 400),
      recordedBy: (this.data.currentUser?.fullName || member.fullName).slice(0, 100),
      createdAtMs: Date.now()
    };

    if (!this.data.assessments) this.data.assessments = [];
    this.data.assessments.unshift(record);
    try {
      await this._fsSet('assessments', record.assessmentId, record, false, true);
    } catch (err) {
      this.data.assessments = this.data.assessments.filter(a => a.assessmentId !== record.assessmentId);
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to save body check-in measurement.'));
    }
    this.save();
    return record;
  }

  async deleteAssessment(assessmentId) {
    if (!this.data.assessments) return false;
    const idx = this.data.assessments.findIndex(a => a.assessmentId === assessmentId && a.gymId === this.data.activeGymId);
    if (idx === -1) return false;
    const removed = this.data.assessments[idx];
    this.data.assessments.splice(idx, 1);
    try {
      await this._fsDelete('assessments', assessmentId, true);
    } catch (err) {
      this.data.assessments.splice(idx, 0, removed);
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to delete assessment.'));
    }
    this.save();
    return true;
  }

  // ─── Interactive Workout & Personal Record (PR) Logs ──────────────────────
  getWorkoutLogs(memberId = null) {
    const gymId = this.data.activeGymId;
    let list = (this.data.workoutLogs || []).filter(w => w.gymId === gymId);
    if (memberId) list = list.filter(w => w.memberId === memberId);
    return [...list].sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  }

  getPersonalRecords(memberId) {
    const logs = this.getWorkoutLogs(memberId);
    const prMap = new Map();
    for (const log of logs) {
      const key = String(log.exercise || '').trim().toLowerCase();
      if (!key) continue;
      const prev = prMap.get(key);
      const w = Number(log.weightKg || 0);
      if (!prev || w > prev.weightKg || (w === prev.weightKg && (log.reps || 0) > prev.reps)) {
        prMap.set(key, log);
      }
    }
    return Array.from(prMap.values()).sort((a, b) => Number(b.weightKg || 0) - Number(a.weightKg || 0));
  }

  async addWorkoutLog({ memberId, exercise, weightKg = 0, sets = 3, reps = 10, notes = '', dateString = '' }) {
    const member = this.getMemberById(memberId);
    if (!member) throw new Error('Member not found');
    const cleanExercise = String(exercise || '').trim().slice(0, 80);
    if (!cleanExercise) throw new Error('Exercise name is required.');
    const w = Math.max(0, Math.min(1000, Number(weightKg) || 0));
    const s = Math.max(1, Math.min(50, Math.round(Number(sets) || 1)));
    const r = Math.max(1, Math.min(500, Math.round(Number(reps) || 1)));

    const prevBest = this.getWorkoutLogs(member.memberId)
      .filter(l => String(l.exercise || '').trim().toLowerCase() === cleanExercise.toLowerCase())
      .reduce((mx, l) => Math.max(mx, Number(l.weightKg || 0)), 0);

    const record = {
      logId: this._makeId('wlog', member.gymId),
      gymId: member.gymId,
      memberId: member.memberId,
      memberName: String(member.fullName || 'Member').slice(0, 100),
      exercise: cleanExercise,
      weightKg: w,
      sets: s,
      reps: r,
      dateString: this.parseDateYMD(dateString) || this._getLocalTodayYMD(),
      notes: String(notes || '').trim().slice(0, 250),
      recordedBy: String(this.data.currentUser?.fullName || member.fullName).slice(0, 100),
      createdAtMs: Date.now()
    };

    if (!this.data.workoutLogs) this.data.workoutLogs = [];
    this.data.workoutLogs.unshift(record);
    try {
      await this._fsSet('workoutLogs', record.logId, record, false, true);
    } catch (err) {
      this.data.workoutLogs = this.data.workoutLogs.filter(w => w.logId !== record.logId);
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to save workout log.'));
    }
    this.logAudit('WORKOUT_LOGGED', `Logged ${cleanExercise} (${w}kg ${s}x${r}) for ${member.fullName}`);
    this.save();
    return { record, isNewPr: w > 0 && w > prevBest };
  }

  async deleteWorkoutLog(logId) {
    if (!this.data.workoutLogs) return false;
    const idx = this.data.workoutLogs.findIndex(w => w.logId === logId && w.gymId === this.data.activeGymId);
    if (idx === -1) return false;
    const removed = this.data.workoutLogs[idx];
    this.data.workoutLogs.splice(idx, 1);
    try {
      await this._fsDelete('workoutLogs', logId, true);
    } catch (err) {
      this.data.workoutLogs.splice(idx, 0, removed);
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to delete workout log.'));
    }
    this.save();
    return true;
  }

  getDashboardKPIs() {
    this.recalculateAllMemberStatuses();
    const members = this.getMembers();
    const todayAttendance = this.getTodayAttendance();
    const activeFloorCount = this.getActiveFloorAttendance().length;
    const finances = this.getFinancialReport();
    const leads = this.getLeads();

    const activeMembers = members.filter(m => m.currentSubscription && m.currentSubscription.status === 'active');
    const expiringSoon = members.filter(m => m.currentSubscription && m.currentSubscription.status === 'expiring_soon');
    const expired = members.filter(m => m.currentSubscription && m.currentSubscription.status === 'expired');
    const frozen = members.filter(m => m.currentSubscription && m.currentSubscription.status === 'frozen');
    const openLeadsCount = leads.filter(l => l.status !== 'converted' && l.status !== 'lost').length;

    return {
      totalMembers: members.length,
      activeMembersCount: activeMembers.length,
      expiringSoonMembers: expiringSoon,
      expiredMembers: expired,
      frozenMembers: frozen,
      openLeadsCount,
      todayAttendanceCount: todayAttendance.length,
      activeFloorCount,
      monthlyCollectionsRupees: finances.grossCollectionsRupees,
      pendingDuesRupees: finances.pendingDuesRupees
    };
  }

  // CSV Data Export Engine (with Excel Formula Injection Sanitization)
  exportToCSV(filename, rows) {
    if (!rows || !rows.length) {
      if (typeof showToast === 'function') {
        showToast('No data available to export.', 'warning');
      }
      return;
    }
    const separator = ',';
    const keys = Object.keys(rows[0]);
    const csvContent =
      keys.map(k => sanitizeCsvCell(k)).join(separator) +
      '\n' +
      rows.map(row => keys.map(k => sanitizeCsvCell(row[k])).join(separator)).join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', `${filename}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  exportMembersCSV() {
    const rows = this.getMembers().map(m => ({
      MemberID: m.memberId,
      FullName: m.fullName,
      Phone: m.phone,
      Email: m.email || '',
      Gender: m.gender,
      DateOfBirth: m.dateOfBirth || '',
      BloodGroup: m.bloodGroup || '',
      IDProofType: m.idProofType || '',
      IDProofMasked: m.idProofMasked || '',
      Address: formatMemberAddress(m.address),
      EmergencyContact: m.emergencyContact?.name || '',
      EmergencyPhone: m.emergencyContact?.phone || '',
      EmergencyRelation: m.emergencyContact?.relation || '',
      Goal: m.goal || '',
      Trainer: m.trainerName || '',
      LockerNumber: m.lockerNumber || '',
      PTLeft: m.ptSessionsRemaining || 0,
      PTTotal: m.ptSessionsTotal || 0,
      JoiningDate: m.joiningDate,
      Status: m.status,
      PlanName: m.currentSubscription?.planName || 'None',
      PlanEndDate: m.currentSubscription?.endDate || 'N/A',
      PlanStatus: m.currentSubscription?.status || 'N/A',
      PendingDues: (m.totalOutstandingBalance / 100)
    }));
    this.exportToCSV('gym_members', rows);
  }

  exportAttendanceCSV() {
    const rows = this.data.attendance.filter(a => a.gymId === this.data.activeGymId).map(a => ({
      AttendanceID: a.attendanceId,
      Date: a.dateString,
      CheckInTime: a.checkInTime,
      CheckOutTime: a.checkOutTime || '',
      DurationMinutes: a.durationMinutes || 0,
      PlannedMinutes: a.plannedDurationMinutes || 0,
      Status: a.status || 'checked_out',
      MemberID: a.memberId,
      MemberName: a.memberName,
      Method: a.method,
      RecordedBy: a.recordedBy,
      CheckedOutBy: a.checkedOutBy || '',
      OverrideUsed: a.overrideUsed ? 'YES' : 'NO',
      OverrideReason: a.overrideReason || ''
    }));
    this.exportToCSV('gym_attendance', rows);
  }

  exportPaymentsCSV() {
    const rows = this.getPayments(null, null, { includeVoided: true }).map(p => ({
      ReceiptNo: p.receiptNo,
      Status: String(p.status || 'paid').toUpperCase(),
      Date: p.paidAt,
      MemberID: p.memberId,
      MemberName: p.memberName,
      AmountRupees: (p.amount / 100),
      RefundedRupees: ((p.refundedAmount || 0) / 100),
      NetCollectedRupees: (this.getNetCollectedAmount(p) / 100),
      DiscountRupees: ((p.discountAmount || 0) / 100),
      PromoCode: p.promoCode || '',
      Method: p.method,
      Reference: p.reference,
      ReceivedBy: p.receivedBy,
      Notes: p.notes
    }));
    this.exportToCSV('gym_payments', rows);
  }

  exportExpensesCSV() {
    const rows = this.getExpenses().map(e => ({
      ExpenseID: e.expenseId,
      Date: e.expenseDate,
      Category: e.category,
      AmountRupees: (e.amount / 100),
      Note: e.note,
      RecordedBy: e.createdBy
    }));
    this.exportToCSV('gym_expenses', rows);
  }

  exportLeadsCSV() {
    const rows = this.getLeads().map(l => ({
      LeadID: l.leadId,
      Name: l.fullName,
      Phone: l.phone,
      Email: l.email || '',
      Source: l.source,
      Goal: l.goal || '',
      Status: l.status,
      FollowUpDate: l.followUpDate || '',
      TrialDate: l.trialDate || '',
      AssignedTo: l.assignedTo || '',
      Notes: l.notes || '',
      CreatedAt: l.createdAt
    }));
    this.exportToCSV('gym_leads', rows);
  }

  // ─── SaaS Subscription Management (Super Admin Only) ────────────────────────

  getAllGyms() {
    return Object.values(this.data.gyms);
  }

  getGymById(gymId) {
    return this.data.gyms[gymId] || null;
  }

  async _persistGymSubscriptionPatch(gymId, patchFields, prevSnapshot) {
    const gym = this.data.gyms[gymId];
    try {
      await this._fsUpdate('gyms', gymId, patchFields, true);
    } catch (err) {
      if (err?.code === 'permission-denied' && this.data.currentUser?.role === 'super_admin') {
        // Fallback: sanitize full gym document if legacy Firestore keys on address/settings blocked updateDoc
        const cleanDoc = this._buildCleanGymDocument(gym, prevSnapshot);
        await this._fsSet('gyms', gymId, cleanDoc, false, true);
        return;
      }
      throw err;
    }
  }

  // Update subscription tier for any gym (developer/super-admin operation)
  async updateGymSubscription(gymId, tierData) {
    const gym = this.data.gyms[gymId];
    if (!gym) throw new Error(`Gym ${gymId} not found`);

    const prevSnapshot = JSON.parse(JSON.stringify(gym));
    const previousTier = gym.subscriptionTier?.tier;
    if (!gym.subscriptionTier || typeof gym.subscriptionTier !== 'object') {
      gym.subscriptionTier = { tier: 'trial', status: 'trial' };
    }
    if (!gym.branding || typeof gym.branding !== 'object') {
      gym.branding = {};
    }

    const mergedSub = { ...gym.subscriptionTier };
    Object.entries(tierData || {}).forEach(([k, v]) => {
      if (v !== undefined) mergedSub[k] = v;
    });
    gym.subscriptionTier = this._normalizeGymSubscriptionTier(mergedSub);

    // Auto-update white-label flag based on tier
    if (tierData?.tier === 'white_label_pro') {
      gym.branding.isWhiteLabelActive = true;
    } else if (tierData?.tier && tierData.tier !== 'white_label_pro') {
      gym.branding.isWhiteLabelActive = false;
    }
    const cleanBranding = this._normalizeGymBranding(gym.branding, gym);
    gym.branding = cleanBranding;

    try {
      await this._persistGymSubscriptionPatch(gymId, {
        subscriptionTier: gym.subscriptionTier,
        branding: cleanBranding
      }, prevSnapshot);
    } catch (err) {
      this.data.gyms[gymId] = prevSnapshot;
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to update gym subscription tier.'));
    }

    this.logAudit('SUBSCRIPTION_CHANGED',
      `Gym ${gym.gymName}: ${previousTier} → ${tierData?.tier || previousTier} by ${this.data.currentUser.fullName}`);
    this.save();
    return gym;
  }

  // Suspend a gym (all features locked, read-only)
  async suspendGym(gymId, reason = 'Non-payment / Policy violation') {
    const gym = this.data.gyms[gymId];
    if (!gym) throw new Error(`Gym ${gymId} not found`);
    const prevSnapshot = JSON.parse(JSON.stringify(gym));

    gym.subscriptionTier = this._normalizeGymSubscriptionTier({
      ...(gym.subscriptionTier || {}),
      status: 'suspended',
      suspendedReason: String(reason || '').slice(0, 300)
    });
    try {
      await this._persistGymSubscriptionPatch(gymId, { subscriptionTier: gym.subscriptionTier }, prevSnapshot);
    } catch (err) {
      this.data.gyms[gymId] = prevSnapshot;
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to suspend gym workspace.'));
    }
    this.logAudit('GYM_SUSPENDED', `Gym ${gym.gymName} SUSPENDED: ${reason}`);
    this.save();
    return gym;
  }

  // Reactivate a suspended gym
  async reactivateGym(gymId) {
    const gym = this.data.gyms[gymId];
    if (!gym) throw new Error(`Gym ${gymId} not found`);
    const prevSnapshot = JSON.parse(JSON.stringify(gym));

    gym.subscriptionTier = this._normalizeGymSubscriptionTier({
      ...(gym.subscriptionTier || {}),
      status: 'active',
      suspendedReason: null
    });
    try {
      await this._persistGymSubscriptionPatch(gymId, { subscriptionTier: gym.subscriptionTier }, prevSnapshot);
    } catch (err) {
      this.data.gyms[gymId] = prevSnapshot;
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to reactivate gym workspace.'));
    }
    this.logAudit('GYM_REACTIVATED', `Gym ${gym.gymName} reactivated`);
    this.save();
    return gym;
  }

  // Convert trial to paid plan
  async convertTrialToPaid(gymId, newTier, billingCycle = 'monthly') {
    const gym = this.data.gyms[gymId];
    if (!gym) throw new Error(`Gym ${gymId} not found`);

    const tierPrices = { standard: 999, professional: 1999, white_label_pro: 2499 };
    const expiryDate = new Date();
    expiryDate.setMonth(expiryDate.getMonth() + (billingCycle === 'annual' ? 12 : 1));

    await this.updateGymSubscription(gymId, {
      tier: newTier,
      pricePaid: tierPrices[newTier] || 999,
      status: 'active',
      expiresAt: expiryDate.toISOString().split('T')[0],
      billingCycle,
      trialEndsAt: null
    });

    this.logAudit('TRIAL_CONVERTED', `${gym.gymName}: Trial → ${newTier} (${billingCycle})`);
    this.save();
    return gym;
  }

  // Override individual feature for a specific gym (developer fine-grained control)
  async setFeatureOverride(gymId, featureName, allowed) {
    const gym = this.data.gyms[gymId];
    if (!gym) throw new Error(`Gym ${gymId} not found`);
    const prevSnapshot = JSON.parse(JSON.stringify(gym));

    const nextOverrides = { ...(gym.subscriptionTier?.featureOverrides || {}), [featureName]: Boolean(allowed) };
    gym.subscriptionTier = this._normalizeGymSubscriptionTier({
      ...(gym.subscriptionTier || {}),
      featureOverrides: nextOverrides
    });

    try {
      await this._persistGymSubscriptionPatch(gymId, { subscriptionTier: gym.subscriptionTier }, prevSnapshot);
    } catch (err) {
      this.data.gyms[gymId] = prevSnapshot;
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to apply feature override.'));
    }

    this.logAudit('FEATURE_OVERRIDE',
      `${gym.gymName}: feature "${featureName}" ${allowed ? 'ENABLED' : 'DISABLED'} by override`);
    this.save();
    return gym;
  }

  // Remove a specific feature override (revert to tier default)
  async removeFeatureOverride(gymId, featureName) {
    const gym = this.data.gyms[gymId];
    if (!gym) return;
    const prevSnapshot = JSON.parse(JSON.stringify(gym));
    const nextOverrides = { ...(gym.subscriptionTier?.featureOverrides || {}) };
    delete nextOverrides[featureName];
    gym.subscriptionTier = this._normalizeGymSubscriptionTier({
      ...(gym.subscriptionTier || {}),
      featureOverrides: nextOverrides
    });
    try {
      await this._persistGymSubscriptionPatch(gymId, { subscriptionTier: gym.subscriptionTier }, prevSnapshot);
    } catch (err) {
      this.data.gyms[gymId] = prevSnapshot;
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to remove feature override.'));
    }
    this.logAudit('FEATURE_OVERRIDE_REMOVED', `${gym.gymName}: override for "${featureName}" removed`);
    this.save();
  }

  // Provision a brand new gym workspace (super-admin creates gym)
  async provisionGym({ gymName, ownerName, ownerEmail, ownerPhone, ownerUid, city, state, tier = 'trial' }) {
    const gymId = 'gym_' + gymName.toLowerCase().replace(/[^a-z0-9]/g, '').substring(0, 10) + '_' + Date.now();
    const prefix = gymName.substring(0, 3).toUpperCase() + '-';

    const trialEnd = new Date();
    trialEnd.setDate(trialEnd.getDate() + 14);

    const newGym = {
      gymId,
      gymName: String(gymName).trim().slice(0, 120),
      legalEntity: String(gymName + ' Pvt. Ltd.').trim().slice(0, 150),
      slug: gymId.replace('gym_', ''),
      ownerUid: ownerUid || ('user_' + ownerEmail.split('@')[0] + '_' + Date.now()),
      phone: String(ownerPhone || '').trim().slice(0, 25),
      email: normalizeEmail(ownerEmail).slice(0, 120),
      address: { street: '', city: String(city || '').slice(0, 80), state: String(state || '').slice(0, 80), pincode: '', country: 'India' },
      subscriptionTier: {
        tier,
        pricePaid: 0,
        status: tier === 'trial' ? 'trial' : 'active',
        expiresAt: trialEnd.toISOString().split('T')[0],
        billingCycle: 'monthly',
        startedAt: new Date().toISOString().split('T')[0],
        trialEndsAt: tier === 'trial' ? trialEnd.toISOString().split('T')[0] : null,
        featureOverrides: {},
        suspendedReason: null
      },
      branding: {
        isWhiteLabelActive: tier === 'white_label_pro',
        logoText: prefix.replace('-', ''),
        subText: 'Fitness Center',
        logoUrl: '',
        primaryColor: '#10b981',
        secondaryColor: '#06b6d4',
        receiptHeader: gymName,
        gstin: '',
        memberIdPrefix: prefix,
        receiptPrefix: prefix + 'REC-',
        customDomain: ''
      },
      settings: {
        currency: 'INR',
        currencySymbol: '₹',
        timezone: 'Asia/Kolkata',
        expiringAlertDays: 7,
        allowMultipleDailyCheckIns: false,
        allowExpiredCheckInOverride: false,
        upiId: '',
        operatingHours: 'Morning: 06:00 AM – 11:30 AM • Evening: 04:30 PM – 10:30 PM',
        taxRatePercent: 0,
        invoiceFooter: 'Thank you for training with us!',
        sessionTrackingMode: 'stopwatch',
        defaultSessionMinutes: 60,
        sessionAlertLeadMinutes: 10,
        gymMaxCapacity: 60,
        autoCheckoutHours: 4,
        allowMemberSelfCheckIn: false,
        classSchedule: ''
      }
    };

    const prevActive = this.data.activeGymId;
    this.data.gyms[gymId] = newGym;
    if (!this.data.activeGymId) {
      this.data.activeGymId = gymId;
    }

    try {
      await this._fsSet('gyms', gymId, newGym, false, true);
    } catch (err) {
      delete this.data.gyms[gymId];
      this.data.activeGymId = prevActive;
      this.save();
      throw new Error(this._formatFirestoreError(err, 'Failed to create gym workspace in database.'));
    }

    // Auto-seed starter membership plans & welcome notice so newly provisioned gyms are immediately usable
    const starterPlans = [
      { name: 'Monthly Standard', durationValue: 1, durationUnit: 'months', price: 250000, description: 'Full gym floor and cardio equipment access' },
      { name: 'Quarterly Pro Athlete', durationValue: 3, durationUnit: 'months', price: 650000, description: '3-month plan with locker access' },
      { name: 'Annual VIP Pass', durationValue: 12, durationUnit: 'months', price: 1800000, description: 'All-inclusive 1-year VIP membership' }
    ];
    for (let idx = 0; idx < starterPlans.length; idx++) {
      const sp = starterPlans[idx];
      const planId = `pln_${Date.now().toString(36)}_${idx}`;
      const planDoc = {
        planId,
        gymId,
        name: sp.name,
        durationValue: sp.durationValue,
        durationUnit: sp.durationUnit,
        price: sp.price,
        description: sp.description,
        active: true
      };
      this.data.plans.push(planDoc);
      await this._fsSet('plans', planId, planDoc, false, false);
    }

    const welcomeAnn = {
      annId: `ann_${Date.now().toString(36)}_welcome`,
      gymId,
      title: `Welcome to ${gymName}!`,
      message: 'Your digital gate pass is active. Check-in at reception using your QR code and reach out anytime via Direct Messages.',
      category: 'General',
      priority: 'important',
      audience: 'all',
      pinned: true,
      active: true,
      expiresAt: '',
      createdBy: ownerName || 'Gym Owner',
      createdAt: `${new Date().toISOString().split('T')[0]} ${new Date().toTimeString().slice(0, 5)}`,
      createdAtMs: Date.now()
    };
    if (!this.data.announcements) this.data.announcements = [];
    this.data.announcements.unshift(welcomeAnn);
    await this._fsSet('announcements', welcomeAnn.annId, welcomeAnn, false, false);

    this.logAudit('GYM_PROVISIONED',
      `New gym workspace created: ${gymName} (${gymId}) for ${ownerName} — Tier: ${tier}`);
    this.save();
    return newGym;
  }

  async deleteGym(gymId) {
    const gym = this.data.gyms[gymId];
    if (!gym) return false;
    try {
      await this._fsDelete('gyms', gymId, true);
    } catch (err) {
      throw new Error(this._formatFirestoreError(err, 'Failed to delete gym workspace.'));
    }
    delete this.data.gyms[gymId];

    // Purge cached workspace records belonging to the deleted tenant
    const tenantKeys = ['plans', 'members', 'attendance', 'payments', 'expenses', 'auditLogs', 'announcements', 'messages', 'leads', 'assessments', 'promos', 'workoutLogs'];
    for (const key of tenantKeys) {
      if (Array.isArray(this.data[key])) {
        this.data[key] = this.data[key].filter(item => item.gymId !== gymId);
      }
    }

    if (this.data.activeGymId === gymId) {
      const nextId = Object.keys(this.data.gyms)[0] || '';
      this.data.activeGymId = nextId;
      this.staffDirectory = [];
      this.pendingInvites = [];
      if (isLiveFirebaseConfigured() && nextId && this.data.currentUser?.role === 'super_admin') {
        await this._subscribeGymScopedCollections(nextId, this.data.currentUser);
      }
    }
    this.save();
    return true;
  }

  // Platform MRR calculation (all gyms)
  getPlatformMRR() {
    const tierPrices = { trial: 0, standard: 999, professional: 1999, white_label_pro: 2499 };
    let totalMRR = 0;
    const breakdown = { trial: 0, standard: 0, professional: 0, white_label_pro: 0 };

    for (const gym of Object.values(this.data.gyms)) {
      const sub = gym.subscriptionTier;
      if (sub.status === 'active' || sub.status === 'trial') {
        const price = tierPrices[sub.tier] || 0;
        const monthly = sub.billingCycle === 'annual' ? Math.round(price / 1.1) : price; // ~10% annual discount
        totalMRR += monthly;
        breakdown[sub.tier] = (breakdown[sub.tier] || 0) + monthly;
      }
    }

    return { totalMRR, breakdown };
  }

  logAudit(action, details) {
    const gymId = this.data.activeGymId || 'platform';
    const actorUid = String(firebaseAuth?.currentUser?.uid || this.data.currentUser?.uid || '').slice(0, 128);
    const entry = {
      logId: 'log_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      gymId,
      ...(actorUid ? { actorUid } : {}),
      actorName: String(this.data.currentUser?.fullName || 'System').slice(0, 100) || 'System',
      action: String(action || 'EVENT').slice(0, 60) || 'EVENT',
      details: String(details || '').slice(0, 600),
      timestamp: new Date().toLocaleString()
    };
    this.data.auditLogs.unshift(entry);
    const role = this.data.currentUser?.role;
    if (gymId && gymId !== 'platform' && ['super_admin', 'gym_owner', 'receptionist', 'trainer'].includes(role)) {
      this._fsSet('auditLogs', entry.logId, entry, false);
    }
  }

  resetToDefault() {
    this.data = JSON.parse(JSON.stringify(defaultSeedData));
    this.save();
  }
}

export const store = new StoreService();
