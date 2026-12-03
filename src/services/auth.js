// Authentication & Multi-Role Session Management Service
// Uses Real Firebase Auth + Cloud Firestore (/users/{uid}, /invites/{email}) when configured,
// and cleanly isolates Local Demo Mode strictly to unconfigured local builds.

import {
  firebaseAuth,
  db,
  serverTimestamp,
  isLiveFirebaseConfigured,
  isDemoModeAllowed,
  getSecondaryAuth,
  SUPER_ADMIN_EMAIL
} from '../config/firebase.js';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  sendPasswordResetEmail,
  sendEmailVerification,
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
  updateProfile,
  signOut
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  query,
  where
} from 'firebase/firestore';
import { store } from './store.js';
import { SUBSCRIPTION_TIERS } from '../config/features.js';
import { normalizePhoneE164, normalizeEmail, phoneLast10 } from '../utils/phone.js';
import { isValidImageReference, generateSecureTempPassword, validatePasswordStrength } from '../utils/media.js';

export const ROLES = {
  SUPER_ADMIN: 'super_admin',
  GYM_OWNER: 'gym_owner',
  RECEPTIONIST: 'receptionist',
  TRAINER: 'trainer',
  MEMBER: 'member'
};

export function mapFirebaseAuthError(err) {
  const code = err?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password (or no password account exists for this email yet — use Google Sign-In or ask Admin to provision your login).';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Please sign in instead.';
    case 'auth/weak-password':
      return 'Password must be at least 8 characters long and include at least one letter and one number.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact your administrator.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes and try again.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completing.';
    case 'auth/popup-blocked':
      return 'Browser blocked the sign-in popup. Please allow popups for this site.';
    case 'auth/unauthorized-domain':
      return `Domain "${window.location.hostname}" is not authorized in Firebase Console → Authentication → Settings → Authorized domains.`;
    case 'auth/operation-not-allowed':
      return 'This sign-in method is not enabled yet in Firebase Console → Authentication → Sign-in method.';
    case 'auth/billing-not-enabled':
    case 'auth/quota-exceeded':
      return 'Real SMS OTP requires Firebase Blaze billing or a Console Test Phone Number. Use Email/Google sign-in below or add a test number in Firebase Console.';
    case 'auth/invalid-phone-number':
      return 'Please enter a valid 10-digit mobile number or full international format (e.g. +91 9876543210).';
    case 'auth/invalid-verification-code':
      return 'Incorrect 6-digit OTP code. Please check and try again.';
    case 'auth/code-expired':
      return 'OTP expired. Please request a fresh code.';
    case 'auth/captcha-check-failed':
      return 'reCAPTCHA verification failed. Please reload and try again.';
    case 'permission-denied':
      return 'Cloud Firestore permission denied. Verify your account permissions and published Firestore security rules.';
    case 'unavailable':
      return 'Unable to reach Cloud Firestore. Check your internet connection or verify Firestore database is created in Firebase Console.';
    default:
      return err?.message || 'Authentication failed. Please try again.';
  }
}

class AuthService {
  constructor() {
    this.sessionKey = 'FITPULSE_AUTH_SESSION_V1';
    this.isLive = isLiveFirebaseConfigured();
    this.demoAllowed = isDemoModeAllowed();
    this.initialized = !this.isLive;
    this.lastAuthError = this.isLive || this.demoAllowed ? '' : 'Firebase configuration is missing in this build.';
    this.authListeners = new Set();
    this._initPromise = null;
    this._recaptchaVerifier = null;
    this._confirmationResult = null;
    this._pendingPhone = '';
    this._pendingSignupHints = null;
    this._activeResolution = null;
    this.session = (!this.isLive && this.demoAllowed)
      ? this.loadDemoSession()
      : { isAuthenticated: false, user: null };
  }

  onChange(listener) {
    this.authListeners.add(listener);
    return () => this.authListeners.delete(listener);
  }

  _notifyAuthChange() {
    for (const listener of this.authListeners) {
      try {
        listener(this.session);
      } catch (err) {
        console.error('Auth listener error:', err);
      }
    }
  }

