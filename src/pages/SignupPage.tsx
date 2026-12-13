/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, FormEvent } from 'react';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { doc, setDoc, getDoc, updateDoc, collection, query, where, getDocs, limit, Timestamp, increment } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { UserRound, AtSign, LockKeyhole, Eye, EyeOff, Link2, KeyRound, ArrowRight, ShieldCheck } from 'lucide-react';
import { UserProfile } from '../types';
import BrandLogo from '../components/BrandLogo';

export default function SignupPage() {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [referralCode, setReferralCode] = useState('');
  const [isFirstUser, setIsFirstUser] = useState<boolean | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  useEffect(() => {
    const checkFirstUser = async () => {
      try {
        const configDoc = await getDoc(doc(db, 'config', 'global'));
        if (!configDoc.exists()) {
          setIsFirstUser(true);
        } else {
          setIsFirstUser(!configDoc.data().firstUserCreated);
        }
      } catch (err) {
        console.error("Error checking first user:", err);
        setIsFirstUser(true);
      }
    };
    checkFirstUser();
  }, []);

  useEffect(() => {
    const refParam = searchParams.get('ref');
    if (refParam && isFirstUser === false) {
      setReferralCode((prev) => prev || refParam.trim().toUpperCase());
    }
  }, [searchParams, isFirstUser]);

  const generateCandidateCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = new Uint8Array(6);
    crypto.getRandomValues(bytes);
    let suffix = '';
    for (let i = 0; i < bytes.length; i++) {
      suffix += chars[bytes[i] % chars.length];
    }
    return `PP${suffix}`;
  };

  const generateUniqueReferralCode = async (): Promise<string> => {
    for (let attempt = 0; attempt < 10; attempt++) {
      const candidate = generateCandidateCode();
      const refDoc = await getDoc(doc(db, 'referralCodes', candidate));
      if (refDoc.exists()) continue;
      const existingUsers = await getDocs(
        query(collection(db, 'users'), where('referralCode', '==', candidate), limit(1))
      );
      if (existingUsers.empty) {
        return candidate;
      }
    }
    const timePart = Date.now().toString(36).slice(-4).toUpperCase();
    return `PP${timePart}${generateCandidateCode().slice(2, 6)}`;
  };

  const handleSignup = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const normalizedReferralCode = referralCode.trim().toUpperCase();
      let referrerUid = '';

      let uplinePath: string[] = [];
      if (isFirstUser) {
        if (normalizedReferralCode !== 'FIRSTU') {
          throw new Error('First user must enter Manager Code: FIRSTU');
        }
      } else if (normalizedReferralCode) {
        try {
          const refDocRef = doc(db, 'referralCodes', normalizedReferralCode);
          let refDoc;
          try {
            refDoc = await getDoc(refDocRef);
          } catch (err) {
            handleFirestoreError(err, OperationType.GET, `referralCodes/${normalizedReferralCode}`);
            throw err;
          }
          
          if (refDoc.exists()) {
            referrerUid = refDoc.data().uid;
          } else {
            try {
              const q = query(
                collection(db, 'users'), 
                where('referralCode', '==', normalizedReferralCode),
                limit(1)
              );
              const querySnapshot = await getDocs(q);
              
              if (querySnapshot.empty) {
                throw new Error('Invalid referral code');
              }
              
              referrerUid = querySnapshot.docs[0].id;
            } catch (err) {
              if (err instanceof Error && err.message.includes('permission')) {
                handleFirestoreError(err, OperationType.LIST, 'users (by referralCode)');
              }
              throw err;
            }
          }

          if (referrerUid) {
            const referrerDoc = await getDoc(doc(db, 'users', referrerUid));
            if (referrerDoc.exists()) {
              const referrerData = referrerDoc.data() as UserProfile;
              uplinePath = [referrerUid];
              if (referrerData.uplinePath) {
                uplinePath.push(...referrerData.uplinePath.slice(0, 2));
              }
            }
          }
        } catch (err) {
          throw err;
        }
      }

      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;

      const newReferralCode = await generateUniqueReferralCode();

      try {
        await setDoc(doc(db, 'referralCodes', newReferralCode), {
          uid: user.uid,
          createdAt: Timestamp.now()
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `referralCodes/${newReferralCode}`);
      }

      try {
        await setDoc(doc(db, 'users', user.uid), {
          uid: user.uid,
          username,
          email,
          referralCode: newReferralCode,
          referredBy: referrerUid || null,
          uplinePath: uplinePath,
          teamStats: { levelA: 0, levelB: 0, levelC: 0 },
          balance: 0,
          unlockedBalance: 0,
          totalEarnings: 0,
          teamEarnings: 0,
          rewards: 0,
          todayEarnings: 0,
          status: 'active',
          isAdmin: email === 'primeprofitproject@gmail.com',
          createdAt: Timestamp.now(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
      }

      try {
        if (uplinePath[0]) {
          await updateDoc(doc(db, 'users', uplinePath[0]), { 'teamStats.levelA': increment(1) });
        }
        if (uplinePath[1]) {
          await updateDoc(doc(db, 'users', uplinePath[1]), { 'teamStats.levelB': increment(1) });
        }
        if (uplinePath[2]) {
          await updateDoc(doc(db, 'users', uplinePath[2]), { 'teamStats.levelC': increment(1) });
        }
      } catch (err) {
        console.error("Failed to update upline team stats:", err);
      }

      if (isFirstUser) {
        try {
          await setDoc(doc(db, 'config', 'global'), { firstUserCreated: true }, { merge: true });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'config/global');
        }
      }

      if (referrerUid) {
        try {
          await setDoc(doc(db, 'referrals', `${referrerUid}_${user.uid}`), {
            userId: referrerUid,
            referredUserId: user.uid,
            level: 'A',
            timestamp: Timestamp.now()
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `referrals/${referrerUid}_${user.uid}`);
        }
      }

      navigate('/');
    } catch (err: any) {
      setError(err.message || 'Failed to sign up');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-brand-bg flex flex-col lg:grid lg:grid-cols-12">
      {/* Left / Top Brand Showcase Panel */}
      <aside className="lg:col-span-5 brand-gradient-surface text-white relative overflow-hidden flex flex-col justify-between p-6 sm:p-10 lg:p-12">
        <svg
          className="absolute inset-0 w-full h-full opacity-[0.07] pointer-events-none"
          aria-hidden="true"
        >
          <defs>
            <pattern id="signup-grid" width="36" height="36" patternUnits="userSpaceOnUse">
              <path d="M 36 0 L 0 0 0 36" fill="none" stroke="white" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#signup-grid)" />
        </svg>

        <div className="relative z-10 flex items-center justify-between">
          <BrandLogo variant="light" size="lg" />
        </div>

        <div className="relative z-10 my-8 lg:my-auto max-w-md space-y-4">
          <p className="text-xs font-semibold tracking-wide text-[#5EEAD4]">
            Partner Onboarding
          </p>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-display font-bold leading-tight text-white">
            Start building consistent daily portfolio growth today.
          </h1>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            Register in seconds with your referral code to receive your own unique partner link and activate 24-hour trading cycles.
          </p>
        </div>

        <div className="relative z-10 hidden sm:grid grid-cols-3 gap-4 pt-6 border-t border-white/10">
          <div>
            <p className="text-lg font-display font-bold text-[#5EEAD4] tabular-nums">$15</p>
            <p className="text-xs text-slate-300 mt-0.5">Min Deposit</p>
          </div>
          <div className="border-l border-white/10 pl-4">
            <p className="text-lg font-display font-bold text-white tabular-nums">1.8%</p>
            <p className="text-xs text-slate-300 mt-0.5">Daily Yield ($30+)</p>
          </div>
          <div className="border-l border-white/10 pl-4">
            <p className="text-lg font-display font-bold text-white tabular-nums">$200</p>
            <p className="text-xs text-slate-300 mt-0.5">Monthly Salary Goal</p>
          </div>
        </div>
      </aside>

      {/* Right Registration Form Canvas */}
      <main className="lg:col-span-7 flex-1 flex items-center justify-center px-4 py-8 sm:px-8 lg:px-14">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
          className="w-full max-w-md bg-white rounded-3xl border border-[#E5E7F0] soft-shadow overflow-hidden"
        >
          <div className="h-1.5 w-full brand-gradient-cta" />

          <div className="p-6 sm:p-10 space-y-6">
            <div className="space-y-1.5">
              <h2 className="text-2xl sm:text-3xl font-display font-bold text-[#0B1026]">
                Create your account
              </h2>
              <p className="text-sm text-slate-500">
                Complete your registration details to join PrimeProfit.
              </p>
            </div>

            <form onSubmit={handleSignup} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="signup-username" className="text-xs font-semibold text-slate-700 block">
                  Username
                </label>
                <div className="relative">
                  <UserRound className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} strokeWidth={1.9} />
                  <input
                    id="signup-username"
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Choose a username"
                    className="w-full pl-11 pr-4 py-3 bg-[#F8F9FC] border border-[#E2E5F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#6D28D9]/15 focus:border-[#6D28D9] transition-all text-sm text-slate-900"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="signup-email" className="text-xs font-semibold text-slate-700 block">
                  Email Address
                </label>
                <div className="relative">
                  <AtSign className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} strokeWidth={1.9} />
                  <input
                    id="signup-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full pl-11 pr-4 py-3 bg-[#F8F9FC] border border-[#E2E5F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#6D28D9]/15 focus:border-[#6D28D9] transition-all text-sm text-slate-900"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="signup-password" className="text-xs font-semibold text-slate-700 block">
                  Password
                </label>
                <div className="relative">
                  <LockKeyhole className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} strokeWidth={1.9} />
                  <input
                    id="signup-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a strong password"
                    className="w-full pl-11 pr-11 py-3 bg-[#F8F9FC] border border-[#E2E5F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#6D28D9]/15 focus:border-[#6D28D9] transition-all text-sm text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 transition-colors"
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="signup-ref" className="text-xs font-semibold text-slate-700 block">
                  {isFirstUser ? 'Manager Code' : 'Referral Code'}
                </label>
                <div className="relative">
                  {isFirstUser ? (
                    <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} strokeWidth={1.9} />
                  ) : (
                    <Link2 className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} strokeWidth={1.9} />
                  )}
                  <input
                    id="signup-ref"
                    type="text"
                    required
                    value={referralCode}
                    onChange={(e) => setReferralCode(e.target.value)}
                    placeholder={isFirstUser ? 'Enter FIRSTU' : 'Enter referral code'}
                    className="w-full pl-11 pr-4 py-3 bg-[#F8F9FC] border border-[#E2E5F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#6D28D9]/15 focus:border-[#6D28D9] transition-all text-sm font-mono uppercase text-slate-900"
                  />
                </div>
                {isFirstUser && (
                  <p className="text-xs text-[#6D28D9] font-medium">
                    First account setup detected · Use manager code: FIRSTU
                  </p>
                )}
              </div>

              {error && (
                <div className="p-3.5 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl font-medium">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || isFirstUser === null}
                className="w-full brand-gradient-cta text-white py-3.5 px-5 rounded-xl font-display font-bold text-sm transition-all disabled:opacity-50 flex items-center justify-center gap-2 min-h-[46px] shadow-sm"
              >
                <span>{loading ? 'Creating account...' : 'Create Account'}</span>
                {!loading && <ArrowRight size={17} strokeWidth={2.2} />}
              </button>
            </form>

            <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
              <span className="text-slate-500">
                Already have an account?{' '}
                <Link to="/login" className="text-[#6D28D9] font-semibold hover:text-[#4C1D95] transition-colors">
                  Sign In
                </Link>
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <ShieldCheck size={14} className="text-[#0D9488]" />
                <span>Unique Referral ID</span>
              </span>
            </div>
          </div>
        </motion.div>
      </main>
    </div>
  );
}
