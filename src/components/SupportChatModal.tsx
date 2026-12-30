import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Headphones,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import {
  SUPPORT_TOPIC_CHIPS,
  SupportMessage,
  buildInitialSupportMessage,
  formatSupportTime,
  generateSupportAutoReply,
  generateTicketRef,
} from '../utils/supportBot';
import {
  subscribeMySupportTickets,
  upsertSupportTicket,
} from '../lib/firestoreService';

interface SupportChatModalProps {
  open: boolean;
  onClose: () => void;
  userRole: 'customer' | 'driver';
  userName?: string;
  userEmail?: string;
  firebaseUid?: string | null;
  emailVerified?: boolean;
  onNotify?: (msg: string) => void;
}

interface StoredSupportThread {
  ticketRef: string;
  ticketId: string;
  topic: string;
  messages: SupportMessage[];
}

function getSupportStorageKey(uid?: string | null): string {
  return `biddrive_support_chat_v1_${uid || 'guest'}`;
}

function createFreshThread(
  userRole: 'customer' | 'driver',
  uid?: string | null
): StoredSupportThread {
  const ticketRef = generateTicketRef();
  const safeUid = (uid || 'guest').replace(/[^a-zA-Z0-9_-]/g, '_');
  const ticketId = `ticket_${safeUid}_${ticketRef.toLowerCase().replace(/[^a-z0-9_]/g, '')}`;
  return {
    ticketRef,
    ticketId,
    topic: 'general',
    messages: [buildInitialSupportMessage(ticketRef, userRole)],
  };
}

function loadStoredThread(
  uid: string | null | undefined,
  userRole: 'customer' | 'driver'
): StoredSupportThread {
  try {
    const raw = window.localStorage.getItem(getSupportStorageKey(uid));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredSupportThread>;
      if (
        typeof parsed.ticketRef === 'string' &&
        parsed.ticketRef &&
        Array.isArray(parsed.messages) &&
        parsed.messages.length > 0
      ) {
        const safeUid = (uid || 'guest').replace(/[^a-zA-Z0-9_-]/g, '_');
        return {
          ticketRef: parsed.ticketRef,
          ticketId:
            typeof parsed.ticketId === 'string' && parsed.ticketId
              ? parsed.ticketId
              : `ticket_${safeUid}_${parsed.ticketRef.toLowerCase().replace(/[^a-z0-9_]/g, '')}`,
          topic: typeof parsed.topic === 'string' ? parsed.topic : 'general',
          messages: parsed.messages,
        };
      }
    }
  } catch {
    // Ignore storage errors
  }
  return createFreshThread(userRole, uid);
}