  loadDemoSession() {
    try {
      const stored = localStorage.getItem(this.sessionKey);
      if (stored) return JSON.parse(stored);
    } catch (e) {
      console.warn('Error loading demo session', e);
    }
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

  saveDemoSession() {
    if (this.isLive) return;
    try {
      localStorage.setItem(this.sessionKey, JSON.stringify(this.session));
    } catch (e) {
      console.error('Error saving demo session', e);
    }
  }

  /**
   * Initializes Firebase Auth state observer and waits for the first auth resolution.
   */
  init() {
    if (!this.isLive || !firebaseAuth) {
      this.initialized = true;
      return Promise.resolve(this.session);
    }
    if (this._initPromise) return this._initPromise;

    this._initPromise = new Promise((resolve) => {
      let firstResolved = false;

      onAuthStateChanged(firebaseAuth, async (fbUser) => {
        try {
          this.lastAuthError = '';
          if (fbUser) {
            const hints = this._pendingSignupHints || {};
            this._pendingSignupHints = null;
            await this._handleSignedInFirebaseUser(fbUser, hints);
          } else {
            this.session = { isAuthenticated: false, user: null };
            store.resetLiveState();
          }
        } catch (err) {
          console.error('Auth state resolution error:', err);
          this.lastAuthError = mapFirebaseAuthError(err);
          this.session = { isAuthenticated: false, user: null };
          if (err?.code === 'permission-denied' && firebaseAuth?.currentUser) {
            try { await signOut(firebaseAuth); } catch (_) {}
          }
        } finally {
          this.initialized = true;
          this._notifyAuthChange();
          if (!firstResolved) {
            firstResolved = true;
            resolve(this.session);
          }
        }
      });
    });

    return this._initPromise;
  }

  async _handleSignedInFirebaseUser(fbUser, hints = {}) {
    if (this._activeResolution && this._activeResolution.uid === fbUser.uid) {
      return this._activeResolution.promise;
    }

    const promise = (async () => {
      const userProfile = await this._resolveOrCreateUserProfile(fbUser, hints);
      this.session = { isAuthenticated: true, user: userProfile };
      await store.hydrateFromFirestore(userProfile);
      return userProfile;
    })();

    this._activeResolution = { uid: fbUser.uid, promise };
    try {
      return await promise;
    } finally {
      if (this._activeResolution?.uid === fbUser.uid) {
        this._activeResolution = null;
      }
    }
  }

  async _resolveOrCreateUserProfile(fbUser, hints = {}) {
    const userRef = doc(db, 'users', fbUser.uid);
    const snap = await getDoc(userRef);

    if (snap.exists()) {
      const data = snap.data();
      if (data.status === 'disabled') {
        await signOut(firebaseAuth);
        throw Object.assign(new Error('This account has been disabled.'), { code: 'auth/user-disabled' });
      }
      try {
        await updateDoc(userRef, { lastLoginAt: serverTimestamp() });
      } catch (_) {}

      const resolvedExisting = {
        uid: fbUser.uid,
        fullName: data.fullName || fbUser.displayName || 'FitPulse User',
        email: data.email || fbUser.email || '',
        phone: data.phone || fbUser.phoneNumber || '',
        photoUrl: data.photoUrl || fbUser.photoURL || '',
        role: data.role || ROLES.MEMBER,
        gymId: data.gymId || '',
        memberId: data.memberId || null,
        status: data.status || 'active',
        authProvider: data.authProvider || 'firebase',
        mustChangePassword: Boolean(data.mustChangePassword)
      };

      const claimed = await this._claimPendingInviteDoc(fbUser, resolvedExisting);
      return claimed || resolvedExisting;
    }

    // First login for this Firebase UID -> Determine role cleanly
    const email = normalizeEmail(fbUser.email);
    const phoneE164 = normalizePhoneE164(fbUser.phoneNumber || hints.phone);
    const providerId = fbUser.providerData?.[0]?.providerId || (phoneE164 ? 'phone' : 'password');

    let role = ROLES.MEMBER;
    let gymId = '';
    let memberId = null;
    let fullName = hints.fullName || fbUser.displayName || (email ? email.split('@')[0] : 'Gym Member');
    let inviteRefToMark = null;

    // 1. Bootstrap Platform Founder / Super Admin (requires verified email matching VITE_SUPER_ADMIN_EMAIL)
    if (email && SUPER_ADMIN_EMAIL && email === SUPER_ADMIN_EMAIL && fbUser.emailVerified) {
      role = ROLES.SUPER_ADMIN;
      gymId = 'platform';
      fullName = fbUser.displayName || 'FitPulse Platform Founder';
    } else if (email && fbUser.emailVerified) {
      // 2. Check verified invite in /invites/{email}
      try {
        const invRef = doc(db, 'invites', email);
        const invSnap = await getDoc(invRef);
        if (invSnap.exists() && !invSnap.data().used) {
          const inv = invSnap.data();
          role = inv.role || ROLES.MEMBER;
          gymId = inv.gymId || '';
          memberId = inv.memberId || null;
          fullName = inv.fullName || fullName;
          inviteRefToMark = invRef;
        }
      } catch (e) {
        console.warn('Invite lookup skipped:', e.code || e.message);
      }
    }

    // 3. If Member, try matching an enrolled gym member record by phoneE164 or verified email
    if (role === ROLES.MEMBER && !memberId) {
      const clubHintId = hints.clubId || this.getPendingClubHint()?.clubId || '';
      const matched = await this._lookupMemberRecord(fbUser, phoneE164, email, clubHintId);
      if (matched) {
        gymId = matched.gymId || '';
        memberId = matched.memberId || null;
        fullName = matched.fullName || fullName;
      }
    }

    const googlePhoto = fbUser.photoURL && isValidImageReference(fbUser.photoURL) ? fbUser.photoURL : '';
    const newProfile = {
      uid: fbUser.uid,
      fullName: String(fullName).slice(0, 100),
      email: email || '',
      phone: phoneE164 || '',
      photoUrl: googlePhoto,
      role,
      gymId: gymId || '',
      memberId: memberId || null,
      status: 'active',
      authProvider: providerId,
      createdAt: serverTimestamp(),
      lastLoginAt: serverTimestamp()
    };

    try {
      await setDoc(userRef, newProfile);
    } catch (err) {
      if (role === ROLES.SUPER_ADMIN && err?.code === 'permission-denied') {
        throw new Error('Super Admin bootstrap requires pre-seeding your /users/{uid} or /invites/{email} document in Firestore Console.');
      }
      throw err;
    }

    if (inviteRefToMark) {
      try {
        await updateDoc(inviteRefToMark, {
          used: true,
          acceptedUid: fbUser.uid,
          acceptedAt: serverTimestamp()
        });
      } catch (_) {}
    }

    return {
      ...newProfile,
      createdAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString()
    };
  }

  /**
   * Claims an unused verified-email invite when an unlinked member account verifies its email.
   */
  async _claimPendingInviteDoc(fbUser, cur) {
    const cleanEmail = normalizeEmail(fbUser?.email || cur?.email);
    if (!cleanEmail || !fbUser?.emailVerified || !cur || cur.role !== ROLES.MEMBER || cur.gymId || cur.memberId) {
      return null;
    }
    try {
      const invRef = doc(db, 'invites', cleanEmail);
      const invSnap = await getDoc(invRef);
      if (!invSnap.exists() || invSnap.data()?.used) return null;
      const inv = invSnap.data();
      const claimedRole = inv.role || ROLES.MEMBER;
      const claimedGymId = inv.gymId || '';
      const claimedMemberId = inv.memberId || null;
      const claimedName = inv.fullName || cur.fullName;

      await updateDoc(doc(db, 'users', fbUser.uid), {
        role: claimedRole,
        gymId: claimedGymId,
        memberId: claimedMemberId,
        fullName: claimedName
      });
      try {
        await updateDoc(invRef, {
          used: true,
          acceptedUid: fbUser.uid,
          acceptedAt: serverTimestamp()
        });
      } catch (_) {}

      return {
        ...cur,
        role: claimedRole,
        gymId: claimedGymId,
        memberId: claimedMemberId,
        fullName: claimedName
      };
    } catch (_) {
      return null;
    }
  }

  getPendingClubHint() {
    try {
      const raw = globalThis.sessionStorage?.getItem('FITPULSE_CLUB_HINT');
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return null;
  }

  setPendingClubHint({ clubId = '', clubName = '' } = {}) {
    try {
      const cleanId = String(clubId || '').trim().slice(0, 64);
      const cleanName = String(clubName || '').trim().slice(0, 120);
      if (!cleanId && !cleanName) return;
      globalThis.sessionStorage?.setItem('FITPULSE_CLUB_HINT', JSON.stringify({ clubId: cleanId, clubName: cleanName }));
    } catch (_) {}
  }

  _pickBestMatchedMemberDoc(docs = [], preferredGymId = '') {
    if (!docs.length) return null;
    const records = docs.map((d) => (typeof d.data === 'function' ? d.data() : d)).filter(Boolean);
    if (preferredGymId) {
      const byClub = records.find((m) => m.gymId === preferredGymId);
      if (byClub) return byClub;
    }
    const byActive = records.find((m) => ['active', 'expiring_soon'].includes(m.currentSubscription?.status));
    return byActive || records[0] || null;
  }

  async _lookupMemberRecord(fbUser, phoneE164, email, preferredGymId = '') {
    if (!db || !fbUser) return null;
    const clubPref = preferredGymId || this.getPendingClubHint()?.clubId || '';
    try {
      if (fbUser.phoneNumber) {
        const qPhone = query(collection(db, 'members'), where('phoneE164', '==', fbUser.phoneNumber));
        const snap = await getDocs(qPhone);
        if (!snap.empty) return this._pickBestMatchedMemberDoc(snap.docs, clubPref);
      }
      if (email && fbUser.emailVerified) {
        const qEmail = query(collection(db, 'members'), where('emailNormalized', '==', email));
        const snap = await getDocs(qEmail);
        if (!snap.empty) return this._pickBestMatchedMemberDoc(snap.docs, clubPref);
      }
    } catch (e) {
      console.warn('Member self-lookup failed:', e.code || e.message);
    }
    return null;
  }

  /**
   * Re-checks Firestore to link an unlinked Member account to a newly enrolled gym profile.
   */
  async refreshMemberLink() {
    if (!this.isLive || !firebaseAuth?.currentUser || !db) return null;
    const fbUser = firebaseAuth.currentUser;
    try {
      await fbUser.reload();
      await fbUser.getIdToken(true);
    } catch (_) {}
    const cur = this.session.user;
    if (!cur || cur.role !== ROLES.MEMBER) return cur;

    const claimedInviteUser = await this._claimPendingInviteDoc(fbUser, cur);
    if (claimedInviteUser) {
      this.session = { isAuthenticated: true, user: claimedInviteUser };
      await store.hydrateFromFirestore(claimedInviteUser);
      this._notifyAuthChange();
      return claimedInviteUser;
    }

    const matched = await this._lookupMemberRecord(
      fbUser,
      normalizePhoneE164(cur.phone || fbUser.phoneNumber),
      normalizeEmail(cur.email || fbUser.email),
      this.getPendingClubHint()?.clubId || ''
    );
    if (!matched) return null;

    await updateDoc(doc(db, 'users', fbUser.uid), {
      gymId: matched.gymId,
      memberId: matched.memberId,
      fullName: matched.fullName || cur.fullName
    });
    const updated = {
      ...cur,
      gymId: matched.gymId,
      memberId: matched.memberId,
      fullName: matched.fullName || cur.fullName
    };
    this.session = { isAuthenticated: true, user: updated };
    await store.hydrateFromFirestore(updated);
    this._notifyAuthChange();
    return updated;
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
    return this.session?.user?.role || (this.isLive ? 'guest' : ROLES.GYM_OWNER);
  }

  isOwner() {
    return this.getCurrentRole() === ROLES.GYM_OWNER || this.getCurrentRole() === ROLES.SUPER_ADMIN;
  }

  isReceptionist() {
    return this.getCurrentRole() === ROLES.RECEPTIONIST;
  }

  isTrainer() {
    return this.getCurrentRole() === ROLES.TRAINER;
  }

  isMember() {
    return this.getCurrentRole() === ROLES.MEMBER;
  }

  isSuperAdmin() {
    return this.getCurrentRole() === ROLES.SUPER_ADMIN;
  }

  isEmailVerified() {
    if (!this.isLive || !firebaseAuth?.currentUser) return true;
    return Boolean(firebaseAuth.currentUser.emailVerified);
  }

  /** Resolve the linked gym member profile record for the signed-in user. */
  getLinkedMember() {
    const currentUser = this.getCurrentUser();
    const membersList = store.getMembers();
    if (!currentUser || !Array.isArray(membersList) || membersList.length === 0) return null;

    let member = null;
    if (currentUser.memberId) {
      member = store.getMemberById(currentUser.memberId);
    }
    if (!member && currentUser.phone) {
      const targetLast10 = phoneLast10(currentUser.phone);
      if (targetLast10) {
        member = membersList.find((m) => phoneLast10(m.phone) === targetLast10) || null;
      }
    }
    if (!member && currentUser.email) {
      const targetEmail = normalizeEmail(currentUser.email);
      if (targetEmail) {
        member = membersList.find((m) => normalizeEmail(m.email) === targetEmail) || null;
      }
    }
    if (!member && !this.isLive && this.isMember()) {
      member = membersList[0] || null;
    }
    return member;
  }

  /** Return user's photoUrl, falling back to linked member record photoUrl when available. */
  getResolvedAvatarUrl() {
    const cur = this.getCurrentUser();
    if (cur?.photoUrl) return cur.photoUrl;
    if (this.isMember()) {
      const linked = this.getLinkedMember();
      if (linked?.photoUrl) return linked.photoUrl;
    }
    return '';
  }

  async toggleStaffStatus(targetUid, nextStatus) {
    if (!this.isLive || !db) return;
    if (!this.isOwner()) {
      throw new Error('Only Gym Owners or Super Admins can change staff status.');
    }
    if (targetUid === this.getCurrentUser()?.uid) {
      throw new Error('You cannot disable your own active account.');
    }
    await updateDoc(doc(db, 'users', targetUid), {
      status: nextStatus === 'disabled' ? 'disabled' : 'active'
    });
  }

  async updateOwnProfile({ fullName, phone, photoUrl }) {
    const cur = this.getCurrentUser();
    if (!cur || !this.isAuthenticated()) {
      throw new Error('You must be signed in to update your profile.');
    }
    const cleanName = String(fullName || '').trim();
    if (!cleanName) throw new Error('Full Name cannot be empty.');
    const cleanPhoto = String(photoUrl || '').trim();
    if (!isValidImageReference(cleanPhoto)) {
      throw new Error('Profile photo must be an uploaded JPG/PNG/WebP image or a valid https:// URL.');
    }

    const cleanPhone = phone !== undefined ? (normalizePhoneE164(phone) || String(phone || '').trim()) : (cur.phone || '');

    if (!this.isLive || !firebaseAuth?.currentUser || !db) {
      const updated = {
        ...cur,
        fullName: cleanName,
        phone: phone !== undefined ? cleanPhone : cur.phone,
        photoUrl: cleanPhoto
      };
      this.session = { isAuthenticated: true, user: updated };
      this.saveDemoSession();
      store.setCurrentUser(updated);
      if (updated.role === ROLES.MEMBER && updated.memberId) {
        await store.updateMember(updated.memberId, { photoUrl: cleanPhoto });
      }
      store.save();
      this._notifyAuthChange();
      return updated;
    }

    const fbUser = firebaseAuth.currentUser;
    const userUpdate = {
      fullName: cleanName.slice(0, 100),
      photoUrl: cleanPhoto,
      lastLoginAt: serverTimestamp()
    };
    if (!fbUser.phoneNumber) {
      userUpdate.phone = cleanPhone ? normalizePhoneE164(cleanPhone) || cleanPhone : '';
    }

    try {
      await updateProfile(fbUser, {
        displayName: userUpdate.fullName,
        ...(cleanPhoto.startsWith('http') && cleanPhoto.length <= 500 ? { photoURL: cleanPhoto } : {})
      });
    } catch (_) {}

    await updateDoc(doc(db, 'users', fbUser.uid), userUpdate);

    if (cur.role === ROLES.MEMBER && cur.gymId && cur.memberId) {
      try {
        await updateDoc(doc(db, 'members', `${cur.gymId}_${cur.memberId}`), {
          photoUrl: cleanPhoto
        });
      } catch (e) {
        console.warn('Member photo sync skipped:', e.code || e.message);
      }
    }

    const updated = {
      ...cur,
      fullName: userUpdate.fullName,
      phone: userUpdate.phone !== undefined ? userUpdate.phone : cur.phone,
      photoUrl: cleanPhoto
    };
    this.session = { isAuthenticated: true, user: updated };
    store.setCurrentUser(updated);
    this._notifyAuthChange();
    return updated;
  }

  // ─── Live Firebase Authentication Actions ───────────────────────────────────

  async loginWithEmailPassword(email, password) {
    if (!this.isLive) {
      return this.login({ email, password });
    }
    try {
      const cleanEmail = normalizeEmail(email);
      const cred = await signInWithEmailAndPassword(firebaseAuth, cleanEmail, password);
      const user = await this._handleSignedInFirebaseUser(cred.user);
      this._notifyAuthChange();
      return user;
    } catch (err) {
      if (err?.code === 'permission-denied' && firebaseAuth?.currentUser) {
        try { await signOut(firebaseAuth); } catch (_) {}
      }
      throw new Error(mapFirebaseAuthError(err));
    }
  }

  async registerMemberWithEmail({ fullName, email, password, phone = '' }) {
    if (!this.isLive) {
      throw new Error('Firebase is not configured for live registration.');
    }
    const pwdCheck = validatePasswordStrength(password);
    if (!pwdCheck.valid) {
      throw new Error(pwdCheck.error);
    }
    const cleanEmail = normalizeEmail(email);
    const phoneE164 = normalizePhoneE164(phone);
    this._pendingSignupHints = { fullName: fullName.trim(), phone: phoneE164 };

    try {
      const cred = await createUserWithEmailAndPassword(firebaseAuth, cleanEmail, password);
      await updateProfile(cred.user, { displayName: fullName.trim() });
      try {
        await sendEmailVerification(cred.user);
      } catch (_) {}
      const user = await this._handleSignedInFirebaseUser(cred.user, { fullName: fullName.trim(), phone: phoneE164 });
      this._notifyAuthChange();
      return user;
    } catch (err) {
      this._pendingSignupHints = null;
      if (err?.code === 'permission-denied' && firebaseAuth?.currentUser) {
        try { await signOut(firebaseAuth); } catch (_) {}
      }
      throw new Error(mapFirebaseAuthError(err));
    }
  }

  async loginWithGoogle() {
    if (!this.isLive) {
      throw new Error('Google Sign-In requires Live Firebase configuration.');
    }
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const result = await signInWithPopup(firebaseAuth, provider);
      const user = await this._handleSignedInFirebaseUser(result.user);
      this._notifyAuthChange();
      return user;
    } catch (err) {
      if (err?.code === 'permission-denied' && firebaseAuth?.currentUser) {
        try { await signOut(firebaseAuth); } catch (_) {}
      }
      throw new Error(mapFirebaseAuthError(err));
    }
  }

  async resendVerificationEmail() {
    if (!this.isLive || !firebaseAuth?.currentUser) return;
    await sendEmailVerification(firebaseAuth.currentUser);
  }

  async sendPasswordReset(email) {
    const cleanEmail = normalizeEmail(email);
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Please enter a valid registered email address first.');
    }
    if (!this.isLive) return;
    try {
      await sendPasswordResetEmail(firebaseAuth, cleanEmail);
    } catch (err) {
      throw new Error(mapFirebaseAuthError(err));
    }
  }

