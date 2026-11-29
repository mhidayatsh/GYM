import { isLiveFirebaseConfigured } from '../config/firebase.js';
import { store } from '../services/store.js';
import { auth } from '../services/auth.js';
import { escapeHtml, buildWhatsAppLink, getAvatarFallbackDataUrl } from '../utils/media.js';

let _activeCommsTab = 'notices';
let _selectedChatMemberId = '';
let _commsKnownMsgIds = new Set();
let _commsScopeKey = '';

const PRIORITY_META = {
  urgent: { label: 'URGENT', cls: 'bg-rose-500/20 text-rose-400 border-rose-500/30', icon: 'campaign' },
  important: { label: 'IMPORTANT', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30', icon: 'notifications_active' },
  info: { label: 'INFO', cls: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30', icon: 'info' }
};

const AUDIENCE_LABELS = {
  all: 'All Members',
  active: 'Active Plans Only',
  expiring: 'Expiring / Expired'
};

function getAnnouncementsSig(announcements) {
  return announcements
    .map(a => `${a.annId}:${a.pinned ? 1 : 0}:${a.active !== false ? 1 : 0}:${a.priority}:${a.category}:${a.audience}:${a.expiresAt || ''}:${a.title}:${a.message}`)
    .join('|');
}

function getMemberListSig(members, allMessages, selectedMemberId) {
  return `${selectedMemberId || ''}::` + members.map(m => {
    const mMsgs = allMessages.filter(msg => msg.memberId === m.memberId);
    const unread = mMsgs.filter(msg => !msg.readByStaff).length;
    const last = mMsgs[mMsgs.length - 1];
    return `${m.memberId}:${unread}:${last?.msgId || ''}:${m.fullName}`;
  }).join('|');
}

function getThreadSig(memberId, threadMessages) {
  return `${memberId || ''}::` + threadMessages.map(m => `${m.msgId}:${m.createdAtMs || ''}`).join('|');
}

function renderNoticesListHtml(announcements, isOwner) {
  if (announcements.length === 0) {
    return `
      <div class="py-12 text-center text-slate-500 text-xs space-y-3">
        <span class="material-symbols-outlined text-4xl block text-slate-700">campaign</span>
        <p>No notices published yet. Publish one to notify members inside their Member Portal!</p>
        ${isOwner ? `
          <button type="button" id="btn-seed-starter-notices" class="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30">
            Load 2 Sample Gym Notices
          </button>
        ` : ''}
      </div>
    `;
  }

  return `
    <div class="space-y-3">
      ${announcements.map(ann => {
        const pm = PRIORITY_META[ann.priority] || PRIORITY_META.info;
        return `
          <div class="p-4 rounded-2xl bg-slate-950/80 border ${ann.active === false ? 'border-white/5 opacity-60' : ann.pinned ? 'border-emerald-500/30' : 'border-white/10'} transition-all">
            <div class="flex items-start justify-between gap-3 flex-wrap mb-2">
              <div class="flex items-center gap-2 flex-wrap">
                ${ann.pinned ? `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">PINNED</span>` : ''}
                <span class="px-2 py-0.5 rounded-md text-[10px] font-bold border ${pm.cls}">${pm.label}</span>
                <span class="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-800 text-slate-300">${escapeHtml(ann.category)}</span>
                <span class="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-900 text-slate-400 border border-white/5">${AUDIENCE_LABELS[ann.audience] || 'All Members'}</span>
                ${ann.active === false ? `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-800 text-slate-500">PAUSED</span>` : ''}
              </div>
              <span class="text-[10px] text-slate-500 font-mono">${escapeHtml(ann.createdAt)}</span>
            </div>

            <h4 class="text-sm font-bold text-white">${escapeHtml(ann.title)}</h4>
            <p class="text-xs text-slate-300 mt-1 leading-relaxed whitespace-pre-line break-words">${escapeHtml(ann.message)}</p>

            <div class="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-white/5 flex-wrap">
              <span class="text-[11px] text-slate-500">
                Posted by <strong class="text-slate-300">${escapeHtml(ann.createdBy)}</strong>
                ${ann.expiresAt ? ` • Expires ${escapeHtml(ann.expiresAt)}` : ''}
              </span>
              ${isOwner ? `
                <div class="flex items-center gap-1.5 flex-wrap">
                  <button type="button" class="btn-pin-notice px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300" data-id="${escapeHtml(ann.annId)}">
                    ${ann.pinned ? 'Unpin' : 'Pin'}
                  </button>
                  <button type="button" class="btn-toggle-notice px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300" data-id="${escapeHtml(ann.annId)}">
                    ${ann.active === false ? 'Resume' : 'Pause'}
                  </button>
                  <button type="button" class="btn-edit-notice px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400" data-id="${escapeHtml(ann.annId)}">
                    Edit
                  </button>
                  <button type="button" class="btn-delete-notice px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-rose-500/10 hover:bg-rose-500/20 text-rose-400" data-id="${escapeHtml(ann.annId)}">
                    Delete
                  </button>
                </div>
              ` : ''}
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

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
    const params = new URLSearchParams(reqMatch[1]);
    const planId = params.get('plan') || '';
    if (planId) req = { planId, promo: params.get('promo') || '', ref: params.get('ref') || '' };
  }
  let rec = null;
  if (recMatch) {
    const params = new URLSearchParams(recMatch[1]);
    rec = {
      type: params.get('type') || 'activated',
      plan: params.get('plan') || '',
      receiptNo: params.get('rec') || ''
    };
  }
  let cancelReq = null;
  if (cancelMatch) {
    const params = new URLSearchParams(cancelMatch[1]);
    cancelReq = {
      subId: params.get('subId') || '',
      plan: params.get('plan') || '',
      upcoming: params.get('upcoming') === '1',
      reason: params.get('reason') || ''
    };
  }
  return { cleanBody, req, rec, cancelReq };
}

function renderChatMemberListHtml(members, allMessages, selectedMemberId, primaryColor) {
  return members.map(m => {
    const mMsgs = allMessages.filter(msg => msg.memberId === m.memberId);
    const unread = mMsgs.filter(msg => !msg.readByStaff).length;
    const last = mMsgs[mMsgs.length - 1];
    const lastPreview = last ? parsePosRequestTag(last.body).cleanBody : '';
    const isSel = selectedMemberId && m.memberId === selectedMemberId;
    return `
      <button type="button" class="btn-select-chat-member w-full p-3 text-left flex items-center gap-3 hover:bg-slate-800/50 transition-colors ${isSel ? 'bg-emerald-500/10 border-l-2 border-emerald-400' : ''}" data-member-id="${escapeHtml(m.memberId)}" data-search="${escapeHtml((m.fullName + ' ' + m.memberId + ' ' + m.phone).toLowerCase())}">
        <img src="${escapeHtml(m.photoUrl || getAvatarFallbackDataUrl(m.fullName, primaryColor))}" class="w-9 h-9 rounded-full object-cover border border-white/10 shrink-0" alt="" />
        <div class="flex-1 min-w-0">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-bold text-white truncate">${escapeHtml(m.fullName)}</span>
            ${unread > 0 ? `<span class="px-1.5 py-0.5 rounded-full text-[9px] font-black bg-rose-500 text-white shrink-0">${unread}</span>` : ''}
          </div>
          <div class="text-[11px] text-slate-400 truncate mt-0.5">
            ${last ? escapeHtml(lastPreview) : `${escapeHtml(m.memberId)} • Start conversation`}
          </div>
        </div>
      </button>
    `;
  }).join('');
}

function renderCommsThreadHtml(threadMessages, selectedMember) {
  if (!selectedMember || threadMessages.length === 0) {
    return `
      <div class="py-12 sm:py-16 text-center text-slate-500 text-xs">
        <span class="material-symbols-outlined text-4xl block mb-2 text-slate-700">mark_chat_unread</span>
        No messages with ${escapeHtml(selectedMember?.fullName || 'this member')} yet. Send a greeting, schedule reminder, or fee follow-up below.
      </div>
    `;
  }

  const plans = store.getPlans();
  const isOwner = auth.isOwner();
  const isTrainer = auth.isTrainer();

  return threadMessages.map(msg => {
    const isStaffMsg = msg.senderRole !== 'member';
    const parsed = parsePosRequestTag(msg.body);
    let actionCardHtml = '';

    if (parsed.req && !isStaffMsg) {
      const reqPlan = plans.find(p => p.planId === parsed.req.planId);
      const billingParams = new URLSearchParams({
        member: selectedMember.memberId,
        plan: parsed.req.planId
      });
      if (parsed.req.promo) billingParams.set('promo', parsed.req.promo);
      if (parsed.req.ref) billingParams.set('ref', parsed.req.ref);
      const billingHref = `#/billing?${billingParams.toString()}`;

      actionCardHtml = `
        <div class="mt-2.5 p-2.5 rounded-xl bg-slate-900/90 border border-emerald-500/30 space-y-2">
          <div class="flex items-center justify-between gap-2 flex-wrap text-[11px]">
            <span class="font-bold text-emerald-400 inline-flex items-center gap-1">
              <span class="material-symbols-outlined text-sm">workspace_premium</span>
              <span>${escapeHtml(reqPlan?.name || 'Membership Plan')}</span>
            </span>
            <div class="flex items-center gap-1.5 flex-wrap">
              ${parsed.req.promo ? `<span class="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-mono text-[10px] font-bold">${escapeHtml(parsed.req.promo)}</span>` : ''}
              ${parsed.req.ref ? `<span class="px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-mono text-[10px]">UTR: ${escapeHtml(parsed.req.ref)}</span>` : `<span class="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px]">Pay at Desk</span>`}
            </div>
          </div>
          ${isTrainer ? `
            <div class="w-full py-1.5 px-3 rounded-lg text-[11px] font-semibold bg-slate-800 text-amber-300 border border-amber-500/20 text-center">
              Front-Desk POS Billing Action Required
            </div>
          ` : `
            <a href="${billingHref}" class="w-full py-1.5 px-3 rounded-lg text-[11px] font-extrabold bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center justify-center gap-1.5 transition-colors">
              <span class="material-symbols-outlined text-sm">point_of_sale</span>
              <span>Collect / Activate in POS Billing →</span>
            </a>
          `}
        </div>
      `;
    } else if (parsed.cancelReq && !isStaffMsg) {
      const manageHref = `#/members?member=${encodeURIComponent(selectedMember.memberId)}&manageSubs=1`;
      actionCardHtml = `
        <div class="mt-2.5 p-2.5 rounded-xl bg-slate-900/90 border border-rose-500/30 space-y-2">
          <div class="flex items-center justify-between gap-2 flex-wrap text-[11px]">
            <span class="font-bold text-rose-400 inline-flex items-center gap-1">
              <span class="material-symbols-outlined text-sm">cancel</span>
              <span>Cancel Request: ${escapeHtml(parsed.cancelReq.plan || 'Plan')}</span>
            </span>
            <span class="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-bold">
              ${parsed.cancelReq.upcoming ? 'SCHEDULED PLAN' : 'CURRENT PLAN'}
            </span>
          </div>
          ${isOwner ? `
            <a href="${manageHref}" class="w-full py-1.5 px-3 rounded-lg text-[11px] font-extrabold bg-rose-500 hover:bg-rose-400 text-white flex items-center justify-center gap-1.5 transition-colors">
              <span class="material-symbols-outlined text-sm">manage_accounts</span>
              <span>Review, Cancel &amp; Refund in Profile →</span>
            </a>
          ` : `
            <div class="w-full py-1.5 px-3 rounded-lg text-[11px] font-semibold bg-slate-800 text-rose-300 border border-rose-500/20 text-center">
              Gym Owner Approval Required
            </div>
          `}
        </div>
      `;
    } else if (parsed.rec && isStaffMsg) {
      actionCardHtml = `
        <div class="mt-2 pt-1.5 border-t border-white/10 text-[10px] flex items-center gap-1.5 flex-wrap text-emerald-300 font-semibold">
          <span class="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/30 font-mono">
            ${parsed.rec.receiptNo ? `Auto-Sent • ${escapeHtml(parsed.rec.receiptNo)}` : 'Auto Confirmation Sent'}
          </span>
        </div>
      `;
    }

    return `
      <div class="flex ${isStaffMsg ? 'justify-end' : 'justify-start'}">
        <div class="max-w-[90%] sm:max-w-[80%] rounded-2xl px-3 sm:px-4 py-2.5 text-xs ${isStaffMsg ? 'bg-emerald-500/15 border border-emerald-500/30 text-white rounded-br-sm' : 'bg-slate-800 border border-white/10 text-slate-100 rounded-bl-sm'}">
          <div class="flex items-center justify-between gap-2 sm:gap-3 text-[10px] mb-1 flex-wrap ${isStaffMsg ? 'text-emerald-300' : 'text-cyan-400'} font-bold">
            <span>${escapeHtml(msg.senderName)} (${isStaffMsg ? 'Gym Team' : 'Member'})</span>
            <span class="text-slate-500 font-mono font-normal">${escapeHtml(msg.createdAt)}</span>
          </div>
          <div class="leading-relaxed whitespace-pre-line break-words">${escapeHtml(parsed.cleanBody)}</div>
          ${actionCardHtml}
        </div>
      </div>
    `;
  }).join('');
}

export function syncCommunicationsLive() {
  const noticesEl = document.getElementById('comms-notices-list');
  const memberListEl = document.getElementById('chat-member-list');
  const threadEl = document.getElementById('comms-thread-scroll');
  if (!noticesEl && !memberListEl && !threadEl) return;

  const gym = store.getActiveGym();
  const isOwner = auth.isOwner();
  const members = store.getMembers();
  const announcements = store.getAnnouncements({ includeInactive: true });
  const allMessages = store.getMessages();
  const unreadTotal = store.getUnreadMessagesCount(auth.getCurrentRole());

  const scopeKey = gym?.gymId || '';
  if (_commsScopeKey !== scopeKey) {
    _commsScopeKey = scopeKey;
    _commsKnownMsgIds = new Set(allMessages.map(m => m.msgId));
  }

  const activeAnnCount = announcements.filter(a => a.active !== false).length;
  const tabNoticesCountEl = document.getElementById('comms-tab-notices-count');
  if (tabNoticesCountEl) tabNoticesCountEl.textContent = String(activeAnnCount);

  const tabUnreadBadgeEl = document.getElementById('comms-tab-unread-badge');
  if (tabUnreadBadgeEl) {
    tabUnreadBadgeEl.textContent = String(unreadTotal);
    tabUnreadBadgeEl.classList.toggle('hidden', unreadTotal <= 0);
  }

  const noticesTotalEl = document.getElementById('comms-notices-total');
  if (noticesTotalEl) noticesTotalEl.textContent = `${announcements.length} total`;

  if (noticesEl) {
    const nextAnnSig = getAnnouncementsSig(announcements);
    if (noticesEl.dataset.sig !== nextAnnSig) {
      noticesEl.innerHTML = renderNoticesListHtml(announcements, isOwner);
      noticesEl.dataset.sig = nextAnnSig;
    }
  }

  if (members.length > 0 && !_selectedChatMemberId) {
    _selectedChatMemberId = members[0].memberId;
  }
  const selectedMember = members.find(m => m.memberId === _selectedChatMemberId) || members[0] || null;
  const threadMessages = selectedMember ? allMessages.filter(m => m.memberId === selectedMember.memberId) : [];

  // Notify staff if a member message arrived while looking elsewhere
  if (!isLiveFirebaseConfigured() || store.liveHydrated) {
    const viewingActiveThread = _activeCommsTab === 'messages' && Boolean(selectedMember);
    allMessages.forEach(msg => {
      if (!_commsKnownMsgIds.has(msg.msgId)) {
        _commsKnownMsgIds.add(msg.msgId);
        if (msg.senderRole === 'member' && (!viewingActiveThread || msg.memberId !== selectedMember.memberId)) {
          window.showToast?.(`💬 Message from ${msg.memberName || msg.memberId}`, 'info', 4000);
        }
      }
    });
  }

  if (memberListEl) {
    const nextListSig = getMemberListSig(members, allMessages, selectedMember?.memberId);
    if (memberListEl.dataset.sig !== nextListSig) {
      memberListEl.innerHTML = renderChatMemberListHtml(members, allMessages, selectedMember?.memberId, gym.branding?.primaryColor);
      memberListEl.dataset.sig = nextListSig;
      const searchQ = document.getElementById('chat-member-search')?.value?.toLowerCase() || '';
      if (searchQ) {
        memberListEl.querySelectorAll('.btn-select-chat-member').forEach(row => {
          row.style.display = (row.dataset.search || '').includes(searchQ) ? '' : 'none';
        });
      }
    }
  }

  if (threadEl && selectedMember) {
    const nextThreadSig = getThreadSig(selectedMember.memberId, threadMessages);
    if (threadEl.dataset.sig !== nextThreadSig) {
      threadEl.innerHTML = renderCommsThreadHtml(threadMessages, selectedMember);
      threadEl.dataset.sig = nextThreadSig;
      threadEl.scrollTop = threadEl.scrollHeight;
    }
    if (_activeCommsTab === 'messages' && threadMessages.some(m => !m.readByStaff)) {
      store.markConversationRead(selectedMember.memberId, auth.getCurrentRole());
    }
  } else if (members.length > 0 && _activeCommsTab === 'messages' && !threadEl) {
    window.fitpulseRefreshView?.();
  }
}

export function renderCommunications() {
  const gym = store.getActiveGym();
  const isOwner = auth.isOwner();
  const members = store.getMembers();
  const announcements = store.getAnnouncements({ includeInactive: true });
  const unreadTotal = store.getUnreadMessagesCount(auth.getCurrentRole());

  // Parse hash query params if coming via deep-link (#/communications?tab=messages&member=IFF-00214)
  const hashParts = window.location.hash.split('?');
  if (hashParts[1]) {
    const params = new URLSearchParams(hashParts[1]);
    if (params.get('tab')) _activeCommsTab = params.get('tab');
    if (params.get('member')) {
      _selectedChatMemberId = params.get('member');
      _activeCommsTab = 'messages';
    }
  }

  if (!_selectedChatMemberId && members.length > 0) {
    // Prefer member with unread messages first, else first member
    const allMsgs = store.getMessages();
    const withUnread = members.find(m => allMsgs.some(msg => msg.memberId === m.memberId && !msg.readByStaff));
    _selectedChatMemberId = (withUnread || members[0]).memberId;
  }

  const allMessages = store.getMessages();
  _commsScopeKey = gym?.gymId || '';
  _commsKnownMsgIds = new Set(allMessages.map(m => m.msgId));

  const selectedMember = members.find(m => m.memberId === _selectedChatMemberId) || members[0] || null;
  const threadMessages = selectedMember ? allMessages.filter(m => m.memberId === selectedMember.memberId) : [];

  if (selectedMember && _activeCommsTab === 'messages' && threadMessages.some(m => !m.readByStaff)) {
    store.markConversationRead(selectedMember.memberId, auth.getCurrentRole());
  }

  return `
    <div class="flex flex-col w-full gap-6 pb-12 animate-fadeIn">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 rounded-2xl bg-slate-900 border border-white/5 shadow-lg">
        <div>
          <h1 class="text-lg sm:text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <span class="material-symbols-outlined text-emerald-400">forum</span>
            <span>Member Notices &amp; Direct Inbox</span>
          </h1>
          <p class="text-xs text-slate-400 mt-0.5">
            Broadcast facility announcements and message members 1-on-1 for <strong class="text-white">${escapeHtml(gym.gymName)}</strong>
          </p>
        </div>

        <div class="flex items-center gap-1.5 sm:gap-2 bg-slate-950 p-1 rounded-xl border border-white/10 w-full sm:w-auto">
          <button type="button" class="btn-comms-tab flex-1 sm:flex-none text-center justify-center px-3 sm:px-4 py-2 rounded-lg text-xs font-bold transition-all ${_activeCommsTab === 'notices' ? 'bg-emerald-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'}" data-tab="notices">
            Facility Notices (<span id="comms-tab-notices-count">${announcements.filter(a => a.active !== false).length}</span>)
          </button>
          <button type="button" class="btn-comms-tab flex-1 sm:flex-none text-center justify-center px-3 sm:px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${_activeCommsTab === 'messages' ? 'bg-emerald-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'}" data-tab="messages">
            <span>Direct Chat</span>
            <span id="comms-tab-unread-badge" class="${unreadTotal > 0 ? '' : 'hidden '}px-1.5 py-0.5 rounded-full text-[10px] font-black bg-rose-500 text-white">${unreadTotal}</span>
          </button>
        </div>
      </div>

      <!-- TAB 1: NOTICES & BROADCASTS -->
      <div id="comms-panel-notices" class="${_activeCommsTab === 'notices' ? '' : 'hidden'} space-y-6">
        <div class="grid grid-cols-1 ${isOwner ? 'lg:grid-cols-12' : ''} gap-4 sm:gap-6">
          ${isOwner ? `
            <!-- Publish Notice Composer -->
            <div class="lg:col-span-5 bg-slate-900 border border-white/10 rounded-2xl p-4 sm:p-6 shadow-xl h-fit">
              <div class="flex items-center justify-between pb-3 border-b border-white/5 mb-4">
                <h3 class="text-base font-bold text-white flex items-center gap-2">
                  <span class="material-symbols-outlined text-emerald-400">campaign</span>
                  <span>Publish Member Notice</span>
                </h3>
                <span class="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-bold shrink-0">Live Portal Sync</span>
              </div>

              <form id="form-publish-notice" class="flex flex-col gap-3.5 text-xs">
                <input type="hidden" id="notice-edit-id" value="" />
                <div>
                  <label class="block text-slate-300 font-semibold mb-1">Notice Headline *</label>
                  <input type="text" id="notice-title" required maxlength="120" placeholder="e.g. Republic Day Schedule / New Batch Timings" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white focus:outline-none focus:border-emerald-500" />
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label class="block text-slate-300 font-semibold mb-1">Category</label>
                    <select id="notice-category" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white focus:outline-none focus:border-emerald-500">
                      <option value="General">General</option>
                      <option value="Schedule">Schedule / Timings</option>
                      <option value="Offer">Offer / Event</option>
                      <option value="Maintenance">Maintenance</option>
                      <option value="Holiday">Holiday Notice</option>
                    </select>
                  </div>
                  <div>
                    <label class="block text-slate-300 font-semibold mb-1">Priority</label>
                    <select id="notice-priority" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white focus:outline-none focus:border-emerald-500">
                      <option value="info">Standard Info</option>
                      <option value="important">Important Alert</option>
                      <option value="urgent">Urgent Notice</option>
                    </select>
                  </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label class="block text-slate-300 font-semibold mb-1">Target Audience</label>
                    <select id="notice-audience" class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white focus:outline-none focus:border-emerald-500">
                      <option value="all">All Members</option>
                      <option value="active">Active Plans Only</option>
                      <option value="expiring">Expiring / Expired Only</option>
                    </select>
                  </div>
                  <div>
                    <label class="block text-slate-300 font-semibold mb-1">Auto-Hide After (Optional)</label>
                    <input type="date" id="notice-expiry" class="w-full px-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-white focus:outline-none focus:border-emerald-500" />
                  </div>
                </div>

                <div>
                  <label class="block text-slate-300 font-semibold mb-1">Announcement Message *</label>
                  <textarea id="notice-message" required rows="4" maxlength="1500" placeholder="Write clear instructions, timings, holiday details, or renewal offers for your members..." class="w-full px-3 py-2.5 bg-slate-950 border border-white/10 rounded-xl text-white focus:outline-none focus:border-emerald-500"></textarea>
                </div>

                <label class="flex items-center gap-2 text-slate-300 cursor-pointer select-none">
                  <input type="checkbox" id="notice-pinned" class="rounded bg-slate-950 border-white/20 text-emerald-500" />
                  <span>Pin this notice at the top of Member Portal Home</span>
                </label>

                <div class="flex items-center gap-2 pt-2">
                  <button type="submit" id="btn-submit-notice" class="flex-1 py-3 rounded-xl text-xs font-extrabold bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-500/20 transition-all">
                    Broadcast Notice Now
                  </button>
                  <button type="button" id="btn-cancel-edit-notice" class="hidden px-4 py-3 rounded-xl text-xs font-semibold bg-slate-800 text-slate-300">
                    Cancel Edit
                  </button>
                </div>
              </form>
            </div>
          ` : ''}

          <!-- Notices Feed -->
          <div class="${isOwner ? 'lg:col-span-7' : ''} bg-slate-900 border border-white/10 rounded-2xl p-4 sm:p-6 shadow-xl flex flex-col gap-4">
            <div class="flex items-center justify-between pb-3 border-b border-white/5">
              <h3 class="text-base font-bold text-white">Published Facility Notices</h3>
              <span id="comms-notices-total" class="text-xs text-slate-400">${announcements.length} total</span>
            </div>

            <div id="comms-notices-list" data-sig="${escapeHtml(getAnnouncementsSig(announcements))}">
              ${renderNoticesListHtml(announcements, isOwner)}
            </div>
          </div>
        </div>
      </div>

      <!-- TAB 2: 1-ON-1 MEMBER CHAT -->
      <div id="comms-panel-messages" class="${_activeCommsTab === 'messages' ? '' : 'hidden'}">
        ${members.length === 0 ? `
          <div class="p-10 rounded-2xl bg-slate-900 border border-white/10 text-center text-xs text-slate-400">
            <span class="material-symbols-outlined text-4xl text-slate-600 block mb-2">chat_bubble_outline</span>
            Enroll members first to message them directly.
          </div>
        ` : `
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:min-h-[560px]">
            <!-- Left: Conversations Sidebar -->
            <div class="lg:col-span-4 bg-slate-900 border border-white/10 rounded-2xl flex flex-col overflow-hidden">
              <div class="p-3 border-b border-white/5">
                <div class="relative">
                  <span class="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-base">search</span>
                  <input type="text" id="chat-member-search" placeholder="Search member thread..." class="w-full pl-9 pr-3 py-2 bg-slate-950 border border-white/10 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500" />
                </div>
              </div>
              <div id="chat-member-list" data-sig="${escapeHtml(getMemberListSig(members, allMessages, selectedMember?.memberId))}" class="divide-y divide-white/5 overflow-y-auto max-h-52 lg:max-h-[520px] flex-1">
                ${renderChatMemberListHtml(members, allMessages, selectedMember?.memberId, gym.branding?.primaryColor)}
              </div>
            </div>

            <!-- Right: Active Thread -->
            <div class="lg:col-span-8 bg-slate-900 border border-white/10 rounded-2xl flex flex-col overflow-hidden">
              ${selectedMember ? `
                <!-- Thread Header -->
                <div class="p-3 sm:p-4 border-b border-white/5 bg-slate-950/60 flex items-center justify-between gap-3 flex-wrap">
                  <div class="flex items-center gap-2.5 sm:gap-3 min-w-0">
                    <img src="${escapeHtml(selectedMember.photoUrl || getAvatarFallbackDataUrl(selectedMember.fullName, gym.branding?.primaryColor))}" class="w-10 h-10 rounded-full object-cover border border-emerald-500/30 shrink-0" alt="" />
                    <div class="min-w-0">
                      <div class="text-sm font-bold text-white truncate">${escapeHtml(selectedMember.fullName)} <span class="text-xs font-mono text-emerald-400 font-normal">(${escapeHtml(selectedMember.memberId)})</span></div>
                      <div class="text-[11px] text-slate-400 truncate">
                        ${escapeHtml(selectedMember.phone)} • ${selectedMember.currentSubscription ? `${escapeHtml(selectedMember.currentSubscription.planName)} (${selectedMember.currentSubscription.status})` : 'No Active Plan'}
                      </div>
                    </div>
                  </div>
                  <div class="flex items-center gap-2">
                    ${selectedMember.phone ? `
                      <a href="tel:${escapeHtml(selectedMember.phone)}" class="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-white/10 flex items-center gap-1">
                        <span class="material-symbols-outlined text-sm text-cyan-400">call</span>
                        Call
                      </a>
                      <a href="${buildWhatsAppLink(selectedMember.phone, `Hi ${selectedMember.fullName}, message from ${gym.gymName}:`)}" target="_blank" rel="noopener noreferrer" class="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                        <span class="material-symbols-outlined text-sm">chat</span>
                        WhatsApp
                      </a>
                    ` : ''}
                  </div>
                </div>

                <!-- Messages Feed -->
                <div id="comms-thread-scroll" data-sig="${escapeHtml(getThreadSig(selectedMember.memberId, threadMessages))}" class="flex-1 p-3 sm:p-4 space-y-3 overflow-y-auto min-h-[220px] max-h-[360px] sm:max-h-[420px] bg-slate-950/30">
                  ${renderCommsThreadHtml(threadMessages, selectedMember)}
                </div>

                <!-- Quick Templates + Composer -->
                <div class="p-3 border-t border-white/5 bg-slate-950/60 space-y-2.5">
                  <div class="flex items-center gap-1.5 overflow-x-auto pb-1">
                    <span class="text-[10px] uppercase font-bold text-slate-500 shrink-0 mr-1">Quick Templates:</span>
                    <button type="button" class="btn-msg-template px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-300 shrink-0" data-text="Hi ${escapeHtml(selectedMember.fullName)}, reminder that your gym membership fee/renewal is due soon. Please visit front desk at your convenience!">Fee Reminder</button>
                    <button type="button" class="btn-msg-template px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-300 shrink-0" data-text="Hi ${escapeHtml(selectedMember.fullName)}, welcome to ${escapeHtml(gym.gymName)}! Use your Member Portal QR Pass for daily gate check-in.">Welcome Note</button>
                    <button type="button" class="btn-msg-template px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-300 shrink-0" data-text="Hi ${escapeHtml(selectedMember.fullName)}, we noticed you haven't checked in recently. Everything good with your training schedule?">Check-In Follow Up</button>
                  </div>
                  <form id="form-send-direct-msg" class="flex items-center gap-2">
                    <input type="hidden" id="chat-target-member-id" value="${escapeHtml(selectedMember.memberId)}" />
                    <input type="text" id="chat-message-input" required maxlength="1500" placeholder="Type a personal message to ${escapeHtml(selectedMember.fullName)}..." class="flex-1 min-w-0 px-3 sm:px-4 py-2.5 bg-slate-900 border border-white/10 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500" />
                    <button type="submit" class="px-4 sm:px-5 py-2.5 rounded-xl text-xs font-extrabold bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center gap-1.5 transition-all shrink-0">
                      <span class="material-symbols-outlined text-base">send</span>
                      <span>Send</span>
                    </button>
                  </form>
                </div>
              ` : ''}
            </div>
          </div>
        `}
      </div>
    </div>
  `;
}

export function initCommunicationsEvents() {
  // Switch top tabs cleanly
  document.querySelectorAll('.btn-comms-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      _activeCommsTab = btn.dataset.tab || 'notices';
      if (window.location.hash.includes('?')) {
        window.history.replaceState(null, '', '#/communications');
      }
      window.fitpulseRefreshView?.();
    });
  });

  // Auto-scroll chat feed
  const threadEl = document.getElementById('comms-thread-scroll');
  if (threadEl) threadEl.scrollTop = threadEl.scrollHeight;

  // Publish / Edit Notice form
  const noticeForm = document.getElementById('form-publish-notice');
  const cancelEditBtn = document.getElementById('btn-cancel-edit-notice');

  const resetNoticeForm = () => {
    if (!noticeForm) return;
    noticeForm.reset();
    document.getElementById('notice-edit-id').value = '';
    const submitBtn = document.getElementById('btn-submit-notice');
    if (submitBtn) submitBtn.textContent = 'Broadcast Notice Now';
    cancelEditBtn?.classList.add('hidden');
  };

  cancelEditBtn?.addEventListener('click', resetNoticeForm);

  noticeForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = document.getElementById('btn-submit-notice');
    const editId = document.getElementById('notice-edit-id')?.value;
    const title = document.getElementById('notice-title')?.value?.trim();
    const category = document.getElementById('notice-category')?.value || 'General';
    const priority = document.getElementById('notice-priority')?.value || 'info';
    const audience = document.getElementById('notice-audience')?.value || 'all';
    const expiresAt = document.getElementById('notice-expiry')?.value || '';
    const message = document.getElementById('notice-message')?.value?.trim();
    const pinned = Boolean(document.getElementById('notice-pinned')?.checked);

    if (!title || !message) {
      showToast('Notice headline and message are required.', 'warning');
      return;
    }

    const origText = submitBtn?.textContent;
    if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Publishing...'; }

    try {
      if (editId) {
        await store.updateAnnouncement(editId, { title, category, priority, audience, expiresAt, message, pinned });
        showToast('Notice updated successfully!', 'success');
      } else {
        await store.addAnnouncement({ title, category, priority, audience, expiresAt, message, pinned });
        showToast(`Notice "${title}" published to Member Portals!`, 'success');
      }
      resetNoticeForm();
      syncCommunicationsLive();
    } catch (err) {
      showToast(err.message || 'Could not save notice.', 'error');
      if (submitBtn) { submitBtn.textContent = origText; }
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  // Delegated click handler on notices list (supports live-synced DOM updates)
  document.getElementById('comms-notices-list')?.addEventListener('click', async (e) => {
    const seedBtn = e.target.closest('#btn-seed-starter-notices');
    if (seedBtn) {
      seedBtn.disabled = true;
      try {
        const count = await store.seedStarterNoticesForActiveGym();
        showToast(`Added ${count} starter notices to ${store.getActiveGym().gymName}!`, 'success');
        syncCommunicationsLive();
      } catch (err) {
        showToast(err.message || 'Failed to add starter notices.', 'error');
        seedBtn.disabled = false;
      }
      return;
    }

    const pinBtn = e.target.closest('.btn-pin-notice');
    if (pinBtn) {
      const id = pinBtn.dataset.id;
      const ann = store.getAnnouncements({ includeInactive: true }).find(a => a.annId === id);
      if (!ann) return;
      try {
        await store.updateAnnouncement(id, { pinned: !ann.pinned });
        showToast(ann.pinned ? 'Notice unpinned.' : 'Notice pinned to top!', 'info');
        syncCommunicationsLive();
      } catch (err) {
        showToast(err.message || 'Could not update pin state.', 'error');
      }
      return;
    }

    const toggleBtn = e.target.closest('.btn-toggle-notice');
    if (toggleBtn) {
      const id = toggleBtn.dataset.id;
      const ann = store.getAnnouncements({ includeInactive: true }).find(a => a.annId === id);
      if (!ann) return;
      const nextActive = ann.active === false;
      try {
        await store.updateAnnouncement(id, { active: nextActive });
        showToast(nextActive ? 'Notice resumed and visible to members.' : 'Notice paused.', 'info');
        syncCommunicationsLive();
      } catch (err) {
        showToast(err.message || 'Could not toggle notice.', 'error');
      }
      return;
    }

    const editBtn = e.target.closest('.btn-edit-notice');
    if (editBtn) {
      const id = editBtn.dataset.id;
      const ann = store.getAnnouncements({ includeInactive: true }).find(a => a.annId === id);
      if (!ann) return;
      document.getElementById('notice-edit-id').value = ann.annId;
      document.getElementById('notice-title').value = ann.title;
      document.getElementById('notice-category').value = ann.category || 'General';
      document.getElementById('notice-priority').value = ann.priority || 'info';
      document.getElementById('notice-audience').value = ann.audience || 'all';
      document.getElementById('notice-expiry').value = ann.expiresAt || '';
      document.getElementById('notice-message').value = ann.message;
      document.getElementById('notice-pinned').checked = Boolean(ann.pinned);
      const submitBtn = document.getElementById('btn-submit-notice');
      if (submitBtn) submitBtn.textContent = 'Save Notice Changes';
      cancelEditBtn?.classList.remove('hidden');
      document.getElementById('notice-title')?.focus();
      return;
    }

    const delBtn = e.target.closest('.btn-delete-notice');
    if (delBtn) {
      const id = delBtn.dataset.id;
      const ok = await window.showConfirmModal?.({
        title: 'Delete Announcement',
        message: 'Remove this notice permanently from all Member Portals?',
        confirmLabel: 'Delete Notice',
        dangerous: true
      });
      if (!ok) return;
      try {
        await store.deleteAnnouncement(id);
        showToast('Notice deleted.', 'info');
        syncCommunicationsLive();
      } catch (err) {
        showToast(err.message || 'Could not delete notice.', 'error');
      }
    }
  });

  // Search member threads
  document.getElementById('chat-member-search')?.addEventListener('input', (e) => {
    const q = e.target.value.toLowerCase();
    document.querySelectorAll('.btn-select-chat-member').forEach(row => {
      row.style.display = (row.dataset.search || '').includes(q) ? '' : 'none';
    });
  });

  // Delegated member thread switch (supports live-synced DOM updates)
  document.getElementById('chat-member-list')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.btn-select-chat-member');
    if (!btn) return;
    _selectedChatMemberId = btn.dataset.memberId;
    _activeCommsTab = 'messages';
    if (window.location.hash.includes('?')) {
      window.history.replaceState(null, '', '#/communications');
    }
    window.fitpulseRefreshView?.();
  });

  // Quick templates
  document.querySelectorAll('.btn-msg-template').forEach(btn => {
    btn.addEventListener('click', () => {
      const input = document.getElementById('chat-message-input');
      if (input) {
        input.value = btn.dataset.text || '';
        input.focus();
      }
    });
  });

  // Send direct message without losing focus/scroll
  document.getElementById('form-send-direct-msg')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    const submitBtn = formEl?.querySelector('button[type="submit"]');
    const memberId = document.getElementById('chat-target-member-id')?.value;
    const input = document.getElementById('chat-message-input');
    const body = input?.value?.trim();
    if (!memberId || !body) return;

    if (submitBtn) submitBtn.disabled = true;
    try {
      await store.sendMessage({ memberId, body });
      if (input) input.value = '';
      syncCommunicationsLive();
      input?.focus();
    } catch (err) {
      showToast(err.message || 'Could not send message.', 'error');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
}
