/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../App';
import { 
  CandlestickChart, 
  CalendarDays, 
  Clock3, 
  ChevronLeft,
  ArrowRight,
  History,
  Award
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { 
  query, 
  collection, 
  where, 
  orderBy, 
  limit,
  onSnapshot, 
  Timestamp 
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { format } from 'date-fns';
import { cn } from '../lib/utils';

interface EarningsTransaction {
  id: string;
  amount: number;
  type: string;
  timestamp: Timestamp;
}

const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

export default function EarningsHistoryPage() {
  const { profile } = useAuth();
  const [rawHistory, setRawHistory] = useState<EarningsTransaction[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const ticker = setInterval(() => {
      setNowMs(Date.now());
    }, 60 * 1000);
    return () => clearInterval(ticker);
  }, []);

  useEffect(() => {
    if (!profile) return;

    // Filter for rolling 3-day visible window (backend historical records are never deleted)
    const startTimestamp = Timestamp.fromMillis(Date.now() - THREE_DAYS_MS);
    let unsubFallback: (() => void) | null = null;

    const extractItems = (docs: any[]) => {
      const items: EarningsTransaction[] = [];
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
      setRawHistory(items);
      setNowMs(Date.now());
      setLoading(false);
    };

    const q = query(
      collection(db, 'transactions'),
      where('userId', '==', profile.uid),
      where('timestamp', '>=', startTimestamp),
      orderBy('timestamp', 'desc'),
      limit(100)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      extractItems(snapshot.docs);
    }, (err: any) => {
      console.error("Earnings history error:", err);
      if (err?.code === 'failed-precondition' || err?.message?.includes('index')) {
        const fallbackQuery = query(
          collection(db, 'transactions'),
          where('userId', '==', profile.uid),
          limit(150)
        );
        unsubFallback = onSnapshot(fallbackQuery, (snap) => {
          extractItems(snap.docs);
        }, () => {
          setLoading(false);
        });
      } else {
        setLoading(false);
      }
    });

    return () => {
      unsubscribe();
      if (unsubFallback) unsubFallback();
    };
  }, [profile]);

  const history = useMemo(() => {
    const cutoff = nowMs - THREE_DAYS_MS;
    return rawHistory.filter((item) => (item.timestamp?.toMillis?.() || 0) >= cutoff);
  }, [rawHistory, nowMs]);

  const getLabelByType = (type: string) => {
    switch (type) {
      case 'cycle_profit':
      case 'cycle_earning': return 'Daily Cycle Earning';
      case 'team_reward': return 'Team Commission';
      case 'reward': return 'Reward Credit';
      default: return 'Earning';
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-10">
      <header className="flex items-center gap-3.5">
        <Link 
          to="/" 
          aria-label="Back to Dashboard"
          className="w-10 h-10 bg-white border border-[#E5E7F0] rounded-xl flex items-center justify-center text-slate-600 hover:text-[#6D28D9] hover:border-[#6D28D9]/40 transition-colors shrink-0"
        >
          <ChevronLeft size={20} />
        </Link>
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-[#0B1026]">
            Earnings History
          </h1>
          <p className="text-sm text-slate-500 font-medium">Rolling 3-day log of your recent earnings.</p>
        </div>
      </header>

      <section className="brand-gradient-surface p-6 sm:p-8 rounded-3xl text-white flex items-center gap-5 border border-white/10 soft-shadow">
        <div className="w-12 h-12 bg-white/10 border border-white/10 rounded-xl flex items-center justify-center text-[#5EEAD4] shrink-0">
          <CalendarDays size={24} />
        </div>
        <div className="space-y-1">
          <h2 className="text-base sm:text-lg font-display font-bold text-white">3-Day Performance Ledger</h2>
          <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
            Displays your last 3 days of credited earnings. Older records remain safely archived in your account ledger.
          </p>
        </div>
      </section>

      <section className="bg-white rounded-3xl border border-[#E5E7F0] soft-shadow overflow-hidden">
        <div className="px-5 py-4 sm:px-6 border-b border-[#E5E7F0] flex items-center justify-between bg-[#F8F9FC]">
          <span className="text-xs font-semibold text-slate-600">Last 3 Days Activity</span>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {history.length} {history.length === 1 ? 'entry' : 'entries'}
          </span>
        </div>

        <div className="divide-y divide-slate-100">
          {loading ? (
            <div className="p-16 flex flex-col items-center justify-center gap-3 text-slate-400">
              <div className="w-8 h-8 border-2 border-[#E5E7F0] border-t-[#6D28D9] rounded-full animate-spin" />
              <span className="text-xs font-semibold text-slate-500">Synchronizing...</span>
            </div>
          ) : history.length === 0 ? (
            <div className="p-16 flex flex-col items-center justify-center gap-3 text-center">
              <History size={36} className="text-slate-300" />
              <div>
                <p className="font-display font-bold text-[#0B1026] text-sm mb-1">No Earnings in the Last 3 Days</p>
                <p className="text-xs text-slate-500">Earnings from the rolling 3-day window will appear here.</p>
              </div>
            </div>
          ) : (
            history.map((tx) => {
              const isCycle = tx.type === 'cycle_profit' || tx.type === 'cycle_earning';
              return (
                <div
                  key={tx.id}
                  className="px-5 py-4 sm:px-6 flex items-center justify-between gap-4 hover:bg-[#F8F9FC] transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className={cn(
                      "w-10 h-10 rounded-xl flex items-center justify-center shrink-0",
                      isCycle ? "bg-[#E6FAF7] text-[#0D9488]" : "bg-[#F3EEFF] text-[#6D28D9]"
                    )}>
                      {isCycle ? <CandlestickChart size={18} /> : <Award size={18} />}
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="text-sm sm:text-base font-mono font-bold text-[#0D9488] tabular-nums">
                          +${tx.amount.toFixed(2)}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="text-xs sm:text-sm font-semibold text-[#0B1026] truncate">
                          {getLabelByType(tx.type)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                        <span>{tx.timestamp?.toMillis ? format(tx.timestamp.toMillis(), 'dd MMM yyyy') : '—'}</span>
                        <span className="text-slate-300">·</span>
                        <span className="flex items-center gap-1">
                          <Clock3 size={11} />
                          {tx.timestamp?.toMillis ? format(tx.timestamp.toMillis(), 'h:mm a') : '—'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="px-5 py-4 sm:px-6 bg-[#F8F9FC] border-t border-[#E5E7F0] flex flex-col sm:flex-row items-center justify-between gap-4">
          <span className="text-xs font-medium text-slate-500">Rolling 3-day visible history · Full records preserved</span>
          <Link 
            to="/earn"
            className="text-xs font-semibold text-[#6D28D9] hover:text-[#4C1D95] transition-colors flex items-center gap-1.5 px-4 py-2 bg-white rounded-xl border border-[#E5E7F0]"
          >
            <span>Start New Cycle</span>
            <ArrowRight size={14} />
          </Link>
        </div>
      </section>
    </div>
  );
}