  async changeOwnPassword({ currentPassword = '', newPassword }) {
    const cur = this.getCurrentUser();
    if (!cur || !this.isAuthenticated()) {
      throw new Error('You must be signed in to change your password.');
    }
    const nextPwd = String(newPassword || '');
    const pwdCheck = validatePasswordStrength(nextPwd);
    if (!pwdCheck.valid) {
      throw new Error(pwdCheck.error);
    }
    if (currentPassword && nextPwd === currentPassword) {
      throw new Error('New password must be different from your temporary password.');
    }

    if (!this.isLive || !firebaseAuth?.currentUser || !db) {
      this.session = {
        isAuthenticated: true,
        user: { ...cur, mustChangePassword: false }
      };
      this.saveDemoSession();
      store.setCurrentUser(this.session.user);
      this._notifyAuthChange();
      return true;
    }

    const fbUser = firebaseAuth.currentUser;
    const hasPasswordProvider = (fbUser.providerData || []).some((p) => p.providerId === 'password');
    try {
      if (hasPasswordProvider) {
        if (!currentPassword) {
          throw new Error('Enter your current password to confirm your identity.');
        }
        if (fbUser.email) {
          const cred = EmailAuthProvider.credential(fbUser.email, currentPassword);
          await reauthenticateWithCredential(fbUser, cred);
        }
      }
      await updatePassword(fbUser, nextPwd);
      await updateDoc(doc(db, 'users', fbUser.uid), {
        mustChangePassword: false,
        passwordUpdatedAt: serverTimestamp(),
        lastLoginAt: serverTimestamp()
      });
      this.session = {
        isAuthenticated: true,
        user: { ...cur, mustChangePassword: false }
      };
      store.setCurrentUser(this.session.user);
      this._notifyAuthChange();
      return true;
    } catch (err) {
      if (err?.code === 'auth/requires-recent-login') {
        throw new Error('For security, enter your current password or sign out and back in before setting a new password.');
      }
      throw new Error(mapFirebaseAuthError(err));
    }
  }

