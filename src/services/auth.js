// Authentication & Session Management Service
// Supports Multi-Role access (Gym Owner, Receptionist, Member, Super Admin)

import { store } from './store.js';

export const ROLES = {
  SUPER_ADMIN: 'super_admin',
  GYM_OWNER: 'gym_owner',
  RECEPTIONIST: 'receptionist',
  MEMBER: 'member'
};

class AuthService {
  constructor() {
    this.sessionKey = 'FITPULSE_AUTH_SESSION_V1';
    this.session = this.loadSession();
  }

  loadSession() {
    try {
      const stored = localStorage.getItem(this.sessionKey);
      if (stored) return JSON.parse(stored);
    } catch (e) {
      console.warn('Error loading session', e);
    }
    // Default to Gym Owner session
    return {
      isAuthenticated: true,
      user: {
        uid: 'user_rahul_01',
        fullName: 'Rahul Sharma',
        email: 'rahul@ironforge.com',
        role: ROLES.GYM_OWNER,
        gymId: 'gym_ironforge',
        phone: '+91 98765 00001'
      }
    };
  }

  saveSession() {
    try {
      localStorage.setItem(this.sessionKey, JSON.stringify(this.session));
    } catch (e) {
      console.error('Error saving session', e);
    }
  }

  isAuthenticated() {
    return Boolean(this.session?.isAuthenticated && this.session?.user);
  }

  getCurrentUser() {
    return this.session?.user || {
      fullName: 'Guest User',
      role: 'guest',
      email: ''
    };
  }

  getCurrentRole() {
    return this.session.user?.role || ROLES.GYM_OWNER;
  }

  isOwner() {
    return this.getCurrentRole() === ROLES.GYM_OWNER || this.getCurrentRole() === ROLES.SUPER_ADMIN;
  }

  isReceptionist() {
    return this.getCurrentRole() === ROLES.RECEPTIONIST;
  }

  isMember() {
    return this.getCurrentRole() === ROLES.MEMBER;
  }

  isSuperAdmin() {
    return this.getCurrentRole() === ROLES.SUPER_ADMIN;
  }

  // Fast Persona Switching for paired demo & testing
  switchPersona(roleName, memberId = null) {
    if (roleName === ROLES.GYM_OWNER) {
      this.session = {
        isAuthenticated: true,
        user: {
          uid: 'user_rahul_01',
          fullName: 'Rahul Sharma',
          email: 'rahul@ironforge.com',
          role: ROLES.GYM_OWNER,
          gymId: store.data.activeGymId,
          phone: '+91 98765 00001'
        }
      };
    } else if (roleName === ROLES.RECEPTIONIST) {
      this.session = {
        isAuthenticated: true,
        user: {
          uid: 'user_pooja_02',
          fullName: 'Pooja Desk Manager',
          email: 'desk@ironforge.com',
          role: ROLES.RECEPTIONIST,
          gymId: store.data.activeGymId,
          phone: '+91 98765 00002'
        }
      };
    } else if (roleName === ROLES.MEMBER) {
      const member = memberId 
        ? store.getMembers().find(m => m.memberId === memberId)
        : store.getMembers()[0];

      this.session = {
        isAuthenticated: true,
        user: {
          uid: 'user_mem_' + (member?.memberId || '001'),
          fullName: member ? member.fullName : 'Vikram Malhotra',
          email: member?.email || 'vikram@example.com',
          role: ROLES.MEMBER,
          gymId: store.data.activeGymId,
          phone: member?.phone || '+91 98765 43210',
          memberId: member?.memberId || 'IFF-00214'
        }
      };
    } else if (roleName === ROLES.SUPER_ADMIN) {
      this.session = {
        isAuthenticated: true,
        user: {
          uid: 'user_saas_founder',
          fullName: 'FitPulse Platform Founder',
          email: 'founder@fitpulse.app',
          role: ROLES.SUPER_ADMIN,
          gymId: store.data.activeGymId,
          phone: '+91 99999 88888'
        }
      };
    }

    this.saveSession();
    store.data.currentUser = this.session.user;
    store.save();
    return this.session.user;
  }

  // Direct login credentials check
  login({ email, password, phone, role }) {
    if (phone) {
      // Member phone login
      const member = store.getMembers().find(m => m.phone.includes(phone) || m.phone.replace(/\D/g,'').includes(phone));
      if (!member) throw new Error('No registered membership found for this phone number.');
      return this.switchPersona(ROLES.MEMBER, member.memberId);
    }

    if (email && password) {
      if (email.includes('owner') || email.includes('rahul')) {
        return this.switchPersona(ROLES.GYM_OWNER);
      } else if (email.includes('desk') || email.includes('staff')) {
        return this.switchPersona(ROLES.RECEPTIONIST);
      } else if (email.includes('admin') || email.includes('founder')) {
        return this.switchPersona(ROLES.SUPER_ADMIN);
      } else {
        return this.switchPersona(ROLES.GYM_OWNER);
      }
    }

    throw new Error('Please provide email/password or phone number.');
  }

  logout() {
    this.session = {
      isAuthenticated: false,
      user: null
    };
    this.saveSession();
  }
}

export const auth = new AuthService();
