import { isLiveFirebaseConfigured } from '../config/firebase.js';
import { store } from '../services/store.js';
import { auth } from '../services/auth.js';
import { hasFeature } from '../config/features.js';
import { escapeHtml, buildWhatsAppLink, getContrastTextColor } from '../utils/media.js';
import { playSuccessChime, playSoftWarningChime } from '../utils/audio.js';
import {
  generateQrDataUrl,
  getDynamicQrWindowState,
  createDynamicMemberQrToken
} from '../utils/qr.js';
import { calculateAgeYears, formatMemberAddress } from '../utils/kyc.js';
import { POPULAR_EXERCISES, parseClassScheduleLines } from '../utils/workoutPresets.js';
import {
  getAttendanceTimerState,
  formatDurationCompact,
  computeGstBreakdown
} from '../utils/sessionTimer.js';

let _portalActiveTab = 'home';
let _portalFitnessSubTab = 'attendance'; // 'attendance' | 'fitness'
let _portalKnownAnnIds = new Set();
let _portalKnownMsgIds = new Set();
let _portalScopeKey = '';
let _portalSubSig = '';
let _portalAttSig = '';
let _portalAutoGateKey = '';
const _portalWarnedLeadIds = new Set();
const _portalWarnedOverstayIds = new Set();

function parsePosRequestTag(rawBody) {
  const str = String(rawBody || '');
  const reqMatch = str.match(/\s*\[POS_REQ:([^\]]+)\]\s*/);
  const recMatch = str.match(/\s*\[POS_REC:([^\]]+)\]\s*/);
  const cancelMatch = str.match(/\s*\[POS_CANCEL:([^\]]+)\]\s*/);
  const cleanBody = str
    .replace(/\s*\[POS_REQ:[^\]]+\]\s*/g, '')
    .replace(/\s*\[POS_REC:[^\]]+\]\s*/g, '')
    .replace(/\s*\[POS_CANCEL:[^\]]+\]\s*/g, '')
    .trim();

  let req = null;
  if (reqMatch) {
    const p = new URLSearchParams(reqMatch[1]);
    const planId = p.get('plan') || '';
    if (planId) req = { planId, promo: p.get('promo') || '', ref: p.get('ref') || '' };
  }
  let rec = null;
  if (recMatch) {
    const p = new URLSearchParams(recMatch[1]);
    rec = {
      type: p.get('type') || 'activated',
      plan: p.get('plan') || '',
      start: p.get('start') || '',
      end: p.get('end') || '',
      amt: parseInt(p.get('amt') || '0', 10) || 0,
      receiptNo: p.get('rec') || ''
    };
  }
  let cancelReq = null;
  if (cancelMatch) {
    const p = new URLSearchParams(cancelMatch[1]);
    cancelReq = {
      subId: p.get('subId') || '',
      plan: p.get('plan') || '',
      upcoming: p.get('upcoming') === '1',
      reason: p.get('reason') || ''
    };
  }
  return { cleanBody, req, rec, cancelReq };
}

const PORTAL_PRIORITY_STYLES = {
  urgent: 'border-rose-500/40 bg-rose-500/10',
  important: 'border-amber-500/30 bg-amber-500/10',
  info: 'border-white/10 bg-slate-900'
};

function getPortalAnnSig(announcements) {
  return announcements
    .map(a => `${a.annId}:${a.pinned ? 1 : 0}:${a.priority}:${a.category}:${a.title}:${a.message}`)
    .join('|');
}

function getPortalChatSig(chatMessages) {
  return chatMessages.map(m => `${m.msgId}:${m.createdAtMs || ''}`).join('|');
}

function buildPortalAnnouncementsHtml(announcements, gymName) {
  if (announcements.length === 0) {
    return `
      <div class="p-4 rounded-2xl bg-slate-900/70 border border-white/5 flex items-start gap-3 text-slate-400">
        <span class="material-symbols-outlined text-slate-500 text-xl shrink-0 mt-0.5">campaign</span>
        <div class="text-[11px] leading-relaxed">
          <strong class="text-slate-200 block mb-0.5">No Active Club Announcements</strong>
          Holiday schedules, batch updates, and member broadcasts published by ${escapeHtml(gymName)} appear here live.
        </div>
      </div>
    `;
  }

  return announcements.map(ann => `
    <div class="p-3.5 rounded-2xl border ${PORTAL_PRIORITY_STYLES[ann.priority] || PORTAL_PRIORITY_STYLES.info} space-y-1">
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-1.5 flex-wrap">
          ${ann.pinned ? `<span class="px-1.5 py-0.5 rounded text-[9px] font-black bg-emerald-500/20 text-emerald-400 whitespace-nowrap">PINNED</span>` : ''}
          <span class="px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-800 text-slate-300 uppercase whitespace-nowrap">${escapeHtml(ann.category)}</span>
          ${ann.priority === 'urgent' ? `<span class="px-1.5 py-0.5 rounded text-[9px] font-black bg-rose-500/20 text-rose-400 whitespace-nowrap">URGENT</span>` : ''}
        </div>
        <span class="text-[10px] text-slate-500 font-mono whitespace-nowrap shrink-0">${escapeHtml(ann.createdAt)}</span>
      </div>
      <div class="text-xs font-bold text-white break-words">${escapeHtml(ann.title)}</div>
      <p class="text-[11px] text-slate-300 leading-relaxed whitespace-pre-line break-words">${escapeHtml(ann.message)}</p>
    </div>
  `).join('');
}

function buildPortalChatMessagesHtml(chatMessages, gymName) {
  if (chatMessages.length === 0) {
    return `
      <div class="h-full flex flex-col items-center justify-center py-8 text-center text-slate-500 text-xs px-4">
        <span class="material-symbols-outlined text-3xl block mb-2 text-slate-600">forum</span>
        Need help with renewal, freeze, workout routine, or coaching? Tap a quick prompt or send a message directly to ${escapeHtml(gymName)}!
      </div>
    `;
  }

  const plans = store.getPlans();

  return chatMessages.map(msg => {
    const isMine = msg.senderRole === 'member';
    const parsed = parsePosRequestTag(msg.body);
    const reqPlan = parsed.req ? plans.find(p => p.planId === parsed.req.planId) : null;
    const reqBadgeHtml = parsed.req ? `
      <div class="mt-2 pt-2 border-t border-white/10 flex items-center gap-1.5 flex-wrap text-[10px]">
        <span class="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold">
          Plan: ${escapeHtml(reqPlan?.name || 'Membership Plan')}
        </span>
        ${parsed.req.promo ? `<span class="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 font-mono font-bold">${escapeHtml(parsed.req.promo)}</span>` : ''}
        ${parsed.req.ref ? `<span class="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 font-mono">UTR: ${escapeHtml(parsed.req.ref)}</span>` : '<span class="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">Pay at Desk</span>'}
      </div>
    ` : parsed.cancelReq ? `
      <div class="mt-2 pt-2 border-t border-white/10 flex items-center gap-1.5 flex-wrap text-[10px]">
        <span class="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30 font-bold">
          Cancel Request: ${escapeHtml(parsed.cancelReq.plan || 'Plan')}
        </span>
        ${parsed.cancelReq.upcoming ? '<span class="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold">SCHEDULED</span>' : ''}
      </div>
    ` : (!isMine && parsed.rec) ? `
      <div class="mt-2 pt-2 border-t border-white/10 flex items-center justify-between gap-2 flex-wrap text-[10px]">
        <span class="px-2 py-0.5 rounded font-bold ${parsed.rec.type === 'refund' || parsed.rec.type === 'cancelled' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'}">
          ${parsed.rec.receiptNo ? `Receipt: ${escapeHtml(parsed.rec.receiptNo)}` : escapeHtml(parsed.rec.plan || 'Confirmed')}
        </span>
        <button type="button" class="btn-portal-goto-invoices text-[10px] font-extrabold text-cyan-300 hover:underline">
          View Invoices →
        </button>
      </div>
    ` : '';
    return `
      <div class="flex ${isMine ? 'justify-end' : 'justify-start'}">
        <div class="max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs ${isMine ? 'bg-emerald-500/15 border border-emerald-500/30 text-white rounded-br-sm' : 'bg-slate-800 border border-white/10 text-slate-100 rounded-bl-sm'}">
          <div class="flex items-center justify-between gap-3 text-[10px] mb-1">
            <span class="font-bold truncate ${isMine ? 'text-emerald-300' : 'text-cyan-400'}">${isMine ? 'You' : escapeHtml(msg.senderName)}</span>
            <span class="text-slate-500 font-mono whitespace-nowrap shrink-0">${escapeHtml(msg.createdAt)}</span>
          </div>
          <div class="leading-relaxed whitespace-pre-line break-words">${escapeHtml(parsed.cleanBody)}</div>
          ${reqBadgeHtml}
        </div>
      </div>
    `;
  }).join('');
}

function getPortalStateSig(member, gym) {
  if (!member) return '';
  const allMemberPayments = store.getPayments(member.memberId, null, { includeVoided: true });
  const paySig = allMemberPayments.map(p => `${p.paymentId}:${p.status}:${p.refundedAmount || 0}`).join(',');
  const upcomingSig = (member.upcomingSubscriptions || []).map(u => `${u.subscriptionId}:${u.startDate}:${u.status}`).join(',');
  const workoutCount = store.getWorkoutLogs(member.memberId).length;
  return [
    member.currentSubscription?.subscriptionId || '',
    member.currentSubscription?.planId || '',
    member.currentSubscription?.status || '',
    member.currentSubscription?.endDate || '',
    member.currentSubscription?.freezeDays || 0,
    upcomingSig,
    member.totalOutstandingBalance || 0,
    member.lockerNumber || '',
    member.ptSessionsRemaining || 0,
    member.ptSessionsTotal || 0,
    member.trainerName || '',
    member.goal || '',
    String(member.workoutPlan || '').length,
    String(member.dietPlan || '').length,
    String(gym?.settings?.classSchedule || '').length,
    workoutCount,
    paySig
  ].join(':');
}

export function syncMemberPortalLive() {
  const noticesEl = document.getElementById('portal-notices-list');
  const chatScrollEl = document.getElementById('portal-chat-scroll');
  if (!noticesEl && !chatScrollEl) return;

  const member = auth.getLinkedMember();
  if (!member) return;
  const gym = store.getActiveGym();
  const announcements = store.getAnnouncements({ member });
  const chatMessages = store.getMessages(member.memberId);
  const unreadReplies = store.getUnreadMessagesCount('member', member.memberId);

  const scopeKey = `${gym.gymId || ''}:${member.memberId}`;
  if (_portalScopeKey !== scopeKey) {
    _portalScopeKey = scopeKey;
    _portalKnownAnnIds = new Set(announcements.map(a => a.annId));
    _portalKnownMsgIds = new Set(chatMessages.map(m => m.msgId));
  }

  if (!isLiveFirebaseConfigured() || store.liveHydrated) {
    announcements.forEach(ann => {
      if (!_portalKnownAnnIds.has(ann.annId)) {
        _portalKnownAnnIds.add(ann.annId);
        window.showToast?.(`Notice: ${ann.title}`, 'info', 4500);
      }
    });
    chatMessages.forEach(msg => {
      if (!_portalKnownMsgIds.has(msg.msgId)) {
        _portalKnownMsgIds.add(msg.msgId);
        if (msg.senderRole !== 'member') {
          const parsedMsg = parsePosRequestTag(msg.body);
          if (parsedMsg.rec) {
            playSuccessChime();
            const label = parsedMsg.rec.type === 'refund' || parsedMsg.rec.type === 'cancelled'
              ? `${gym.gymName}: Plan / Refund updated${parsedMsg.rec.receiptNo ? ` (${parsedMsg.rec.receiptNo})` : ''}`
              : `${gym.gymName}: ${parsedMsg.rec.plan || 'Membership'} confirmed!`;
            window.showToast?.(label, 'success', 5500);
          } else if (_portalActiveTab !== 'messages') {
            window.showToast?.(`New message from ${gym.gymName}`, 'info', 4000);
          }
        }
      }
    });
  }

  if (noticesEl) {
    const nextAnnSig = getPortalAnnSig(announcements);
    if (noticesEl.dataset.sig !== nextAnnSig) {
      noticesEl.innerHTML = buildPortalAnnouncementsHtml(announcements, gym.gymName);
      noticesEl.dataset.sig = nextAnnSig;
    }
  }

  const noticesCountEl = document.getElementById('portal-notices-count');
  if (noticesCountEl) {
    noticesCountEl.textContent = `${announcements.length} Active Notice${announcements.length !== 1 ? 's' : ''}`;
    noticesCountEl.className = `text-[10px] font-semibold whitespace-nowrap ${announcements.length > 0 ? 'text-emerald-400' : 'text-slate-500'}`;
  }

  if (chatScrollEl) {
    const nextChatSig = getPortalChatSig(chatMessages);
    if (chatScrollEl.dataset.sig !== nextChatSig) {
      const wasNearBottom = chatScrollEl.scrollHeight - chatScrollEl.scrollTop - chatScrollEl.clientHeight < 90;
      chatScrollEl.innerHTML = buildPortalChatMessagesHtml(chatMessages, gym.gymName);
      chatScrollEl.dataset.sig = nextChatSig;
      if (wasNearBottom || _portalActiveTab === 'messages') {
        chatScrollEl.scrollTop = chatScrollEl.scrollHeight;
      }
    }
  }

  const quickCountEl = document.getElementById('portal-quick-chat-count');
  if (quickCountEl) quickCountEl.textContent = String(chatMessages.length);

  const quickDotEl = document.getElementById('portal-quick-chat-dot');
  if (quickDotEl) quickDotEl.classList.toggle('hidden', unreadReplies <= 0);

  const navBadgeEl = document.getElementById('portal-nav-unread-badge');
  if (navBadgeEl) {
    navBadgeEl.textContent = String(unreadReplies);
    navBadgeEl.classList.toggle('hidden', unreadReplies <= 0);
  }

  const subSig = getPortalStateSig(member, gym);
  const isModalClosed = document.getElementById('modal-portal-renew')?.classList.contains('hidden') !== false &&
    document.getElementById('modal-portal-cancel-req')?.classList.contains('hidden') !== false &&
    document.getElementById('modal-portal-single-receipt')?.classList.contains('hidden') !== false;
  const isTypingInPortal = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName || '');
  if (_portalSubSig && _portalSubSig !== subSig && isModalClosed && !isTypingInPortal) {
    _portalSubSig = subSig;
    window.fitpulseRefreshView?.();
    return;
  }
  _portalSubSig = subSig;

  const memberAttendance = store.getAttendanceHistory(member.memberId);
  const attSig = memberAttendance.slice(0, 6).map(a => `${a.attendanceId}:${a.status || ''}:${a.extendedMinutes || 0}:${a.checkOutTime || ''}`).join(',');
  if (_portalAttSig && _portalAttSig !== attSig && isModalClosed && !isTypingInPortal) {
    _portalAttSig = attSig;
    window.fitpulseRefreshView?.();
    return;
  }
  _portalAttSig = attSig;

  const attStats = computeAttendanceStats(memberAttendance);
  const primaryColor = gym.branding?.primaryColor || '#10b981';

  const todayBadgeEl = document.getElementById('portal-home-today-badge');
  if (todayBadgeEl) {
    if (attStats.activeSession) {
      todayBadgeEl.className = 'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 whitespace-nowrap shrink-0';
      todayBadgeEl.innerHTML = `<span class="material-symbols-outlined text-xs">timer</span><span>On Floor • ${escapeHtml(attStats.activeSession.checkInTime || 'Today')}</span>`;
    } else if (attStats.checkedInToday) {
      const durText = attStats.checkedInToday.durationMinutes > 0 ? ` · ${formatDurationCompact(attStats.checkedInToday.durationMinutes)}` : '';
      todayBadgeEl.className = 'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 whitespace-nowrap shrink-0';
      todayBadgeEl.innerHTML = `<span class="material-symbols-outlined text-xs">verified</span><span>Checked In • ${escapeHtml(attStats.checkedInToday.checkInTime || 'Today')}${escapeHtml(durText)}</span>`;
    } else {
      todayBadgeEl.className = 'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-900 text-slate-400 border border-white/10 whitespace-nowrap shrink-0';
      todayBadgeEl.innerHTML = `<span class="material-symbols-outlined text-xs text-slate-500">qr_code_2</span><span>Not Checked In Today</span>`;
    }
  }

  const quickFitnessCountEl = document.getElementById('portal-quick-fitness-count');
  if (quickFitnessCountEl) quickFitnessCountEl.textContent = String(memberAttendance.length);

  const weeklyStripEl = document.getElementById('portal-weekly-strip');
  if (weeklyStripEl) {
    const stripSig = `${attStats.todayStr}:${attStats.weekVisits}:${attStats.streakDays}:${primaryColor}`;
    if (weeklyStripEl.dataset.sig !== stripSig) {
      weeklyStripEl.innerHTML = buildWeeklyStripHtml(attStats, primaryColor);
      weeklyStripEl.dataset.sig = stripSig;
    }
  }

  const passBannerEl = document.getElementById('portal-pass-checkin-banner');
  if (passBannerEl) {
    if (attStats.checkedInToday) {
      passBannerEl.className = 'w-full mb-3 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold flex items-center justify-center gap-1.5';
      passBannerEl.innerHTML = `<span class="material-symbols-outlined text-sm">check_circle</span><span>Checked In Today at ${escapeHtml(attStats.checkedInToday.checkInTime)}</span>`;
    } else if (member.currentSubscription?.status === 'frozen') {
      passBannerEl.className = 'w-full mb-3 px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-800 text-[11px] font-bold text-center';
      passBannerEl.textContent = `Frozen until ${member.currentSubscription.frozenUntil || 'desk resume'}`;
    } else {
      passBannerEl.className = 'hidden';
      passBannerEl.innerHTML = '';
    }
  }

  const passLastCheckinEl = document.getElementById('portal-pass-last-checkin');
  if (passLastCheckinEl) {
    passLastCheckinEl.textContent = memberAttendance[0]
      ? `${memberAttendance[0].dateString} • ${memberAttendance[0].checkInTime}`
      : 'No check-ins logged yet';
  }

  if (_portalActiveTab === 'messages' && unreadReplies > 0) {
    store.markConversationRead(member.memberId, 'member');
  }
}

function getTimeGreeting() {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good Morning';
  if (hr < 17) return 'Good Afternoon';
  return 'Good Evening';
}

function computeAttendanceStats(memberAttendance) {
  const now = new Date();
  const todayStr = store._getLocalTodayYMD();
  const dateSet = new Set(memberAttendance.map(a => String(a.dateString || '').slice(0, 10)).filter(Boolean));
  const activeSession = memberAttendance.find(a => a.status === 'active') || null;
  const checkedInToday = activeSession || memberAttendance.find(a => String(a.dateString || '').slice(0, 10) === todayStr) || null;

  // Mon–Sun current week strip aligned with gym local calendar date
  const localDay = now.getDay(); // 0=Sun..6=Sat
  const offsetFromMonday = (localDay + 6) % 7;
  const labels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const weekDays = labels.map((label, idx) => {
    const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() - offsetFromMonday + idx));
    const dateStr = d.toISOString().split('T')[0];
    return { label, dateStr, visited: dateSet.has(dateStr), isToday: dateStr === todayStr };
  });
  const weekVisits = weekDays.filter(d => d.visited).length;

  // Current daily streak ending today or yesterday
  let streakDays = 0;
  let cursor = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  if (!dateSet.has(todayStr)) {
    cursor = new Date(cursor.getTime() - 86400000);
  }
  while (dateSet.has(cursor.toISOString().split('T')[0]) && streakDays < 365) {
    streakDays += 1;
    cursor = new Date(cursor.getTime() - 86400000);
  }

  return { todayStr, activeSession, checkedInToday, weekDays, weekVisits, streakDays };
}

function getPortalSessionStyling(timer) {
  if (timer.phase === 'overstay') {
    return {
      wrapCls: 'bg-rose-950/35 border-rose-500/40',
      badgeCls: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
      barCls: 'bg-rose-500',
      clockCls: 'text-rose-400',
      noteText: `Your ${timer.totalAllowedMinutes}m slot finished (+${timer.overstayMinutes}m). Please cool down and check out when ready.`
    };
  }
  if (timer.phase === 'ending_soon') {
    return {
      wrapCls: 'bg-amber-950/30 border-amber-500/40',
      badgeCls: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
      barCls: 'bg-amber-400',
      clockCls: 'text-amber-300',
      noteText: `Heads up: ${timer.remainingMinutes} min left in your ${timer.totalAllowedMinutes}m workout slot — time for cooldown & stretch!`
    };
  }
  if (timer.phase === 'normal') {
    return {
      wrapCls: 'bg-emerald-950/25 border-emerald-500/35',
      badgeCls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
      barCls: 'bg-emerald-500',
      clockCls: 'text-emerald-400',
      noteText: `Checked in! Enjoy your ${timer.totalAllowedMinutes}m session. You'll get a gentle reminder ${timer.leadMinutes}m before wrap-up.`
    };
  }
  return {
    wrapCls: 'bg-cyan-950/25 border-cyan-500/35',
    badgeCls: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
    barCls: 'bg-cyan-400',
    clockCls: 'text-cyan-300',
    noteText: 'Live workout timer running — tap Finish Workout when you exit.'
  };
}