  clearRecaptcha() {
    if (this._recaptchaVerifier) {
      try { this._recaptchaVerifier.clear(); } catch (_) {}
      this._recaptchaVerifier = null;
    }
    const el = document.getElementById('recaptcha-container');
    if (el) el.innerHTML = '';
  }

  async sendPhoneOtp(rawPhone, recaptchaContainerId = 'recaptcha-container') {
    if (!this.isLive) {
      throw new Error('Phone OTP requires Live Firebase.');
    }
    const phoneE164 = normalizePhoneE164(rawPhone);
    if (!phoneE164) {
      throw new Error('Please enter a valid 10-digit mobile number (or include +country code).');
    }

    this.clearRecaptcha();
    const container = document.getElementById(recaptchaContainerId);
    if (!container) {
      throw new Error('reCAPTCHA container missing in DOM.');
    }

    try {
      this._recaptchaVerifier = new RecaptchaVerifier(firebaseAuth, recaptchaContainerId, {
        size: 'invisible'
      });
      this._confirmationResult = await signInWithPhoneNumber(firebaseAuth, phoneE164, this._recaptchaVerifier);
      this._pendingPhone = phoneE164;
      return phoneE164;
    } catch (err) {
      this.clearRecaptcha();
      throw new Error(mapFirebaseAuthError(err));
    }
  }