export function SupportChatModal({
  open,
  onClose,
  userRole,
  userName,
  userEmail,
  firebaseUid,
  emailVerified,
  onNotify,
}: SupportChatModalProps) {
  const [thread, setThread] = useState<StoredSupportThread>(() =>
    loadStoredThread(firebaseUid, userRole)
  );
  const [draft, setDraft] = useState('');
  const [isTyping, setIsTyping] = useState(false);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);
  const prevUidRef = useRef<string | null | undefined>(firebaseUid);
  const threadRef = useRef<StoredSupportThread>(thread);
  threadRef.current = thread;

  // Reload user-scoped stored thread if authenticated UID changes
  useEffect(() => {
    if (prevUidRef.current !== firebaseUid) {
      prevUidRef.current = firebaseUid;
      const loaded = loadStoredThread(firebaseUid, userRole);
      threadRef.current = loaded;
      setThread(loaded);
    }
  }, [firebaseUid, userRole]);

  // Persist thread to localStorage whenever it updates
  useEffect(() => {
    try {
      window.localStorage.setItem(
        getSupportStorageKey(firebaseUid),
        JSON.stringify(thread)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [thread, firebaseUid]);

  // Subscribe to cloud supportTickets for real-time Admin replies when signed in
  useEffect(() => {
    if (!firebaseUid || !emailVerified) return;
    const unsub = subscribeMySupportTickets(firebaseUid, (tickets) => {
      if (tickets.length === 0) return;
      setThread((curr) => {
        const matched = tickets.find(
          (t) => t.id === curr.ticketId || t.ticketRef === curr.ticketRef
        );
        if (!matched || matched.messages.length === 0) return curr;
        // Merge any messages from Firestore (such as Admin replies) missing locally
        const existingIds = new Set(curr.messages.map((m) => m.id));
        const incomingNew = matched.messages.filter((m) => !existingIds.has(m.id));
        if (incomingNew.length === 0) return curr;
        const merged = [...curr.messages, ...incomingNew].sort(
          (a, b) => a.timestamp - b.timestamp
        );
        const nextThread = {
          ...curr,
          messages: merged,
        };
        threadRef.current = nextThread;
        return nextThread;
      });
    });
    return () => unsub();
  }, [firebaseUid, emailVerified]);

  // Clear typing timer on unmount
  useEffect(() => {
    return () => {
      if (typingTimerRef.current !== null) {
        window.clearTimeout(typingTimerRef.current);
      }
    };
  }, []);

  // Scroll to bottom when modal opens, messages update, or typing starts
  useEffect(() => {
    if (!open) return;
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [open, thread.messages.length, isTyping]);

  // Close cleanly on Escape key
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const sendSupportMessage = (rawInput: string) => {
    const trimmed = rawInput.trim();
    if (!trimmed || isTyping) return;

    const activeThread = threadRef.current;
    const now = Date.now();
    const userMsg: SupportMessage = {
      id: `usr_${now}_${Math.random().toString(36).slice(2, 6)}`,
      sender: 'user',
      text: trimmed,
      timestamp: now,
      ticketRef: activeThread.ticketRef,
    };

    const { topic, replyText } = generateSupportAutoReply(
      trimmed,
      activeThread.ticketRef
    );

    const nextMessagesWithUser = [...activeThread.messages, userMsg];
    const nextUserThread: StoredSupportThread = {
      ...activeThread,
      topic,
      messages: nextMessagesWithUser,
    };
    threadRef.current = nextUserThread;
    setThread(nextUserThread);
    setDraft('');
    setIsTyping(true);

    if (typingTimerRef.current !== null) {
      window.clearTimeout(typingTimerRef.current);
    }

    typingTimerRef.current = window.setTimeout(() => {
      const current = threadRef.current;
      const replyTime = Date.now();
      const autoReplyMsg: SupportMessage = {
        id: `sup_${replyTime}_${Math.random().toString(36).slice(2, 6)}`,
        sender: 'support',
        text: replyText,
        timestamp: replyTime,
        ticketRef: current.ticketRef,
        topic,
      };

      const latestMessages = [...current.messages, autoReplyMsg];
      const latestRef = current.ticketRef;
      const latestId = current.ticketId;

      const nextReplyThread: StoredSupportThread = {
        ...current,
        topic,
        messages: latestMessages,
      };
      threadRef.current = nextReplyThread;
      setThread(nextReplyThread);
      setIsTyping(false);

      if (firebaseUid && emailVerified) {
        upsertSupportTicket({
          ticketId: latestId,
          ticketRef: latestRef,
          userName: userName?.trim() || (userRole === 'driver' ? 'Driver' : 'Customer'),
          userRole,
          userEmail: userEmail || '',
          topic,
          lastMessage: trimmed,
          messages: latestMessages,
        }).catch(() => {});
      }
    }, 650);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendSupportMessage(draft);
  };

  const handleStartNewTicket = () => {
    if (typingTimerRef.current !== null) {
      window.clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
    setIsTyping(false);
    const fresh = createFreshThread(userRole, firebaseUid);
    threadRef.current = fresh;
    setThread(fresh);
    onNotify?.(`Started new support ticket ${fresh.ticketRef}`);
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="support-chat-title"
      className="fixed inset-0 z-[95] flex items-end justify-center bg-slate-950/70 p-0 sm:items-center sm:p-4 backdrop-blur-xs"
    >
      <div className="flex h-[88dvh] max-h-[680px] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl dark:border-neutral-800 dark:bg-neutral-900 sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-[#0F172A] px-4 py-3.5 text-white dark:border-neutral-800">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#A7F432] text-slate-950 shadow-sm">
              <Headphones className="h-5 w-5" strokeWidth={2.4} />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2
                  id="support-chat-title"
                  className="truncate font-display text-sm font-extrabold text-white"
                >
                  BidDrive Support
                </h2>
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  In-App
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-300">
                <span className="font-mono font-semibold text-[#A7F432]">
                  {thread.ticketRef}
                </span>
                <span>·</span>
                <span className="truncate">Arifwala PK Desk</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleStartNewTicket}
              title="Start new ticket"
              className="inline-flex h-8 items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-2.5 text-[11px] font-bold text-slate-200 hover:bg-slate-700 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              New
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close support chat"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Quick-Reply Topic Chips */}
        <div className="border-b border-slate-100 bg-slate-50 px-3 py-2.5 dark:border-neutral-800 dark:bg-neutral-950/60">
          <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-neutral-400">
            <Sparkles className="h-3 w-3 text-emerald-600 dark:text-[#A7F432]" />
            <span>Quick Topics</span>
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            {SUPPORT_TOPIC_CHIPS.map((chip) => (
              <button
                key={chip.id}
                type="button"
                disabled={isTyping}
                onClick={() => sendSupportMessage(chip.promptText)}
                className="shrink-0 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-800 transition-colors hover:border-slate-900 hover:bg-[#ECFCCB] disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:border-[#A7F432] cursor-pointer"
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        {/* Message Thread */}
        <div className="panel-scroll flex-1 overflow-y-auto space-y-3 bg-[#F4F6F8] p-4 dark:bg-neutral-950">
          {thread.messages.map((msg) => {
            const isUser = msg.sender === 'user';
            const isAdmin = msg.sender === 'admin';
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-2xs whitespace-pre-line ${
                    isUser
                      ? 'rounded-br-sm bg-slate-900 text-white dark:bg-[#A7F432] dark:text-slate-950 font-medium'
                      : isAdmin
                      ? 'rounded-bl-sm border border-emerald-300 bg-emerald-50 text-slate-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-white'
                      : 'rounded-bl-sm border border-slate-200 bg-white text-slate-800 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100'
                  }`}
                >
                  {!isUser && (
                    <div className="mb-1 flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-[#A7F432]">
                      <CheckCircle2 className="h-3 w-3" />
                      <span>{isAdmin ? 'Admin Support Agent' : 'BidDrive Support'}</span>
                    </div>
                  )}
                  <span>{msg.text}</span>
                </div>
                <span className="mt-1 px-1 font-mono text-[10px] text-slate-400 dark:text-neutral-500">
                  {formatSupportTime(msg.timestamp)}
                </span>
              </div>
            );
          })}

          {isTyping && (
            <div className="flex flex-col items-start">
              <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-600 shadow-2xs dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300">
                <span className="flex gap-1">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-600 [animation-delay:0ms]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-600 [animation-delay:150ms]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-600 [animation-delay:300ms]" />
                </span>
                <span>Support is typing...</span>
              </div>
            </div>
          )}

          <div ref={listEndRef} />
        </div>

        {/* Input Form */}
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 border-t border-slate-200 bg-white p-3 dark:border-neutral-800 dark:bg-neutral-900"
        >
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Write a message to Support…"
            aria-label="Message to BidDrive Support"
            maxLength={500}
            className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-slate-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white dark:focus:border-[#A7F432]"
          />
          <button
            type="submit"
            disabled={!draft.trim() || isTyping}
            aria-label="Send support message"
            className="flex h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#A7F432] px-4 text-xs font-extrabold text-slate-950 transition-colors hover:bg-[#95E31F] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </div>
    </div>
  );
}
