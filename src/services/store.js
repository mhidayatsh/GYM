// Reactive Multi-Tenant Store & Business Logic Engine
// Handles LocalStorage persistence + Seed data + Full CRUD + Financial Math + CSV Exports

const STORAGE_KEY = 'FITPULSE_GYM_SAAS_STORE_V1';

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
        allowExpiredCheckInOverride: true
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
      notes: 'Locker #42 allocated. Prefers evening workouts.'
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
      dateString: '2026-11-18',
      recordedBy: 'Rahul Sharma',
      overrideUsed: false,
      method: 'RFID Tap / Check-in'
    },
    {
      attendanceId: 'att_02',
      gymId: 'gym_ironforge',
      memberId: 'IFF-00215',
      memberName: 'Sneha Patel',
      checkInTime: '08:30 AM',
      dateString: '2026-11-18',
      recordedBy: 'Rahul Sharma',
      overrideUsed: false,
      method: 'Manual Staff Check'
    },
    {
      attendanceId: 'att_03',
      gymId: 'gym_ironforge',
      memberId: 'IFF-00218',
      memberName: 'Priya Nair',
      checkInTime: '10:05 AM',
      dateString: '2026-11-18',
      recordedBy: 'Rahul Sharma',
      overrideUsed: false,
      method: 'Mobile QR Kiosk'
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
  ]
};

class StoreService {
  constructor() {
    this.listeners = new Set();
    this.data = this.load();
    this.recalculateAllMemberStatuses();
  }