  async verifyPhoneOtp(otpCode) {
    if (!this.isLive) {
      throw new Error('Phone OTP requires Live Firebase.');
    }
    if (!this._confirmationResult) {
      throw new Error('Please request an OTP first.');
    }
    const code = String(otpCode || '').trim();
    if (code.length < 6) {
      throw new Error('Please enter the full 6-digit OTP code.');
    }
    try {
      const result = await this._confirmationResult.confirm(code);
      this._confirmationResult = null;
      this.clearRecaptcha();
      const user = await this._handleSignedInFirebaseUser(result.user, { phone: this._pendingPhone });
      this._notifyAuthChange();
      return user;
    } catch (err) {
      throw new Error(mapFirebaseAuthError(err));
    }
  }

  /**
   * Provisions a Staff, Owner, or Member login account from Admin/Owner UI
   * without signing out the current administrator.
   */
  async provisionAccount({ fullName, email, password = '', phone = '', role, gymId, memberId = null, mustChangePassword = true }) {
    if (!this.isLive) {
      return { mode: 'demo', email };
    }
    const cleanEmail = normalizeEmail(email);
    const phoneE164 = normalizePhoneE164(phone);
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Please provide a valid email address.');
    }

    const actor = this.getCurrentUser();
    if (!actor || (actor.role !== ROLES.SUPER_ADMIN && actor.role !== ROLES.GYM_OWNER)) {
      throw new Error('Only Super Admins or Gym Owners can provision accounts.');
    }
    if (actor.role === ROLES.GYM_OWNER && role !== ROLES.RECEPTIONIST && role !== ROLES.TRAINER && role !== ROLES.MEMBER) {
      throw new Error('Gym Owners can only provision Receptionist, Trainer/Coach, or Member accounts.');
    }

