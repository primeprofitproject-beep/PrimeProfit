/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, FormEvent } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { AtSign, LockKeyhole, Eye, EyeOff, ArrowRight, ShieldCheck } from 'lucide-react';
import BrandLogo from '../components/BrandLogo';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err: any) {
      setError(err.message || 'Failed to login');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-brand-bg flex flex-col lg:grid lg:grid-cols-12">
      {/* Left / Top Brand Showcase Panel */}
      <aside className="lg:col-span-5 brand-gradient-surface text-white relative overflow-hidden flex flex-col justify-between p-6 sm:p-10 lg:p-12">
        {/* Subtle Architectural Grid Overlay */}
        <svg
          className="absolute inset-0 w-full h-full opacity-[0.07] pointer-events-none"
          aria-hidden="true"
        >
          <defs>
            <pattern id="login-grid" width="36" height="36" patternUnits="userSpaceOnUse">
              <path d="M 36 0 L 0 0 0 36" fill="none" stroke="white" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#login-grid)" />
        </svg>

        <div className="relative z-10 flex items-center justify-between">
          <BrandLogo variant="light" size="lg" />
        </div>

        <div className="relative z-10 my-8 lg:my-auto max-w-md space-y-4">
          <p className="text-xs font-semibold tracking-wide text-[#5EEAD4]">
            Automated Portfolio Platform
          </p>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-display font-bold leading-tight text-white">
            Intelligent daily yield architecture, unified in one workspace.
          </h1>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            Access automated 24-hour trading cycles, track your referral network, and manage USDT BEP-20 settlements with clarity.
          </p>
        </div>

        <div className="relative z-10 hidden sm:grid grid-cols-3 gap-4 pt-6 border-t border-white/10">
          <div>
            <p className="text-lg font-display font-bold text-white tabular-nums">24H</p>
            <p className="text-xs text-slate-300 mt-0.5">Cycle Cadence</p>
          </div>
          <div className="border-l border-white/10 pl-4">
            <p className="text-lg font-display font-bold text-[#5EEAD4] tabular-nums">3-Tier</p>
            <p className="text-xs text-slate-300 mt-0.5">Partner Rewards</p>
          </div>
          <div className="border-l border-white/10 pl-4">
            <p className="text-lg font-display font-bold text-white">BEP-20</p>
            <p className="text-xs text-slate-300 mt-0.5">USDT Network</p>
          </div>
        </div>
      </aside>

      {/* Right Authentication Form Canvas */}
      <main className="lg:col-span-7 flex-1 flex items-center justify-center px-4 py-8 sm:px-8 lg:px-14">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
          className="w-full max-w-md bg-white rounded-3xl border border-[#E5E7F0] soft-shadow overflow-hidden"
        >
          <div className="h-1.5 w-full brand-gradient-cta" />

          <div className="p-6 sm:p-10 space-y-7">
            <div className="space-y-1.5">
              <h2 className="text-2xl sm:text-3xl font-display font-bold text-[#0B1026]">
                Sign in to your account
              </h2>
              <p className="text-sm text-slate-500">
                Enter your credentials to access your PrimeProfit dashboard.
              </p>
            </div>

            <form onSubmit={handleLogin} className="space-y-5">
              <div className="space-y-1.5">
                <label htmlFor="login-email" className="text-xs font-semibold text-slate-700 block">
                  Email Address
                </label>
                <div className="relative">
                  <AtSign className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} strokeWidth={1.9} />
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full pl-11 pr-4 py-3.5 bg-[#F8F9FC] border border-[#E2E5F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#6D28D9]/15 focus:border-[#6D28D9] transition-all text-sm text-slate-900"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="login-password" className="text-xs font-semibold text-slate-700 block">
                  Password
                </label>
                <div className="relative">
                  <LockKeyhole className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} strokeWidth={1.9} />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full pl-11 pr-11 py-3.5 bg-[#F8F9FC] border border-[#E2E5F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#6D28D9]/15 focus:border-[#6D28D9] transition-all text-sm text-slate-900"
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

              {error && (
                <div className="p-3.5 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl font-medium">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full brand-gradient-cta text-white py-3.5 px-5 rounded-xl font-display font-bold text-sm transition-all disabled:opacity-50 flex items-center justify-center gap-2 min-h-[46px] shadow-sm"
              >
                <span>{loading ? 'Signing in...' : 'Sign In'}</span>
                {!loading && <ArrowRight size={17} strokeWidth={2.2} />}
              </button>
            </form>

            <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
              <span className="text-slate-500">
                New to PrimeProfit?{' '}
                <Link to="/signup" className="text-[#6D28D9] font-semibold hover:text-[#4C1D95] transition-colors">
                  Create Account
                </Link>
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <ShieldCheck size={14} className="text-[#0D9488]" />
                <span>Encrypted Session</span>
              </span>
            </div>
          </div>
        </motion.div>
      </main>
    </div>
  );
}