function buildPortalWorkoutSessionCardHtml(member, gym, attStats, selfCheckInEnabled, subStatus, primaryColor) {
  const active = attStats.activeSession;
  if (active) {
    const timer = getAttendanceTimerState(active, gym, Date.now());
    const sty = getPortalSessionStyling(timer);
    return `
      <div class="p-4 rounded-2xl border ${sty.wrapCls} space-y-3 text-xs shadow-lg" data-portal-session-card="${escapeHtml(active.attendanceId)}">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="text-[10px] uppercase font-bold tracking-wider text-slate-400 flex items-center gap-1.5">
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
              <span>Active Workout Session</span>
            </div>
            <div class="text-xs font-bold text-white mt-0.5">
              Checked In @ ${escapeHtml(active.checkInTime)}${timer.totalAllowedMinutes > 0 ? ` • ${timer.totalAllowedMinutes}m Slot` : ''}
            </div>
          </div>
          <span class="px-2.5 py-1 rounded-full text-[10px] font-bold border whitespace-nowrap shrink-0 ${sty.badgeCls}" data-portal-session-badge="${escapeHtml(active.attendanceId)}">
            ${escapeHtml(timer.badgeText)}
          </span>
        </div>

        <div class="p-3 rounded-xl bg-slate-950/75 border border-white/10 space-y-2">
          <div class="flex items-baseline justify-between gap-2">
            <span class="text-[11px] text-slate-400 font-semibold">${timer.totalAllowedMinutes > 0 ? (timer.phase === 'overstay' ? 'Slot Overtime:' : 'Time Remaining:') : 'Workout Elapsed:'}</span>
            <span class="text-2xl font-black font-mono tracking-tight ${sty.clockCls}" data-portal-session-clock="${escapeHtml(active.attendanceId)}">
              ${timer.totalAllowedMinutes > 0 ? escapeHtml(timer.remainingClock) : escapeHtml(timer.elapsedClock)}
            </span>
          </div>
          ${timer.totalAllowedMinutes > 0 ? `
            <div class="w-full h-2 rounded-full bg-slate-900 overflow-hidden border border-white/5">
              <div class="h-full rounded-full transition-all ${sty.barCls}" data-portal-session-bar="${escapeHtml(active.attendanceId)}" style="width:${timer.progressPct}%;"></div>
            </div>
          ` : ''}
          <div class="text-[11px] text-slate-300 leading-relaxed" data-portal-session-note="${escapeHtml(active.attendanceId)}">
            ${escapeHtml(sty.noteText)}
          </div>
        </div>

        <button type="button" class="btn-portal-checkout w-full py-2.5 px-4 rounded-xl text-xs font-extrabold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-all flex items-center justify-center gap-1.5 shadow" data-att-id="${escapeHtml(active.attendanceId)}">
          <span class="material-symbols-outlined text-base">logout</span>
          <span>Finish Workout &amp; Check Out</span>
        </button>
      </div>
    `;
  }

  const allowMulti = Boolean(gym.settings?.allowMultipleDailyCheckIns);
  const canSelfCheckIn = selfCheckInEnabled &&
    member.status === 'active' &&
    (subStatus === 'active' || subStatus === 'expiring_soon') &&
    (!attStats.checkedInToday || allowMulti);

  if (canSelfCheckIn) {
    return `
      <div class="p-3.5 rounded-2xl bg-slate-900 border border-emerald-500/25 flex items-center justify-between gap-3 text-xs">
        <div class="min-w-0">
          <div class="font-bold text-white flex items-center gap-1.5">
            <span class="material-symbols-outlined text-base text-emerald-400">sensors</span>
            <span>At the Gym Gate?</span>
          </div>
          <div class="text-[11px] text-slate-400 mt-0.5">Tap to clock in &amp; start your workout stay timer now.</div>
        </div>
        <button type="button" class="btn-portal-self-checkin px-3.5 py-2 rounded-xl text-xs font-extrabold text-slate-950 shrink-0 shadow hover:brightness-110 transition-all" style="background:${primaryColor};">
          Check In Now
        </button>
      </div>
    `;
  }

  return '';
}