    const resolvedGymId = role === ROLES.SUPER_ADMIN ? 'platform' : gymId;
    const resolvedMemberId = role === ROLES.SUPER_ADMIN ? null : (memberId || null);

    if (actor.role === ROLES.GYM_OWNER && (role === ROLES.RECEPTIONIST || role === ROLES.TRAINER)) {
      const activeGym = store.getActiveGym();
      const tierInfo = SUBSCRIPTION_TIERS[activeGym?.subscriptionTier?.tier || 'standard'];
      const maxStaff = tierInfo?.maxStaff ?? -1;
      const activeStaff = store.getGymStaff().filter((s) => s.status !== 'disabled').length;
      const pendingStaff = store.getGymInvites().filter((i) => i.role === ROLES.RECEPTIONIST || i.role === ROLES.TRAINER).length;
      if (maxStaff > 0 && (activeStaff + pendingStaff) >= maxStaff) {
        throw new Error(`Staff seat limit (${maxStaff}) reached for your ${tierInfo?.label || 'current'} plan.`);
      }
    }

    // Option A: Password supplied -> create real Firebase Auth user via Secondary App + /users/{uid}
    if (password) {
      const pwdCheck = validatePasswordStrength(password);
      if (!pwdCheck.valid) {
        throw new Error(pwdCheck.error);
      }
      const secondaryAuth = getSecondaryAuth();
      let createdUser = null;
      try {
        const cred = await createUserWithEmailAndPassword(secondaryAuth, cleanEmail, password);
        createdUser = cred.user;
        await updateProfile(cred.user, { displayName: fullName.trim() });
        const targetUid = cred.user.uid;

        await setDoc(doc(db, 'users', targetUid), {
          uid: targetUid,
          fullName: fullName.trim(),
          email: cleanEmail,
          phone: phoneE164 || '',
          role,
          gymId: resolvedGymId,
          memberId: resolvedMemberId,
          status: 'active',
          authProvider: 'password',
          mustChangePassword: Boolean(mustChangePassword),
          createdAt: serverTimestamp(),
          lastLoginAt: serverTimestamp()
        });
        await signOut(secondaryAuth);

        return { mode: 'created', uid: targetUid, email: cleanEmail };
      } catch (err) {
        if (createdUser) {
          try { await createdUser.delete(); } catch (_) {}
        }
        try { await signOut(secondaryAuth); } catch (_) {}
        throw Object.assign(new Error(mapFirebaseAuthError(err)), { code: err?.code || '' });
      }
    }

