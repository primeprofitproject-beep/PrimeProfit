/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useAuth } from '../App';
import { motion, AnimatePresence } from 'motion/react';
import {
  TrendingUp,
  CandlestickChart,
  Lock,
  Unlock,
  Award,
  History,
  Clock3,
  MessageSquarePlus,
  X,
  CheckCircle2,
  AlertCircle,
  Send
} from 'lucide-react';
import { useState, useEffect, useMemo, FormEvent } from 'react';
import { cn } from '../lib/utils';
import {
  doc,
  getDoc,
  setDoc,
  addDoc,
  Timestamp,
  query,
  collection,
  where,
  orderBy,
  limit,
  onSnapshot
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { format } from 'date-fns';

interface EarningEntry {
  id: string;
  amount: number;
  type: string;
  timestamp: Timestamp;
}

const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

export default function DashboardPage() {
  const { profile } = useAuth();
  const [todayEarnings, setTodayEarnings] = useState(0);
  const [rawEarnings, setRawEarnings] = useState<EarningEntry[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [historyLoading, setHistoryLoading] = useState(true);

  // Support ticket modal state
  const [isTicketModalOpen, setIsTicketModalOpen] = useState(false);
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [ticketLoading, setTicketLoading] = useState(false);
  const [ticketError, setTicketError] = useState('');
  const [ticketSuccess, setTicketSuccess] = useState(false);

  useEffect(() => {
    const ticker = setInterval(() => {
      setNowMs(Date.now());
    }, 60 * 1000);
    return () => clearInterval(ticker);
  }, []);

  useEffect(() => {
    if (!profile) return;

    // Silent background sync ensuring user's referral code is indexed in referralCodes
    const syncReferralCode = async () => {
      if (!profile?.referralCode) return;
      try {
        const refDocRef = doc(db, 'referralCodes', profile.referralCode.toUpperCase());
        const refDoc = await getDoc(refDocRef);
        if (!refDoc.exists()) {
          await setDoc(refDocRef, {
            uid: profile.uid,
            createdAt: profile.createdAt || Timestamp.now()
          });
        }
      } catch (err) {
        console.error("Failed to sync referral code:", err);
      }
    };

    syncReferralCode();

    // Fetch today's earnings (preserving existing calculation & excluding internal balance unlocks)
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const startTimestamp = Timestamp.fromDate(startOfToday);

    const todayQuery = query(
      collection(db, 'transactions'),
      where('userId', '==', profile.uid),
      where('timestamp', '>=', startTimestamp),
      where('status', '==', 'completed')
    );

    const unsubToday = onSnapshot(todayQuery, (snapshot) => {
      let total = 0;
      snapshot.docs.forEach((d) => {
        const data = d.data();
        if (data.subtype === 'balance_unlock') return;
        if (['cycle_profit', 'cycle_earning', 'reward', 'team_reward', 'withdrawal_refund', 'admin_adjustment'].includes(data.type)) {
          if (data.amount > 0) total += data.amount;
        }
      });
      setTodayEarnings(total);
    }, (err) => {
      console.error("Dashboard today earnings error:", err);
    });

    // Fetch rolling 3-day earning history (records older than 3 days remain safely stored in backend)
    setHistoryLoading(true);
    let unsubFallback: (() => void) | null = null;
    const threeDaysAgoTs = Timestamp.fromMillis(Date.now() - THREE_DAYS_MS);

    const extractItems = (docs: any[]) => {
      const items: EarningEntry[] = [];
      docs.forEach((d) => {
        const data = d.data();
        if (
          data.status === 'completed' &&
          data.subtype !== 'balance_unlock' &&
          ['cycle_profit', 'cycle_earning', 'reward', 'team_reward'].includes(data.type) &&
          data.amount > 0
        ) {
          items.push({
            id: d.id,
            amount: data.amount,
            type: data.type,
            timestamp: data.timestamp
          });
        }
      });
      items.sort((a, b) => (b.timestamp?.toMillis?.() || 0) - (a.timestamp?.toMillis?.() || 0));
      setRawEarnings(items);
      setNowMs(Date.now());
      setHistoryLoading(false);
    };

    const historyQuery = query(
      collection(db, 'transactions'),
      where('userId', '==', profile.uid),
      where('timestamp', '>=', threeDaysAgoTs),
      orderBy('timestamp', 'desc'),
      limit(50)
    );

    const unsubHistory = onSnapshot(historyQuery, (snapshot) => {
      extractItems(snapshot.docs);
    }, (err: any) => {
      console.error("Dashboard earning history error:", err);
      if (err?.code === 'failed-precondition' || err?.message?.includes('index')) {
        const fallbackQuery = query(
          collection(db, 'transactions'),
          where('userId', '==', profile.uid),
          limit(100)
        );
        unsubFallback = onSnapshot(fallbackQuery, (snap) => {
          extractItems(snap.docs);
        }, () => {
          setHistoryLoading(false);
        });
      } else {
        setHistoryLoading(false);
      }
    });

    return () => {
      unsubToday();
      unsubHistory();
      if (unsubFallback) unsubFallback();
    };
  }, [profile]);

  const earningHistory = useMemo(() => {
    const cutoff = nowMs - THREE_DAYS_MS;
    return rawEarnings
      .filter((item) => (item.timestamp?.toMillis?.() || 0) >= cutoff)
      .slice(0, 12);
  }, [rawEarnings, nowMs]);

  const getEarningLabel = (type: string) => {
    switch (type) {
      case 'cycle_profit':
      case 'cycle_earning':
        return 'Daily Cycle Earning';
      case 'team_reward':
        return 'Team Commission';
      case 'reward':
        return 'Reward Credit';
      default:
        return 'Earning';
    }
  };

  const openTicketModal = () => {
    setTicketSubject('');
    setTicketMessage('');
    setTicketError('');
    setTicketSuccess(false);
    setIsTicketModalOpen(true);
  };

  const handleTicketSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;

    const trimmedSubject = ticketSubject.trim();
    const trimmedMessage = ticketMessage.trim();

    if (!trimmedSubject || !trimmedMessage) {
      setTicketError('Please fill in both Subject and Message before submitting.');
      return;
    }

    setTicketLoading(true);
    setTicketError('');

    try {
      await addDoc(collection(db, 'supportTickets'), {
        userId: profile.uid,
        userName: profile.username || 'User',
        userEmail: profile.email || '',
        subject: trimmedSubject.slice(0, 200),
        message: trimmedMessage.slice(0, 5000),
        status: 'open',
        createdAt: Timestamp.now(),
      });
      setTicketSuccess(true);
      setTicketSubject('');
      setTicketMessage('');
    } catch (err: any) {
      console.error("Support ticket submit error:", err);
      if (err?.message?.includes('permission')) {
        try {
          handleFirestoreError(err, OperationType.CREATE, 'supportTickets');
        } catch {
          setTicketError('Unable to submit ticket right now. Please try again.');
        }
      } else {
        setTicketError(err?.message || 'Failed to submit ticket. Please try again.');
      }
    } finally {
      setTicketLoading(false);
    }
  };

  const lockedBalance = profile?.balance || 0;
  const unlockedBalance = profile?.unlockedBalance || 0;
  const totalEarning = profile?.totalEarnings || 0;
  const rewardsTotal = profile?.rewards || 0;

  return (
    <div className="space-y-6 pb-10">
      {/* Page Greeting */}
      <header className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-display font-bold text-[#0B1026]">
          Welcome back, <span className="text-[#6D28D9]">{profile?.username}</span>
        </h1>
        <p className="text-sm text-slate-500 font-medium">
          Financial overview · Earnings, balances, rewards &amp; direct support
        </p>
      </header>

      {/* 1. Today's Earning (Top Prominent Focal) & 2. Total Earning */}
      <section className="relative overflow-hidden brand-gradient-surface rounded-3xl text-white border border-white/10 soft-shadow">
        <svg
          className="absolute inset-0 w-full h-full opacity-[0.06] pointer-events-none"
          aria-hidden="true"
        >
          <defs>
            <pattern id="exec-dash-grid" width="32" height="32" patternUnits="userSpaceOnUse">
              <path d="M 32 0 L 0 0 0 32" fill="none" stroke="white" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#exec-dash-grid)" />
        </svg>

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-white/15">
          {/* 1. Today's Earning */}
          <div className="lg:col-span-7 p-6 sm:p-9 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/10 flex items-center justify-center text-[#5EEAD4]">
                  <TrendingUp size={18} strokeWidth={2.2} />
                </div>
                <span className="text-sm font-semibold text-slate-200">Today&apos;s Earning</span>
              </div>
              <span className="text-xs font-medium text-[#5EEAD4]">Live Today</span>
            </div>

            <div>
              <div className="text-4xl sm:text-5xl lg:text-6xl font-display font-extrabold text-white tabular-nums tracking-tight leading-none">
                ${todayEarnings.toFixed(2)}
              </div>
              <p className="text-xs sm:text-sm text-slate-300 mt-2.5">
                Earnings credited to your account since 00:00 today
              </p>
            </div>
          </div>

          {/* 2. Total Earning */}
          <div className="lg:col-span-5 p-6 sm:p-9 flex flex-col justify-between gap-4 bg-white/[0.02]">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/10 flex items-center justify-center text-[#C4B5FD]">
                <CandlestickChart size={18} strokeWidth={2.2} />
              </div>
              <span className="text-sm font-semibold text-slate-200">Total Earning</span>
            </div>

            <div>
              <div className="text-3xl sm:text-4xl font-display font-bold text-[#5EEAD4] tabular-nums tracking-tight leading-none">
                ${totalEarning.toFixed(2)}
              </div>
              <p className="text-xs sm:text-sm text-slate-300 mt-2.5">
                Cumulative lifetime earnings across your portfolio
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Locked Balance & 4. Unlocked Balance */}
      <section className="bg-white rounded-3xl border border-[#E5E7F0] soft-shadow grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#E5E7F0] overflow-hidden">
        {/* 3. Locked Balance */}
        <div className="p-6 sm:p-8 flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-base font-display font-bold text-[#0B1026]">Locked Balance</h2>
              <p className="text-xs text-slate-500">
                Available to be unlocked · Not withdrawable
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#F3EEFF] text-[#6D28D9] flex items-center justify-center shrink-0">
              <Lock size={19} strokeWidth={2} />
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-3xl sm:text-4xl font-display font-bold text-[#0B1026] tabular-nums tracking-tight block">
              ${lockedBalance.toFixed(2)}
            </span>
            <span className="text-xs text-slate-500 block">
              Locked funds remain secured until unlocked by an administrator
            </span>
          </div>
        </div>

        {/* 4. Unlocked Balance */}
        <div className="p-6 sm:p-8 flex flex-col justify-between gap-5 bg-[#FBFCFE]">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-base font-display font-bold text-[#0B1026]">Unlocked Balance</h2>
              <p className="text-xs text-[#0D9488] font-medium">
                Withdrawable balance · Ready anytime
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#E6FAF7] text-[#0D9488] flex items-center justify-center shrink-0">
              <Unlock size={19} strokeWidth={2} />
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-3xl sm:text-4xl font-display font-bold text-[#0D9488] tabular-nums tracking-tight block">
              ${unlockedBalance.toFixed(2)}
            </span>
            <span className="text-xs text-slate-500 block">
              Available for withdrawal · Reflects unlocked funds &amp; eligible rewards
            </span>
          </div>
        </div>
      </section>

      {/* 5. Rewards */}
      <section className="bg-gradient-to-r from-[#F5F2FF] via-white to-[#ECFCF9] p-6 sm:p-7 rounded-3xl border border-[#DDD6FE]/80 soft-shadow flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-4">
          <div className="w-11 h-11 rounded-2xl bg-white border border-[#DDD6FE] text-[#6D28D9] flex items-center justify-center shrink-0">
            <Award size={22} strokeWidth={2} />
          </div>
          <div className="space-y-0.5">
            <h2 className="text-base sm:text-lg font-display font-bold text-[#0B1026]">Rewards</h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Total Rewards Earnings · Eligible rewards are also reflected in your Unlocked Balance
            </p>
          </div>
        </div>

        <div className="sm:text-right shrink-0 pl-15 sm:pl-0">
          <span className="text-xs font-medium text-slate-500 block">Total Rewards Earnings</span>
          <span className="text-2xl sm:text-3xl font-display font-bold text-[#6D28D9] tabular-nums tracking-tight">
            ${rewardsTotal.toFixed(2)}
          </span>
        </div>
      </section>

      {/* 6. Earning History */}
      <section className="bg-white rounded-3xl border border-[#E5E7F0] soft-shadow overflow-hidden">
        <div className="px-5 py-4 sm:px-6 border-b border-[#E5E7F0] bg-[#F8F9FC] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <History size={18} className="text-[#6D28D9]" />
            <h2 className="text-base font-display font-bold text-[#0B1026]">Earning History</h2>
          </div>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            Last 3 days · {earningHistory.length} {earningHistory.length === 1 ? 'record' : 'records'}
          </span>
        </div>

        <div className="divide-y divide-slate-100">
          {historyLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3">
              <div className="w-7 h-7 border-2 border-[#E5E7F0] border-t-[#6D28D9] rounded-full animate-spin" />
              <span className="text-xs font-semibold text-slate-500">Loading earning history...</span>
            </div>
          ) : earningHistory.length === 0 ? (
            <div className="py-12 px-6 text-center space-y-2">
              <History size={28} className="text-slate-300 mx-auto" />
              <p className="font-display font-bold text-[#0B1026] text-sm">No Earnings in the Last 3 Days</p>
              <p className="text-xs text-slate-500">
                Completed cycle earnings, team commissions, and rewards from the last 3 days appear here.
              </p>
            </div>
          ) : (
            earningHistory.map((item) => {
              const isReward = item.type === 'reward' || item.type === 'team_reward';
              return (
                <div
                  key={item.id}
                  className="px-5 py-4 sm:px-6 flex items-center justify-between gap-4 hover:bg-[#F8F9FC] transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={cn(
                        "w-9 h-9 rounded-xl flex items-center justify-center shrink-0",
                        isReward ? "bg-[#F3EEFF] text-[#6D28D9]" : "bg-[#E6FAF7] text-[#0D9488]"
                      )}
                    >
                      {isReward ? <Award size={17} /> : <CandlestickChart size={17} />}
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-semibold text-[#0B1026] truncate">
                        {getEarningLabel(item.type)}
                      </p>
                      <p className="text-xs font-mono text-slate-500 tabular-nums flex items-center gap-1.5">
                        <Clock3 size={11} className="shrink-0" />
                        <span>
                          {item.timestamp?.toMillis
                            ? format(item.timestamp.toMillis(), 'MMM dd, yyyy · HH:mm')
                            : '—'}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-sm sm:text-base font-mono font-bold text-[#0D9488] tabular-nums">
                      +${item.amount.toFixed(2)}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* 7. Need Direct Assistance – Submit a Ticket */}
      <section className="bg-white p-6 rounded-3xl border border-[#E5E7F0] soft-shadow flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display font-bold text-[#0B1026] text-base">Need Direct Assistance?</h2>
          <p className="text-sm text-slate-500">
            Have a question or complaint? Send a direct support ticket to our administration team.
          </p>
        </div>
        <button
          type="button"
          onClick={openTicketModal}
          className="inline-flex items-center justify-center gap-2 brand-gradient-cta text-white px-6 py-3 rounded-xl font-display font-bold text-sm transition-all whitespace-nowrap shrink-0 min-h-[44px] shadow-sm"
        >
          <MessageSquarePlus size={18} />
          <span>Submit a Ticket</span>
        </button>
      </section>

      {/* Support Ticket Modal */}
      <AnimatePresence>
        {isTicketModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-[#0B1026]/60 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.16 }}
              className="bg-white rounded-3xl border border-[#E5E7F0] shadow-2xl max-w-md w-full overflow-hidden"
            >
              <div className="brand-gradient-surface flex items-center justify-between px-6 py-4 text-white">
                <h2 className="text-lg font-display font-bold">Submit a Ticket</h2>
                <button
                  type="button"
                  onClick={() => setIsTicketModalOpen(false)}
                  aria-label="Close modal"
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-white/70 hover:text-white hover:bg-white/15 transition-colors"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-6">
                {ticketSuccess ? (
                  <div className="text-center py-4 space-y-4">
                    <div className="w-12 h-12 bg-[#E6FAF7] text-[#0D9488] rounded-full flex items-center justify-center mx-auto">
                      <CheckCircle2 size={26} />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-base font-display font-bold text-[#0B1026]">Ticket Submitted</h3>
                      <p className="text-sm text-slate-600">
                        Your support ticket has been received. Our team will review it shortly.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsTicketModalOpen(false)}
                      className="w-full py-3 brand-gradient-cta text-white rounded-xl font-display font-bold text-sm transition-all"
                    >
                      Done
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleTicketSubmit} className="space-y-4">
                    <div className="space-y-1.5">
                      <label htmlFor="ticket-subject" className="block text-xs font-semibold text-slate-700">
                        Subject <span className="text-red-500">*</span>
                      </label>
                      <input
                        id="ticket-subject"
                        type="text"
                        required
                        maxLength={200}
                        value={ticketSubject}
                        onChange={(e) => setTicketSubject(e.target.value)}
                        placeholder="Brief summary of your question or issue"
                        className="w-full px-4 py-3 bg-[#F8F9FC] border border-[#E2E5F0] rounded-xl text-sm text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#6D28D9]/15 focus:border-[#6D28D9] transition-all"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="ticket-message" className="block text-xs font-semibold text-slate-700">
                        Message <span className="text-red-500">*</span>
                      </label>
                      <textarea
                        id="ticket-message"
                        required
                        rows={4}
                        maxLength={5000}
                        value={ticketMessage}
                        onChange={(e) => setTicketMessage(e.target.value)}
                        placeholder="Describe your question or complaint in detail..."
                        className="w-full px-4 py-3 bg-[#F8F9FC] border border-[#E2E5F0] rounded-xl text-sm text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#6D28D9]/15 focus:border-[#6D28D9] transition-all resize-none"
                      />
                    </div>

                    {ticketError && (
                      <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs font-semibold text-red-600 flex items-center gap-2">
                        <AlertCircle size={15} className="shrink-0" />
                        <span>{ticketError}</span>
                      </div>
                    )}

                    <div className="flex items-center gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => setIsTicketModalOpen(false)}
                        className="flex-1 py-3 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold text-sm transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={ticketLoading}
                        className="flex-1 py-3 px-4 brand-gradient-cta text-white rounded-xl font-display font-bold text-sm transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                      >
                        <Send size={15} />
                        <span>{ticketLoading ? 'Submitting...' : 'Submit'}</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
