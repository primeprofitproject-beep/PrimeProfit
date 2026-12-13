/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, FormEvent } from 'react';
import { useAuth } from '../App';
import { db } from '../lib/firebase';
import { collection, addDoc, query, where, onSnapshot, orderBy, Timestamp, increment, updateDoc, doc } from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ArrowUpRight, 
  ArrowDownLeft, 
  Copy, 
  CheckCircle2, 
  Clock3, 
  XCircle,
  AlertCircle,
  History
} from 'lucide-react';
import { cn } from '../lib/utils';
import { format } from 'date-fns';

type Tab = 'deposit' | 'withdraw';

export default function AssetsPage() {
  const { profile } = useAuth();
  const [activeTab, setActiveTab] = useState<Tab>('deposit');
  const [amount, setAmount] = useState('');
  const [walletAddress, setWalletAddress] = useState('');
  const [proof, setProof] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [historyItems, setHistoryItems] = useState<{ deposits: any[], withdrawals: any[] }>({ deposits: [], withdrawals: [] });
  const [isHistoryLoading, setIsHistoryLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  const WALLET_ADDRESS = "0xD0F01a65C4dE886D333536241b2415a43289Bf7c";
  const WITHDRAW_FEE = 3;

  useEffect(() => {
    if (!profile) return;

    setIsHistoryLoading(true);

    const fourDaysAgo = new Date();
    fourDaysAgo.setDate(fourDaysAgo.getDate() - 4);
    const filterTimestamp = Timestamp.fromDate(fourDaysAgo);

    const dQuery = query(
      collection(db, 'deposits'), 
      where('userId', '==', profile.uid), 
      where('timestamp', '>=', filterTimestamp),
      orderBy('timestamp', 'desc')
    );
    const wQuery = query(
      collection(db, 'withdrawals'), 
      where('userId', '==', profile.uid), 
      where('timestamp', '>=', filterTimestamp),
      orderBy('timestamp', 'desc')
    );

    const unsubD = onSnapshot(dQuery, (dSnap) => {
      const deposits = dSnap.docs.map(doc => ({ id: doc.id, type: 'deposit', ...doc.data() }));
      setHistoryItems(prev => ({ ...prev, deposits }));
      setIsHistoryLoading(false);
    }, (err) => {
      console.error("Deposits history error:", err);
      setIsHistoryLoading(false);
    });

    const unsubW = onSnapshot(wQuery, (wSnap) => {
      const withdrawals = wSnap.docs.map(doc => ({ id: doc.id, type: 'withdraw', ...doc.data() }));
      setHistoryItems(prev => ({ ...prev, withdrawals }));
      setIsHistoryLoading(false);
    }, (err) => {
      console.error("Withdrawals history error:", err);
      setIsHistoryLoading(false);
    });

    return () => {
      unsubD();
      unsubW();
    };
  }, [profile]);

  const history = React.useMemo(() => {
    const combined = [...historyItems.deposits, ...historyItems.withdrawals];
    return combined.sort((a: any, b: any) => {
      const tA = a.timestamp?.toMillis() || 0;
      const tB = b.timestamp?.toMillis() || 0;
      return tB - tA;
    });
  }, [historyItems]);

  const handleDeposit = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const depositAmount = parseFloat(amount);
    const trimmedProof = proof.trim();

    if (isNaN(depositAmount) || depositAmount < 15) {
      setError('Minimum deposit is $15');
      return;
    }

    if (!trimmedProof) {
      setError('Please enter your transaction proof (TXID) before submitting.');
      return;
    }

    setLoading(true);
    setError('');
    setSuccess('');

    try {
      await addDoc(collection(db, 'deposits'), {
        userId: profile.uid,
        amount: depositAmount,
        proof: trimmedProof.slice(0, 500),
        status: 'pending',
        timestamp: Timestamp.now()
      });
      setSuccess('Deposit request submitted! Please wait for admin approval.');
      setAmount('');
      setProof('');
    } catch (err: any) {
      setError(err.message || 'Failed to submit deposit');
    } finally {
      setLoading(false);
    }
  };

  const handleWithdraw = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const withdrawAmount = Math.round(parseFloat(amount) * 100) / 100;

    const unlockedBalance = profile.unlockedBalance || 0;

    if (isNaN(withdrawAmount) || withdrawAmount < 30) {
      setError('Minimum withdrawal is $30');
      return;
    }

    if (!walletAddress || walletAddress.trim().length < 10) {
      setError('Please enter a valid USDT BEP-20 wallet address');
      return;
    }

    if (withdrawAmount > unlockedBalance) {
      setError(`Insufficient unlocked balance ($${unlockedBalance.toFixed(2)} withdrawable). Locked funds must be unlocked by an administrator.`);
      return;
    }

    const netAmount = Math.max(0, Math.round((withdrawAmount - WITHDRAW_FEE) * 100) / 100);

    setLoading(true);
    setError('');
    setSuccess('');

    try {
      await updateDoc(doc(db, 'users', profile.uid), {
        unlockedBalance: increment(-withdrawAmount)
      });

      await addDoc(collection(db, 'withdrawals'), {
        userId: profile.uid,
        amount: withdrawAmount,
        fee: WITHDRAW_FEE,
        netAmount,
        walletAddress: walletAddress.trim(),
        status: 'pending',
        timestamp: Timestamp.now()
      });

      await addDoc(collection(db, 'transactions'), {
        userId: profile.uid,
        amount: withdrawAmount,
        fee: WITHDRAW_FEE,
        netAmount,
        type: 'withdrawal_request',
        status: 'pending',
        walletAddress: walletAddress.trim(),
        timestamp: Timestamp.now()
      });

      setSuccess(`Withdrawal request submitted! Net payout after $${WITHDRAW_FEE.toFixed(2)} fee: $${netAmount.toFixed(2)}. Processing time is 72 hours.`);
      setAmount('');
      setWalletAddress('');
    } catch (err: any) {
      setError(err.message || 'Failed to submit withdrawal');
    } finally {
      setLoading(false);
    }
  };

  const copyAddress = () => {
    navigator.clipboard.writeText(WALLET_ADDRESS);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-8 pb-10">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-[#0B1026]">My Assets</h1>
          <p className="text-sm text-slate-500 font-medium">Manage your deposits, withdrawals, and recent transactions.</p>
        </div>
        <div className="bg-white px-5 py-3 border border-[#E5E7F0] rounded-2xl soft-shadow flex items-center divide-x divide-[#E5E7F0]">
          <div className="pr-4">
            <span className="text-[11px] font-semibold text-slate-500 block">Locked Balance</span>
            <span className="text-lg font-display font-bold text-[#6D28D9] tabular-nums">
              ${(profile?.balance || 0).toFixed(2)}
            </span>
          </div>
          <div className="pl-4">
            <span className="text-[11px] font-semibold text-slate-500 block">Unlocked (Withdrawable)</span>
            <span className="text-lg font-display font-bold text-[#0D9488] tabular-nums">
              ${(profile?.unlockedBalance || 0).toFixed(2)}
            </span>
          </div>
        </div>
      </header>

      {/* Segmented Tabs */}
      <div className="flex bg-white p-1 rounded-xl border border-[#E5E7F0] w-full sm:w-fit">
        <button
          onClick={() => {
            setActiveTab('deposit');
            setError('');
            setSuccess('');
          }}
          className={cn(
            "flex-1 sm:flex-none px-6 py-2.5 rounded-lg font-display font-bold transition-all flex items-center justify-center gap-2 text-sm whitespace-nowrap",
            activeTab === 'deposit' ? "brand-gradient-cta text-white" : "text-slate-600 hover:bg-[#F3EEFF] hover:text-[#6D28D9]"
          )}
        >
          <ArrowDownLeft size={16} />
          <span>Deposit</span>
        </button>
        <button
          onClick={() => {
            setActiveTab('withdraw');
            setError('');
            setSuccess('');
          }}
          className={cn(
            "flex-1 sm:flex-none px-6 py-2.5 rounded-lg font-display font-bold transition-all flex items-center justify-center gap-2 text-sm whitespace-nowrap",
            activeTab === 'withdraw' ? "brand-gradient-cta text-white" : "text-slate-600 hover:bg-[#F3EEFF] hover:text-[#6D28D9]"
          )}
        >
          <ArrowUpRight size={16} />
          <span>Withdraw</span>
        </button>
      </div>

      <AnimatePresence mode="wait">
        {activeTab === 'deposit' && (
          <motion.div
            key="deposit"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="grid grid-cols-1 lg:grid-cols-2 gap-6"
          >
            <section className="bg-white p-6 sm:p-8 rounded-3xl border border-[#E5E7F0] soft-shadow space-y-6">
              <div className="flex items-start gap-3 p-4 bg-[#F3EEFF] rounded-2xl border border-[#DDD6FE]">
                <AlertCircle className="text-[#6D28D9] shrink-0 mt-0.5" size={18} />
                <div className="text-slate-800 text-xs sm:text-sm leading-relaxed">
                  <p className="font-bold text-[#0B1026] mb-0.5">Security Notice</p>
                  <p>
                    Send only <strong className="text-[#6D28D9] underline decoration-[#14B8A6] decoration-2">USDT (BEP-20)</strong> to the address below. Funds sent on other networks cannot be recovered.
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <label className="text-xs font-semibold text-slate-600 block">
                  Deposit Address (BEP-20)
                </label>
                <div className="p-6 bg-[#F8F9FC] rounded-2xl border border-[#E5E7F0] flex flex-col items-center gap-5">
                  <div className="bg-white p-2.5 rounded-2xl border border-[#E5E7F0] shadow-xs">
                    <img
                      src="/assets/aistudio/image_c99c6551.png"
                      alt="USDT BEP-20 Deposit QR Code"
                      className="w-44 h-44 sm:w-48 sm:h-48 object-contain rounded-xl"
                    />
                  </div>
                  <div className="flex items-center gap-2 w-full">
                    <div className="flex-1 bg-white px-3.5 py-3 rounded-xl border border-[#E5E7F0] font-mono text-xs text-slate-700 select-all truncate">
                      {WALLET_ADDRESS}
                    </div>
                    <button 
                      type="button"
                      onClick={copyAddress}
                      className={cn(
                        "px-3.5 py-3 rounded-xl transition-colors border text-xs font-semibold flex items-center gap-1.5 shrink-0 min-h-[44px]",
                        copied ? "bg-[#0D9488] text-white border-transparent" : "bg-white border-[#E5E7F0] text-[#0B1026] hover:border-[#6D28D9]/40"
                      )}
                    >
                      {copied ? <CheckCircle2 size={16} /> : <Copy size={16} />}
                      <span>{copied ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </section>

            <section className="bg-white p-6 sm:p-8 rounded-3xl border border-[#E5E7F0] soft-shadow">
              <h2 className="text-lg font-display font-bold text-[#0B1026] mb-6">Submit Deposit Request</h2>
              <form onSubmit={handleDeposit} className="space-y-5">
                <div className="space-y-1.5">
                  <div className="flex justify-between items-center">
                    <label className="text-xs font-semibold text-slate-700">Deposit Amount ($)</label>
                    <span className="text-xs font-semibold text-[#0D9488] tabular-nums">Min $15.00</span>
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-4 py-3.5 bg-[#F8F9FC] border border-[#E2E5F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#6D28D9]/15 focus:border-[#6D28D9] transition-all font-mono font-bold text-lg text-[#0B1026] tabular-nums"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="deposit-proof" className="text-xs font-semibold text-slate-700">
                    Transaction Proof (TXID) <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    id="deposit-proof"
                    rows={4}
                    required
                    maxLength={500}
                    value={proof}
                    onChange={(e) => setProof(e.target.value)}
                    placeholder="Enter your transaction hash (TXID) or payment proof for verification"
                    className="w-full px-4 py-3 bg-[#F8F9FC] border border-[#E2E5F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#6D28D9]/15 focus:border-[#6D28D9] transition-all text-sm font-mono resize-none"
                  />
                </div>

                {error && <div className="p-3.5 bg-red-50 text-red-600 text-xs font-semibold rounded-xl border border-red-200">{error}</div>}
                {success && <div className="p-3.5 bg-[#E6FAF7] text-[#0F766E] text-xs font-semibold rounded-xl border border-[#99F6E4]">{success}</div>}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full brand-gradient-cta text-white py-3.5 rounded-xl font-display font-bold text-sm disabled:opacity-50 transition-all min-h-[46px] shadow-sm"
                >
                  {loading ? 'Submitting...' : 'Submit Deposit Request'}
                </button>
              </form>
            </section>
          </motion.div>
        )}

        {activeTab === 'withdraw' && (
          <motion.div
            key="withdraw"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="grid grid-cols-1 lg:grid-cols-2 gap-6"
          >
            <section className="bg-white p-6 sm:p-8 rounded-3xl border border-[#E5E7F0] soft-shadow">
              <div className="flex items-center gap-2.5 mb-6">
                <ArrowUpRight size={20} className="text-[#6D28D9]" />
                <h2 className="text-lg font-display font-bold text-[#0B1026]">Withdraw Funds</h2>
              </div>
              
              <form onSubmit={handleWithdraw} className="space-y-5">
                <div className="space-y-1.5">
                  <div className="flex justify-between items-center">
                    <label className="text-xs font-semibold text-slate-700">Amount ($)</label>
                    <span className="text-xs font-semibold text-[#0D9488] tabular-nums">Min $30.00</span>
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-4 py-3.5 bg-[#F8F9FC] border border-[#E2E5F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#6D28D9]/15 focus:border-[#6D28D9] transition-all font-mono font-bold text-lg text-[#0B1026] tabular-nums"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">USDT BEP-20 Wallet Address</label>
                  <input
                    type="text"
                    required
                    value={walletAddress}
                    onChange={(e) => setWalletAddress(e.target.value)}
                    placeholder="0x..."
                    className="w-full px-4 py-3.5 bg-[#F8F9FC] border border-[#E2E5F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#6D28D9]/15 focus:border-[#6D28D9] transition-all text-xs sm:text-sm font-mono"
                  />
                </div>

                <div className="p-4 bg-[#F8F9FC] rounded-2xl border border-[#E5E7F0] space-y-2.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-medium">Available Unlocked Balance</span>
                    <span className="text-[#0D9488] font-mono font-bold tabular-nums">
                      ${(profile?.unlockedBalance || 0).toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-medium">Locked Balance (Not Withdrawable)</span>
                    <span className="text-[#6D28D9] font-mono font-semibold tabular-nums">
                      ${(profile?.balance || 0).toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-medium">Processing Time</span>
                    <span className="text-[#0B1026] font-semibold">72 Hours</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-medium">Withdrawal Fee</span>
                    <span className="text-[#6D28D9] font-mono font-semibold tabular-nums">
                      ${WITHDRAW_FEE.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-[#E5E7F0]">
                    <span className="text-slate-700 font-semibold">Net Payout</span>
                    <span className="text-[#0D9488] font-mono font-bold tabular-nums">
                      ${parseFloat(amount) >= 30 ? Math.max(0, parseFloat(amount) - WITHDRAW_FEE).toFixed(2) : '0.00'}
                    </span>
                  </div>
                </div>

                {error && <div className="p-3.5 bg-red-50 text-red-600 text-xs font-semibold rounded-xl border border-red-200">{error}</div>}
                {success && <div className="p-3.5 bg-[#E6FAF7] text-[#0F766E] text-xs font-semibold rounded-xl border border-[#99F6E4]">{success}</div>}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full brand-gradient-cta text-white py-3.5 rounded-xl font-display font-bold text-sm disabled:opacity-50 transition-all min-h-[46px] shadow-sm"
                >
                  {loading ? 'Processing...' : 'Request Withdrawal'}
                </button>
              </form>
            </section>

            <section className="brand-gradient-surface p-6 sm:p-8 rounded-3xl text-white space-y-6 border border-white/10 flex flex-col justify-between soft-shadow">
              <div className="space-y-2">
                <h3 className="text-lg font-display font-bold text-[#5EEAD4]">Withdrawal Policy</h3>
                <p className="text-slate-300 text-xs sm:text-sm">Please review the terms before submitting a request.</p>
              </div>
              
              <ul className="space-y-4 text-sm">
                <li className="flex items-start gap-3">
                  <span className="text-[#5EEAD4] font-mono font-bold text-xs pt-0.5">01.</span>
                  <span className="text-slate-200 leading-relaxed">Withdrawals are audited manually by our finance team to maintain network security.</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-[#5EEAD4] font-mono font-bold text-xs pt-0.5">02.</span>
                  <span className="text-slate-200 leading-relaxed">Standard processing time is up to 72 business hours after approval.</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-[#5EEAD4] font-mono font-bold text-xs pt-0.5">03.</span>
                  <span className="text-slate-200 leading-relaxed">Minimum withdrawal threshold is $30.00 USDT (BEP-20) with a flat $3.00 withdrawal fee.</span>
                </li>
              </ul>

              <div className="pt-5 border-t border-white/10 flex items-center gap-4">
                <div className="w-11 h-11 bg-white/10 rounded-xl flex items-center justify-center text-[#5EEAD4] shrink-0">
                  <Clock3 size={22} />
                </div>
                <div>
                  <p className="text-xs text-slate-300">Availability</p>
                  <p className="font-display font-bold text-base">24/7 Service</p>
                </div>
              </div>
            </section>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Unified History Section - Compact & Mobile Optimized */}
      <section className="space-y-4">
        <div className="flex items-center gap-2.5">
          <History size={18} className="text-[#6D28D9]" />
          <h2 className="text-base font-display font-bold text-[#0B1026]">Transaction History</h2>
        </div>

        <div className="bg-white rounded-3xl border border-[#E5E7F0] soft-shadow overflow-hidden min-h-[140px]">
          {isHistoryLoading ? (
            <div className="flex flex-col items-center justify-center py-12 gap-3">
              <div className="w-7 h-7 border-2 border-[#E5E7F0] border-t-[#6D28D9] rounded-full animate-spin" />
              <span className="text-xs font-semibold text-slate-500">Loading history...</span>
            </div>
          ) : history.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <History size={28} className="text-slate-300 mx-auto" />
              <p className="text-xs font-medium text-slate-500">No recent deposit or withdrawal activity.</p>
            </div>
          ) : (
            <>
              {/* Desktop Table View */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="bg-[#F8F9FC] border-b border-[#E5E7F0] text-xs font-semibold text-slate-500">
                      <th className="px-6 py-3.5">Date &amp; Time</th>
                      <th className="px-6 py-3.5">Type</th>
                      <th className="px-6 py-3.5">Amount</th>
                      <th className="px-6 py-3.5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {history.map((item) => (
                      <tr key={item.id} className="hover:bg-[#F8F9FC] transition-colors">
                        <td className="px-6 py-3.5 text-xs font-mono text-slate-600 tabular-nums">
                          {format(item.timestamp.toMillis(), 'MMM dd, yyyy · HH:mm')}
                        </td>
                        <td className="px-6 py-3.5 font-semibold capitalize">
                          <span className={item.type === 'deposit' ? 'text-[#0D9488]' : 'text-[#6D28D9]'}>
                            {item.type}
                          </span>
                        </td>
                        <td className="px-6 py-3.5 font-mono font-bold text-[#0B1026] tabular-nums">
                          <span>${item.amount.toFixed(2)}</span>
                          {item.type === 'withdraw' && typeof item.fee === 'number' && (
                            <span className="block text-[11px] font-normal text-slate-500">
                              Fee ${item.fee.toFixed(2)} · Net ${(item.netAmount ?? Math.max(0, item.amount - item.fee)).toFixed(2)}
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          <span className={cn(
                            "inline-flex items-center gap-1.5 text-xs font-semibold capitalize",
                            item.status === 'pending' ? "text-amber-600" :
                            item.status === 'approved' ? "text-[#0D9488]" :
                            "text-red-600"
                          )}>
                            {item.status === 'pending' && <Clock3 size={13} />}
                            {item.status === 'approved' && <CheckCircle2 size={13} />}
                            {item.status === 'rejected' && <XCircle size={13} />}
                            {item.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Compact List View */}
              <div className="md:hidden divide-y divide-slate-100">
                {history.map((item) => (
                  <div key={item.id} className="p-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={cn(
                        "w-8 h-8 rounded-lg flex items-center justify-center shrink-0",
                        item.type === 'deposit' ? "bg-[#E6FAF7] text-[#0D9488]" : "bg-[#F3EEFF] text-[#6D28D9]"
                      )}>
                        {item.type === 'deposit' ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5 text-xs">
                          <span className="font-bold text-[#0B1026] capitalize">{item.type}</span>
                          <span className="text-slate-300">·</span>
                          <span className={cn(
                            "font-semibold capitalize",
                            item.status === 'pending' ? "text-amber-600" :
                            item.status === 'approved' ? "text-[#0D9488]" :
                            "text-red-600"
                          )}>
                            {item.status}
                          </span>
                        </div>
                        <p className="text-[11px] font-mono text-slate-500 tabular-nums truncate">
                          {format(item.timestamp.toMillis(), 'MMM dd, yyyy · HH:mm')}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-mono font-bold text-[#0B1026] tabular-nums">
                        ${item.amount.toFixed(2)}
                      </p>
                      {item.type === 'withdraw' && typeof item.fee === 'number' && (
                        <p className="text-[10px] font-mono text-slate-500 tabular-nums">
                          Fee ${item.fee.toFixed(2)} · Net ${(item.netAmount ?? Math.max(0, item.amount - item.fee)).toFixed(2)}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
