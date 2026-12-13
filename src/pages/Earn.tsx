/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { useAuth } from '../App';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, addDoc, Timestamp, updateDoc, doc, increment, getDoc } from 'firebase/firestore';
import { motion } from 'motion/react';
import { Clock3, CheckCircle2, AlertCircle, CandlestickChart, Activity, Play } from 'lucide-react';
import { UserProfile } from '../types';

export default function EarnPage() {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const distributeTeamRewards = async (userUid: string, profitAmount: number) => {
    try {
      const userDoc = await getDoc(doc(db, 'users', userUid));
      if (!userDoc.exists()) return;
      const userData = userDoc.data() as UserProfile;
      
      let uplinePath = userData.uplinePath || [];
      
      // Fallback for old users: recursively fetch 3 levels of referrers
      if (uplinePath.length === 0 && userData.referredBy) {
        let currentReferrerId = userData.referredBy;
        for (let i = 0; i < 3; i++) {
          if (!currentReferrerId) break;
          uplinePath.push(currentReferrerId);
          const refDoc = await getDoc(doc(db, 'users', currentReferrerId));
          if (!refDoc.exists()) break;
          currentReferrerId = refDoc.data().referredBy;
        }
      }

      // Rates: A (0) -> 5%, B (1) -> 2%, C (2) -> 1%
      const rates = [0.05, 0.02, 0.01];

      for (let i = 0; i < uplinePath.length; i++) {
        const uplineUid = uplinePath[i];
        if (!uplineUid) continue;

        const uplineDoc = await getDoc(doc(db, 'users', uplineUid));
        if (!uplineDoc.exists()) continue;
        const uplineData = uplineDoc.data() as UserProfile;

        // Eligibility Check
        const levelA = uplineData.teamStats?.levelA || 0;
        const levelB = uplineData.teamStats?.levelB || 0;
        const levelC = uplineData.teamStats?.levelC || 0;

        const isEligible = 
          uplineData.balance >= 500 && 
          levelA >= 3 && 
          (levelB + levelC) >= 5;

        if (isEligible) {
          const rewardAmount = profitAmount * rates[i];
          if (rewardAmount > 0) {
            await updateDoc(doc(db, 'users', uplineUid), {
              balance: increment(rewardAmount),
              totalEarnings: increment(rewardAmount),
              teamEarnings: increment(rewardAmount),
              todayEarnings: increment(rewardAmount)
            });

            await addDoc(collection(db, 'transactions'), {
              userId: uplineUid,
              amount: rewardAmount,
              type: 'team_reward',
              source: 'cycle_profit',
              fromUserId: userUid,
              level: i === 0 ? 'A' : (i === 1 ? 'B' : 'C'),
              status: 'completed',
              timestamp: Timestamp.now()
            });
          }
        }
      }
    } catch (err) {
      console.error("Team Reward Error:", err);
    }
  };

  const isLocked = profile?.lastCycleAt ? (Date.now() - profile.lastCycleAt.toMillis()) < (24 * 60 * 60 * 1000) : false;
  const [timeLeft, setTimeLeft] = useState<string>('');

  useEffect(() => {
    if (!profile?.lastCycleAt) {
      setTimeLeft('');
      return;
    }

    const updateTimer = () => {
      const lastAt = profile.lastCycleAt!.toMillis();
      const now = Date.now();
      const diff = (lastAt + 24 * 60 * 60 * 1000) - now;

      if (diff <= 0) {
        setTimeLeft('');
        return;
      }

      const h = Math.floor(diff / (1000 * 60 * 60));
      const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const s = Math.floor((diff % (1000 * 60)) / 1000);
      setTimeLeft(`${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`);
    };

    const timer = setInterval(updateTimer, 1000);
    updateTimer();

    return () => clearInterval(timer);
  }, [profile?.lastCycleAt]);

  const handleStartCycle = async () => {
    if (!profile) return;

    if (profile.balance < 15) {
      setError('Minimum $15 required to start cycle');
      return;
    }

    if (isLocked) {
      setError('Cycle is currently in cooldown. Please wait.');
      return;
    }

    setLoading(true);
    setError('');
    setSuccess('');

    try {
      const now = Timestamp.now();
      let profitAmount = 0;
      let profitPercentage = 0;

      if (profile.balance >= 15 && profile.balance < 30) {
        profitAmount = 0.30;
        profitPercentage = (0.30 / profile.balance) * 100;
      } else {
        profitAmount = profile.balance * 0.018;
        profitPercentage = 1.8;
      }

      // 1. Create completed cycle record
      await addDoc(collection(db, 'cycles'), {
        userId: profile.uid,
        balanceAtStart: profile.balance,
        profitPercentage: profitPercentage,
        profitAmount: profitAmount,
        startTime: now,
        endTime: now,
        status: 'completed',
        completedAt: now
      });

      // 2. Update user balance, total earnings and lastCycleAt
      await updateDoc(doc(db, 'users', profile.uid), {
        balance: increment(profitAmount),
        totalEarnings: increment(profitAmount),
        todayEarnings: increment(profitAmount),
        lastCycleAt: now
      });

      // 3. Log transaction
      await addDoc(collection(db, 'transactions'), {
        userId: profile.uid,
        amount: profitAmount,
        type: 'cycle_earning',
        status: 'completed',
        timestamp: now
      });

      // 4. Distribute Team Rewards
      distributeTeamRewards(profile.uid, profitAmount);

      setSuccess('Cycle started successfully. Next cycle available after 24 hours.');
    } catch (err: any) {
      console.error(err);
      if (err.message.includes('permission')) {
        handleFirestoreError(err, OperationType.WRITE, 'cycles');
      }
      setError(err.message || 'Failed to start cycle');
    } finally {
      setTimeout(() => setLoading(false), 2000);
    }
  };

  const estYield = profile && profile.balance >= 15 && profile.balance < 30
    ? 0.30
    : (profile?.balance || 0) * 0.018;

  return (
    <div className="max-w-2xl mx-auto space-y-6 pb-10">
      <header className="text-center space-y-1.5">
        <h1 className="text-2xl sm:text-3xl font-display font-bold text-[#0B1026] flex items-center justify-center gap-2.5">
          <CandlestickChart className="text-[#6D28D9]" size={28} strokeWidth={2.2} />
          <span>Profit Center</span>
        </h1>
        <p className="text-sm text-slate-500 font-medium">
          Earn fixed daily returns and grow your portfolio passively.
        </p>
      </header>

      <section className="bg-white p-6 sm:p-10 rounded-3xl border border-[#E5E7F0] soft-shadow relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-1.5 brand-gradient-cta" />

        <div className="flex flex-col items-center space-y-8">
          <div className="text-center space-y-1">
            <span className="text-xs font-semibold text-slate-500 block">
              Daily ROI · Automated 24H Cycle
            </span>
            <div className="flex items-baseline justify-center gap-2 pt-1">
              <span className="text-5xl font-display font-extrabold text-[#0B1026] tabular-nums tracking-tight">
                {profile && profile.balance < 30 ? '$0.30' : '1.8%'}
              </span>
              <span className="text-sm font-bold text-[#0D9488]">Active</span>
            </div>
          </div>

          <div className="w-full grid grid-cols-2 gap-3 sm:gap-4">
            <div className="p-4 bg-[#F8F9FC] rounded-2xl border border-[#E5E7F0] flex flex-col items-center text-center gap-1">
              <Activity size={18} className="text-[#6D28D9] mb-1" />
              <span className="text-xs font-medium text-slate-500">Profit Growth</span>
              <span className="text-sm font-bold text-[#0B1026]">Daily Returns</span>
            </div>
            <div className="p-4 bg-[#F8F9FC] rounded-2xl border border-[#E5E7F0] flex flex-col items-center text-center gap-1">
              <Clock3 size={18} className="text-[#0D9488] mb-1" />
              <span className="text-xs font-medium text-slate-500">Frequency</span>
              <span className="text-sm font-bold text-[#0B1026]">Every 24H</span>
            </div>
          </div>

          <div className="w-full space-y-4">
            <div className="p-5 sm:p-6 brand-gradient-surface text-white rounded-2xl flex items-center justify-between gap-4">
              <div>
                <span className="text-xs text-slate-300 font-medium block mb-1">Trading Balance</span>
                <span className="text-2xl font-display font-bold tabular-nums leading-none">
                  ${profile?.balance.toFixed(2)}
                </span>
              </div>
              <div className="text-right">
                <span className="text-xs text-slate-300 font-medium block mb-1">Instant Est. Yield</span>
                <span className="text-2xl font-display font-bold text-[#5EEAD4] tabular-nums leading-none">
                  +${estYield.toFixed(2)}
                </span>
              </div>
            </div>

            {error && (
              <motion.div
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                className="p-3.5 bg-red-50 border border-red-200 text-red-600 text-xs rounded-xl flex items-center gap-2 font-semibold"
              >
                <AlertCircle size={16} className="shrink-0" />
                <span>{error}</span>
              </motion.div>
            )}

            {success && (
              <motion.div
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                className="p-3.5 bg-[#E6FAF7] border border-[#99F6E4] text-[#0F766E] text-xs rounded-xl flex items-center gap-2 font-semibold"
              >
                <CheckCircle2 size={16} className="shrink-0" />
                <span>{success}</span>
              </motion.div>
            )}

            {(profile?.balance || 0) < 15 && !isLocked && (
              <p className="text-xs text-center font-semibold text-[#6D28D9] bg-[#F3EEFF] border border-[#DDD6FE] rounded-xl py-2.5 px-4">
                Minimum $15 required to start cycle
              </p>
            )}

            {!isLocked ? (
              <button
                onClick={handleStartCycle}
                disabled={loading || (profile?.balance || 0) < 15}
                className="w-full brand-gradient-cta text-white py-4 rounded-xl font-display font-bold text-base disabled:opacity-50 transition-all flex items-center justify-center gap-2.5 min-h-[48px] shadow-sm"
              >
                {loading ? (
                  'Confirming...'
                ) : (
                  <>
                    <Play size={17} className="text-[#5EEAD4] fill-[#5EEAD4]" />
                    <span>Start Cycle Now</span>
                  </>
                )}
              </button>
            ) : (
              <div className="w-full p-5 bg-[#F8F9FC] border border-[#E5E7F0] rounded-2xl flex items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 bg-white border border-[#E5E7F0] rounded-xl flex items-center justify-center text-[#6D28D9] shrink-0">
                    <Clock3 size={20} />
                  </div>
                  <div>
                    <span className="text-sm font-bold text-[#0B1026] block">Cycle Executed</span>
                    <span className="text-xs text-slate-500 font-medium tabular-nums">
                      Resetting in {timeLeft || '00:00:00'}
                    </span>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-[11px] text-slate-500 font-medium block">Next Round</span>
                  <span className="text-sm font-mono font-bold text-[#0D9488] tabular-nums">
                    {timeLeft || 'READY'}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="bg-white p-6 sm:p-8 rounded-3xl border border-[#E5E7F0] soft-shadow">
        <h3 className="font-display font-bold text-[#0B1026] text-base text-center mb-6">
          Cycle Protocol
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-center">
          <div className="space-y-1">
            <span className="text-[#6D28D9] font-display font-bold text-sm block">01. Entry</span>
            <p className="text-xs text-slate-500 leading-relaxed">
              Balance $15 - $29.99 earns $0.30 fixed. $30+ earns 1.8% daily ROI.
            </p>
          </div>
          <div className="space-y-1">
            <span className="text-[#0D9488] font-display font-bold text-sm block">02. Trade</span>
            <p className="text-xs text-slate-500 leading-relaxed">
              Automated trading executes across top-tier crypto markets every 24h.
            </p>
          </div>
          <div className="space-y-1">
            <span className="text-[#6D28D9] font-display font-bold text-sm block">03. Yield</span>
            <p className="text-xs text-slate-500 leading-relaxed">
              Profit is credited directly to your wallet balance upon activation.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