  load() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        return JSON.parse(stored);
      }
    } catch (e) {
      console.warn('Could not load from localStorage, using seed data', e);
    }
    return JSON.parse(JSON.stringify(defaultSeedData));
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch (e) {
      console.error('Failed to save to localStorage', e);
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

  // Active Gym Tenant
  getActiveGym() {
    return this.data.gyms[this.data.activeGymId] || this.data.gyms['gym_ironforge'];
  }

  switchGym(gymId) {
    if (this.data.gyms[gymId]) {
      this.data.activeGymId = gymId;
      this.save();
    }
  }

  // Calendar Arithmetic: Calculates accurate end date handling leap years and month ends (Jan 31 -> Feb 28)
  calculateEndDate(startDateStr, durationMonths = 1, durationDays = 0) {
    const start = new Date(startDateStr);
    if (durationMonths > 0) {
      const targetMonth = start.getMonth() + durationMonths;
      start.setMonth(targetMonth);
      // If day overflowed into next month (e.g., Jan 31 + 1 month became March 2/3), set to last day of target month
      if (start.getMonth() !== (targetMonth % 12)) {
        start.setDate(0);
      }
    }
    if (durationDays > 0) {
      start.setDate(start.getDate() + durationDays);
    }
    return start.toISOString().split('T')[0];
  }

  // Member Status State Machine
  recalculateAllMemberStatuses() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (const member of this.data.members) {
      const sub = member.currentSubscription;
      if (sub && sub.endDate) {
        const end = new Date(sub.endDate);
        end.setHours(0, 0, 0, 0);
        const diffDays = Math.ceil((end - today) / (1000 * 60 * 60 * 24));
        sub.daysRemaining = Math.max(0, diffDays);

        if (diffDays < 0) {
          sub.status = 'expired';
        } else if (diffDays <= (this.getActiveGym().settings.expiringAlertDays || 7)) {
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

  addPlan(plan) {
    const gym = this.getActiveGym();
    const newPlan = {
      planId: 'plan_' + Date.now(),
      gymId: gym.gymId,
      name: plan.name,
      durationValue: parseInt(plan.durationValue, 10),
      durationUnit: plan.durationUnit || 'months',
      price: parseInt(plan.price, 10), // in minor units
      description: plan.description || '',
      active: true
    };
    this.data.plans.push(newPlan);
    this.logAudit('PLAN_CREATED', `Added plan: ${newPlan.name} (₹${newPlan.price/100})`);
    this.save();
    return newPlan;
  }

  updatePlan(planId, updates) {
    const p = this.data.plans.find(pl => pl.planId === planId && pl.gymId === this.data.activeGymId);
    if (p) {
      Object.assign(p, updates);
      this.logAudit('PLAN_UPDATED', `Updated plan: ${p.name}`);
      this.save();
      return p;
    }
    return null;
  }

  archivePlan(planId) {
    const p = this.data.plans.find(pl => pl.planId === planId && pl.gymId === this.data.activeGymId);
    if (p) {
      p.active = false;
      this.logAudit('PLAN_ARCHIVED', `Archived plan: ${p.name}`);
      this.save();
      return true;
    }
    return false;
  }

  // Member Operations
  getMembers() {
    const gymId = this.data.activeGymId;
    return this.data.members.filter(m => m.gymId === gymId);
  }

  getMemberById(memberId) {
    return this.data.members.find(m => m.memberId === memberId && m.gymId === this.data.activeGymId);
  }

  addMember(memberData) {
    const gym = this.getActiveGym();
    const count = this.getMembers().length + 1;
    const memberId = `${gym.branding.memberIdPrefix}${String(count).padStart(5, '0')}`;

    const newMember = {
      ...memberData,
      memberId,
      gymId: gym.gymId,
      joiningDate: memberData.joiningDate || new Date().toISOString().split('T')[0],
      status: 'active',
      subscriptionHistory: [],
      totalOutstandingBalance: memberData.totalOutstandingBalance || 0
    };

    this.data.members.unshift(newMember);
    this.recalculateAllMemberStatuses();
    this.logAudit('MEMBER_CREATED', `Registered member ${newMember.fullName} (${memberId})`);
    this.save();
    return newMember;
  }

  updateMember(memberId, updates) {
    const member = this.getMemberById(memberId);
    if (member) {
      Object.assign(member, updates);
      this.logAudit('MEMBER_UPDATED', `Updated member ${member.fullName} (${memberId})`);
      this.save();
      return member;
    }
    return null;
  }

  deactivateMember(memberId, reason = 'Deactivated by staff') {
    const member = this.getMemberById(memberId);
    if (member) {
      member.status = 'inactive';
      this.logAudit('MEMBER_DEACTIVATED', `Deactivated ${member.fullName} (${memberId}): ${reason}`);
      this.save();
      return true;
    }
    return false;
  }

  reactivateMember(memberId) {
    const member = this.getMemberById(memberId);
    if (member) {
      member.status = 'active';
      this.logAudit('MEMBER_REACTIVATED', `Reactivated ${member.fullName} (${memberId})`);
      this.save();
      return true;
    }
    return false;
  }

  // Subscriptions & Renewal Flow
  renewSubscription({ memberId, planId, discountPaise = 0, paidPaise = 0, paymentMode = 'UPI', reference = '' }) {
    const member = this.getMemberById(memberId);
    if (!member) throw new Error('Member not found');
    const plan = this.data.plans.find(p => p.planId === planId);
    if (!plan) throw new Error('Plan not found');

    const todayStr = new Date().toISOString().split('T')[0];
    let newStart = todayStr;

    // If member has active subscription that has not expired yet, extend from previous end date
    if (member.currentSubscription && member.currentSubscription.endDate) {
      const currentEnd = new Date(member.currentSubscription.endDate);
      const today = new Date(todayStr);
      if (currentEnd >= today) {
        currentEnd.setDate(currentEnd.getDate() + 1);
        newStart = currentEnd.toISOString().split('T')[0];
      }
    }

    const newEnd = this.calculateEndDate(newStart, plan.durationValue, 0);
    const finalFee = Math.max(0, plan.price - discountPaise);
    const remainingBalance = Math.max(0, finalFee - paidPaise);

    // Archive previous subscription into member history
    if (member.currentSubscription) {
      if (!member.subscriptionHistory) member.subscriptionHistory = [];
      member.subscriptionHistory.unshift({ ...member.currentSubscription });
    }

    // Assign new subscription
    member.currentSubscription = {
      subscriptionId: 'sub_' + Date.now(),
      planId: plan.planId,
      planName: plan.name,
      startDate: newStart,
      endDate: newEnd,
      fee: finalFee,
      discount: discountPaise,
      status: 'active',
      daysRemaining: plan.durationValue * 30
    };

    member.totalOutstandingBalance += remainingBalance;

    // Record payment if paid amount > 0
    let receipt = null;
    if (paidPaise > 0) {
      receipt = this.recordPayment({
        memberId: member.memberId,
        amount: paidPaise,
        method: paymentMode,
        reference: reference || 'RENEWAL-DIRECT',
        notes: `Plan renewal: ${plan.name} (${newStart} to ${newEnd})`,
        subscriptionId: member.currentSubscription.subscriptionId
      });
    }

    this.recalculateAllMemberStatuses();
    this.logAudit('PLAN_RENEWED', `Renewed ${plan.name} for ${member.fullName} (${newStart} to ${newEnd})`);
    this.save();
    return { subscription: member.currentSubscription, receipt };
  }

  // Attendance Check-In
  checkInMember(memberId, overrideReason = '') {
    const member = this.getMemberById(memberId);
    if (!member) throw new Error('Member not found');

    const todayStr = new Date().toISOString().split('T')[0];
    const gym = this.getActiveGym();

    // Prevent duplicate check-in today
    if (!gym.settings.allowMultipleDailyCheckIns) {
      const alreadyCheckedIn = this.data.attendance.some(
        a => a.gymId === gym.gymId && a.memberId === memberId && a.dateString === todayStr
      );
      if (alreadyCheckedIn) {
        throw new Error(`Member ${member.fullName} has already checked in today!`);
      }
    }

    // Check expiry
    const isExpired = member.currentSubscription && member.currentSubscription.status === 'expired';
    if (isExpired && !overrideReason) {
      throw new Error(`Membership expired. Front-desk supervisor override reason required.`);
    }

    const checkInRecord = {
      attendanceId: 'att_' + Date.now(),
      gymId: gym.gymId,
      memberId: member.memberId,
      memberName: member.fullName,
      checkInTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      dateString: todayStr,
      recordedBy: this.data.currentUser.fullName,
      overrideUsed: Boolean(overrideReason),
      overrideReason: overrideReason || undefined,
      method: overrideReason ? 'Staff Override' : 'Front Desk Terminal'
    };

    this.data.attendance.unshift(checkInRecord);
    this.logAudit('CHECK_IN', `Check-in for ${member.fullName}${overrideReason ? ` (Override: ${overrideReason})` : ''}`);
    this.save();
    return checkInRecord;
  }

  getTodayAttendance() {
    const todayStr = new Date().toISOString().split('T')[0];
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

  // Payments & Invoicing
  recordPayment({ memberId, amount, method, reference, notes, subscriptionId }) {
    const gym = this.getActiveGym();
    const member = this.getMemberById(memberId);
    if (!member) throw new Error('Member not found');

    const count = this.data.payments.filter(p => p.gymId === gym.gymId).length + 1;
    const receiptNo = `${gym.branding.receiptPrefix}${String(count).padStart(5, '0')}`;

    const paymentRecord = {
      paymentId: 'pay_' + Date.now(),
      gymId: gym.gymId,
      receiptNo,
      memberId: member.memberId,
      memberName: member.fullName,
      subscriptionId,
      amount: parseInt(amount, 10), // minor units
      method,
      reference: reference || 'DIRECT',
      paidAt: new Date().toLocaleString(),
      receivedBy: this.data.currentUser.fullName,
      notes: notes || ''
    };

    this.data.payments.unshift(paymentRecord);

    // Adjust outstanding balance
    if (member.totalOutstandingBalance > 0) {
      member.totalOutstandingBalance = Math.max(0, member.totalOutstandingBalance - paymentRecord.amount);
    }

    this.logAudit('PAYMENT_RECORDED', `Payment of ₹${(paymentRecord.amount / 100).toLocaleString('en-IN')} for ${member.fullName} (${receiptNo})`);
    this.save();
    return paymentRecord;
  }

  getPayments(memberId = null) {
    const gymId = this.data.activeGymId;
    let list = this.data.payments.filter(p => p.gymId === gymId);
    if (memberId) list = list.filter(p => p.memberId === memberId);
    return list;
  }

  // Expenses CRUD
  getExpenses() {
    const gymId = this.data.activeGymId;
    return this.data.expenses.filter(e => e.gymId === gymId);
  }

  addExpense({ category, amount, note, expenseDate }) {
    const gym = this.getActiveGym();
    const newExpense = {
      expenseId: 'exp_' + Date.now(),
      gymId: gym.gymId,
      category,
      amount: parseInt(amount, 10),
      note: note || '',
      expenseDate: expenseDate || new Date().toISOString().split('T')[0],
      createdBy: this.data.currentUser.fullName
    };
    this.data.expenses.unshift(newExpense);
    this.logAudit('EXPENSE_LOGGED', `Expense of ₹${(newExpense.amount/100).toLocaleString('en-IN')} (${category})`);
    this.save();
    return newExpense;
  }

  deleteExpense(expenseId) {
    const idx = this.data.expenses.findIndex(e => e.expenseId === expenseId && e.gymId === this.data.activeGymId);
    if (idx !== -1) {
      this.data.expenses.splice(idx, 1);
      this.save();
      return true;
    }
    return false;
  }

  // White-Label Customizer
  updateGymBranding(brandingUpdates) {
    const gym = this.getActiveGym();
    Object.assign(gym.branding, brandingUpdates);
    this.logAudit('BRANDING_UPDATED', `Branding updated for ${gym.gymName}`);
    this.save();
  }

  // Reports & Financial Calculations
  getFinancialReport() {
    const payments = this.getPayments();
    const expenses = this.getExpenses();
    const members = this.getMembers();

    const grossCollectionsPaise = payments.reduce((acc, p) => acc + (p.amount || 0), 0);
    const totalExpensesPaise = expenses.reduce((acc, e) => acc + (e.amount || 0), 0);
    const netCollectionsPaise = grossCollectionsPaise - totalExpensesPaise;
    const totalPendingDuesPaise = members.reduce((acc, m) => acc + (m.totalOutstandingBalance || 0), 0);

    // Method Breakdown
    const methodBreakdown = { UPI: 0, Cash: 0, Card: 0, 'Bank Transfer': 0 };
    for (const p of payments) {
      const mode = p.method || 'Other';
      methodBreakdown[mode] = (methodBreakdown[mode] || 0) + p.amount;
    }

    return {
      grossCollectionsRupees: grossCollectionsPaise / 100,
      totalExpensesRupees: totalExpensesPaise / 100,
      netCollectionsRupees: netCollectionsPaise / 100,
      pendingDuesRupees: totalPendingDuesPaise / 100,
      methodBreakdown
    };
  }

  getDashboardKPIs() {
    this.recalculateAllMemberStatuses();
    const members = this.getMembers();
    const todayAttendance = this.getTodayAttendance();
    const finances = this.getFinancialReport();

    const activeMembers = members.filter(m => m.currentSubscription && m.currentSubscription.status === 'active');
    const expiringSoon = members.filter(m => m.currentSubscription && m.currentSubscription.status === 'expiring_soon');
    const expired = members.filter(m => m.currentSubscription && m.currentSubscription.status === 'expired');

    return {
      totalMembers: members.length,
      activeMembersCount: activeMembers.length,
      expiringSoonMembers: expiringSoon,
      expiredMembers: expired,
      todayAttendanceCount: todayAttendance.length,
      monthlyCollectionsRupees: finances.grossCollectionsRupees,
      pendingDuesRupees: finances.pendingDuesRupees
    };
  }

  // CSV Data Export Engine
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
      keys.join(separator) +
      '\n' +
      rows.map(row => {
        return keys.map(k => {
          let cell = row[k] === null || row[k] === undefined ? '' : row[k];
          cell = cell instanceof Date ? cell.toLocaleString() : cell.toString().replace(/"/g, '""');
          if (cell.search(/("|,|\n)/g) >= 0) cell = `"${cell}"`;
          return cell;
        }).join(separator);
      }).join('\n');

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
      Time: a.checkInTime,
      MemberID: a.memberId,
      MemberName: a.memberName,
      Method: a.method,
      RecordedBy: a.recordedBy,
      OverrideUsed: a.overrideUsed ? 'YES' : 'NO',
      OverrideReason: a.overrideReason || ''
    }));
    this.exportToCSV('gym_attendance', rows);
  }

  exportPaymentsCSV() {
    const rows = this.getPayments().map(p => ({
      ReceiptNo: p.receiptNo,
      Date: p.paidAt,
      MemberID: p.memberId,
      MemberName: p.memberName,
      AmountRupees: (p.amount / 100),
      Method: p.method,
      Reference: p.reference,
      ReceivedBy: p.receivedBy,
      Notes: p.notes
    }));
    this.exportToCSV('gym_payments', rows);
  }

  // ─── SaaS Subscription Management (Super Admin Only) ────────────────────────

  getAllGyms() {
    return Object.values(this.data.gyms);
  }

  getGymById(gymId) {
    return this.data.gyms[gymId] || null;
  }

  // Update subscription tier for any gym (developer/super-admin operation)
  updateGymSubscription(gymId, tierData) {
    const gym = this.data.gyms[gymId];
    if (!gym) throw new Error(`Gym ${gymId} not found`);

    const previousTier = gym.subscriptionTier?.tier;
    Object.assign(gym.subscriptionTier, tierData);

    // Auto-update white-label flag based on tier
    if (tierData.tier === 'white_label_pro') {
      gym.branding.isWhiteLabelActive = true;
    } else if (tierData.tier && tierData.tier !== 'white_label_pro') {
      gym.branding.isWhiteLabelActive = false;
    }

    this.logAudit('SUBSCRIPTION_CHANGED',
      `Gym ${gym.gymName}: ${previousTier} → ${tierData.tier || previousTier} by ${this.data.currentUser.fullName}`);
    this.save();
    return gym;
  }

  // Suspend a gym (all features locked, read-only)
  suspendGym(gymId, reason = 'Non-payment / Policy violation') {
    const gym = this.data.gyms[gymId];
    if (!gym) throw new Error(`Gym ${gymId} not found`);

    gym.subscriptionTier.status = 'suspended';
    gym.subscriptionTier.suspendedReason = reason;
    this.logAudit('GYM_SUSPENDED', `Gym ${gym.gymName} SUSPENDED: ${reason}`);
    this.save();
    return gym;
  }

  // Reactivate a suspended gym
  reactivateGym(gymId) {
    const gym = this.data.gyms[gymId];
    if (!gym) throw new Error(`Gym ${gymId} not found`);

    gym.subscriptionTier.status = 'active';
    gym.subscriptionTier.suspendedReason = null;
    this.logAudit('GYM_REACTIVATED', `Gym ${gym.gymName} reactivated`);
    this.save();
    return gym;
  }

  // Convert trial to paid plan
  convertTrialToPaid(gymId, newTier, billingCycle = 'monthly') {
    const gym = this.data.gyms[gymId];
    if (!gym) throw new Error(`Gym ${gymId} not found`);

    const tierPrices = { standard: 999, professional: 1999, white_label_pro: 2499 };
    const expiryDate = new Date();
    expiryDate.setMonth(expiryDate.getMonth() + (billingCycle === 'annual' ? 12 : 1));

    this.updateGymSubscription(gymId, {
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
  setFeatureOverride(gymId, featureName, allowed) {
    const gym = this.data.gyms[gymId];
    if (!gym) throw new Error(`Gym ${gymId} not found`);

    if (!gym.subscriptionTier.featureOverrides) gym.subscriptionTier.featureOverrides = {};
    gym.subscriptionTier.featureOverrides[featureName] = Boolean(allowed);

    this.logAudit('FEATURE_OVERRIDE',
      `${gym.gymName}: feature "${featureName}" ${allowed ? 'ENABLED' : 'DISABLED'} by override`);
    this.save();
    return gym;
  }

  // Remove a specific feature override (revert to tier default)
  removeFeatureOverride(gymId, featureName) {
    const gym = this.data.gyms[gymId];
    if (!gym) return;
    if (gym.subscriptionTier.featureOverrides) {
      delete gym.subscriptionTier.featureOverrides[featureName];
    }
    this.logAudit('FEATURE_OVERRIDE_REMOVED', `${gym.gymName}: override for "${featureName}" removed`);
    this.save();
  }

  // Provision a brand new gym workspace (super-admin creates gym)
  provisionGym({ gymName, ownerName, ownerEmail, ownerPhone, city, state, tier = 'trial' }) {
    const gymId = 'gym_' + gymName.toLowerCase().replace(/[^a-z0-9]/g, '').substring(0, 10) + '_' + Date.now();
    const prefix = gymName.substring(0, 3).toUpperCase() + '-';

    const trialEnd = new Date();
    trialEnd.setDate(trialEnd.getDate() + 14);

    const newGym = {
      gymId,
      gymName,
      legalEntity: gymName + ' Pvt. Ltd.',
      slug: gymId.replace('gym_', ''),
      ownerUid: 'user_' + ownerEmail.split('@')[0] + '_' + Date.now(),
      phone: ownerPhone || '',
      email: ownerEmail,
      address: { street: '', city: city || '', state: state || '', pincode: '', country: 'India' },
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
        isWhiteLabelActive: false,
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
        allowExpiredCheckInOverride: false
      }
    };

    this.data.gyms[gymId] = newGym;
    this.logAudit('GYM_PROVISIONED',
      `New gym workspace created: ${gymName} (${gymId}) for ${ownerName} — Tier: ${tier}`);
    this.save();
    return newGym;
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
    this.data.auditLogs.unshift({
      logId: 'log_' + Date.now(),
      gymId: this.data.activeGymId,
      actorName: this.data.currentUser.fullName,
      action,
      details,
      timestamp: new Date().toLocaleString()
    });
  }

  resetToDefault() {
    this.data = JSON.parse(JSON.stringify(defaultSeedData));
    this.save();
  }
}

export const store = new StoreService();
