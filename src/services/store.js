// Reactive Multi-Tenant Store & Business Logic Engine
// Handles LocalStorage persistence + Seed data + Tenant switching

const STORAGE_KEY = 'FITPULSE_GYM_SAAS_STORE_V1';

// Initial Mock Seed Data according to Team Development Specification
const defaultSeedData = {
  activeGymId: 'gym_ironforge',
  currentUser: {
    uid: 'user_rahul_01',
    fullName: 'Rahul Sharma',
    email: 'rahul@ironforge.com',
    role: 'gym_owner', // 'gym_owner' | 'receptionist' | 'super_admin' | 'member'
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
        tier: 'white_label_pro', // 'standard' | 'white_label_pro'
        pricePaid: 2499,
        status: 'active',
        expiresAt: '2027-11-01'
      },
      branding: {
        isWhiteLabelActive: true,
        logoText: 'IRON FORGE',
        subText: 'ATHLETIC CLUB',
        logoUrl: 'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=150&q=80',
        primaryColor: '#10b981', // Kinetic Emerald
        secondaryColor: '#06b6d4', // Cyber Cyan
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
        expiresAt: '2027-05-15'
      },
      branding: {
        isWhiteLabelActive: false, // Standard Tier uses FitPulse default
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
    }
  },
  plans: [
    {
      planId: 'plan_1m',
      gymId: 'gym_ironforge',
      name: 'Monthly Standard',
      durationValue: 1,
      durationUnit: 'months',
      price: 250000, // ₹2,500 in minor units (paise)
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
        planName: 'Annual VIP Athlete',
        startDate: '2025-12-28',
        endDate: '2026-12-28',
        status: 'active',
        daysRemaining: 40
      },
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
        planName: 'Quarterly Pro Athlete',
        startDate: '2026-08-20',
        endDate: '2026-11-20',
        status: 'expiring_soon',
        daysRemaining: 2
      },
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
        planName: 'Half-Yearly Elite',
        startDate: '2026-05-10',
        endDate: '2026-11-22',
        status: 'expiring_soon',
        daysRemaining: 4
      },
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
        planName: 'Quarterly Pro Athlete',
        startDate: '2026-08-14',
        endDate: '2026-11-14', // Expired 4 days ago
        status: 'expired',
        daysRemaining: 0
      },
      totalOutstandingBalance: 150000, // ₹1,500 dues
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
        planName: 'Monthly Standard',
        startDate: '2026-11-01',
        endDate: '2026-12-01',
        status: 'active',
        daysRemaining: 13
      },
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
      amount: 1800000, // ₹18,000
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

  // Tenant / Active Gym Getters
  getActiveGym() {
    return this.data.gyms[this.data.activeGymId] || this.data.gyms['gym_ironforge'];
  }

  switchGym(gymId) {
    if (this.data.gyms[gymId]) {
      this.data.activeGymId = gymId;
      this.save();
    }
  }

  switchRole(role) {
    this.data.currentUser.role = role;
    this.save();
  }

  // Member Operations
  getMembers() {
    const gymId = this.data.activeGymId;
    return this.data.members.filter(m => m.gymId === gymId);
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
      totalOutstandingBalance: memberData.totalOutstandingBalance || 0
    };

    this.data.members.unshift(newMember);

    this.logAudit('MEMBER_CREATED', `Registered new member ${newMember.fullName} (${memberId})`);
    this.save();
    return newMember;
  }

  updateMember(memberId, updates) {
    const member = this.data.members.find(m => m.memberId === memberId && m.gymId === this.data.activeGymId);
    if (member) {
      Object.assign(member, updates);
      this.logAudit('MEMBER_UPDATED', `Updated details for ${member.fullName} (${memberId})`);
      this.save();
      return member;
    }
    return null;
  }

  // Attendance Check-In
  checkInMember(memberId, overrideReason = '') {
    const member = this.data.members.find(m => m.memberId === memberId && m.gymId === this.data.activeGymId);
    if (!member) throw new Error('Member not found');

    const todayStr = new Date().toISOString().split('T')[0];
    const gym = this.getActiveGym();

    // Check duplicate check-in today
    if (!gym.settings.allowMultipleDailyCheckIns) {
      const alreadyCheckedIn = this.data.attendance.some(
        a => a.gymId === gym.gymId && a.memberId === memberId && a.dateString === todayStr
      );
      if (alreadyCheckedIn) {
        throw new Error(`Member ${member.fullName} has already checked in today!`);
      }
    }

    // Check active subscription
    const isExpired = member.currentSubscription && member.currentSubscription.status === 'expired';
    if (isExpired && !overrideReason) {
      throw new Error(`Subscription expired. Front-desk authorized override reason required.`);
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
    this.logAudit('CHECK_IN', `Check-in recorded for ${member.fullName}${overrideReason ? ` (Override: ${overrideReason})` : ''}`);
    this.save();
    return checkInRecord;
  }

  getTodayAttendance() {
    const todayStr = new Date().toISOString().split('T')[0];
    const gymId = this.data.activeGymId;
    return this.data.attendance.filter(a => a.gymId === gymId && a.dateString === todayStr);
  }

  // Payments & Invoicing
  recordPayment({ memberId, amount, method, reference, notes, subscriptionId }) {
    const gym = this.getActiveGym();
    const member = this.data.members.find(m => m.memberId === memberId && m.gymId === gym.gymId);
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
      amount: parseInt(amount, 10), // in integer minor units
      method,
      reference: reference || 'DIRECT',
      paidAt: new Date().toLocaleString(),
      receivedBy: this.data.currentUser.fullName,
      notes: notes || ''
    };

    this.data.payments.unshift(paymentRecord);

    // Reduce member outstanding balance if any
    if (member.totalOutstandingBalance > 0) {
      member.totalOutstandingBalance = Math.max(0, member.totalOutstandingBalance - paymentRecord.amount);
    }

    this.logAudit('PAYMENT_RECORDED', `Payment of ₹${(paymentRecord.amount / 100).toLocaleString()} recorded for ${member.fullName} (${receiptNo})`);
    this.save();
    return paymentRecord;
  }

  getPayments() {
    const gymId = this.data.activeGymId;
    return this.data.payments.filter(p => p.gymId === gymId);
  }

  // White-label Customizer
  updateGymBranding(brandingUpdates) {
    const gym = this.getActiveGym();
    Object.assign(gym.branding, brandingUpdates);
    this.logAudit('BRANDING_UPDATED', `White-label brand assets and theme updated for ${gym.gymName}`);
    this.save();
  }

  // Dashboard Aggregates
  getDashboardKPIs() {
    const gymId = this.data.activeGymId;
    const members = this.getMembers();
    const todayAttendance = this.getTodayAttendance();
    const payments = this.getPayments();

    const activeMembers = members.filter(m => m.currentSubscription && m.currentSubscription.status === 'active');
    const expiringSoon = members.filter(m => m.currentSubscription && m.currentSubscription.status === 'expiring_soon');
    const expired = members.filter(m => m.currentSubscription && m.currentSubscription.status === 'expired');

    const totalCollectionsPaise = payments.reduce((acc, p) => acc + (p.amount || 0), 0);
    const totalPendingDuesPaise = members.reduce((acc, m) => acc + (m.totalOutstandingBalance || 0), 0);

    return {
      totalMembers: members.length,
      activeMembersCount: activeMembers.length,
      expiringSoonMembers: expiringSoon,
      expiredMembers: expired,
      todayAttendanceCount: todayAttendance.length,
      monthlyCollectionsRupees: totalCollectionsPaise / 100,
      pendingDuesRupees: totalPendingDuesPaise / 100
    };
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