    // Option B: No password -> create Invite in /invites/{email} (claimed via verified Google Sign-In)
    await setDoc(doc(db, 'invites', cleanEmail), {
      email: cleanEmail,
      fullName: fullName.trim(),
      phone: phoneE164 || '',
      role,
      gymId: resolvedGymId,
      memberId: resolvedMemberId,
      invitedByUid: actor.uid,
      invitedByName: actor.fullName,
      used: false,
      createdAt: serverTimestamp()
    });
    return { mode: 'invited', email: cleanEmail };
  }

  /**
   * Sequentially creates temporary Email/Password logins in Firebase Auth + /users/{uid}
   * for existing Gym Owners and Members who do not have a login account yet.
   */
  async provisionBulkTempAccounts({ gyms = [], members = [], ownerPassword = '', memberPassword = '', randomPerUser = true, fetchAllMembers = false }) {
    const actor = this.getCurrentUser();
    if (!actor || (actor.role !== ROLES.SUPER_ADMIN && actor.role !== ROLES.GYM_OWNER)) {
      throw new Error('Only Super Admins or Gym Owners can bulk-create temporary logins.');
    }

    const resolvePassword = (explicitPwd) => {
      if (explicitPwd) return explicitPwd;
      if (randomPerUser) return generateSecureTempPassword(12);
      return '';
    };

    if (gyms.length > 0) {
      if (!randomPerUser && !ownerPassword) {
        throw new Error('Custom temporary Owner password is required (or enable unique random passwords).');
      }
      if (ownerPassword) {
        const check = validatePasswordStrength(ownerPassword);
        if (!check.valid) throw new Error(`Temporary Owner ${check.error}`);
      }
    }
    if (members.length > 0) {
      if (!randomPerUser && !memberPassword) {
        throw new Error('Custom temporary Member password is required (or enable unique random passwords).');
      }
      if (memberPassword) {
        const check = validatePasswordStrength(memberPassword);
        if (!check.valid) throw new Error(`Temporary Member ${check.error}`);
      }
    }

    const results = [];

    if (!this.isLive || !db) {
      for (const g of gyms) {
        if (!g.email) continue;
        const pwd = resolvePassword(ownerPassword);
        results.push({ role: 'gym_owner', name: g.gymName + ' Owner', gymName: g.gymName, email: g.email, memberId: '', tempPassword: pwd, status: 'Demo Ready' });
      }
      for (const m of members) {
        if (!m.email) continue;
        const pwd = resolvePassword(memberPassword);
        results.push({ role: 'member', name: m.fullName, gymName: store.getGymById(m.gymId)?.gymName || '', email: m.email, memberId: m.memberId, tempPassword: pwd, status: 'Demo Ready' });
      }
      return results;
    }

    // Index existing Firestore /users by lowercase email so we avoid redundant Auth creation
    const existingEmails = new Map();
    try {
      const userSnap = actor.role === ROLES.SUPER_ADMIN
        ? await getDocs(collection(db, 'users'))
        : await getDocs(query(collection(db, 'users'), where('gymId', '==', actor.gymId)));
      userSnap.forEach((d) => {
        const data = d.data();
        const em = normalizeEmail(data.email);
        if (em && (data.authProvider !== 'phone' || data.role !== 'member' || data.memberId)) {
          existingEmails.set(em, data);
        }
      });
    } catch (e) {
      console.warn('Could not index existing /users:', e.code || e.message);
    }

    let targetMembers = [...members];
    if (fetchAllMembers && actor.role === ROLES.SUPER_ADMIN) {
      try {
        const memSnap = await getDocs(collection(db, 'members'));
        targetMembers = memSnap.docs.map((d) => d.data());
      } catch (e) {
        console.warn('Could not fetch platform members:', e.code || e.message);
      }
    }

    // 1. Gym Owners (Super Admin only)
    if (actor.role === ROLES.SUPER_ADMIN && gyms.length > 0 && (randomPerUser || ownerPassword)) {
      for (const gym of gyms) {
        const cleanEmail = normalizeEmail(gym.email);
        if (!cleanEmail || !cleanEmail.includes('@')) {
          results.push({ role: 'gym_owner', name: gym.gymName, gymName: gym.gymName, email: '(missing)', memberId: '', tempPassword: '—', status: 'Skipped: No Email' });
          continue;
        }
        if (existingEmails.has(cleanEmail)) {
          results.push({ role: 'gym_owner', name: gym.gymName + ' Owner', gymName: gym.gymName, email: cleanEmail, memberId: '', tempPassword: '(Already Active)', status: 'Already Active' });
          continue;
        }
        const acctPwd = resolvePassword(ownerPassword);
        try {
          const ownerName = `${gym.gymName} Owner`;
          const res = await this.provisionAccount({
            fullName: ownerName,
            email: cleanEmail,
            password: acctPwd,
            phone: gym.phone || '',
            role: ROLES.GYM_OWNER,
            gymId: gym.gymId,
            mustChangePassword: true
          });
          if (res.uid) {
            try {
              await updateDoc(doc(db, 'gyms', gym.gymId), { ownerUid: res.uid });
              if (store.data.gyms[gym.gymId]) store.data.gyms[gym.gymId].ownerUid = res.uid;
            } catch (_) {}
          }
          existingEmails.set(cleanEmail, { email: cleanEmail, role: ROLES.GYM_OWNER });
          results.push({ role: 'gym_owner', name: ownerName, gymName: gym.gymName, email: cleanEmail, memberId: '', tempPassword: acctPwd, status: 'Created' });
        } catch (err) {
          const isDup = err.code === 'auth/email-already-in-use' || String(err.message).toLowerCase().includes('already exists');
          results.push({
            role: 'gym_owner',
            name: gym.gymName + ' Owner',
            gymName: gym.gymName,
            email: cleanEmail,
            memberId: '',
            tempPassword: isDup ? '(Use Forgot Password)' : '—',
            status: isDup ? 'Auth Exists (Use Reset)' : `Error: ${err.message}`
          });
        }
      }
    }

    // 2. Members (Owner or Super Admin)
    if (targetMembers.length > 0 && (randomPerUser || memberPassword)) {
      for (const m of targetMembers) {
        const cleanEmail = normalizeEmail(m.email);
        const gName = store.getGymById(m.gymId)?.gymName || m.gymId;
        if (!cleanEmail || !cleanEmail.includes('@')) {
          results.push({ role: 'member', name: m.fullName, gymName: gName, email: '(no email)', memberId: m.memberId, tempPassword: '—', status: 'Skipped: Add Email' });
          continue;
        }
        if (existingEmails.has(cleanEmail)) {
          results.push({ role: 'member', name: m.fullName, gymName: gName, email: cleanEmail, memberId: m.memberId, tempPassword: '(Already Active)', status: 'Already Active' });
          continue;
        }
        const acctPwd = resolvePassword(memberPassword);
        try {
          await this.provisionAccount({
            fullName: m.fullName,
            email: cleanEmail,
            password: acctPwd,
            phone: m.phone || '',
            role: ROLES.MEMBER,
            gymId: m.gymId,
            memberId: m.memberId,
            mustChangePassword: true
          });
          existingEmails.set(cleanEmail, { email: cleanEmail, role: ROLES.MEMBER });
          results.push({ role: 'member', name: m.fullName, gymName: gName, email: cleanEmail, memberId: m.memberId, tempPassword: acctPwd, status: 'Created' });
        } catch (err) {
          const isDup = err.code === 'auth/email-already-in-use' || String(err.message).toLowerCase().includes('already exists');
          results.push({
            role: 'member',
            name: m.fullName,
            gymName: gName,
            email: cleanEmail,
            memberId: m.memberId,
            tempPassword: isDup ? '(Use Forgot Password)' : '—',
            status: isDup ? 'Auth Exists (Use Reset)' : `Error: ${err.message}`
          });
        }
      }
    }

    return results;
  }

  // ─── Demo Mode Methods (Strictly disabled when Live Firebase is active) ─────

  switchPersona(roleName, memberId = null) {
    if (this.isLive || !this.demoAllowed) {
      throw new Error('Demo persona switcher is disabled.');
    }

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
    } else if (roleName === ROLES.TRAINER) {
      this.session = {
        isAuthenticated: true,
        user: {
          uid: 'user_arjun_coach',
          fullName: 'Coach Arjun',
          email: 'coach@ironforge.com',
          role: ROLES.TRAINER,
          gymId: store.data.activeGymId,
          phone: '+91 98765 00003'
        }
      };
    } else if (roleName === ROLES.MEMBER) {
      const member = memberId
        ? store.getMembers().find((m) => m.memberId === memberId)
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

    this.saveDemoSession();
    store.setCurrentUser(this.session.user);
    store.save();
    this._notifyAuthChange();
    return this.session.user;
  }

  login({ email, password, phone }) {
    if (this.isLive || !this.demoAllowed) {
      throw new Error(this.isLive
        ? 'Use loginWithEmailPassword or sendPhoneOtp in Live Firebase mode.'
        : 'Firebase configuration is required in production builds.');
    }

    if (phone) {
      const cleanLast10 = phoneLast10(phone);
      const member = store.getMembers().find(
        (m) => m.phone.includes(phone) || phoneLast10(m.phone) === cleanLast10
      );
      if (!member) throw new Error('No registered membership found for this phone number.');
      return this.switchPersona(ROLES.MEMBER, member.memberId);
    }

    if (email && password) {
      if (email.includes('coach') || email.includes('trainer')) {
        return this.switchPersona(ROLES.TRAINER);
      } else if (email.includes('desk') || email.includes('staff')) {
        return this.switchPersona(ROLES.RECEPTIONIST);
      } else if (email.includes('admin') || email.includes('founder')) {
        return this.switchPersona(ROLES.SUPER_ADMIN);
      }
      return this.switchPersona(ROLES.GYM_OWNER);
    }

    throw new Error('Please provide email/password or phone number.');
  }

  async logout() {
    this.clearRecaptcha();
    this._confirmationResult = null;
    this._pendingPhone = '';
    if (this.isLive && firebaseAuth) {
      await signOut(firebaseAuth);
      this.session = { isAuthenticated: false, user: null };
      store.resetLiveState();
      this._notifyAuthChange();
      return;
    }

    this.session = { isAuthenticated: false, user: null };
    this.saveDemoSession();
    this._notifyAuthChange();
  }
}

export const auth = new AuthService();