function buildWeeklyStripHtml(attStats, primaryColor, title = "This Week's Workouts") {
  return `
    <div class="p-3.5 sm:p-4 rounded-2xl bg-slate-900 border border-white/5 space-y-2.5">
      <div class="flex items-center justify-between gap-2 flex-wrap">
        <div class="flex items-center gap-1.5 text-xs font-bold text-white">
          <span class="material-symbols-outlined text-base text-emerald-400">calendar_today</span>
          <span>${escapeHtml(title)}</span>
          <span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-800 text-slate-300">${attStats.weekVisits}/7 days</span>
        </div>
        ${attStats.streakDays > 0 ? `
          <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500/15 text-amber-400 border border-amber-500/30 whitespace-nowrap">
            Streak: ${attStats.streakDays}d
          </span>
        ` : `
          <span class="text-[10px] text-slate-500">Mon–Sun log</span>
        `}
      </div>
      <div class="grid grid-cols-7 gap-1.5 text-center">
        ${attStats.weekDays.map(d => `
          <div class="flex flex-col items-center gap-1">
            <span class="text-[9px] font-bold ${d.isToday ? 'text-emerald-400' : 'text-slate-500'}">${d.label}</span>
            <div class="w-8 h-8 rounded-lg flex items-center justify-center text-[11px] font-bold transition-all ${d.visited ? 'brand-accent-btn shadow-sm' : d.isToday ? 'bg-slate-950 border border-emerald-500/40 text-emerald-400' : 'bg-slate-950/70 border border-white/5 text-slate-600'}">
              ${d.visited ? '<span class="material-symbols-outlined text-sm font-black">check</span>' : '·'}
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function formatRupees(paise) {
  return `₹${Math.round(Number(paise || 0) / 100).toLocaleString('en-IN')}`;
}

function formatGymAddress(address) {
  if (!address || typeof address !== 'object') return '';
  const statePin = [address.state, address.pincode].filter(Boolean).join(' - ');
  return [address.street, address.city, statePin].filter(Boolean).join(', ');
}

function computePlanProgress(sub) {
  if (!sub) return { pct: 0, label: 'No Active Plan' };
  if (sub.status === 'frozen') {
    return { pct: 100, label: `Paused until ${sub.frozenUntil || 'Resume'}` };
  }
  const daysLeft = Math.max(0, Number(sub.daysRemaining || 0));
  if (sub.status === 'expired' || daysLeft === 0) {
    return { pct: 0, label: 'Plan Expired' };
  }
  const start = sub.startDate ? new Date(`${sub.startDate}T00:00:00`) : null;
  const end = sub.endDate ? new Date(`${sub.endDate}T00:00:00`) : null;
  if (start && end && !Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && end > start) {
    const totalDays = Math.max(1, Math.round((end - start) / 86400000));
    const pct = Math.max(5, Math.min(100, Math.round((daysLeft / totalDays) * 100)));
    return { pct, label: `${daysLeft} of ${totalDays} days left` };
  }
  const pct = Math.max(5, Math.min(100, Math.round((daysLeft / 30) * 100)));
  return { pct, label: `${daysLeft} days left` };
}

function buildUpiQrUrl(upiId, gymName, amountPaise = 0) {
  const cleanUpi = String(upiId || '').trim();
  if (!cleanUpi) return '';
  const amountQuery = amountPaise > 0 ? `&am=${(Number(amountPaise) / 100).toFixed(2)}` : '';
  const uri = `upi://pay?pa=${encodeURIComponent(cleanUpi)}&pn=${encodeURIComponent(String(gymName || 'Gym').trim())}&cu=INR${amountQuery}`;
  return generateQrDataUrl(uri, 180);
}

function getBmiCategory(bmi) {
  const n = Number(bmi || 0);
  if (n <= 0) return { label: '—', cls: 'bg-slate-800 text-slate-400' };
  if (n < 18.5) return { label: 'Underweight', cls: 'bg-cyan-500/15 text-cyan-400' };
  if (n < 25) return { label: 'Healthy Fit', cls: 'bg-emerald-500/15 text-emerald-400' };
  if (n < 30) return { label: 'Overweight', cls: 'bg-amber-500/15 text-amber-300' };
  return { label: 'Obese', cls: 'bg-rose-500/15 text-rose-400' };
}

function renderStatusBadge(subStatus, theme = 'dark') {
  if (subStatus === 'frozen') {
    return theme === 'light'
      ? '<span class="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-sky-100 text-sky-700 border border-sky-200 whitespace-nowrap shrink-0 inline-flex items-center gap-1"><span class="w-1.5 h-1.5 rounded-full bg-sky-600"></span>FROZEN</span>'
      : '<span class="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-sky-500/20 text-sky-300 border border-sky-500/30 whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full bg-sky-400"></span>FROZEN</span>';
  }
  if (subStatus === 'expired') {
    return theme === 'light'
      ? '<span class="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-rose-100 text-rose-700 border border-rose-200 whitespace-nowrap shrink-0 inline-flex items-center gap-1"><span class="w-1.5 h-1.5 rounded-full bg-rose-600"></span>EXPIRED</span>'
      : '<span class="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-rose-500/20 text-rose-400 border border-rose-500/30 whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full bg-rose-400"></span>EXPIRED</span>';
  }
  if (subStatus === 'expiring_soon') {
    return theme === 'light'
      ? '<span class="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-amber-100 text-amber-800 border border-amber-300 whitespace-nowrap shrink-0 inline-flex items-center gap-1"><span class="w-1.5 h-1.5 rounded-full bg-amber-600"></span>EXPIRING</span>'
      : '<span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full bg-amber-400"></span>EXPIRING</span>';
  }
  if (subStatus === 'none') {
    return theme === 'light'
      ? '<span class="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-slate-100 text-slate-700 border border-slate-200 whitespace-nowrap shrink-0">NO PLAN</span>'
      : '<span class="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-slate-800 text-slate-300 border border-white/10 whitespace-nowrap shrink-0">NO PLAN</span>';
  }
  return theme === 'light'
    ? '<span class="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-emerald-100 text-emerald-700 border border-emerald-200 whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>ACTIVE</span>'
    : '<span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>ACTIVE</span>';
}

export function renderMemberPortal() {
  const isLive = isLiveFirebaseConfigured();
  const gym = store.getActiveGym();
  const branding = gym.branding || {};
  const isWL = hasFeature('whiteLabel', gym) && branding.isWhiteLabelActive !== false;
  const primaryColor = isWL ? (branding.primaryColor || '#10b981') : '#10b981';

  const currentUser = auth.getCurrentUser();
  const member = auth.getLinkedMember();

  if (!member) {
    const clubHint = auth.getPendingClubHint();
    const isVerifiedIdentity = Boolean(
      !isLive ||
      !currentUser.email ||
      auth.isEmailVerified() ||
      currentUser.authProvider === 'phone'
    );
    const copyIdentifier = currentUser.email || currentUser.phone || '';
    return `
      <div class="flex justify-center w-full min-h-[100dvh] sm:min-h-[640px] p-4 sm:py-6 animate-fadeIn">
        <div class="w-full max-w-md bg-slate-950 border border-white/10 rounded-[32px] p-6 shadow-2xl flex flex-col items-center justify-center min-h-[520px] text-center relative">
          <button type="button" class="btn-theme-toggle absolute top-4 right-4 p-2 rounded-xl bg-slate-900 text-slate-300 border border-white/10" title="Switch Theme">
            <span class="material-symbols-outlined text-base theme-toggle-icon text-amber-400">light_mode</span>
          </button>
          <div class="w-16 h-16 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center mb-4">
            <span class="material-symbols-outlined text-cyan-400 text-3xl">badge</span>
          </div>
          <h2 class="text-lg font-bold text-white mb-1">${isLive ? 'Activate Your Club Membership Pass' : 'No Member Record Found'}</h2>
          ${clubHint?.clubName ? `
            <span class="mb-3 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              Club: ${escapeHtml(clubHint.clubName)}
            </span>
          ` : ''}

          ${isLive ? `
            <div class="w-full max-w-xs space-y-2.5 text-left my-3 text-[11px]">
              <div class="p-3 rounded-xl bg-slate-900 border ${isVerifiedIdentity ? 'border-emerald-500/30' : 'border-amber-500/30'}">
                <div class="flex items-center justify-between gap-2 font-bold text-white">
                  <span>1. Verify Email / Identity</span>
                  <span class="${isVerifiedIdentity ? 'text-emerald-400' : 'text-amber-400'}">${isVerifiedIdentity ? 'Verified ✓' : 'Action Needed'}</span>
                </div>
                <p class="text-slate-400 mt-1 break-all">
                  Signed in as <strong class="text-white">${escapeHtml(currentUser.email || currentUser.phone || currentUser.fullName)}</strong>
                </p>
                ${!isVerifiedIdentity && currentUser.email ? `
                  <button type="button" id="btn-resend-member-verify" class="mt-2 px-3 py-1.5 rounded-lg font-bold bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 w-full text-center">
                    Resend Verification Email
                  </button>
                ` : ''}
              </div>

              <div class="p-3 rounded-xl bg-slate-900 border border-white/10">
                <div class="flex items-center justify-between gap-2 font-bold text-white">
                  <span>2. Front-Desk Gym Enrollment</span>
                  <span class="text-cyan-400">Waiting Match</span>
                </div>
                <p class="text-slate-400 mt-1 leading-relaxed">
                  You become a member of whichever gym enrolls you. Ask your club desk to save <strong class="text-white">${escapeHtml(copyIdentifier || 'your email/phone')}</strong> in your profile, then tap Sync below.
                </p>
                ${copyIdentifier ? `
                  <button type="button" id="btn-copy-unlinked-id" data-copy="${escapeHtml(copyIdentifier)}" class="mt-2 px-3 py-1.5 rounded-lg font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 w-full text-center">
                    Copy My Login Email / Phone
                  </button>
                ` : ''}
              </div>
            </div>

            <div class="flex flex-col gap-2 w-full max-w-xs mt-2">
              <button id="btn-refresh-member-link" class="px-5 py-2.5 rounded-xl text-xs font-bold bg-cyan-400 hover:bg-cyan-300 text-slate-950 transition-all shadow-lg shadow-cyan-400/20 flex items-center justify-center gap-2">
                <span class="material-symbols-outlined text-base">sync</span>
                <span>Check &amp; Link My Gym Pass</span>
              </button>
              <a href="#/settings" class="px-5 py-2 rounded-xl text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-slate-300 border border-white/10 text-center">
                Profile &amp; Photo Settings
              </a>
              <button id="btn-portal-signout-unlinked" class="px-5 py-2 rounded-xl text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-slate-400 border border-white/10">
                Sign Out / Switch Account
              </button>
            </div>
          ` : `
            <p class="text-xs text-slate-400 mb-4 max-w-xs">Please enroll a member first from the Members Directory.</p>
            <a href="#/members" class="px-5 py-2.5 rounded-xl text-xs font-bold bg-emerald-500 text-slate-950">Go to Members</a>
          `}
        </div>
      </div>
    `;
  }

  const sub = member.currentSubscription;
  const subStatus = sub ? sub.status : 'none';
  const progress = computePlanProgress(sub);
  const memberAttendance = store.getAttendanceHistory(member.memberId);
  const attStats = computeAttendanceStats(memberAttendance);
  const selfCheckInEnabled = hasFeature('memberSelfCheckIn', gym) && Boolean(gym.settings?.allowMemberSelfCheckIn);
  const nowDate = new Date();
  const currentMonthPrefix = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}`;
  const thisMonthVisits = memberAttendance.filter(a => String(a.dateString || '').startsWith(currentMonthPrefix)).length;
  const allMemberPayments = store.getPayments(member.memberId, null, { includeVoided: true });
  const validPayments = allMemberPayments.filter(p => p.status !== 'void');
  const totalPaidPaise = allMemberPayments.reduce((sum, p) => sum + store.getNetCollectedAmount(p), 0);
  const totalRefundedPaise = allMemberPayments.reduce((sum, p) => sum + Math.max(0, Number(p.refundedAmount || 0)), 0);
  const totalSavedPaise = validPayments.reduce((sum, p) => sum + (Number(p.discountAmount) || 0), 0);
  const plans = store.getPlans().filter(p => p.active !== false);
  const portalPromos = store.getPromos({ includeInactive: false, portalOnly: true });
  const announcements = store.getAnnouncements({ member });
  const chatMessages = store.getMessages(member.memberId);
  const unreadReplies = store.getUnreadMessagesCount('member', member.memberId);
  const upcomingSubs = Array.isArray(member.upcomingSubscriptions) ? member.upcomingSubscriptions : [];
  const subHistory = Array.isArray(member.subscriptionHistory) ? member.subscriptionHistory : [];
  const todayStr = store._getLocalTodayYMD();
  const hasUnexpiredActive = Boolean(sub && sub.endDate && sub.status !== 'expired' && sub.status !== 'cancelled' && sub.endDate >= todayStr);
  const latestEndAnchor = hasUnexpiredActive
    ? [sub, ...upcomingSubs].filter(s => s && s.endDate && s.endDate >= todayStr).reduce((m, s) => (s.endDate > m ? s.endDate : m), sub.endDate)
    : null;
  const nextQueueStart = latestEndAnchor ? store.calculateEndDate(latestEndAnchor, 0, 1) : todayStr;
  const requiresEarlyAck = (hasUnexpiredActive && (Number(sub?.daysRemaining || 0) > (gym.settings?.expiringAlertDays || 7))) || upcomingSubs.length > 0;
  let pendingPlanReq = null;
  for (let i = chatMessages.length - 1; i >= 0; i--) {
    const parsedM = parsePosRequestTag(chatMessages[i].body);
    if (chatMessages[i].senderRole !== 'member' && parsedM.rec) break;
    if (chatMessages[i].senderRole === 'member' && parsedM.req) {
      const pMatch = plans.find(p => p.planId === parsedM.req.planId);
      pendingPlanReq = { planName: pMatch?.name || 'Membership Plan', createdAt: chatMessages[i].createdAt };
      break;
    }
  }
  const assessments = store.getAssessments(member.memberId);
  const latestAsm = assessments[0] || null;
  const firstAsm = assessments.length >= 2 ? assessments[assessments.length - 1] : null;
  const weightDeltaKg = (latestAsm && firstAsm) ? Number((latestAsm.weightKg - firstAsm.weightKg).toFixed(1)) : null;
  const bmiMeta = getBmiCategory(latestAsm?.bmi);
  const workoutLogs = store.getWorkoutLogs(member.memberId);
  const personalRecords = store.getPersonalRecords(member.memberId);
  const prMaxByExercise = new Map(personalRecords.map(pr => [String(pr.exercise || '').trim().toLowerCase(), pr.weightKg]));
  const classScheduleItems = parseClassScheduleLines(gym.settings?.classSchedule);
  const ptTotalVal = Math.max(0, Number(member.ptSessionsTotal || 0));
  const ptRemVal = Math.max(0, Number(member.ptSessionsRemaining || 0));

  const gymAddressText = formatGymAddress(gym.address);
  const gymOperatingHours = String(gym.settings?.operatingHours || '').trim();
  const upiId = String(gym.settings?.upiId || '').trim();
  const upiQrUrl = buildUpiQrUrl(upiId, gym.gymName, member.totalOutstandingBalance || 0);

  if (_portalActiveTab === 'messages' && unreadReplies > 0) {
    store.markConversationRead(member.memberId, 'member');
  }

  const avatarUrl = auth.getResolvedAvatarUrl() || member.photoUrl || '';
  const avatarInitials = (member.fullName || currentUser.fullName || 'FP').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() || 'FP';
  const avatarThumbHtml = avatarUrl
    ? `<img src="${escapeHtml(avatarUrl)}" class="w-7 h-7 rounded-full object-cover border border-emerald-500/40" alt="${escapeHtml(member.fullName)}"/>`
    : `<div class="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-black text-slate-950" style="background:${primaryColor};">${escapeHtml(avatarInitials)}</div>`;

  const gymLogoHtml = isWL && branding.logoUrl
    ? `<img src="${escapeHtml(branding.logoUrl)}" class="w-8 h-8 sm:w-9 sm:h-9 rounded-xl object-cover border border-white/15 shrink-0" alt="${escapeHtml(gym.gymName)}" />`
    : `<div class="w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center text-slate-950 font-black text-xs shadow-md shrink-0" style="background:${primaryColor};">${escapeHtml((gym.gymName || 'FP').substring(0, 2).toUpperCase())}</div>`;

  const darkStatusBadge = renderStatusBadge(subStatus, 'dark');
  const lightStatusBadge = renderStatusBadge(subStatus, 'light');
  const dynamicQrWin = getDynamicQrWindowState(Date.now());
  const dynamicQrToken = createDynamicMemberQrToken({ member, gym, nowMs: Date.now() });
  const dynamicQrImgUrl = generateQrDataUrl(dynamicQrToken, 200);

  return `
    <div class="flex justify-center w-full min-w-0 sm:py-4 animate-fadeIn">
      <div class="w-full max-w-lg md:max-w-2xl lg:max-w-4xl min-w-0 bg-slate-950 border-0 sm:border sm:border-white/10 rounded-none sm:rounded-[32px] shadow-2xl flex flex-col h-[100dvh] sm:h-[780px] sm:max-h-[calc(100dvh-6.5rem)] relative overflow-hidden">

        <!-- App Mobile Topbar -->
        <div class="shrink-0 w-full min-w-0 px-3 py-3 sm:px-5 sm:py-3.5 border-b border-white/5 flex items-center justify-between gap-2 bg-slate-950">
          <div class="flex items-center gap-2 min-w-0 flex-1">
            <button type="button" id="btn-portal-open-sidebar" class="lg:hidden p-2 rounded-xl bg-slate-900 text-slate-300 hover:text-white border border-white/10 shrink-0" title="Open Menu">
              <span class="material-symbols-outlined text-lg leading-none">menu</span>
            </button>
            ${gymLogoHtml}
            <div class="min-w-0 flex-1">
              <h1 class="text-xs sm:text-sm font-bold text-white tracking-tight truncate">${escapeHtml(gym.gymName)}</h1>
              <div class="text-[10px] text-slate-400 flex items-center gap-1 min-w-0">
                <span class="w-1.5 h-1.5 rounded-full shrink-0" style="background:${primaryColor};"></span>
                <span class="truncate">${escapeHtml(isWL ? (branding.subText || 'Official Member App') : 'Member Self-Service')}</span>
              </div>
            </div>
          </div>
          <div class="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button type="button" class="btn-theme-toggle p-2 rounded-xl bg-slate-900 text-slate-300 hover:text-white border border-white/10 shrink-0" title="Switch Dark / Light Theme">
              <span class="material-symbols-outlined text-base leading-none theme-toggle-icon text-amber-400">light_mode</span>
            </button>
            <a href="#/settings" class="flex items-center gap-1 p-1 pr-1.5 rounded-full bg-slate-900 hover:bg-slate-800 border border-white/10 transition-colors shrink-0" title="Edit Profile Photo & Settings">
              ${avatarThumbHtml}
              <span class="material-symbols-outlined text-xs text-slate-400">settings</span>
            </a>
            <button type="button" id="btn-portal-logout" class="p-2 rounded-xl bg-slate-900 text-slate-400 hover:text-rose-400 border border-white/10 shrink-0" title="Sign Out">
              <span class="material-symbols-outlined text-base leading-none">logout</span>
            </button>
          </div>
        </div>

        <!-- Middle Viewport Area -->
        <div class="flex-1 min-h-0 w-full min-w-0 flex flex-col overflow-hidden">

          <!-- TAB 1: HOME TAB -->
          <div id="portal-tab-home" class="portal-tab-content w-full min-w-0 flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-4 sm:p-5 space-y-4 ${_portalActiveTab === 'home' ? '' : 'hidden'} animate-fadeIn">
            <!-- Personalized Greeting + Today Check-In Pill -->
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <div class="min-w-0">
                <div class="text-[11px] font-semibold text-slate-400">${getTimeGreeting()},</div>
                <div class="text-base sm:text-lg font-semibold text-white tracking-tight truncate">${escapeHtml((member.fullName || 'Athlete').split(' ')[0])}</div>
              </div>
              <span id="portal-home-today-badge" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0 ${attStats.checkedInToday ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30' : 'bg-slate-900 text-slate-300 border border-white/10'}">
                <span class="material-symbols-outlined text-xs">${attStats.checkedInToday ? 'verified' : 'fitness_center'}</span>
                <span>${attStats.checkedInToday ? `Checked In • ${escapeHtml(attStats.checkedInToday.checkInTime || 'Today')}` : 'Ready to Train'}</span>
              </span>
            </div>

            ${isLive && !auth.isEmailVerified() && currentUser.email ? `
              <div class="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-between gap-2 text-[11px] text-amber-200 min-w-0">
                <div class="min-w-0 flex-1">
                  <span class="font-bold text-amber-300">Email unverified:</span>
                  <span class="truncate block text-slate-300">${escapeHtml(currentUser.email)}</span>
                </div>
                <button type="button" id="btn-resend-member-verify-home" class="px-2.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 font-bold whitespace-nowrap shrink-0">
                  Verify Now
                </button>
              </div>
            ` : ''}

            ${subStatus === 'frozen' ? `
              <div class="p-3.5 rounded-2xl bg-sky-500/10 border border-sky-500/30 flex items-start gap-2.5 text-xs text-sky-200">
                <span class="material-symbols-outlined text-sky-400 text-lg shrink-0 mt-0.5">ac_unit</span>
                <div class="min-w-0">
                  <div class="font-bold text-sky-300">Membership Paused (Frozen)</div>
                  <div class="text-[11px] text-slate-300 mt-0.5 break-words">
                    Paused until <strong>${escapeHtml(sub.frozenUntil || 'desk resume')}</strong>${sub.freezeReason ? ` • ${escapeHtml(sub.freezeReason)}` : ''}. Your expiry date has been extended fairly.
                  </div>
                </div>
              </div>
            ` : ''}

            ${(subStatus === 'expired' || subStatus === 'expiring_soon' || subStatus === 'none') ? `
              <div class="p-3.5 rounded-2xl ${subStatus === 'expired' || subStatus === 'none' ? 'bg-rose-500/10 border-rose-500/30 text-rose-200' : 'bg-amber-500/10 border-amber-500/30 text-amber-200'} border flex items-center justify-between gap-3">
                <div class="flex items-start gap-2.5 min-w-0 flex-1">
                  <span class="material-symbols-outlined ${subStatus === 'expired' || subStatus === 'none' ? 'text-rose-400' : 'text-amber-400'} text-xl shrink-0 mt-0.5">autorenew</span>
                  <div class="min-w-0">
                    <div class="font-bold text-xs ${subStatus === 'expired' || subStatus === 'none' ? 'text-rose-300' : 'text-amber-300'}">
                      ${subStatus === 'expired' ? 'Membership Expired' : subStatus === 'none' ? 'No Active Plan Yet' : `Plan Expiring in ${sub.daysRemaining} Day${sub.daysRemaining === 1 ? '' : 's'}`}
                    </div>
                    <div class="text-[11px] opacity-85 mt-0.5">
                      ${subStatus === 'expired' ? 'Renew your plan to keep turnstile gate check-in active.' : 'View plans, member promo offers & instant UPI QR.'}
                    </div>
                  </div>
                </div>
                <button type="button" id="btn-home-renew-alert" class="px-3 py-1.5 rounded-xl font-extrabold text-[11px] whitespace-nowrap shrink-0 ${subStatus === 'expired' || subStatus === 'none' ? 'bg-rose-500 text-white' : 'bg-amber-500 text-slate-950'}">
                  Renew Now →
                </button>
              </div>
            ` : ''}

            <!-- Digital Access Pass Preview Card -->
            <div class="member-pass-hero-card p-4 sm:p-5 rounded-2xl relative overflow-hidden shadow-xl border border-white/10">

              <div class="flex items-start justify-between gap-2 mb-3.5">
                <div class="min-w-0 flex-1">
                  <span class="text-[10px] uppercase font-bold tracking-wider text-slate-400">Digital Access Pass</span>
                  <h2 class="text-lg sm:text-xl font-black text-white mt-0.5 truncate">${escapeHtml(member.fullName)}</h2>
                  <div class="text-xs font-mono text-slate-400">ID: <strong class="text-slate-200">${escapeHtml(member.memberId)}</strong></div>
                </div>
                ${darkStatusBadge}
              </div>

              <div class="p-3 rounded-xl bg-slate-950/75 border border-white/5 space-y-2.5 mb-3.5">
                <div class="flex items-center justify-between gap-2 min-w-0">
                  <div class="min-w-0 flex-1">
                    <div class="text-xs font-bold text-white truncate">${sub ? escapeHtml(sub.planName) : 'No Active Plan'}</div>
                    <div class="text-[10px] text-slate-400 truncate">
                      ${sub ? `${sub.startDate ? `${escapeHtml(sub.startDate)} → ` : 'Valid until '}${escapeHtml(sub.endDate || 'N/A')}` : 'Select a membership plan at the desk'}
                    </div>
                  </div>
                  <span class="px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold whitespace-nowrap shrink-0 ${subStatus === 'frozen' ? 'text-sky-300 bg-sky-500/15 border border-sky-500/30' : subStatus === 'expired' ? 'text-rose-400 bg-rose-500/10 border border-rose-500/20' : subStatus === 'expiring_soon' ? 'text-amber-300 bg-amber-500/10 border border-amber-500/20' : 'text-emerald-400 bg-emerald-500/10 border border-emerald-500/20'}">
                    ${!sub ? 'NO PLAN' : subStatus === 'frozen' ? 'FROZEN' : subStatus === 'expired' ? 'EXPIRED' : `${sub.daysRemaining} Days Left`}
                  </span>
                </div>
                <!-- Dynamic Plan Validity Bar -->
                <div>
                  <div class="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div class="h-full rounded-full transition-all duration-500" style="width: ${progress.pct}%; background: ${subStatus === 'frozen' ? '#38bdf8' : subStatus === 'expired' ? '#fb7185' : subStatus === 'expiring_soon' ? '#fbbf24' : primaryColor};"></div>
                  </div>
                  <div class="flex items-center justify-between text-[9px] text-slate-400 mt-1">
                    <span>Validity Progress</span>
                    <span class="font-mono">${escapeHtml(progress.label)}</span>
                  </div>
                </div>
              </div>

              <button type="button" id="btn-home-open-pass" class="w-full py-2.5 px-3.5 rounded-xl bg-white hover:bg-slate-100 text-slate-950 text-xs font-extrabold flex items-center justify-between transition-colors shadow">
                <span class="flex items-center gap-2">
                  <span class="material-symbols-outlined text-base">qr_code_2</span>
                  <span>Open Scannable Gate QR Pass</span>
                </span>
                <span class="material-symbols-outlined text-base">arrow_forward</span>
              </button>
            </div>

            ${buildPortalWorkoutSessionCardHtml(member, gym, attStats, selfCheckInEnabled, subStatus, primaryColor)}

            ${upcomingSubs.length > 0 ? `
              <!-- Scheduled / Upcoming Queued Subscriptions -->
              <div class="p-3.5 rounded-2xl bg-slate-900 border border-cyan-500/25 space-y-2.5 text-xs">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[10px] font-black uppercase tracking-wider text-cyan-400 flex items-center gap-1">
                    <span class="material-symbols-outlined text-xs">event_upcoming</span>
                    <span>Scheduled Next Plan${upcomingSubs.length > 1 ? 's' : ''} (Auto-Continue)</span>
                  </span>
                  <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">${upcomingSubs.length} Queued</span>
                </div>
                <div class="space-y-2">
                  ${upcomingSubs.map(u => `
                    <div class="p-2.5 rounded-xl bg-slate-950/75 border border-white/5 flex items-center justify-between gap-2">
                      <div class="min-w-0 flex-1">
                        <div class="font-bold text-white truncate">${escapeHtml(u.planName)}</div>
                        <div class="text-[10px] text-slate-400 mt-0.5">Starts <strong class="text-emerald-400">${escapeHtml(u.startDate)}</strong> → ${escapeHtml(u.endDate)} · ${formatRupees(u.fee)}</div>
                      </div>
                      <button type="button" class="btn-open-portal-cancel px-2.5 py-1.5 rounded-lg text-[10px] font-bold bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/25 whitespace-nowrap shrink-0"
                        data-sub-id="${escapeHtml(u.subscriptionId)}"
                        data-plan-name="${escapeHtml(u.planName)}"
                        data-dates="${escapeHtml(u.startDate)} → ${escapeHtml(u.endDate)}"
                        data-upcoming="1">
                        Cancel / Refund
                      </button>
                    </div>
                  `).join('')}
                </div>
              </div>
            ` : ''}

            <!-- Quick Action Grid -->
            <div class="grid grid-cols-4 gap-2">
              <button type="button" id="btn-quick-workouts" class="p-3 rounded-2xl bg-slate-900 border border-white/5 hover:border-cyan-500/30 flex flex-col items-center justify-center gap-1 transition-all active:scale-95">
                <span class="material-symbols-outlined text-xl text-cyan-400">fitness_center</span>
                <span id="portal-quick-fitness-count" class="text-xs font-bold text-white">${memberAttendance.length}</span>
                <span class="text-[10px] text-slate-400">Fitness</span>
              </button>
              <button type="button" id="btn-quick-invoices" class="p-3 rounded-2xl bg-slate-900 border border-white/5 hover:border-emerald-500/30 flex flex-col items-center justify-center gap-1 transition-all active:scale-95">
                <span class="material-symbols-outlined text-xl text-emerald-400">receipt</span>
                <span class="text-xs font-bold text-white">${validPayments.length}</span>
                <span class="text-[10px] text-slate-400">Invoices</span>
              </button>
              <button type="button" id="btn-quick-messages" class="p-3 rounded-2xl bg-slate-900 border border-white/5 hover:border-cyan-500/30 flex flex-col items-center justify-center gap-1 transition-all active:scale-95 relative">
                <span id="portal-quick-chat-dot" class="${unreadReplies > 0 ? '' : 'hidden '}absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500"></span>
                <span class="material-symbols-outlined text-xl text-cyan-300">forum</span>
                <span id="portal-quick-chat-count" class="text-xs font-bold text-white">${chatMessages.length}</span>
                <span class="text-[10px] text-slate-400">Support</span>
              </button>
              <button type="button" id="btn-quick-renew" class="p-3 rounded-2xl bg-slate-900 border border-white/5 hover:border-amber-500/30 flex flex-col items-center justify-center gap-1 transition-all active:scale-95">
                <span class="material-symbols-outlined text-xl text-amber-400">autorenew</span>
                <span class="text-xs font-bold text-white">Plans</span>
                <span class="text-[10px] text-slate-400">Upgrade</span>
              </button>
            </div>

            <!-- Weekly Consistency Strip -->
            <div id="portal-weekly-strip">
              ${buildWeeklyStripHtml(attStats, primaryColor)}
            </div>

            <!-- Dues Warning (if any) -->
            ${member.totalOutstandingBalance > 0 ? `
              <div class="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-3 text-amber-300">
                <div class="flex items-start gap-2.5 min-w-0 flex-1">
                  <span class="material-symbols-outlined text-amber-400 text-xl shrink-0 mt-0.5">warning</span>
                  <div class="min-w-0">
                    <div class="font-bold text-xs">Pending Balance: ${formatRupees(member.totalOutstandingBalance)}</div>
                    <div class="text-[11px] text-slate-300 mt-0.5">Settle via Gym UPI QR or at the front desk.</div>
                  </div>
                </div>
                <button type="button" id="btn-home-pay-dues" class="px-2.5 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-extrabold text-[11px] whitespace-nowrap shrink-0">
                  Pay Info
                </button>
              </div>
            ` : ''}

            ${portalPromos.length > 0 ? `
              <!-- Active Member Promo Offers -->
              <div class="p-3.5 rounded-2xl bg-slate-900 border border-amber-500/20 space-y-2">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[10px] font-black uppercase tracking-wider text-amber-400 flex items-center gap-1">
                    <span class="material-symbols-outlined text-xs">local_offer</span>
                    <span>Member Offers &amp; Promo Codes</span>
                  </span>
                  <span class="text-[10px] text-slate-400">Tap to copy</span>
                </div>
                <div class="flex items-center gap-2 overflow-x-auto pb-0.5">
                  ${portalPromos.map(pr => {
                    const label = pr.discountType === 'percent' ? `${pr.discountValue}% OFF` : `${formatRupees(pr.discountValue)} OFF`;
                    return `
                      <button type="button" class="btn-portal-use-promo px-3 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-left shrink-0 transition-colors" data-code="${escapeHtml(pr.code)}" data-desc="${escapeHtml(label)}">
                        <div class="font-mono text-[11px] font-extrabold text-amber-300">${escapeHtml(pr.code)}</div>
                        <div class="text-[9px] text-slate-300">${escapeHtml(label)}${pr.title ? ` • ${escapeHtml(pr.title)}` : ''}</div>
                      </button>
                    `;
                  }).join('')}
                </div>
              </div>
            ` : ''}

            <!-- Live Gym Owner Announcements -->
            <div class="space-y-2.5">
              <div class="flex items-center justify-between px-1 gap-2">
                <span class="text-[10px] uppercase font-bold tracking-wider text-slate-500">Gym Notices &amp; Updates</span>
                <span id="portal-notices-count" class="text-[10px] font-semibold whitespace-nowrap ${announcements.length > 0 ? 'text-emerald-400' : 'text-slate-500'}">
                  ${announcements.length} Active Notice${announcements.length !== 1 ? 's' : ''}
                </span>
              </div>

              <div id="portal-notices-list" data-sig="${escapeHtml(getPortalAnnSig(announcements))}" class="space-y-2.5">
                ${buildPortalAnnouncementsHtml(announcements, gym.gymName)}
              </div>
            </div>

            <!-- Live Club Info & Profile Snapshot Grid -->
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <!-- Club Info & Desk Contact -->
              <div class="p-4 rounded-2xl bg-slate-900 border border-white/5 space-y-3 text-xs">
                <div class="flex items-center justify-between">
                  <span class="text-[10px] uppercase font-bold tracking-wider text-slate-500">Club Timings &amp; Desk Contact</span>
                  <span class="material-symbols-outlined text-base text-emerald-400">storefront</span>
                </div>

                <div class="flex items-start gap-2.5 text-slate-300">
                  <span class="material-symbols-outlined text-emerald-400 text-base shrink-0 mt-0.5">schedule</span>
                  <div class="min-w-0">
                    <div class="font-semibold text-white">Operating Hours</div>
                    <div class="text-[11px] break-words ${gymOperatingHours ? 'text-slate-300' : 'text-slate-500 italic'}">
                      ${escapeHtml(gymOperatingHours || 'Not published yet — contact front desk for current timings')}
                    </div>
                  </div>
                </div>

                ${gymAddressText ? `
                  <div class="flex items-start gap-2.5 text-slate-300">
                    <span class="material-symbols-outlined text-cyan-400 text-base shrink-0 mt-0.5">location_on</span>
                    <div class="text-[11px] leading-relaxed break-words">${escapeHtml(gymAddressText)}</div>
                  </div>
                ` : ''}

                ${(gym.phone || gym.email) ? `
                  <div class="flex items-center gap-2 flex-wrap pt-1">
                    ${gym.phone ? `
                      <a href="tel:${escapeHtml(gym.phone)}" class="px-3 py-1.5 rounded-xl bg-slate-950 border border-white/10 text-[11px] font-semibold text-white hover:border-cyan-500/40 inline-flex items-center gap-1">
                        <span class="material-symbols-outlined text-sm text-cyan-400">call</span>
                        <span>${escapeHtml(gym.phone)}</span>
                      </a>
                      <a href="${buildWhatsAppLink(gym.phone, `Hi ${gym.gymName}, I am ${member.fullName} (${member.memberId}):`)}" target="_blank" rel="noopener noreferrer" class="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-[11px] font-semibold text-emerald-400 inline-flex items-center gap-1">
                        <span class="material-symbols-outlined text-sm">chat</span>
                        <span>WhatsApp</span>
                      </a>
                    ` : ''}
                    ${gym.email ? `
                      <a href="mailto:${escapeHtml(gym.email)}" class="px-3 py-1.5 rounded-xl bg-slate-950 border border-white/10 text-[11px] font-semibold text-slate-300 hover:text-white inline-flex items-center gap-1 min-w-0 max-w-full">
                        <span class="material-symbols-outlined text-sm text-slate-400 shrink-0">mail</span>
                        <span class="truncate">${escapeHtml(gym.email)}</span>
                      </a>
                    ` : ''}
                  </div>
                ` : ''}
              </div>

              <!-- Member Profile & Body Summary Snapshot -->
              <div class="p-4 rounded-2xl bg-slate-900 border border-white/5 space-y-2.5 text-xs">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[10px] uppercase font-bold tracking-wider text-slate-500">My Profile &amp; Fitness Snapshot</span>
                  <a href="#/settings" class="text-[11px] font-bold text-emerald-400 hover:underline whitespace-nowrap">Edit Profile →</a>
                </div>
                <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-[11px]">
                  <div class="p-2.5 rounded-xl bg-slate-950/70 border border-white/5 min-w-0">
                    <div class="text-slate-500">Member Since</div>
                    <div class="font-semibold text-white mt-0.5">${escapeHtml(member.joiningDate || '—')}</div>
                  </div>
                  <div class="p-2.5 rounded-xl bg-slate-950/70 border border-white/5 min-w-0">
                    <div class="text-slate-500">Latest BMI</div>
                    <div class="font-semibold text-white mt-0.5">${latestAsm ? `${latestAsm.bmi} (${bmiMeta.label})` : 'Not logged'}</div>
                  </div>
                  <div class="p-2.5 rounded-xl bg-slate-950/70 border border-white/5 min-w-0 col-span-2 sm:col-span-1">
                    <div class="text-slate-500">DOB / Blood</div>
                    <div class="font-semibold text-white mt-0.5">
                      ${member.dateOfBirth ? `${escapeHtml(member.dateOfBirth)}${calculateAgeYears(member.dateOfBirth) !== null ? ` (${calculateAgeYears(member.dateOfBirth)}y)` : ''}` : '—'}${member.bloodGroup ? ` • <span class="text-rose-400 font-bold">${escapeHtml(member.bloodGroup)}</span>` : ''}
                    </div>
                  </div>
                </div>
                ${(member.idProofMasked || formatMemberAddress(member.address)) ? `
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                    ${member.idProofMasked ? `
                      <div class="p-2.5 rounded-xl bg-slate-950/70 border border-white/5 flex items-center justify-between gap-2">
                        <span class="text-slate-400 shrink-0">${escapeHtml(member.idProofType || 'KYC ID')}:</span>
                        <span class="font-mono font-bold text-emerald-400">${escapeHtml(member.idProofMasked)} ✓</span>
                      </div>
                    ` : ''}
                    ${formatMemberAddress(member.address) ? `
                      <div class="p-2.5 rounded-xl bg-slate-950/70 border border-white/5 min-w-0">
                        <span class="text-slate-500 block">Address</span>
                        <span class="text-slate-200 break-words">${escapeHtml(formatMemberAddress(member.address))}</span>
                      </div>
                    ` : ''}
                  </div>
                ` : ''}
                ${(member.lockerNumber || ptTotalVal > 0) ? `
                  <div class="grid grid-cols-2 gap-2.5 text-[11px]">
                    <div class="p-2.5 rounded-xl bg-slate-950/70 border border-cyan-500/20 flex items-center justify-between gap-2">
                      <span class="text-slate-400">Locker #:</span>
                      <span class="font-mono font-bold text-cyan-400">${member.lockerNumber ? escapeHtml(member.lockerNumber) : '—'}</span>
                    </div>
                    <div class="p-2.5 rounded-xl bg-slate-950/70 border border-amber-500/20 flex items-center justify-between gap-2">
                      <span class="text-slate-400">PT Pack:</span>
                      <span class="font-mono font-bold text-amber-300">${ptTotalVal > 0 ? `${ptRemVal}/${ptTotalVal} left` : 'None'}</span>
                    </div>
                  </div>
                ` : ''}
                ${(member.trainerName || member.goal) ? `
                  <div class="p-2.5 rounded-xl bg-slate-950/70 border border-white/5 text-[11px] flex items-center justify-between gap-2">
                    <span class="text-slate-400 shrink-0">Coach / Goal:</span>
                    <span class="font-semibold text-cyan-400 text-right break-words">${escapeHtml([member.trainerName, member.goal].filter(Boolean).join(' • '))}</span>
                  </div>
                ` : ''}
                ${member.emergencyContact?.name ? `
                  <div class="p-2.5 rounded-xl bg-slate-950/70 border border-white/5 text-[11px] flex items-center justify-between gap-2">
                    <span class="text-slate-400 shrink-0">Emergency (${escapeHtml(member.emergencyContact.relation || 'Contact')}):</span>
                    <span class="font-semibold text-white text-right break-words">${escapeHtml(member.emergencyContact.name)}${member.emergencyContact.phone ? ` (${escapeHtml(member.emergencyContact.phone)})` : ''}</span>
                  </div>
                ` : ''}
                ${member.notes ? `
                  <div class="p-2.5 rounded-xl bg-slate-950/70 border border-white/5 text-[11px] text-slate-300">
                    <span class="text-slate-500 block mb-0.5">Desk / Coach Note</span>
                    <span class="break-words">${escapeHtml(member.notes)}</span>
                  </div>
                ` : ''}
              </div>
            </div>

            ${classScheduleItems.length > 0 ? `
              <!-- Group Classes & Daily Batches -->
              <div class="p-4 rounded-2xl bg-slate-900 border border-white/5 space-y-3">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[10px] uppercase font-bold tracking-wider text-slate-400 flex items-center gap-1.5">
                    <span class="material-symbols-outlined text-sm text-cyan-400">event_available</span>
                    <span>Today's Group Classes &amp; Batches</span>
                  </span>
                  <span class="text-[10px] font-semibold text-cyan-400">${classScheduleItems.length} Batch${classScheduleItems.length !== 1 ? 'es' : ''}</span>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                  ${classScheduleItems.map(cls => `
                    <div class="p-3 rounded-xl bg-slate-950/70 border border-white/5 flex flex-col justify-between gap-2">
                      <div>
                        <div class="flex items-center justify-between gap-2">
                          <span class="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 font-mono text-[10px] font-bold">${escapeHtml(cls.time)}</span>
                          <span class="text-[10px] text-slate-400 truncate">${escapeHtml(cls.slots)}</span>
                        </div>
                        <div class="font-bold text-white mt-1.5 truncate">${escapeHtml(cls.title)}</div>
                        <div class="text-[11px] text-slate-400 truncate">${escapeHtml(cls.coach)}</div>
                      </div>
                      <button type="button" class="btn-portal-book-class w-full py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-400 text-[11px] font-bold border border-white/10 transition-colors" data-class="${escapeHtml(`${cls.title} (${cls.time})`)}">
                        Request Spot →
                      </button>
                    </div>
                  `).join('')}
                </div>
              </div>
            ` : ''}
          </div>

          <!-- TAB 2: PASS TAB (FULL SCREEN TURNSTILE QR) -->
          <div id="portal-tab-pass" class="portal-tab-content w-full min-w-0 flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-4 sm:p-5 ${_portalActiveTab === 'pass' ? '' : 'hidden'} animate-fadeIn">
            <div class="max-w-md mx-auto space-y-4">
              <div class="text-center">
                <h2 class="text-base sm:text-lg font-black text-white">Turnstile Digital Gate Pass</h2>
                <p class="text-xs text-slate-400">Show this QR code to the optical scanner at the gym entrance</p>
              </div>

              <div class="bg-white rounded-3xl p-5 sm:p-6 shadow-2xl flex flex-col items-center justify-center text-slate-950">
                <div class="w-full flex items-center justify-between border-b border-slate-200 pb-3 mb-4 gap-2 min-w-0">
                  <div class="flex items-center gap-2 text-left min-w-0 flex-1">
                    ${isWL && branding.logoUrl ? `<img src="${escapeHtml(branding.logoUrl)}" class="w-8 h-8 rounded-lg object-cover shrink-0 border border-slate-200" alt="" />` : ''}
                    <div class="min-w-0">
                      <div class="text-xs font-black uppercase tracking-wide text-slate-900 leading-tight break-words">${escapeHtml(gym.gymName)}</div>
                      <div class="text-[10px] text-slate-500 truncate">${escapeHtml(isWL ? (branding.subText || 'OFFICIAL MEMBER PASS') : 'OFFICIAL ATHLETE PASS')}</div>
                    </div>
                  </div>
                  ${lightStatusBadge}
                </div>

                <div id="portal-pass-checkin-banner" class="${attStats.checkedInToday
                  ? 'w-full mb-3 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold flex items-center justify-center gap-1.5'
                  : subStatus === 'frozen'
                    ? 'w-full mb-3 px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-800 text-[11px] font-bold text-center'
                    : 'hidden'}">
                  ${attStats.checkedInToday ? `
                    <span class="material-symbols-outlined text-sm">check_circle</span>
                    <span>Checked In Today at ${escapeHtml(attStats.checkedInToday.checkInTime)}</span>
                  ` : subStatus === 'frozen' ? `
                    Frozen until ${escapeHtml(sub.frozenUntil || 'desk resume')}
                  ` : ''}
                </div>

                <!-- Rotating Anti-Screenshot QR Code -->
                <div class="w-full flex flex-col items-center mb-4">
                  <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold mb-2.5">
                    <span class="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
                    <span>Live Rotating Pass (Anti-Screenshot)</span>
                  </div>
                  <div class="p-3 bg-slate-50 rounded-2xl border border-slate-200">
                    <img
                      id="portal-pass-qr-img"
                      data-qr-slot="${dynamicQrWin.slot}"
                      src="${dynamicQrImgUrl}"
                      alt="Live Rotating Pass QR"
                      class="w-44 h-44 sm:w-48 sm:h-48 object-contain"
                    />
                  </div>
                  <div class="w-48 sm:w-52 mt-2.5 space-y-1">
                    <div class="flex items-center justify-between text-[10px] font-semibold text-slate-600">
                      <span class="flex items-center gap-1">
                        <span class="material-symbols-outlined text-xs text-slate-500">schedule</span>
                        <span id="portal-pass-qr-countdown" class="font-mono">Refreshes in ${dynamicQrWin.secondsRemaining}s</span>
                      </span>
                      <button type="button" id="btn-refresh-dynamic-qr" class="text-emerald-700 hover:underline font-bold">Refresh</button>
                    </div>
                    <div class="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                      <div id="portal-pass-qr-progress" class="h-full rounded-full transition-all duration-300" style="width:${dynamicQrWin.progressPct}%; background:${primaryColor};"></div>
                    </div>
                  </div>
                </div>

                <div class="flex items-center gap-3 mb-4 max-w-xs justify-center">
                  ${avatarUrl
                    ? `<img src="${escapeHtml(avatarUrl)}" class="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0" alt="${escapeHtml(member.fullName)}" />`
                    : `<div class="w-12 h-12 rounded-xl flex items-center justify-center text-sm font-bold shrink-0" style="background:${primaryColor}; color:${getContrastTextColor(primaryColor)};">${escapeHtml(avatarInitials)}</div>`}
                  <div class="text-left min-w-0">
                    <div class="text-lg font-bold text-slate-950 truncate">${escapeHtml(member.fullName)}</div>
                    <div class="font-mono text-xs font-bold text-emerald-700">ID: ${escapeHtml(member.memberId)}</div>
                    <div class="text-[11px] text-slate-500 truncate">
                      ${sub ? `${escapeHtml(sub.planName)} • Till ${escapeHtml(sub.endDate || 'N/A')}` : 'No Active Plan Assigned'}
                    </div>
                  </div>
                </div>

                <!-- Gate Verification & Policy Strip -->
                <div class="w-full pt-3 border-t border-slate-200 grid grid-cols-2 gap-2 text-[10px]">
                  <div class="p-2.5 rounded-xl bg-slate-100 text-left min-w-0 flex items-center justify-between gap-1.5">
                    <div class="min-w-0">
                      <span class="text-slate-500 block uppercase font-bold">Desk Backup ID</span>
                      <span class="font-mono font-extrabold text-slate-900 break-all">${escapeHtml(member.memberId)}</span>
                    </div>
                    <button type="button" id="btn-copy-gate-token" data-token="MEM-${escapeHtml(member.memberId)}" class="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:text-emerald-700 shrink-0" title="Copy Desk Backup Token">
                      <span class="material-symbols-outlined text-sm">content_copy</span>
                    </button>
                  </div>
                  <div class="p-2.5 rounded-xl bg-slate-100 text-left min-w-0">
                    <span class="text-slate-500 block uppercase font-bold">Entry Rule</span>
                    <span class="font-bold text-slate-900">${gym.settings?.allowMultipleDailyCheckIns ? 'Multi Check-In' : '1 Check-In / Day'}</span>
                  </div>
                </div>
                <div class="w-full mt-2 px-3 py-2 rounded-xl bg-slate-100 text-[10px] flex items-center justify-between gap-2 text-slate-600">
                  <span class="shrink-0">Last Check-In:</span>
                  <span id="portal-pass-last-checkin" class="font-mono font-bold text-slate-900 text-right">
                    ${memberAttendance[0] ? `${escapeHtml(memberAttendance[0].dateString)} • ${escapeHtml(memberAttendance[0].checkInTime)}` : 'No check-ins logged yet'}
                  </span>
                </div>
              </div>

              <!-- 2-Step Check-In Explainer -->
              ${buildPortalWorkoutSessionCardHtml(member, gym, attStats, selfCheckInEnabled, subStatus, primaryColor)}
              <div class="p-3.5 rounded-2xl bg-slate-900 border border-white/5 text-[11px] space-y-2">
                <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <span class="material-symbols-outlined text-sm text-cyan-400">verified_user</span>
                  <span>How Front-Desk Check-In Works</span>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-300">
                  <div class="p-2.5 rounded-xl bg-slate-950/70 border border-white/5 flex items-start gap-2">
                    <span class="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-bold text-[10px] shrink-0">1</span>
                    <span>Show this live rotating QR at reception (auto-refreshes every 60s to block screenshots; backup ID: <strong class="text-white font-mono">${escapeHtml(member.memberId)}</strong>).</span>
                  </div>
                  <div class="p-2.5 rounded-xl bg-slate-950/70 border border-white/5 flex items-start gap-2">
                    <span class="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-400 font-bold text-[10px] shrink-0">2</span>
                    <span>Desk verifies your photo &amp; entry in 1 tap — your <strong class="text-white">Checked In Today</strong> badge &amp; timer update live.</span>
                  </div>
                </div>
              </div>

              <button type="button" id="btn-pass-renew-cta" class="w-full py-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-all ${(subStatus === 'expired' || subStatus === 'expiring_soon' || subStatus === 'none') ? '' : 'bg-slate-900 hover:bg-slate-800 text-white border border-white/10'}" ${(subStatus === 'expired' || subStatus === 'expiring_soon' || subStatus === 'none') ? `style="background:${primaryColor}; color:${getContrastTextColor(primaryColor)};"` : ''}>
                <span class="material-symbols-outlined text-base">autorenew</span>
                <span>${(subStatus === 'expired' || subStatus === 'expiring_soon' || subStatus === 'none') ? 'Renew Membership & Keep Gate Active' : 'Upgrade / Extend Membership Plan →'}</span>
              </button>
            </div>
          </div>

          <!-- TAB 3: FITNESS, ATTENDANCE & BODY PROGRESS TAB -->
          <div id="portal-tab-history" class="portal-tab-content w-full min-w-0 flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-4 sm:p-5 space-y-4 ${_portalActiveTab === 'history' ? '' : 'hidden'} animate-fadeIn">
            <div class="flex items-center justify-between gap-2 p-1 rounded-xl bg-slate-900 border border-white/10 text-xs">
              <button type="button" class="btn-fitness-subtab flex-1 py-2 rounded-lg font-bold transition-all ${_portalFitnessSubTab === 'attendance' ? 'bg-emerald-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'}" data-sub="attendance">
                Check-Ins &amp; Plans
              </button>
              <button type="button" class="btn-fitness-subtab flex-1 py-2 rounded-lg font-bold transition-all ${_portalFitnessSubTab === 'fitness' ? 'bg-emerald-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'}" data-sub="fitness">
                Routine, PRs &amp; BMI
              </button>
            </div>

            <!-- SUBTAB 3A: ATTENDANCE & SUBSCRIPTION HISTORY -->
            <div id="fitness-panel-attendance" class="${_portalFitnessSubTab === 'attendance' ? '' : 'hidden'} space-y-4">
              <div class="flex items-center justify-between gap-2">
                <div class="min-w-0">
                  <h2 class="text-base font-bold text-white">Attendance &amp; Workout History</h2>
                  <p class="text-xs text-slate-400">Logged check-ins at gym entry gate</p>
                </div>
                <span class="px-3 py-1 rounded-full text-xs font-bold bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 whitespace-nowrap shrink-0">
                  ${memberAttendance.length} Total Visits
                </span>
              </div>

              ${buildWeeklyStripHtml(attStats, primaryColor, 'Weekly Workout Consistency')}

              <div class="grid grid-cols-3 gap-2">
                <div class="p-3 rounded-2xl bg-slate-900 border border-white/5 text-center">
                  <div class="text-base font-black text-cyan-400">${thisMonthVisits}</div>
                  <div class="text-[10px] text-slate-400">This Month</div>
                </div>
                <div class="p-3 rounded-2xl bg-slate-900 border border-white/5 text-center">
                  <div class="text-base font-black text-white">${memberAttendance.length}</div>
                  <div class="text-[10px] text-slate-400">All-Time Visits</div>
                </div>
                <div class="p-3 rounded-2xl bg-slate-900 border border-white/5 text-center min-w-0">
                  <div class="text-xs font-bold text-emerald-400 truncate mt-1">${attStats.streakDays > 0 ? `${attStats.streakDays}d Streak` : (memberAttendance[0] ? escapeHtml(memberAttendance[0].dateString) : '—')}</div>
                  <div class="text-[10px] text-slate-400 mt-0.5">${attStats.streakDays > 0 ? 'Current Streak' : 'Last Visit'}</div>
                </div>
              </div>

              <div class="space-y-2">
                ${memberAttendance.length === 0 ? `
                  <div class="p-8 text-center bg-slate-900 rounded-2xl border border-white/5 text-slate-500 text-xs">
                    <span class="material-symbols-outlined text-3xl block mb-2 text-slate-600">fitness_center</span>
                    No workouts logged yet. Check in at the front desk terminal!
                  </div>
                ` : memberAttendance.map(att => {
                  const isActiveAtt = att.status === 'active';
                  const durLabel = att.durationMinutes > 0 ? formatDurationCompact(att.durationMinutes) : '';
                  return `
                  <div class="p-3.5 rounded-2xl bg-slate-900 border ${isActiveAtt ? 'border-emerald-500/30' : 'border-white/5'} flex items-center justify-between gap-2 min-w-0">
                    <div class="flex items-center gap-3 min-w-0 flex-1">
                      <div class="w-9 h-9 rounded-xl ${isActiveAtt ? 'bg-cyan-500/15 text-cyan-400' : 'bg-emerald-500/10 text-emerald-400'} flex items-center justify-center shrink-0">
                        <span class="material-symbols-outlined text-lg">${isActiveAtt ? 'timer' : 'check_circle'}</span>
                      </div>
                      <div class="min-w-0 flex-1">
                        <div class="text-xs font-bold text-white">${escapeHtml(att.dateString)}${durLabel ? ` <span class="text-cyan-400 font-mono">• ${escapeHtml(durLabel)}</span>` : ''}</div>
                        <div class="text-[10px] text-slate-400 truncate">${escapeHtml(att.method || 'Gate Terminal')} • ${isActiveAtt ? 'Currently On Floor' : (att.checkOutTime ? `Out @ ${escapeHtml(att.checkOutTime)}` : escapeHtml(att.recordedBy || 'Front Desk'))}</div>
                      </div>
                    </div>
                    <span class="font-mono text-xs font-bold ${isActiveAtt ? 'text-cyan-300 bg-cyan-500/15 border-cyan-500/30' : 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20'} px-2.5 py-1 rounded-lg border whitespace-nowrap shrink-0">
                      ${escapeHtml(att.checkInTime)}
                    </span>
                  </div>
                `; }).join('')}
              </div>

              ${upcomingSubs.length > 0 ? `
                <div class="pt-2 space-y-2">
                  <div class="text-[10px] uppercase font-bold tracking-wider text-cyan-400 px-1">Scheduled Upcoming Plans</div>
                  ${upcomingSubs.map(u => `
                    <div class="p-3 rounded-2xl bg-slate-900 border border-cyan-500/25 flex items-center justify-between gap-2 text-xs min-w-0">
                      <div class="min-w-0 flex-1">
                        <div class="font-bold text-white truncate">${escapeHtml(u.planName || 'Queued Plan')}</div>
                        <div class="text-[10px] text-slate-400">${escapeHtml(u.startDate)} → ${escapeHtml(u.endDate)} · ${formatRupees(u.fee)}</div>
                      </div>
                      <button type="button" class="btn-open-portal-cancel px-2.5 py-1 rounded-lg text-[10px] font-bold bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 border border-rose-500/30 whitespace-nowrap shrink-0"
                        data-sub-id="${escapeHtml(u.subscriptionId)}"
                        data-plan-name="${escapeHtml(u.planName)}"
                        data-dates="${escapeHtml(u.startDate)} → ${escapeHtml(u.endDate)}"
                        data-upcoming="1">
                        Cancel / Refund
                      </button>
                    </div>
                  `).join('')}
                </div>
              ` : ''}

              ${hasUnexpiredActive ? `
                <div class="p-3 rounded-2xl bg-slate-900/70 border border-white/5 flex items-center justify-between gap-2 text-[11px]">
                  <span class="text-slate-400">Purchased current plan by mistake or need refund?</span>
                  <button type="button" class="btn-open-portal-cancel px-2.5 py-1 rounded-lg text-[10px] font-bold bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/25 whitespace-nowrap shrink-0"
                    data-sub-id="${escapeHtml(sub.subscriptionId)}"
                    data-plan-name="${escapeHtml(sub.planName)}"
                    data-dates="${escapeHtml(sub.startDate || '')} → ${escapeHtml(sub.endDate || '')}"
                    data-upcoming="0">
                    Request Stop / Refund
                  </button>
                </div>
              ` : ''}

              ${subHistory.length > 0 ? `
                <div class="pt-2 space-y-2">
                  <div class="text-[10px] uppercase font-bold tracking-wider text-slate-500 px-1">Past &amp; Cancelled Membership History</div>
                  ${subHistory.map(h => {
                    const isCancel = h.status === 'cancelled';
                    return `
                    <div class="p-3 rounded-2xl bg-slate-900/70 border ${isCancel ? 'border-rose-500/20' : 'border-white/5'} flex items-center justify-between gap-2 text-xs min-w-0">
                      <div class="min-w-0 flex-1">
                        <div class="font-bold text-slate-200 truncate">${escapeHtml(h.planName || 'Plan')}</div>
                        <div class="text-[10px] text-slate-500">${escapeHtml(h.startDate || '—')} → ${escapeHtml(h.endDate || '—')}${h.cancelReason ? ` · ${escapeHtml(h.cancelReason)}` : ''}</div>
                      </div>
                      <span class="px-2 py-0.5 rounded-md text-[10px] font-bold ${isCancel ? 'bg-rose-500/15 text-rose-400' : 'bg-slate-800 text-slate-400'} uppercase whitespace-nowrap shrink-0">${escapeHtml(h.status || 'completed')}</span>
                    </div>
                  `; }).join('')}
                </div>
              ` : ''}
            </div>

            <!-- SUBTAB 3B: ASSIGNED ROUTINE & BODY METRICS / BMI -->
            <div id="fitness-panel-fitness" class="${_portalFitnessSubTab === 'fitness' ? '' : 'hidden'} space-y-4">
              <!-- Trainer & Program Card -->
              <div class="p-4 rounded-2xl bg-slate-900 border border-white/5 space-y-3 text-xs">
                <div class="flex items-center justify-between gap-2 flex-wrap">
                  <span class="font-bold text-white flex items-center gap-1.5">
                    <span class="material-symbols-outlined text-base text-cyan-400">exercise</span>
                    Coach Routine &amp; Nutrition
                  </span>
                  <div class="flex items-center gap-1.5 flex-wrap">
                    ${member.lockerNumber ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-800 text-slate-200 border border-white/10 whitespace-nowrap">Locker #${escapeHtml(member.lockerNumber)}</span>` : ''}
                    ${ptTotalVal > 0 ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 whitespace-nowrap">PT ${ptRemVal}/${ptTotalVal}</span>` : ''}
                    ${member.goal ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 whitespace-nowrap">Goal: ${escapeHtml(member.goal)}</span>` : ''}
                    ${member.trainerName ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/15 text-cyan-400 whitespace-nowrap">Coach: ${escapeHtml(member.trainerName)}</span>` : ''}
                  </div>
                </div>
                ${(member.workoutPlan || member.dietPlan) ? `
                  ${member.workoutPlan ? `
                    <div class="p-3 rounded-xl bg-slate-950/70 border border-white/5">
                      <div class="text-[10px] uppercase font-bold text-emerald-400 mb-1">Weekly Workout Split</div>
                      <div class="text-[11px] text-slate-200 whitespace-pre-line break-words leading-relaxed">${escapeHtml(member.workoutPlan)}</div>
                    </div>
                  ` : ''}
                  ${member.dietPlan ? `
                    <div class="p-3 rounded-xl bg-slate-950/70 border border-white/5">
                      <div class="text-[10px] uppercase font-bold text-amber-400 mb-1">Nutrition &amp; Diet Guidance</div>
                      <div class="text-[11px] text-slate-200 whitespace-pre-line break-words leading-relaxed">${escapeHtml(member.dietPlan)}</div>
                    </div>
                  ` : ''}
                ` : `
                  <div class="p-3 rounded-xl bg-slate-950/70 border border-white/5 text-[11px] text-slate-400 flex items-center justify-between gap-2 flex-wrap">
                    <span>Your coach hasn't attached a custom workout or diet plan yet.</span>
                    <button type="button" id="btn-request-coach-routine" class="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-400 border border-cyan-500/30 font-bold text-[10px] whitespace-nowrap">
                      Request Plan →
                    </button>
                  </div>
                `}
              </div>

              <!-- Body Metrics & BMI Summary -->
              <div class="p-4 rounded-2xl bg-slate-900 border border-white/5 space-y-3 text-xs">
                <div class="flex items-center justify-between gap-2 flex-wrap">
                  <span class="font-bold text-white flex items-center gap-1.5">
                    <span class="material-symbols-outlined text-base text-emerald-400">monitor_weight</span>
                    Body Metrics &amp; BMI Tracker
                  </span>
                  <div class="flex items-center gap-1.5 flex-wrap">
                    ${weightDeltaKg !== null ? `
                      <span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${weightDeltaKg <= 0 ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-300'} whitespace-nowrap">
                        ${weightDeltaKg > 0 ? `+${weightDeltaKg}` : weightDeltaKg} kg change
                      </span>
                    ` : ''}
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${bmiMeta.cls} whitespace-nowrap">${latestAsm ? `BMI ${latestAsm.bmi} • ${bmiMeta.label}` : 'No Logs'}</span>
                  </div>
                </div>

                ${latestAsm ? `
                  <div class="grid grid-cols-3 gap-2 text-center">
                    <div class="p-2.5 rounded-xl bg-slate-950/70 border border-white/5">
                      <div class="text-sm font-black text-white font-mono">${latestAsm.weightKg} kg</div>
                      <div class="text-[10px] text-slate-400">Weight</div>
                    </div>
                    <div class="p-2.5 rounded-xl bg-slate-950/70 border border-white/5">
                      <div class="text-sm font-black text-cyan-400 font-mono">${latestAsm.heightCm} cm</div>
                      <div class="text-[10px] text-slate-400">Height</div>
                    </div>
                    <div class="p-2.5 rounded-xl bg-slate-950/70 border border-white/5">
                      <div class="text-sm font-black text-emerald-400 font-mono">${latestAsm.bodyFatPct != null ? `${latestAsm.bodyFatPct}%` : '—'}</div>
                      <div class="text-[10px] text-slate-400">Body Fat</div>
                    </div>
                  </div>
                ` : ''}

                ${assessments.length >= 2 ? (() => {
                  const pts = [...assessments.slice(0, 6)].reverse();
                  const minW = Math.min(...pts.map(p => Number(p.weightKg)));
                  const maxW = Math.max(...pts.map(p => Number(p.weightKg)));
                  const span = Math.max(1, maxW - minW);
                  return `
                    <div class="p-3 rounded-xl bg-slate-950/60 border border-white/5 space-y-1.5">
                      <div class="text-[10px] uppercase font-bold text-slate-400">Weight Progress (Last ${pts.length} Check-Ins)</div>
                      <div class="flex items-end justify-between gap-2 h-24 pt-2">
                        ${pts.map((pt, idx) => {
                          const hPct = Math.round(30 + ((Number(pt.weightKg) - minW) / span) * 60);
                          const isLast = idx === pts.length - 1;
                          return `
                            <div class="flex-1 flex flex-col items-center justify-end h-full gap-1 min-w-0">
                              <span class="text-[9px] font-mono font-bold ${isLast ? 'text-emerald-400' : 'text-slate-400'}">${pt.weightKg}</span>
                              <div class="w-full max-w-[28px] rounded-t-lg transition-all" style="height:${hPct}%; background:${isLast ? primaryColor : '#334155'};"></div>
                              <span class="text-[8px] font-mono text-slate-500 truncate">${escapeHtml(String(pt.recordedDate || '').slice(5))}</span>
                            </div>
                          `;
                        }).join('')}
                      </div>
                    </div>
                  `;
                })() : ''}

                <!-- Log New Weight / Check-in Form -->
                <form id="form-member-log-bmi" class="p-3 rounded-xl bg-slate-950/70 border border-white/10 space-y-2.5">
                  <div class="text-[10px] uppercase font-bold text-slate-400">+ Log Today's Weight &amp; BMI</div>
                  <div class="grid grid-cols-3 gap-2">
                    <input type="number" step="0.1" min="15" max="350" id="portal-bmi-weight" required placeholder="Wt (kg)" value="${latestAsm?.weightKg || ''}" class="px-2.5 py-2 bg-slate-900 border border-white/10 rounded-lg text-white text-xs font-mono" />
                    <input type="number" step="0.5" min="80" max="260" id="portal-bmi-height" required placeholder="Ht (cm)" value="${latestAsm?.heightCm || ''}" class="px-2.5 py-2 bg-slate-900 border border-white/10 rounded-lg text-white text-xs font-mono" />
                    <input type="number" step="0.1" min="2" max="70" id="portal-bmi-fat" placeholder="Fat %" class="px-2.5 py-2 bg-slate-900 border border-white/10 rounded-lg text-white text-xs font-mono" />
                  </div>
                  <input type="text" id="portal-bmi-notes" maxlength="120" placeholder="Optional workout note (e.g. Fasted morning weigh-in)" class="w-full px-2.5 py-2 bg-slate-900 border border-white/10 rounded-lg text-white text-xs" />
                  <button type="submit" class="w-full py-2 rounded-lg text-xs font-extrabold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-colors">
                    Save Check-In Measurement
                  </button>
                </form>

                ${assessments.length > 0 ? `
                  <div class="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    ${assessments.slice(0, 6).map(a => `
                      <div class="p-2.5 rounded-xl bg-slate-950/60 border border-white/5 flex items-center justify-between gap-2 text-[11px]">
                        <div class="min-w-0">
                          <span class="font-mono font-bold text-white">${a.recordedDate}</span>
                          ${a.notes ? `<span class="text-slate-400 block truncate">${escapeHtml(a.notes)}</span>` : ''}
                        </div>
                        <div class="text-right font-mono shrink-0">
                          <span class="text-emerald-400 font-bold">${a.weightKg} kg</span>
                          <span class="text-slate-400 block text-[10px]">BMI ${a.bmi}</span>
                        </div>
                      </div>
                    `).join('')}
                  </div>
                ` : ''}
              </div>

              <!-- Exercise PRs & Workout Set Logger -->
              <div class="p-4 rounded-2xl bg-slate-900 border border-white/5 space-y-3 text-xs">
                <div class="flex items-center justify-between gap-2 flex-wrap">
                  <span class="font-bold text-white flex items-center gap-1.5">
                    <span class="material-symbols-outlined text-base text-amber-400">emoji_events</span>
                    Exercise PRs &amp; Workout Log
                  </span>
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 whitespace-nowrap">
                    ${personalRecords.length} Tracked PR${personalRecords.length !== 1 ? 's' : ''}
                  </span>
                </div>

                ${personalRecords.length > 0 ? `
                  <div class="flex items-center gap-2 flex-wrap">
                    ${personalRecords.slice(0, 6).map(pr => `
                      <div class="px-2.5 py-1.5 rounded-xl bg-slate-950/80 border border-amber-500/20 flex items-center gap-1.5 text-[11px]">
                        <span class="material-symbols-outlined text-xs text-amber-400">emoji_events</span>
                        <span class="text-white font-semibold">${escapeHtml(pr.exercise)}</span>
                        <span class="font-mono font-extrabold text-emerald-400">${pr.weightKg}kg × ${pr.reps}</span>
                      </div>
                    `).join('')}
                  </div>
                ` : ''}

                <form id="form-member-log-workout" class="p-3 rounded-xl bg-slate-950/70 border border-white/10 space-y-2.5">
                  <div class="text-[10px] uppercase font-bold text-slate-400">+ Log Exercise Set / Personal Record</div>
                  <datalist id="popular-exercises-list">
                    ${POPULAR_EXERCISES.map(ex => `<option value="${escapeHtml(ex)}"></option>`).join('')}
                  </datalist>
                  <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <input type="text" id="wlog-exercise" list="popular-exercises-list" required maxlength="80" placeholder="Exercise (e.g. Bench Press)" class="col-span-2 sm:col-span-2 px-2.5 py-2 bg-slate-900 border border-white/10 rounded-lg text-white text-xs focus:outline-none focus:border-emerald-500" />
                    <input type="number" step="0.5" min="0" max="1000" id="wlog-weight" required placeholder="Weight kg" class="px-2.5 py-2 bg-slate-900 border border-white/10 rounded-lg text-white font-mono text-xs focus:outline-none focus:border-emerald-500" />
                    <div class="grid grid-cols-2 gap-1.5">
                      <input type="number" min="1" max="50" id="wlog-sets" required value="3" placeholder="Sets" title="Sets" class="px-2 py-2 bg-slate-900 border border-white/10 rounded-lg text-white font-mono text-xs focus:outline-none focus:border-emerald-500" />
                      <input type="number" min="1" max="500" id="wlog-reps" required value="10" placeholder="Reps" title="Reps" class="px-2 py-2 bg-slate-900 border border-white/10 rounded-lg text-white font-mono text-xs focus:outline-none focus:border-emerald-500" />
                    </div>
                  </div>
                  <div class="flex flex-col sm:flex-row gap-2">
                    <input type="text" id="wlog-notes" maxlength="250" placeholder="Optional note (e.g. Clean form, RPE 8)" class="flex-1 px-2.5 py-2 bg-slate-900 border border-white/10 rounded-lg text-white text-xs" />
                    <button type="submit" class="px-3.5 py-2 rounded-lg font-extrabold bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs whitespace-nowrap transition-colors">
                      + Save Set
                    </button>
                  </div>
                </form>

                ${workoutLogs.length > 0 ? `
                  <div class="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                    ${workoutLogs.slice(0, 10).map(l => {
                      const isPrMatch = Number(l.weightKg || 0) > 0 && prMaxByExercise.get(String(l.exercise || '').trim().toLowerCase()) === Number(l.weightKg);
                      return `
                        <div class="p-2.5 rounded-xl bg-slate-950/60 border border-white/5 flex items-center justify-between gap-2 text-[11px]">
                          <div class="min-w-0 flex-1">
                            <div class="flex items-center gap-1.5 flex-wrap">
                              <span class="font-bold text-white truncate">${escapeHtml(l.exercise)}</span>
                              ${isPrMatch ? `<span class="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 font-bold text-[9px]">PR TOP</span>` : ''}
                              <span class="text-[10px] font-mono text-slate-500">${escapeHtml(l.dateString)}</span>
                            </div>
                            ${l.notes ? `<div class="text-slate-400 truncate mt-0.5">${escapeHtml(l.notes)}</div>` : ''}
                          </div>
                          <div class="flex items-center gap-2 shrink-0">
                            <span class="font-mono font-bold text-emerald-400">${l.weightKg}kg × ${l.sets}×${l.reps}</span>
                            <button type="button" class="btn-delete-workout-log p-1 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 transition-colors" data-id="${escapeHtml(l.logId)}" title="Remove Set Log">
                              <span class="material-symbols-outlined text-xs">delete</span>
                            </button>
                          </div>
                        </div>
                      `;
                    }).join('')}
                  </div>
                ` : `
                  <div class="text-center py-3 text-[11px] text-slate-500">
                    Log your lifts above to track progressive overload and personal records.
                  </div>
                `}
              </div>
            </div>
          </div>

          <!-- TAB 4: INVOICES TAB (Zero horizontal overflow at 360px!) -->
          <div id="portal-tab-invoices" class="portal-tab-content w-full min-w-0 flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-4 sm:p-5 space-y-4 ${_portalActiveTab === 'invoices' ? '' : 'hidden'} animate-fadeIn">
            <div class="flex items-start justify-between gap-2 min-w-0">
              <div class="min-w-0 flex-1">
                <h2 class="text-base font-bold text-white leading-snug">Payment Receipts &amp; Invoices</h2>
                <p class="text-xs text-slate-400 break-words">Official payment receipts from ${escapeHtml(gym.gymName)}</p>
              </div>
              <span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 whitespace-nowrap shrink-0">
                ${validPayments.length} Receipt${validPayments.length !== 1 ? 's' : ''}
              </span>
            </div>

            <!-- Financial Summary Strip -->
            <div class="grid grid-cols-2 ${(totalSavedPaise > 0 || totalRefundedPaise > 0) ? 'sm:grid-cols-3' : ''} gap-2.5 min-w-0">
              <div class="p-3.5 rounded-2xl bg-slate-900 border border-white/5 min-w-0">
                <div class="text-[10px] uppercase font-bold text-slate-400">Net Paid</div>
                <div class="text-base font-black text-emerald-400 font-mono mt-0.5 truncate">${formatRupees(totalPaidPaise)}</div>
              </div>
              <div class="p-3.5 rounded-2xl bg-slate-900 border ${member.totalOutstandingBalance > 0 ? 'border-amber-500/30' : 'border-white/5'} min-w-0">
                <div class="text-[10px] uppercase font-bold text-slate-400">Pending Dues</div>
                <div class="flex items-center justify-between gap-1 mt-0.5">
                  <span class="text-base font-black font-mono ${member.totalOutstandingBalance > 0 ? 'text-amber-400' : 'text-slate-300'}">${formatRupees(member.totalOutstandingBalance || 0)}</span>
                  ${member.totalOutstandingBalance > 0 ? `<button type="button" id="btn-invoice-pay-dues" class="text-[10px] font-bold text-amber-300 underline whitespace-nowrap shrink-0">Pay UPI</button>` : ''}
                </div>
              </div>
              ${totalRefundedPaise > 0 ? `
                <div class="col-span-2 sm:col-span-1 p-3.5 rounded-2xl bg-slate-900 border border-cyan-500/20 min-w-0">
                  <div class="text-[10px] uppercase font-bold text-slate-400">Total Refunded</div>
                  <div class="text-base font-black text-cyan-400 font-mono mt-0.5 truncate">${formatRupees(totalRefundedPaise)}</div>
                </div>
              ` : totalSavedPaise > 0 ? `
                <div class="col-span-2 sm:col-span-1 p-3.5 rounded-2xl bg-slate-900 border border-emerald-500/20 min-w-0">
                  <div class="text-[10px] uppercase font-bold text-slate-400">Promo / Offer Savings</div>
                  <div class="text-base font-black text-amber-400 font-mono mt-0.5 truncate">${formatRupees(totalSavedPaise)}</div>
                </div>
              ` : ''}
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5 min-w-0">
              ${allMemberPayments.length === 0 ? `
                <div class="md:col-span-2 p-8 text-center bg-slate-900 rounded-2xl border border-white/5 text-slate-500 text-xs">
                  <span class="material-symbols-outlined text-3xl block mb-2 text-slate-600">receipt_long</span>
                  No payment receipts on record yet.
                </div>
              ` : allMemberPayments.map(p => {
                const isVoid = p.status === 'void';
                const isRefunded = p.status === 'refunded';
                const isPartialRefund = p.status === 'partially_refunded';
                const refundedPaise = Math.max(0, Number(p.refundedAmount || 0));
                const noteLine = [p.planName, p.notes, p.reference ? `Ref: ${p.reference}` : '', p.refundReason ? `Refund: ${p.refundReason}` : ''].filter(Boolean).join(' • ');
                const hasDisc = Number(p.discountAmount || 0) > 0 || Boolean(p.promoCode);
                return `
                  <div class="p-3.5 sm:p-4 rounded-2xl bg-slate-900 border ${isVoid || isRefunded ? 'border-rose-500/20 opacity-75' : isPartialRefund ? 'border-amber-500/25' : 'border-white/5 hover:border-emerald-500/20'} flex items-center justify-between gap-2.5 min-w-0 transition-colors">
                    <div class="flex-1 min-w-0">
                      <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="font-mono text-xs font-bold ${isVoid ? 'text-rose-400 line-through' : isRefunded ? 'text-cyan-400 line-through' : 'text-emerald-400'} break-all">${escapeHtml(p.receiptNo)}</span>
                        <span class="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-semibold whitespace-nowrap">${escapeHtml(p.method)}</span>
                        ${isVoid ? `<span class="text-[9px] px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-400 font-bold">VOIDED</span>` : ''}
                        ${isRefunded ? `<span class="text-[9px] px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 font-bold">REFUNDED</span>` : ''}
                        ${isPartialRefund ? `<span class="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold">REFUNDED ₹${Math.round(refundedPaise / 100).toLocaleString('en-IN')}</span>` : ''}
                        ${hasDisc ? `<span class="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30 font-mono font-bold whitespace-nowrap">${p.promoCode ? `${escapeHtml(p.promoCode)} ` : ''}${p.discountAmount > 0 ? `Saved ₹${Math.round(p.discountAmount / 100).toLocaleString('en-IN')}` : ''}</span>` : ''}
                      </div>
                      <div class="text-xs font-semibold text-white mt-1">₹${(Number(p.amount || 0) / 100).toLocaleString('en-IN')} ${isVoid ? 'Voided' : isRefunded ? 'Refunded' : 'Paid'}</div>
                      ${noteLine ? `<div class="text-[10px] text-slate-300 break-words leading-snug mt-0.5">${escapeHtml(noteLine)}</div>` : ''}
                      <div class="text-[10px] text-slate-500 mt-0.5">${escapeHtml(p.paidAt)}</div>
                    </div>
                    <button type="button" class="btn-view-receipt-modal px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-white/10 transition-colors flex items-center gap-1 whitespace-nowrap shrink-0"
                      data-receipt="${escapeHtml(p.receiptNo)}"
                      data-amount="${Number(p.amount || 0)}"
                      data-date="${escapeHtml(p.paidAt || '')}"
                      data-mode="${escapeHtml(p.method || '')}"
                      data-note="${escapeHtml(noteLine)}"
                      data-discount="${Number(p.discountAmount || 0)}"
                      data-promo="${escapeHtml(p.promoCode || '')}"
                      data-refunded="${refundedPaise}"
                      data-refund-info="${escapeHtml([p.refundMethod, p.refundReference, p.refundAt].filter(Boolean).join(' • '))}"
                      data-void="${isVoid ? '1' : '0'}">
                      <span class="material-symbols-outlined text-sm">visibility</span>
                      <span>View</span>
                    </button>
                  </div>
                `;
              }).join('')}
            </div>
          </div>

          <!-- TAB 5: DIRECT MESSAGES WITH GYM DESK / OWNER -->
          <div id="portal-tab-messages" class="portal-tab-content w-full min-w-0 flex-1 min-h-0 p-4 sm:p-5 gap-3 overflow-hidden ${_portalActiveTab === 'messages' ? 'flex flex-col' : 'hidden'} animate-fadeIn">
            <div class="shrink-0 flex items-center justify-between gap-2 flex-wrap">
              <div class="min-w-0">
                <h2 class="text-base font-bold text-white">Direct Chat with Gym Desk</h2>
                <p class="text-[11px] text-slate-400">Personal support, renewals &amp; coaching questions</p>
              </div>
              ${gym.phone ? `
                <div class="flex items-center gap-1.5 shrink-0">
                  <a href="tel:${escapeHtml(gym.phone)}" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-white border border-white/10 flex items-center gap-1 whitespace-nowrap">
                    <span class="material-symbols-outlined text-sm text-cyan-400">call</span> Call
                  </a>
                  <a href="${buildWhatsAppLink(gym.phone, `Hi ${gym.gymName}, I am ${member.fullName} (${member.memberId}):`)}" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center gap-1 whitespace-nowrap">
                    <span class="material-symbols-outlined text-sm">chat</span> WhatsApp
                  </a>
                </div>
              ` : ''}
            </div>

            <div class="shrink-0 flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <button type="button" class="btn-chat-quick-prompt px-2.5 py-1 rounded-full text-[10px] font-semibold bg-slate-900 hover:bg-slate-800 text-slate-300 border border-white/10 whitespace-nowrap" data-msg="Hi, I would like to renew my membership plan. Please help confirm the payment.">
                Plan Renewal
              </button>
              <button type="button" class="btn-chat-quick-prompt px-2.5 py-1 rounded-full text-[10px] font-semibold bg-slate-900 hover:bg-slate-800 text-slate-300 border border-white/10 whitespace-nowrap" data-msg="Hi, please share an updated workout and diet plan for my goal.">
                Workout &amp; Diet
              </button>
              <button type="button" class="btn-chat-quick-prompt px-2.5 py-1 rounded-full text-[10px] font-semibold bg-slate-900 hover:bg-slate-800 text-slate-300 border border-white/10 whitespace-nowrap" data-msg="Hi, I need to pause / freeze my membership temporarily.">
                Freeze Request
              </button>
            </div>

            <div id="portal-chat-scroll" data-sig="${escapeHtml(getPortalChatSig(chatMessages))}" class="flex-1 min-h-0 overflow-y-auto space-y-2.5 p-3 rounded-2xl bg-slate-900/70 border border-white/5">
              ${buildPortalChatMessagesHtml(chatMessages, gym.gymName)}
            </div>

            <form id="form-portal-send-msg" class="shrink-0 flex items-center gap-2 pt-1 min-w-0">
              <input type="hidden" id="portal-chat-member-id" value="${escapeHtml(member.memberId)}" />
              <input type="text" id="portal-chat-input" required maxlength="1500" placeholder="Write to ${escapeHtml(gym.gymName)}..." class="flex-1 min-w-0 px-3.5 py-2.5 bg-slate-900 border border-white/10 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500" />
              <button type="submit" id="btn-portal-send-msg" class="px-4 py-2.5 rounded-xl text-xs font-extrabold text-slate-950 flex items-center gap-1 transition-all shrink-0" style="background:${primaryColor};">
                <span class="material-symbols-outlined text-base">send</span>
              </button>
            </form>
          </div>

        </div>

        <!-- Sticky Bottom Tab Navigation Bar -->
        <div class="shrink-0 w-full min-w-0 px-2 py-2 border-t border-white/5 bg-slate-900/95 backdrop-blur-md">
          <div class="max-w-xl mx-auto w-full grid grid-cols-5 text-xs">
            <button type="button" class="btn-portal-tab flex flex-col items-center gap-1 py-1.5 px-1 rounded-xl ${_portalActiveTab === 'home' ? 'text-emerald-400 font-bold' : 'text-slate-400 font-medium hover:text-white'} transition-all relative" data-tab="home">
              <span class="material-symbols-outlined text-xl">home</span>
              <span class="text-[10px]">Home</span>
            </button>
            <button type="button" class="btn-portal-tab flex flex-col items-center gap-1 py-1.5 px-1 rounded-xl ${_portalActiveTab === 'pass' ? 'text-emerald-400 font-bold' : 'text-slate-400 font-medium hover:text-white'} transition-all relative" data-tab="pass">
              <span class="material-symbols-outlined text-xl">qr_code_2</span>
              <span class="text-[10px]">Pass</span>
            </button>
            <button type="button" class="btn-portal-tab flex flex-col items-center gap-1 py-1.5 px-1 rounded-xl ${_portalActiveTab === 'history' ? 'text-emerald-400 font-bold' : 'text-slate-400 font-medium hover:text-white'} transition-all relative" data-tab="history">
              <span class="material-symbols-outlined text-xl">fitness_center</span>
              <span class="text-[10px]">Fitness</span>
            </button>
            <button type="button" class="btn-portal-tab flex flex-col items-center gap-1 py-1.5 px-1 rounded-xl ${_portalActiveTab === 'invoices' ? 'text-emerald-400 font-bold' : 'text-slate-400 font-medium hover:text-white'} transition-all relative" data-tab="invoices">
              <span class="material-symbols-outlined text-xl">receipt_long</span>
              <span class="text-[10px]">Invoices</span>
            </button>
            <button type="button" class="btn-portal-tab flex flex-col items-center gap-1 py-1.5 px-1 rounded-xl ${_portalActiveTab === 'messages' ? 'text-emerald-400 font-bold' : 'text-slate-400 font-medium hover:text-white'} transition-all relative" data-tab="messages">
              <span id="portal-nav-unread-badge" class="${unreadReplies > 0 ? '' : 'hidden '}absolute top-1 right-3 px-1 min-w-[14px] rounded-full text-[9px] font-black bg-rose-500 text-white">${unreadReplies}</span>
              <span class="material-symbols-outlined text-xl">forum</span>
              <span class="text-[10px]">Messages</span>
            </button>
          </div>
        </div>

      </div>
    </div>

    <!-- Upgrade / Renew Plan & Interactive UPI Payment Wizard Modal -->
    <div id="modal-portal-renew" class="hidden fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
      <div class="bg-slate-900 border border-white/10 rounded-3xl w-full max-w-lg p-4 sm:p-6 shadow-2xl max-h-[92dvh] overflow-y-auto space-y-4">
        <div class="flex items-center justify-between pb-3 border-b border-white/5">
          <div class="min-w-0">
            <h3 class="text-base font-bold text-white">Upgrade or Renew Membership</h3>
            <p class="text-xs text-slate-400 truncate">Choose a plan, apply promo code, pay via UPI or at gym desk</p>
          </div>
          <button type="button" class="btn-close-portal-modal p-2 rounded-xl text-slate-400 hover:text-white shrink-0">
            <span class="material-symbols-outlined text-lg">close</span>
          </button>
        </div>

        ${(hasUnexpiredActive || pendingPlanReq) ? `
          <div class="p-3.5 rounded-2xl ${pendingPlanReq ? 'bg-amber-500/10 border-amber-500/30 text-amber-200' : 'bg-cyan-500/10 border-cyan-500/30 text-cyan-200'} border text-[11px] space-y-1.5">
            ${hasUnexpiredActive ? `
              <div class="font-bold flex items-center gap-1.5">
                <span class="material-symbols-outlined text-sm">shield</span>
                <span>Active Plan Guard: ${escapeHtml(sub.planName)} valid till ${escapeHtml(sub.endDate)} (${sub.daysRemaining}d left)</span>
              </div>
              <div class="text-[10px] opacity-90">
                Any new renewal will automatically queue to start on <strong class="text-white">${escapeHtml(nextQueueStart)}</strong> so none of your current days are wasted.
              </div>
            ` : ''}
            ${upcomingSubs.length > 0 ? `
              <div class="text-[10px] font-semibold text-amber-300">
                Already Scheduled Next: ${upcomingSubs.map(u => `${escapeHtml(u.planName)} (${escapeHtml(u.startDate)})`).join(', ')}
              </div>
            ` : ''}
            ${pendingPlanReq ? `
              <div class="text-[10px] font-bold text-amber-300">
                Request already sent for ${escapeHtml(pendingPlanReq.planName)} (${escapeHtml(pendingPlanReq.createdAt)}) — awaiting gym desk confirmation.
              </div>
            ` : ''}
          </div>
        ` : ''}

        <!-- Step 1: Plan Selector -->
        <div>
          <div class="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-2">1. Select Membership Plan</div>
          ${plans.length === 0 ? `
            <div class="p-4 rounded-2xl bg-slate-950 border border-white/5 text-center text-xs text-slate-500">
              No active plans listed yet. Message front desk directly for tariff details.
            </div>
          ` : `
            <div class="space-y-2 max-h-48 overflow-y-auto pr-1">
              ${plans.map((p, idx) => {
                const hasMrp = p.compareAtPrice && p.compareAtPrice > p.price;
                const isCurrentPlan = sub?.planId && sub.planId === p.planId;
                const isSelectedDefault = sub?.planId ? isCurrentPlan : idx === 0;
                const currentFee = Number(sub?.fee || 0);
                const relation = isCurrentPlan
                  ? 'RENEW'
                  : (sub && p.price > currentFee)
                    ? 'UPGRADE'
                    : (sub ? 'SWITCH' : 'NEW PLAN');
                const relationCls = relation === 'UPGRADE'
                  ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                  : relation === 'RENEW'
                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                    : 'bg-slate-800 text-slate-300 border-white/10';
                return `
                  <button type="button"
                    class="portal-plan-option w-full p-3 rounded-2xl border text-left flex items-center justify-between gap-2 transition-all ${isSelectedDefault ? 'bg-emerald-500/10 border-emerald-500/50' : 'bg-slate-950 border-white/5 hover:border-white/20'}"
                    data-plan-id="${escapeHtml(p.planId)}"
                    data-plan-name="${escapeHtml(p.name)}"
                    data-price-paise="${Number(p.price || 0)}"
                    data-duration="${p.durationValue} ${escapeHtml(p.durationUnit)}"
                    data-relation="${relation}"
                    data-selected="${isSelectedDefault ? '1' : '0'}"
                  >
                    <div class="min-w-0 flex-1">
                      <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="portal-plan-dot w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${isSelectedDefault ? 'border-emerald-400 bg-emerald-400 text-slate-950' : 'border-slate-600'}">
                          ${isSelectedDefault ? '<span class="w-1.5 h-1.5 rounded-full bg-slate-950"></span>' : ''}
                        </span>
                        <span class="text-xs font-bold text-white truncate">${escapeHtml(p.name)}</span>
                        <span class="px-1.5 py-0.5 rounded border text-[9px] font-extrabold ${relationCls}">${relation}</span>
                        ${p.offerBadge ? `<span class="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30 text-[9px] font-bold">${escapeHtml(p.offerBadge)}</span>` : ''}
                      </div>
                      <div class="text-[11px] text-slate-400 mt-0.5 pl-5">
                        ${p.durationValue} ${escapeHtml(p.durationUnit)}
                      </div>
                    </div>
                    <div class="text-right shrink-0">
                      ${hasMrp ? `<div class="text-[10px] line-through text-slate-500">${formatRupees(p.compareAtPrice)}</div>` : ''}
                      <div class="text-xs font-black text-emerald-400 font-mono">${formatRupees(p.price)}</div>
                    </div>
                  </button>
                `;
              }).join('')}
            </div>
          `}
        </div>

        <!-- Step 2: Promo Code Input & Available Offers -->
        <div class="p-3 rounded-2xl bg-slate-950 border border-white/10 space-y-2.5">
          <div class="text-[10px] font-black uppercase tracking-wider text-amber-400 flex items-center gap-1">
            <span class="material-symbols-outlined text-xs">local_offer</span>
            <span>2. Apply Promo Code (Optional)</span>
          </div>
          <div class="flex items-center gap-1.5">
            <input type="text" id="portal-renew-promo-input" maxlength="24" placeholder="Enter promo code (e.g. WELCOME10)" class="flex-1 min-w-0 px-3 py-2 bg-slate-900 border border-white/10 rounded-xl text-xs text-white font-mono uppercase focus:outline-none focus:border-emerald-500" />
            <button type="button" id="btn-portal-apply-promo" class="px-3 py-2 rounded-xl text-xs font-bold bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 shrink-0">Apply</button>
            <button type="button" id="btn-portal-clear-promo" class="hidden px-2.5 py-2 rounded-xl text-xs font-semibold bg-slate-800 text-slate-300 border border-white/10 shrink-0">Clear</button>
          </div>
          <div id="portal-renew-promo-feedback" class="hidden text-[11px] font-semibold"></div>
          ${portalPromos.length > 0 ? `
            <div class="flex items-center gap-1.5 flex-wrap pt-0.5">
              ${portalPromos.map(pr => {
                const desc = pr.discountType === 'percent'
                  ? `${pr.discountValue}% off${pr.maxDiscount > 0 ? ` up to ${formatRupees(pr.maxDiscount)}` : ''}`
                  : `${formatRupees(pr.discountValue)} off`;
                return `
                  <button type="button" class="btn-portal-use-promo px-2 py-1 rounded-lg text-[10px] font-mono font-bold bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/25" data-code="${escapeHtml(pr.code)}" title="${escapeHtml(pr.title || desc)}">
                    Tap to apply: ${escapeHtml(pr.code)} (${desc})
                  </button>
                `;
              }).join('')}
            </div>
          ` : ''}
        </div>

        <!-- Step 3: Live Price Breakdown & Payment Method -->
        ${plans.length > 0 ? `
          <div class="p-3.5 rounded-2xl bg-slate-950/80 border border-white/10 space-y-2 text-xs">
            <div class="flex items-center justify-between">
              <span id="portal-renew-selected-label" class="text-slate-300 font-semibold truncate">Selected Plan Fee</span>
              <span id="portal-renew-base-price" class="font-mono text-slate-200 font-bold shrink-0">₹0</span>
            </div>
            <div id="portal-renew-discount-row" class="hidden items-center justify-between text-emerald-400 font-semibold">
              <span id="portal-renew-discount-label">Promo Savings</span>
              <span id="portal-renew-discount-amt" class="font-mono font-bold shrink-0">-₹0</span>
            </div>
            <div class="pt-2 border-t border-white/10 flex items-center justify-between">
              <span class="font-bold text-white">Net Payable</span>
              <span id="portal-renew-net-price" class="text-lg font-black text-emerald-400 font-mono">₹0</span>
            </div>
          </div>

          <!-- Payment Choice -->
          <div class="space-y-3">
            <div class="grid grid-cols-2 gap-2 text-xs">
              <button type="button" class="btn-portal-pay-mode py-2.5 px-3 rounded-xl font-bold border border-emerald-500 bg-emerald-500/15 text-emerald-400 flex items-center justify-center gap-1.5" data-mode="upi">
                <span class="material-symbols-outlined text-base">qr_code_scanner</span>
                <span>Pay UPI Now</span>
              </button>
              <button type="button" class="btn-portal-pay-mode py-2.5 px-3 rounded-xl font-semibold border border-white/10 bg-slate-950 text-slate-300 hover:border-white/20 flex items-center justify-center gap-1.5" data-mode="desk">
                <span class="material-symbols-outlined text-base">storefront</span>
                <span>Pay at Desk</span>
              </button>
            </div>

            <div id="portal-renew-upi-box" class="space-y-3">
              ${upiId ? `
                <div class="p-3.5 rounded-2xl bg-white text-slate-900 flex flex-col items-center text-center space-y-2">
                  <div class="text-[10px] font-black uppercase tracking-wider text-slate-500">Dynamic Plan UPI QR • GPay / PhonePe / Paytm</div>
                  <img id="portal-renew-qr-img" src="${escapeHtml(upiQrUrl || '')}" alt="Gym UPI QR" class="w-36 h-36 object-contain rounded-xl border border-slate-200" />
                  <div class="font-mono text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">${escapeHtml(upiId)}</div>
                  <a id="portal-renew-upi-link" href="#" class="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow">
                    <span class="material-symbols-outlined text-sm">open_in_new</span>
                    <span>Pay via UPI App</span>
                  </a>
                </div>
              ` : `
                <div class="p-3 rounded-xl bg-slate-950 border border-amber-500/25 text-[11px] text-amber-300">
                  Gym UPI ID is not set yet. Submit your request below or settle directly at the front desk.
                </div>
              `}
              <div>
                <label for="portal-renew-utr" class="block text-[11px] font-bold text-slate-300 mb-1">
                  UPI Reference / 12-Digit UTR Number <span class="text-slate-500 font-normal">(optional if paying on arrival)</span>
                </label>
                <input type="text" id="portal-renew-utr" maxlength="40" placeholder="e.g. 421984729104" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-xs text-white font-mono focus:outline-none focus:border-emerald-500" />
              </div>
            </div>

            <div id="portal-renew-desk-box" class="hidden p-3 rounded-xl bg-slate-950 border border-white/10 text-[11px] text-slate-300">
              Send your selected plan details to <strong class="text-white">${escapeHtml(gym.gymName)}</strong> reception now — simply pay Cash / Card / UPI at the desk to activate immediately.
            </div>
          </div>

          <input type="hidden" id="portal-renew-gym-upi" value="${escapeHtml(upiId)}" />
          <input type="hidden" id="portal-renew-gym-name" value="${escapeHtml(gym.gymName)}" />

          ${(requiresEarlyAck || pendingPlanReq) ? `
            <label class="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-2.5 text-[11px] text-amber-200 cursor-pointer">
              <input type="checkbox" id="cb-portal-early-ack" class="mt-0.5 rounded border-amber-400/50 bg-slate-950 text-amber-500 focus:ring-amber-500" />
              <span>I understand I already have an active/queued plan and want to add another renewal starting <strong>${escapeHtml(nextQueueStart)}</strong>.</span>
            </label>
          ` : ''}

          <div class="flex items-center gap-2 pt-1">
            <button type="button" class="btn-close-portal-modal px-4 py-3 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 shrink-0">
              Cancel
            </button>
            <button type="button" id="btn-portal-submit-renew" class="flex-1 py-3 px-4 rounded-xl text-xs font-extrabold text-slate-950 flex items-center justify-center gap-1.5 shadow-lg transition-all hover:brightness-110" style="background:${primaryColor};">
              <span class="material-symbols-outlined text-base">send</span>
              <span>Submit Request to Gym Desk</span>
            </button>
          </div>
        ` : `
          <button type="button" class="btn-close-portal-modal w-full py-2.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-white/10">
            Close
          </button>
        `}
      </div>
    </div>

    <!-- Single Invoice Viewer Modal -->
    <div id="modal-portal-single-receipt" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
      <div id="printable-receipt-area" class="bg-white text-slate-900 rounded-3xl w-full max-w-sm p-6 shadow-2xl">
        <div class="flex items-center justify-between border-b border-slate-200 pb-3 mb-4 gap-2">
          <div class="flex items-center gap-2 min-w-0">
            ${isWL && branding.logoUrl ? `<img src="${escapeHtml(branding.logoUrl)}" class="w-8 h-8 rounded-lg object-cover border border-slate-200 shrink-0" alt="" />` : ''}
            <div class="min-w-0">
              <div class="text-xs font-black uppercase text-slate-900 truncate">${escapeHtml(branding.receiptHeader || gym.gymName)}</div>
              <div class="text-[10px] text-slate-500">${branding.gstin ? `GSTIN: ${escapeHtml(branding.gstin)}` : 'OFFICIAL PAYMENT RECEIPT'}</div>
            </div>
          </div>
          <button type="button" class="btn-close-portal-modal no-print p-1.5 rounded-lg text-slate-400 hover:text-slate-800">
            <span class="material-symbols-outlined text-base">close</span>
          </button>
        </div>

        <div class="space-y-3 text-xs mb-5">
          <div class="flex justify-between gap-2">
            <span class="text-slate-500">Receipt No:</span>
            <span class="font-mono font-bold text-slate-900" id="receipt-modal-no"></span>
          </div>
          <div class="flex justify-between gap-2">
            <span class="text-slate-500">Date:</span>
            <span class="text-slate-800 text-right" id="receipt-modal-date"></span>
          </div>
          <div class="flex justify-between gap-2">
            <span class="text-slate-500">Member:</span>
            <span class="font-semibold text-slate-900 text-right">${escapeHtml(member.fullName)} (${escapeHtml(member.memberId)})</span>
          </div>
          <div class="flex justify-between gap-2">
            <span class="text-slate-500">Payment Mode:</span>
            <span class="font-semibold text-slate-800" id="receipt-modal-mode"></span>
          </div>
          <div id="receipt-modal-note-row" class="hidden justify-between gap-2">
            <span class="text-slate-500">Details:</span>
            <span class="text-slate-700 text-right max-w-[60%] break-words" id="receipt-modal-note"></span>
          </div>
          <div id="receipt-modal-discount-row" class="hidden justify-between gap-2">
            <span class="text-slate-500">Discount / Promo:</span>
            <span class="font-mono font-bold text-emerald-700 text-right" id="receipt-modal-discount"></span>
          </div>
          <div id="receipt-modal-taxable-row" class="hidden justify-between gap-2 text-[11px]">
            <span class="text-slate-500">Taxable Value:</span>
            <span class="font-mono text-slate-700 text-right" id="receipt-modal-taxable"></span>
          </div>
          <div id="receipt-modal-cgst-row" class="hidden justify-between gap-2 text-[11px]">
            <span class="text-slate-500" id="receipt-modal-cgst-label">CGST:</span>
            <span class="font-mono text-slate-700 text-right" id="receipt-modal-cgst"></span>
          </div>
          <div id="receipt-modal-sgst-row" class="hidden justify-between gap-2 text-[11px]">
            <span class="text-slate-500" id="receipt-modal-sgst-label">SGST:</span>
            <span class="font-mono text-slate-700 text-right" id="receipt-modal-sgst"></span>
          </div>
          <div id="receipt-modal-refund-row" class="hidden justify-between gap-2">
            <span class="text-slate-500">Refunded:</span>
            <span class="font-mono font-bold text-cyan-700 text-right" id="receipt-modal-refund"></span>
          </div>
          <div id="receipt-modal-void-banner" class="hidden p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-bold text-center text-[11px]">
            THIS RECEIPT WAS VOIDED BY FRONT DESK
          </div>
          <div class="pt-3 border-t border-slate-200 flex justify-between text-sm font-extrabold text-slate-950">
            <span>Amount Paid:</span>
            <span class="font-mono text-emerald-700 text-base" id="receipt-modal-amount"></span>
          </div>
        </div>

        ${gym.settings?.invoiceFooter ? `<div class="text-[10px] text-center text-slate-500 italic mb-3">${escapeHtml(gym.settings.invoiceFooter)}</div>` : ''}

        <button type="button" data-action="print" class="no-print w-full py-2.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white transition-colors flex items-center justify-center gap-1.5 mb-2">
          <span class="material-symbols-outlined text-sm">print</span>
          Print Receipt
        </button>
        <button type="button" class="btn-close-portal-modal no-print w-full py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors">
          Close
        </button>
      </div>
    </div>

    <!-- Member Cancellation / Refund Request Modal -->
    <div id="modal-portal-cancel-req" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
      <div class="bg-slate-900 border border-rose-500/30 rounded-3xl w-full max-w-md p-5 sm:p-6 shadow-2xl space-y-4">
        <div class="flex items-center justify-between pb-3 border-b border-white/5">
          <div>
            <h3 class="text-base font-bold text-white">Request Plan Cancel / Refund</h3>
            <p class="text-xs text-slate-400">Notify <strong class="text-white">${escapeHtml(gym.gymName)}</strong> to stop or refund this plan</p>
          </div>
          <button type="button" class="btn-close-portal-modal p-1.5 rounded-xl text-slate-400 hover:text-white">
            <span class="material-symbols-outlined text-lg">close</span>
          </button>
        </div>

        <div class="p-3 rounded-2xl bg-slate-950 border border-white/10 text-xs space-y-1">
          <div class="font-bold text-white" id="cancel-req-plan-name">—</div>
          <div class="text-[11px] text-slate-400" id="cancel-req-plan-dates">—</div>
        </div>

        <form id="form-portal-cancel-req" class="space-y-3 text-xs">
          <input type="hidden" id="cancel-req-sub-id" />
          <input type="hidden" id="cancel-req-is-upcoming" value="1" />
          <div>
            <label for="cancel-req-reason" class="block text-slate-300 font-semibold mb-1">Reason for Cancellation / Refund</label>
            <select id="cancel-req-reason" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white focus:outline-none focus:border-rose-400">
              <option value="Accidental / duplicate purchase">Accidental / duplicate purchase</option>
              <option value="Selected wrong plan or duration">Selected wrong plan or duration</option>
              <option value="Personal schedule / relocation">Personal schedule / relocation</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div>
            <label for="cancel-req-note" class="block text-slate-300 font-semibold mb-1">Additional Details (Optional)</label>
            <textarea id="cancel-req-note" rows="2" maxlength="200" placeholder="e.g. Paid via UPI by mistake, please refund to my UPI ID..." class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-white focus:outline-none focus:border-rose-400"></textarea>
          </div>
          <div class="flex items-center gap-2 pt-1">
            <button type="button" class="btn-close-portal-modal px-4 py-2.5 rounded-xl font-bold bg-slate-800 text-slate-300 border border-white/10">Keep Plan</button>
            <button type="submit" id="btn-submit-portal-cancel-req" class="flex-1 py-2.5 px-4 rounded-xl font-extrabold bg-rose-500 hover:bg-rose-400 text-white shadow">
              Send Cancel &amp; Refund Request
            </button>
          </div>
        </form>
      </div>
    </div>
  `;
}

export function initMemberPortalEvents() {
  const sendVerifyHandler = async () => {
    try {
      await auth.resendVerificationEmail();
      showToast('Verification email resent! Please check your inbox/spam folder.', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };
  document.getElementById('btn-resend-member-verify')?.addEventListener('click', sendVerifyHandler);
  document.getElementById('btn-resend-member-verify-home')?.addEventListener('click', sendVerifyHandler);

  document.getElementById('btn-portal-open-sidebar')?.addEventListener('click', () => {
    document.getElementById('btn-toggle-mobile-sidebar')?.click();
  });

  const handlePortalLogout = async () => {
    await auth.logout();
    showToast('Signed out.', 'info');
    window.location.hash = '#/login';
  };
  document.getElementById('btn-portal-logout')?.addEventListener('click', handlePortalLogout);
  document.getElementById('btn-portal-signout-unlinked')?.addEventListener('click', handlePortalLogout);

  document.getElementById('btn-copy-unlinked-id')?.addEventListener('click', async (e) => {
    const val = e.currentTarget.getAttribute('data-copy') || '';
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      showToast(`Copied "${val}" — share this with your gym desk.`, 'success');
    } catch (_) {}
  });

  document.getElementById('btn-refresh-member-link')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const updated = await auth.refreshMemberLink();
      if (updated && updated.memberId) {
        showToast('Gym pass linked successfully!', 'success');
        window.fitpulseRefreshView?.();
      } else {
        showToast('No matching member record found yet. Verify your phone/email with front desk.', 'warning');
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  // Tab switching logic
  const tabs = document.querySelectorAll('.btn-portal-tab');
  const tabContents = document.querySelectorAll('.portal-tab-content');
  const memberIdForRead = document.getElementById('portal-chat-member-id')?.value;

  function switchTab(targetTabId) {
    _portalActiveTab = targetTabId;
    tabContents.forEach(c => {
      const isShow = c.id === `portal-tab-${targetTabId}`;
      c.classList.toggle('hidden', !isShow);
      if (c.id === 'portal-tab-messages') {
        c.classList.toggle('flex', isShow);
        c.classList.toggle('flex-col', isShow);
      }
    });

    tabs.forEach(t => {
      const isCurrent = t.getAttribute('data-tab') === targetTabId;
      t.className = isCurrent
        ? 'btn-portal-tab flex flex-col items-center gap-1 py-1.5 px-1 rounded-xl text-emerald-400 font-bold transition-all relative'
        : 'btn-portal-tab flex flex-col items-center gap-1 py-1.5 px-1 rounded-xl text-slate-400 font-medium hover:text-white transition-all relative';
    });

    if (targetTabId === 'messages' && memberIdForRead) {
      store.markConversationRead(memberIdForRead, 'member');
      const chatScroll = document.getElementById('portal-chat-scroll');
      if (chatScroll) chatScroll.scrollTop = chatScroll.scrollHeight;
    }
  }

  tabs.forEach(t => {
    t.addEventListener('click', () => switchTab(t.getAttribute('data-tab')));
  });

  // Fitness / Attendance Subtabs
  document.querySelectorAll('.btn-fitness-subtab').forEach(btn => {
    btn.addEventListener('click', () => {
      _portalFitnessSubTab = btn.dataset.sub || 'attendance';
      window.fitpulseRefreshView?.();
    });
  });

  // Member logs own Weight / BMI Check-In
  document.getElementById('form-member-log-bmi')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const member = auth.getLinkedMember();
    if (!member) return;
    const submitBtn = e.currentTarget?.querySelector('button[type="submit"]');
    const origText = submitBtn?.textContent;
    if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Saving...'; }
    try {
      const customNote = document.getElementById('portal-bmi-notes')?.value?.trim();
      const rec = await store.addAssessment({
        memberId: member.memberId,
        weightKg: document.getElementById('portal-bmi-weight').value,
        heightCm: document.getElementById('portal-bmi-height').value,
        bodyFatPct: document.getElementById('portal-bmi-fat').value,
        notes: customNote || 'Self check-in via Member Portal'
      });
      showToast(`Measurement saved! BMI: ${rec.bmi}`, 'success');
      _portalActiveTab = 'history';
      _portalFitnessSubTab = 'fitness';
      window.fitpulseRefreshView?.();
    } catch (err) {
      showToast(err.message, 'error');
      if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = origText; }
    }
  });

  // Member logs Exercise / PR Set
  document.getElementById('form-member-log-workout')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const member = auth.getLinkedMember();
    if (!member) return;
    const submitBtn = e.currentTarget?.querySelector('button[type="submit"]');
    const origText = submitBtn?.textContent;
    if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Saving...'; }
    try {
      const exercise = document.getElementById('wlog-exercise')?.value?.trim() || '';
      const weightKg = document.getElementById('wlog-weight')?.value || '0';
      const sets = document.getElementById('wlog-sets')?.value || '3';
      const reps = document.getElementById('wlog-reps')?.value || '10';
      const notes = document.getElementById('wlog-notes')?.value?.trim() || '';
      const { record, isNewPr } = await store.addWorkoutLog({
        memberId: member.memberId,
        exercise,
        weightKg,
        sets,
        reps,
        notes
      });
      if (isNewPr) {
        playSuccessChime();
        showToast(`New Personal Record: ${record.exercise}: ${record.weightKg} kg × ${record.reps}`, 'success', 4500);
      } else {
        showToast(`Logged ${record.exercise} (${record.weightKg} kg × ${record.sets}×${record.reps})`, 'success');
      }
      _portalActiveTab = 'history';
      _portalFitnessSubTab = 'fitness';
      window.fitpulseRefreshView?.();
    } catch (err) {
      showToast(err.message || 'Could not log exercise set.', 'error');
      if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = origText; }
    }
  });

  document.querySelectorAll('.btn-delete-workout-log').forEach(btn => {
    btn.addEventListener('click', async () => {
      const logId = btn.getAttribute('data-id');
      if (!logId) return;
      btn.disabled = true;
      try {
        await store.deleteWorkoutLog(logId);
        showToast('Workout log entry removed.', 'info');
        _portalActiveTab = 'history';
        _portalFitnessSubTab = 'fitness';
        window.fitpulseRefreshView?.();
      } catch (err) {
        showToast(err.message || 'Could not delete workout log.', 'error');
        btn.disabled = false;
      }
    });
  });

  const initMember = auth.getLinkedMember();
  const initGym = store.getActiveGym();
  if (initMember) {
    _portalScopeKey = `${initGym.gymId || ''}:${initMember.memberId}`;
    _portalKnownAnnIds = new Set(store.getAnnouncements({ member: initMember }).map(a => a.annId));
    _portalKnownMsgIds = new Set(store.getMessages(initMember.memberId).map(m => m.msgId));
    _portalSubSig = getPortalStateSig(initMember, initGym);
    _portalAttSig = store.getAttendanceHistory(initMember.memberId).slice(0, 6).map(a => `${a.attendanceId}:${a.status || ''}:${a.extendedMinutes || 0}:${a.checkOutTime || ''}`).join(',');
  }

  // Self Check-In & Check-Out Handlers
  const triggerSelfCheckIn = async (method = 'Member Portal') => {
    const m = auth.getLinkedMember();
    if (!m) return;
    try {
      const rec = await store.checkInMember(m.memberId, '', { selfService: true, method });
      playSuccessChime();
      const limitMsg = rec.plannedDurationMinutes > 0 ? ` (${rec.plannedDurationMinutes}m timer started)` : '';
      showToast(`Checked in at ${rec.checkInTime}${limitMsg}.`, 'success');
      window.fitpulseRefreshView?.();
    } catch (err) {
      showToast(err.message || 'Could not self check in.', 'error');
    }
  };

  document.querySelectorAll('.btn-portal-self-checkin').forEach(btn => {
    btn.addEventListener('click', () => triggerSelfCheckIn('Member Portal'));
  });

  document.querySelectorAll('.btn-portal-checkout').forEach(btn => {
    btn.addEventListener('click', async () => {
      const attId = btn.getAttribute('data-att-id');
      if (!attId) return;
      btn.disabled = true;
      try {
        const closed = await store.checkOutMember(attId, { checkedOutBy: auth.getLinkedMember()?.fullName || 'Member' });
        playSuccessChime();
        showToast(`Workout finished — logged ${formatDurationCompact(closed.durationMinutes || 1)} session.`, 'success');
        window.fitpulseRefreshView?.();
      } catch (err) {
        showToast(err.message || 'Could not check out.', 'error');
        btn.disabled = false;
      }
    });
  });

  // Auto-handle Gate Self-Scan QR link (?gate=checkin&clubId=...)
  const hashQuery = window.location.hash.split('?')[1] || '';
  if (hashQuery && initMember && initGym?.gymId) {
    const gateParams = new URLSearchParams(hashQuery);
    if (gateParams.get('gate') === 'checkin') {
      const targetClubId = gateParams.get('clubId') || '';
      const gateRunKey = `${initGym.gymId}:${initMember.memberId}:${targetClubId}:${hashQuery}`;
      if (_portalAutoGateKey !== gateRunKey) {
        _portalAutoGateKey = gateRunKey;
        if (window.history?.replaceState) {
          window.history.replaceState(null, '', '#/member-portal');
        }
        if (targetClubId && targetClubId !== initGym.gymId) {
          showToast('Scanned Gate QR belongs to a different gym club.', 'error');
        } else {
          const activeOpen = store.getAttendanceHistory(initMember.memberId).find(a => a.status === 'active');
          if (activeOpen) {
            Promise.resolve(
              typeof window.showConfirmModal === 'function'
                ? window.showConfirmModal({
                    title: 'Confirm Gate Check-Out',
                    message: `Complete your active workout session at ${initGym.gymName || 'the gym'} and log check-out now?`,
                    confirmLabel: 'Check Out Now'
                  })
                : true
            ).then((confirmed) => {
              if (!confirmed) return;
              store.checkOutMember(activeOpen.attendanceId, { checkedOutBy: initMember.fullName })
                .then(closed => {
                  playSuccessChime();
                  showToast(`Gate Exit scanned — logged ${formatDurationCompact(closed.durationMinutes || 1)} workout.`, 'success');
                  window.fitpulseRefreshView?.();
                })
                .catch(err => showToast(err.message, 'error'));
            });
          } else {
            Promise.resolve(
              typeof window.showConfirmModal === 'function'
                ? window.showConfirmModal({
                    title: 'Confirm Gate Check-In',
                    message: `Check in to ${initGym.gymName || 'your gym'} now via Gate QR?`,
                    confirmLabel: 'Check In Now'
                  })
                : true
            ).then((confirmed) => {
              if (confirmed) triggerSelfCheckIn('Self Check-In QR');
            });
          }
        }
      }
    }
  }

  // Live 1s Workout Timer & Pre-End Polite Alert Updater
  const tickPortalSessionTimer = () => {
    const m = auth.getLinkedMember();
    const g = store.getActiveGym();
    if (!m || !g) return;
    const active = store.getAttendanceHistory(m.memberId).find(a => a.status === 'active');
    if (!active) return;

    const timer = getAttendanceTimerState(active, g, Date.now());
    const sty = getPortalSessionStyling(timer);
    document.querySelectorAll(`[data-portal-session-clock="${active.attendanceId}"]`).forEach(el => {
      el.textContent = timer.totalAllowedMinutes > 0 ? timer.remainingClock : timer.elapsedClock;
      el.className = `text-2xl font-black font-mono tracking-tight ${sty.clockCls}`;
    });
    document.querySelectorAll(`[data-portal-session-badge="${active.attendanceId}"]`).forEach(el => {
      el.textContent = timer.badgeText;
      el.className = `px-2.5 py-1 rounded-full text-[10px] font-bold border whitespace-nowrap shrink-0 ${sty.badgeCls}`;
    });
    document.querySelectorAll(`[data-portal-session-bar="${active.attendanceId}"]`).forEach(el => {
      el.style.width = `${timer.progressPct}%`;
      el.className = `h-full rounded-full transition-all ${sty.barCls}`;
    });
    document.querySelectorAll(`[data-portal-session-note="${active.attendanceId}"]`).forEach(el => {
      el.textContent = sty.noteText;
    });

    const alertKey = `${active.attendanceId}:${timer.totalAllowedMinutes}`;
    if (timer.phase === 'ending_soon' && !_portalWarnedLeadIds.has(alertKey)) {
      _portalWarnedLeadIds.add(alertKey);
      playSoftWarningChime();
      showToast(`⏱ ${timer.remainingMinutes} min left in your workout slot — start your cooldown!`, 'warning', 5000);
    } else if (timer.phase === 'overstay' && !_portalWarnedOverstayIds.has(alertKey)) {
      _portalWarnedOverstayIds.add(alertKey);
      playSoftWarningChime();
      showToast(`Your ${timer.totalAllowedMinutes}m gym session slot has finished. Tap Finish Workout when exiting.`, 'info', 5500);
    }
  };

  // Live 1s Rotating QR Pass + Workout Timer Updater
  const tickPortalDynamicQr = (forceRefresh = false) => {
    const m = auth.getLinkedMember();
    const g = store.getActiveGym();
    if (!m || !g) return;
    const win = getDynamicQrWindowState(Date.now());
    const countEl = document.getElementById('portal-pass-qr-countdown');
    const barEl = document.getElementById('portal-pass-qr-progress');
    const qrImg = document.getElementById('portal-pass-qr-img');
    if (countEl) countEl.textContent = `Refreshes in ${win.secondsRemaining}s`;
    if (barEl) barEl.style.width = `${win.progressPct}%`;
    if (qrImg && (forceRefresh || qrImg.dataset.qrSlot !== String(win.slot))) {
      const token = createDynamicMemberQrToken({ member: m, gym: g, nowMs: Date.now() });
      qrImg.src = generateQrDataUrl(token, 200);
      qrImg.dataset.qrSlot = String(win.slot);
    }
  };

  tickPortalSessionTimer();
  tickPortalDynamicQr();
  const portalTimerInterval = window.setInterval(() => {
    tickPortalDynamicQr();
    tickPortalSessionTimer();
  }, 1000);
  window.setFitpulseViewCleanup?.(() => window.clearInterval(portalTimerInterval));

  document.getElementById('btn-refresh-dynamic-qr')?.addEventListener('click', () => {
    tickPortalDynamicQr(true);
    showToast('Live Pass QR synchronized.', 'info', 1800);
  });

  if (_portalActiveTab === 'messages') {
    const chatScroll = document.getElementById('portal-chat-scroll');
    if (chatScroll) chatScroll.scrollTop = chatScroll.scrollHeight;
  }

  // Quick Action Buttons
  document.getElementById('btn-home-open-pass')?.addEventListener('click', () => switchTab('pass'));
  document.getElementById('btn-quick-workouts')?.addEventListener('click', () => switchTab('history'));
  document.getElementById('btn-quick-invoices')?.addEventListener('click', () => switchTab('invoices'));
  document.getElementById('btn-quick-messages')?.addEventListener('click', () => switchTab('messages'));

  document.getElementById('btn-request-coach-routine')?.addEventListener('click', () => {
    switchTab('messages');
    const chatInput = document.getElementById('portal-chat-input');
    if (chatInput) {
      chatInput.value = 'Hi Coach, please share a customized workout and diet routine for my fitness goal.';
      chatInput.focus();
    }
  });

  document.querySelectorAll('.btn-portal-book-class').forEach(btn => {
    btn.addEventListener('click', () => {
      const clsLabel = btn.getAttribute('data-class') || 'Group Class';
      switchTab('messages');
      const chatInput = document.getElementById('portal-chat-input');
      if (chatInput) {
        chatInput.value = `Hi Coach / Desk, please reserve my spot in the ${clsLabel} batch.`;
        chatInput.focus();
      }
    });
  });

  document.getElementById('btn-copy-gate-token')?.addEventListener('click', async (e) => {
    const token = e.currentTarget?.getAttribute('data-token') || '';
    if (!token) return;
    try {
      await navigator.clipboard.writeText(token);
      showToast(`Gate token ${token} copied!`, 'success', 2500);
    } catch (_) {
      showToast(`Gate Token: ${token}`, 'info', 2500);
    }
  });

  document.querySelectorAll('.btn-chat-quick-prompt').forEach(btn => {
    btn.addEventListener('click', () => {
      const input = document.getElementById('portal-chat-input');
      if (!input) return;
      input.value = btn.getAttribute('data-msg') || '';
      input.focus();
    });
  });

  document.getElementById('form-portal-send-msg')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const memberId = document.getElementById('portal-chat-member-id')?.value;
    const input = document.getElementById('portal-chat-input');
    const sendBtn = document.getElementById('btn-portal-send-msg');
    const body = input?.value?.trim();
    if (!memberId || !body) return;
    if (sendBtn) sendBtn.disabled = true;
    try {
      await store.sendMessage({ memberId, body });
      if (input) input.value = '';
      _portalActiveTab = 'messages';
      syncMemberPortalLive();
      const chatScroll = document.getElementById('portal-chat-scroll');
      if (chatScroll) chatScroll.scrollTop = chatScroll.scrollHeight;
      input?.focus();
    } catch (err) {
      showToast(err.message || 'Could not send message.', 'error');
    } finally {
      if (sendBtn) sendBtn.disabled = false;
    }
  });

  const renewModal = document.getElementById('modal-portal-renew');
  const receiptModal = document.getElementById('modal-portal-single-receipt');

  let portalSelectedPlanEl = document.querySelector('.portal-plan-option[data-selected="1"]') || document.querySelector('.portal-plan-option');
  let portalAppliedPromo = '';
  let portalPayMode = 'upi';

  const portalPromoInput = document.getElementById('portal-renew-promo-input');
  const portalPromoFeedback = document.getElementById('portal-renew-promo-feedback');
  const btnPortalClearPromo = document.getElementById('btn-portal-clear-promo');
  const portalUpiBox = document.getElementById('portal-renew-upi-box');
  const portalDeskBox = document.getElementById('portal-renew-desk-box');

  const syncPortalRenewWizard = () => {
    const planOpts = document.querySelectorAll('.portal-plan-option');
    planOpts.forEach(opt => {
      const isSel = opt === portalSelectedPlanEl;
      opt.setAttribute('data-selected', isSel ? '1' : '0');
      opt.className = `portal-plan-option w-full p-3 rounded-2xl border text-left flex items-center justify-between gap-2 transition-all ${isSel ? 'bg-emerald-500/10 border-emerald-500/50' : 'bg-slate-950 border-white/5 hover:border-white/20'}`;
      const dot = opt.querySelector('.portal-plan-dot');
      if (dot) {
        dot.className = `portal-plan-dot w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${isSel ? 'border-emerald-400 bg-emerald-400 text-slate-950' : 'border-slate-600'}`;
        dot.innerHTML = isSel ? '<span class="w-1.5 h-1.5 rounded-full bg-slate-950"></span>' : '';
      }
    });

    if (!portalSelectedPlanEl) return;

    const planId = portalSelectedPlanEl.getAttribute('data-plan-id') || '';
    const planName = portalSelectedPlanEl.getAttribute('data-plan-name') || 'Membership Plan';
    const relation = portalSelectedPlanEl.getAttribute('data-relation') || 'RENEW';
    const basePaise = parseInt(portalSelectedPlanEl.getAttribute('data-price-paise'), 10) || 0;

    let discPaise = 0;
    let promoError = '';
    let validPromo = null;
    if (portalAppliedPromo) {
      const check = store.evaluatePromoCode({ code: portalAppliedPromo, planId, amountPaise: basePaise });
      if (check.valid) {
        discPaise = check.discountPaise;
        validPromo = check.promo;
      } else {
        promoError = check.reason;
      }
    }

    const netPaise = Math.max(0, basePaise - discPaise);
    const labelEl = document.getElementById('portal-renew-selected-label');
    const baseEl = document.getElementById('portal-renew-base-price');
    const discRowEl = document.getElementById('portal-renew-discount-row');
    const discLblEl = document.getElementById('portal-renew-discount-label');
    const discAmtEl = document.getElementById('portal-renew-discount-amt');
    const netEl = document.getElementById('portal-renew-net-price');

    if (labelEl) labelEl.textContent = `${planName} (${relation})`;
    if (baseEl) baseEl.textContent = formatRupees(basePaise);
    if (discRowEl) {
      discRowEl.classList.toggle('hidden', discPaise <= 0);
      discRowEl.classList.toggle('flex', discPaise > 0);
    }
    if (discLblEl) discLblEl.textContent = validPromo ? `Promo ${validPromo.code}` : 'Promo Savings';
    if (discAmtEl) discAmtEl.textContent = `-${formatRupees(discPaise)}`;
    if (netEl) netEl.textContent = formatRupees(netPaise);

    if (btnPortalClearPromo) btnPortalClearPromo.classList.toggle('hidden', !portalAppliedPromo);
    if (portalPromoFeedback) {
      if (promoError) {
        portalPromoFeedback.className = 'text-[11px] font-semibold text-rose-400';
        portalPromoFeedback.textContent = promoError;
        portalPromoFeedback.classList.remove('hidden');
      } else if (validPromo) {
        portalPromoFeedback.className = 'text-[11px] font-semibold text-emerald-400';
        portalPromoFeedback.textContent = `✓ ${validPromo.code} applied — you save ${formatRupees(discPaise)}!`;
        portalPromoFeedback.classList.remove('hidden');
      } else {
        portalPromoFeedback.classList.add('hidden');
        portalPromoFeedback.textContent = '';
      }
    }

    const gymUpi = document.getElementById('portal-renew-gym-upi')?.value?.trim() || '';
    const gymName = document.getElementById('portal-renew-gym-name')?.value?.trim() || 'Gym';
    const qrImg = document.getElementById('portal-renew-qr-img');
    const upiLink = document.getElementById('portal-renew-upi-link');
    if (gymUpi) {
      const upiUri = `upi://pay?pa=${encodeURIComponent(gymUpi)}&pn=${encodeURIComponent(gymName)}&cu=INR&am=${(netPaise / 100).toFixed(2)}&tn=${encodeURIComponent(planName)}`;
      if (qrImg) qrImg.src = generateQrDataUrl(upiUri, 180);
      if (upiLink) {
        upiLink.href = upiUri;
        upiLink.innerHTML = `<span class="material-symbols-outlined text-sm">open_in_new</span><span>Pay ${formatRupees(netPaise)} via UPI App</span>`;
      }
    }

    portalUpiBox?.classList.toggle('hidden', portalPayMode !== 'upi');
    portalDeskBox?.classList.toggle('hidden', portalPayMode !== 'desk');
  };

  const applyPortalPromo = (code) => {
    const cleaned = String(code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!cleaned) {
      portalAppliedPromo = '';
      syncPortalRenewWizard();
      return;
    }
    portalAppliedPromo = cleaned;
    if (portalPromoInput) portalPromoInput.value = cleaned;
    syncPortalRenewWizard();
  };

  const openRenewModal = () => {
    syncPortalRenewWizard();
    renewModal?.classList.remove('hidden');
  };
  document.getElementById('btn-quick-renew')?.addEventListener('click', openRenewModal);
  document.getElementById('btn-home-pay-dues')?.addEventListener('click', openRenewModal);
  document.getElementById('btn-home-renew-alert')?.addEventListener('click', openRenewModal);
  document.getElementById('btn-pass-renew-cta')?.addEventListener('click', openRenewModal);
  document.getElementById('btn-invoice-pay-dues')?.addEventListener('click', openRenewModal);

  document.querySelectorAll('.portal-plan-option').forEach(opt => {
    opt.addEventListener('click', () => {
      portalSelectedPlanEl = opt;
      syncPortalRenewWizard();
    });
  });

  document.getElementById('btn-portal-apply-promo')?.addEventListener('click', () => {
    applyPortalPromo(portalPromoInput?.value);
  });

  btnPortalClearPromo?.addEventListener('click', () => {
    portalAppliedPromo = '';
    if (portalPromoInput) portalPromoInput.value = '';
    syncPortalRenewWizard();
  });

  portalPromoInput?.addEventListener('input', () => {
    portalPromoInput.value = portalPromoInput.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!portalPromoInput.value && portalAppliedPromo) {
      portalAppliedPromo = '';
      syncPortalRenewWizard();
    }
  });

  portalPromoInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      applyPortalPromo(portalPromoInput.value);
    }
  });

  document.querySelectorAll('.btn-portal-use-promo').forEach(btn => {
    btn.addEventListener('click', async () => {
      const code = btn.getAttribute('data-code') || '';
      if (renewModal?.classList.contains('hidden')) {
        openRenewModal();
      }
      applyPortalPromo(code);
      try { await navigator.clipboard.writeText(code); } catch (_) {}
      showToast(`Promo ${code} applied to upgrade estimate!`, 'success', 2500);
    });
  });

  document.querySelectorAll('.btn-portal-pay-mode').forEach(btn => {
    btn.addEventListener('click', () => {
      portalPayMode = btn.getAttribute('data-mode') || 'upi';
      document.querySelectorAll('.btn-portal-pay-mode').forEach(b => {
        const isSel = b === btn;
        b.className = isSel
          ? 'btn-portal-pay-mode py-2.5 px-3 rounded-xl font-bold border border-emerald-500 bg-emerald-500/15 text-emerald-400 flex items-center justify-center gap-1.5'
          : 'btn-portal-pay-mode py-2.5 px-3 rounded-xl font-semibold border border-white/10 bg-slate-950 text-slate-300 hover:border-white/20 flex items-center justify-center gap-1.5';
      });
      syncPortalRenewWizard();
    });
  });

  document.getElementById('btn-portal-submit-renew')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const memberId = document.getElementById('portal-chat-member-id')?.value;
    if (!memberId || !portalSelectedPlanEl) return;

    const planId = portalSelectedPlanEl.getAttribute('data-plan-id') || '';
    const planName = portalSelectedPlanEl.getAttribute('data-plan-name') || 'Membership Plan';
    const relation = portalSelectedPlanEl.getAttribute('data-relation') || 'RENEW';
    const basePaise = parseInt(portalSelectedPlanEl.getAttribute('data-price-paise'), 10) || 0;

    let validCode = '';
    let discPaise = 0;
    const rawCode = (portalAppliedPromo || portalPromoInput?.value?.trim().toUpperCase() || '');
    if (rawCode) {
      const check = store.evaluatePromoCode({ code: rawCode, planId, amountPaise: basePaise });
      if (check.valid) {
        validCode = check.promo.code;
        discPaise = check.discountPaise;
      }
    }
    const netPaise = Math.max(0, basePaise - discPaise);
    const rawUtr = document.getElementById('portal-renew-utr')?.value || '';
    const cleanRef = portalPayMode === 'upi'
      ? String(rawUtr).replace(/[\[\]\r\n]/g, '').replace(/[^a-zA-Z0-9/_-]/g, '').trim().slice(0, 40)
      : '';
    if (portalPayMode === 'upi' && cleanRef) {
      if (cleanRef.length < 8) {
        showToast('Enter a valid 8–40 character UPI UTR / Reference ID (or leave blank to share at desk).', 'warning');
        return;
      }
      const dupPay = store.findDuplicatePaymentByRef(cleanRef);
      if (dupPay) {
        showToast(`UTR "${cleanRef}" was already used on receipt ${dupPay.receiptNo}. Enter your new transaction UTR.`, 'error');
        return;
      }
    }

    const tagParams = new URLSearchParams({ plan: planId });
    if (validCode) tagParams.set('promo', validCode);
    if (cleanRef) tagParams.set('ref', cleanRef);

    const actionWord = relation === 'UPGRADE' ? 'upgrade to' : relation === 'SWITCH' ? 'switch to' : 'renew';
    const promoPart = validCode ? ` using promo ${validCode} (Net Payable ${formatRupees(netPaise)})` : ` (${formatRupees(netPaise)})`;
    const payPart = portalPayMode === 'desk'
      ? 'Payment: Will pay Cash / Card at reception desk.'
      : cleanRef
        ? `Payment: Paid via UPI (UTR / Ref: ${cleanRef}).`
        : 'Payment: UPI requested (will share UTR / confirm at desk).';

    const body = `Hi desk, I would like to ${actionWord} ${planName}${promoPart}.\n${payPart}\nPlease verify and activate my membership.\n[POS_REQ:${tagParams.toString()}]`;

    const earlyAckEl = document.getElementById('cb-portal-early-ack');
    if (earlyAckEl && !earlyAckEl.checked) {
      showToast('Please tick the confirmation box below to queue an additional renewal.', 'warning');
      earlyAckEl.focus();
      return;
    }

    btn.disabled = true;
    try {
      await store.sendMessage({ memberId, body });
      renewModal?.classList.add('hidden');
      _portalActiveTab = 'messages';
      showToast(`${relation === 'UPGRADE' ? 'Upgrade' : 'Renewal'} request for ${planName} sent to gym desk!`, 'success');
      window.fitpulseRefreshView?.();
    } catch (err) {
      showToast(err.message || 'Could not send request.', 'error');
      btn.disabled = false;
    }
  });

  document.querySelectorAll('.btn-view-receipt-modal').forEach(btn => {
    btn.addEventListener('click', () => {
      const receiptNo = btn.getAttribute('data-receipt');
      const amountPaise = parseInt(btn.getAttribute('data-amount'), 10) || 0;
      const discountPaise = parseInt(btn.getAttribute('data-discount'), 10) || 0;
      const promoCode = btn.getAttribute('data-promo') || '';
      const date = btn.getAttribute('data-date');
      const mode = btn.getAttribute('data-mode');
      const note = btn.getAttribute('data-note') || '';
      const refundedPaise = parseInt(btn.getAttribute('data-refunded'), 10) || 0;
      const refundInfo = btn.getAttribute('data-refund-info') || '';
      const isVoid = btn.getAttribute('data-void') === '1';

      document.getElementById('receipt-modal-no').textContent = receiptNo;
      document.getElementById('receipt-modal-date').textContent = date;
      document.getElementById('receipt-modal-mode').textContent = mode;
      document.getElementById('receipt-modal-amount').textContent = `₹${(amountPaise / 100).toLocaleString('en-IN')}.00`;

      const noteRow = document.getElementById('receipt-modal-note-row');
      const noteEl = document.getElementById('receipt-modal-note');
      if (noteRow && noteEl) {
        noteEl.textContent = note;
        noteRow.classList.toggle('hidden', !note);
        noteRow.classList.toggle('flex', Boolean(note));
      }

      const discRow = document.getElementById('receipt-modal-discount-row');
      const discEl = document.getElementById('receipt-modal-discount');
      const hasDisc = discountPaise > 0 || Boolean(promoCode);
      if (discRow && discEl) {
        discEl.textContent = `${promoCode ? `${promoCode} ` : ''}${discountPaise > 0 ? `-₹${(discountPaise / 100).toLocaleString('en-IN')}.00` : ''}`.trim();
        discRow.classList.toggle('hidden', !hasDisc);
        discRow.classList.toggle('flex', hasDisc);
      }

      const gst = computeGstBreakdown(amountPaise, store.getActiveGym()?.settings?.taxRatePercent || 0);
      const fmtPaise = (p) => `₹${(p / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      const rTaxRow = document.getElementById('receipt-modal-taxable-row');
      const rCgstRow = document.getElementById('receipt-modal-cgst-row');
      const rSgstRow = document.getElementById('receipt-modal-sgst-row');
      [rTaxRow, rCgstRow, rSgstRow].forEach(r => {
        r?.classList.toggle('hidden', !gst.enabled);
        r?.classList.toggle('flex', gst.enabled);
      });
      if (gst.enabled) {
        document.getElementById('receipt-modal-taxable').textContent = fmtPaise(gst.taxablePaise);
        document.getElementById('receipt-modal-cgst-label').textContent = `CGST (${gst.halfRatePercent}%):`;
        document.getElementById('receipt-modal-cgst').textContent = fmtPaise(gst.cgstPaise);
        document.getElementById('receipt-modal-sgst-label').textContent = `SGST (${gst.halfRatePercent}%):`;
        document.getElementById('receipt-modal-sgst').textContent = fmtPaise(gst.sgstPaise);
      }

      const refundRow = document.getElementById('receipt-modal-refund-row');
      const refundEl = document.getElementById('receipt-modal-refund');
      if (refundRow && refundEl) {
        refundEl.textContent = refundedPaise > 0
          ? `₹${(refundedPaise / 100).toLocaleString('en-IN')}.00${refundInfo ? ` (${refundInfo})` : ''}`
          : '';
        refundRow.classList.toggle('hidden', refundedPaise <= 0);
        refundRow.classList.toggle('flex', refundedPaise > 0);
      }

      document.getElementById('receipt-modal-void-banner')?.classList.toggle('hidden', !isVoid);

      receiptModal?.classList.remove('hidden');
    });
  });

  // Member Cancel / Refund Request modal handlers
  const cancelModal = document.getElementById('modal-portal-cancel-req');
  document.querySelectorAll('.btn-open-portal-cancel').forEach(btn => {
    btn.addEventListener('click', () => {
      document.getElementById('cancel-req-sub-id').value = btn.getAttribute('data-sub-id') || '';
      document.getElementById('cancel-req-is-upcoming').value = btn.getAttribute('data-upcoming') || '1';
      document.getElementById('cancel-req-plan-name').textContent = btn.getAttribute('data-plan-name') || 'Plan';
      document.getElementById('cancel-req-plan-dates').textContent = btn.getAttribute('data-dates') || '';
      cancelModal?.classList.remove('hidden');
    });
  });

  document.getElementById('form-portal-cancel-req')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const memberId = document.getElementById('portal-chat-member-id')?.value;
    const subId = document.getElementById('cancel-req-sub-id')?.value || '';
    const upcoming = document.getElementById('cancel-req-is-upcoming')?.value === '1';
    const planName = document.getElementById('cancel-req-plan-name')?.textContent || 'Plan';
    const dates = document.getElementById('cancel-req-plan-dates')?.textContent || '';
    const reason = document.getElementById('cancel-req-reason')?.value || 'Requested cancellation';
    const note = document.getElementById('cancel-req-note')?.value?.trim() || '';
    if (!memberId) return;

    const btn = document.getElementById('btn-submit-portal-cancel-req');
    if (btn) btn.disabled = true;
    const tagParams = new URLSearchParams({
      subId,
      plan: planName,
      upcoming: upcoming ? '1' : '0',
      reason
    });
    const body = `Hi desk, please cancel ${upcoming ? 'my upcoming scheduled plan' : 'my active plan'} "${planName}" (${dates}) and process any eligible refund.\nReason: ${reason}${note ? `\nNote: ${note}` : ''}\n[POS_CANCEL:${tagParams.toString()}]`;
    try {
      await store.sendMessage({ memberId, body });
      cancelModal?.classList.add('hidden');
      _portalActiveTab = 'messages';
      showToast('Cancellation & refund request sent to gym owner!', 'info');
      window.fitpulseRefreshView?.();
    } catch (err) {
      showToast(err.message || 'Could not send request.', 'error');
      if (btn) btn.disabled = false;
    }
  });

  document.getElementById('portal-chat-scroll')?.addEventListener('click', (e) => {
    if (e.target.closest('.btn-portal-goto-invoices')) {
      switchTab('invoices');
    }
  });

  document.querySelectorAll('.btn-close-portal-modal').forEach(btn => {
    btn.addEventListener('click', () => {
      renewModal?.classList.add('hidden');
      receiptModal?.classList.add('hidden');
      cancelModal?.classList.add('hidden');
    });
  });

  [renewModal, receiptModal, cancelModal].forEach(modal => {
    modal?.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.add('hidden');
    });
  });
}
