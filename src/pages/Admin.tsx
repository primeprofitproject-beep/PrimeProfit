/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../App';
import {
  collection,
  query,
  onSnapshot,
  orderBy,
  updateDoc,
  setDoc,
  doc,
  increment,
  where,
  addDoc,
  runTransaction,
  Timestamp
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { motion, AnimatePresence } from 'motion/react';
import {
  Users,
  WalletCards,
  SlidersHorizontal,
  Check,
  X,
  UserX,
  UserCheck,
  Pencil,
  Award,
  Search,
  Wrench,
  Clock3,
  Inbox,
  Eye,
  CheckCircle2,
  AlertCircle,
  Megaphone,
  ArrowDownLeft,
  ArrowUpRight,
  Lock,
  Unlock,
  ArrowRightLeft
} from 'lucide-react';
import { cn } from '../lib/utils';
import { format } from 'date-fns';
import { UserProfile, Deposit, Withdrawal, AppConfig, SupportTicket } from '../types';
import BrandLogo from '../components/BrandLogo';

interface Announcement {
  id: string;
  message: string;
  active: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

type AdminTab = 'users' | 'balances' | 'deposits' | 'withdrawals' | 'support' | 'announcements' | 'maintenance';
type TicketFilter = 'all' | 'open' | 'in_progress' | 'resolved';

export default function AdminPage() {
  const { profile } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('users');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [referralUplinerMap, setReferralUplinerMap] = useState<Record<string, string>>({});
  const [deposits, setDeposits] = useState<Deposit[]>([]);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);

  const [searchTerm, setSearchTerm] = useState('');
  const [ticketSearch, setTicketSearch] = useState('');
  const [ticketFilter, setTicketFilter] = useState<TicketFilter>('all');
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [ticketStatusLoading, setTicketStatusLoading] = useState(false);

  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // User reward inline editing
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState('');
  const [editType, setEditType] = useState<'reward' | null>(null);

  // Dedicated Balance Management workspace state
  const [selectedBalanceUserId, setSelectedBalanceUserId] = useState<string>('');
  const [balanceUserSearch, setBalanceUserSearch] = useState('');
  const [unlockAmount, setUnlockAmount] = useState('');
  const [rewardGrantAmount, setRewardGrantAmount] = useState('');
  const [adjustTarget, setAdjustTarget] = useState<'locked' | 'unlocked'>('locked');
  const [adjustAmount, setAdjustAmount] = useState('');
  const [balanceActionLoading, setBalanceActionLoading] = useState(false);

  // Global Config / Maintenance Mode Form states
  const [globalConfig, setGlobalConfig] = useState<AppConfig | null>(null);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [allowUsersDuringMaintenance, setAllowUsersDuringMaintenance] = useState(false);
  const [maintenanceEndDate, setMaintenanceEndDate] = useState('');
  const [maintenanceMessage, setMaintenanceMessage] = useState('');
  const [daysHelper, setDaysHelper] = useState('');
  const [hoursHelper, setHoursHelper] = useState('');
  const [saveLoading, setSaveLoading] = useState(false);

  // Announcement state
  const [newMsg, setNewMsg] = useState('');
  const [isEditingAnn, setIsEditingAnn] = useState<string | null>(null);
  const [editAnnText, setEditAnnText] = useState('');

  const showNotice = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 4500);
  };

  useEffect(() => {
    if (globalConfig) {
      setMaintenanceMode(globalConfig.maintenanceMode || false);
      setAllowUsersDuringMaintenance(globalConfig.allowUsersDuringMaintenance || false);
      setMaintenanceEndDate(globalConfig.maintenanceEndDate || '');
      setMaintenanceMessage(globalConfig.maintenanceMessage || '');
    }
  }, [globalConfig]);

  useEffect(() => {
    if (!profile?.isAdmin) return;

    const unsubConfig = onSnapshot(doc(db, 'config', 'global'), (snap) => {
      if (snap.exists()) {
        setGlobalConfig(snap.data() as AppConfig);
      }
    }, (err) => {
      console.error("Admin unsubConfig error:", err);
    });

    const unsubUsers = onSnapshot(query(collection(db, 'users'), orderBy('createdAt', 'desc')), (snap) => {
      setUsers(snap.docs.map(d => ({ ...d.data(), uid: d.id } as UserProfile)));
    }, (err) => {
      console.error("Admin unsubUsers error:", err);
      handleFirestoreError(err, OperationType.GET, 'users');
    });

    const unsubReferrals = onSnapshot(
      query(collection(db, 'referrals'), where('level', '==', 'A')),
      (snap) => {
        const map: Record<string, string> = {};
        snap.docs.forEach((d) => {
          const data = d.data() as { userId?: string; referredUserId?: string };
          if (data.referredUserId && data.userId) {
            map[data.referredUserId] = data.userId;
          }
        });
        setReferralUplinerMap(map);
      },
      (err) => {
        console.error("Admin unsubReferrals error:", err);
      }
    );

    const unsubDeposits = onSnapshot(query(collection(db, 'deposits'), orderBy('timestamp', 'desc')), (snap) => {
      setDeposits(snap.docs.map(d => ({ id: d.id, ...d.data() } as Deposit)));
    }, (err) => {
      console.error("Admin unsubDeposits error:", err);
      handleFirestoreError(err, OperationType.GET, 'deposits');
    });

    const unsubWithdrawals = onSnapshot(query(collection(db, 'withdrawals'), orderBy('timestamp', 'desc')), (snap) => {
      setWithdrawals(snap.docs.map(d => ({ id: d.id, ...d.data() } as Withdrawal)));
    }, (err) => {
      console.error("Admin unsubWithdrawals error:", err);
      handleFirestoreError(err, OperationType.GET, 'withdrawals');
    });

    const unsubAnnouncements = onSnapshot(query(collection(db, 'announcements'), orderBy('createdAt', 'desc')), (snap) => {
      setAnnouncements(snap.docs.map(d => ({ id: d.id, ...d.data() } as Announcement)));
    }, (err) => {
      console.error("Admin unsubAnnouncements error:", err);
      handleFirestoreError(err, OperationType.GET, 'announcements');
    });

    const unsubTickets = onSnapshot(query(collection(db, 'supportTickets'), orderBy('createdAt', 'desc')), (snap) => {
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() } as SupportTicket));
      setSupportTickets(list);
      setSelectedTicket((prev) => (prev ? list.find((t) => t.id === prev.id) || null : null));
    }, (err) => {
      console.error("Admin unsubTickets error:", err);
      handleFirestoreError(err, OperationType.LIST, 'supportTickets');
    });

    return () => {
      unsubConfig();
      unsubUsers();
      unsubReferrals();
      unsubDeposits();
      unsubWithdrawals();
      unsubAnnouncements();
      unsubTickets();
    };
  }, [profile]);

  const openTicketCount = useMemo(
    () => supportTickets.filter((t) => t.status === 'open').length,
    [supportTickets]
  );

  const filteredUsers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return users;
    return users.filter(u =>
      (u.username || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      (u.uid || '').toLowerCase().includes(q) ||
      (u.referredBy || '').toLowerCase().includes(q)
    );
  }, [users, searchTerm]);

  const balanceDirectoryUsers = useMemo(() => {
    const q = balanceUserSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(u =>
      (u.username || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      (u.uid || '').toLowerCase().includes(q)
    );
  }, [users, balanceUserSearch]);

  const selectedBalanceUser = useMemo(
    () => users.find((u) => u.uid === selectedBalanceUserId) || null,
    [users, selectedBalanceUserId]
  );

  const filteredTickets = useMemo(() => {
    const q = ticketSearch.trim().toLowerCase();
    return supportTickets.filter((t) => {
      if (ticketFilter !== 'all' && t.status !== ticketFilter) return false;
      if (!q) return true;
      return (
        (t.subject || '').toLowerCase().includes(q) ||
        (t.message || '').toLowerCase().includes(q) ||
        (t.userName || '').toLowerCase().includes(q) ||
        (t.userId || '').toLowerCase().includes(q) ||
        (t.userEmail || '').toLowerCase().includes(q)
      );
    });
  }, [supportTickets, ticketFilter, ticketSearch]);

  if (!profile?.isAdmin) {
    return (
      <div className="bg-white rounded-3xl border border-[#E5E7F0] p-12 text-center">
        <p className="font-display font-bold text-[#0B1026]">Access Denied</p>
        <p className="text-sm text-slate-500 mt-1">Administrator privileges are required to view this page.</p>
      </div>
    );
  }

  const resolveUplinerId = (u: UserProfile): string | null => {
    if (u.referredBy && u.referredBy.trim()) return u.referredBy.trim();
    if (u.uplinePath && u.uplinePath.length > 0 && u.uplinePath[0]) return u.uplinePath[0];
    if (referralUplinerMap[u.uid]) return referralUplinerMap[u.uid];
    return null;
  };

  const handleUpdateStatus = async (userId: string, status: 'active' | 'blocked') => {
    const targetUser = users.find(u => u.uid === userId);
    if ((targetUser?.isAdmin || targetUser?.role === 'admin') && status === 'blocked') {
      showNotice('error', 'Admin accounts cannot be blocked.');
      return;
    }

    setLoading(true);
    try {
      await updateDoc(doc(db, 'users', userId), { status });
      showNotice('success', `User status updated to ${status}.`);
    } catch (err) {
      console.error(err);
      handleFirestoreError(err, OperationType.UPDATE, `users/${userId}`);
    } finally {
      setLoading(false);
    }
  };

  const openBalanceManager = (userId: string) => {
    setSelectedBalanceUserId(userId);
    setUnlockAmount('');
    setRewardGrantAmount('');
    setAdjustAmount('');
    setActiveTab('balances');
  };

  const handleConfirmEdit = async () => {
    if (!editingUserId || !editingValue || !editType) return;
    const val = Math.round(parseFloat(editingValue) * 100) / 100;
    if (isNaN(val) || val <= 0) {
      showNotice('error', 'Please enter a valid reward amount greater than $0.00.');
      return;
    }

    setLoading(true);
    try {
      await updateDoc(doc(db, 'users', editingUserId), {
        rewards: increment(val),
        unlockedBalance: increment(val),
        totalEarnings: increment(val),
        todayEarnings: increment(val)
      });
      await addDoc(collection(db, 'transactions'), {
        userId: editingUserId,
        amount: val,
        type: 'reward',
        status: 'completed',
        timestamp: Timestamp.now(),
        adminId: profile?.uid
      });
      showNotice('success', `Reward of $${val.toFixed(2)} credited to Rewards and Unlocked Balance.`);
      setEditingUserId(null);
      setEditingValue('');
      setEditType(null);
    } catch (err) {
      console.error(err);
      handleFirestoreError(err, OperationType.UPDATE, `users/${editingUserId}`);
    } finally {
      setLoading(false);
    }
  };

  const handleUnlockUserBalance = async () => {
    if (!selectedBalanceUser) return;
    const raw = parseFloat(unlockAmount);
    const amt = Math.round(raw * 100) / 100;

    if (isNaN(amt) || amt <= 0) {
      showNotice('error', 'Enter a valid amount greater than $0.00 to unlock.');
      return;
    }

    setBalanceActionLoading(true);
    try {
      await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', selectedBalanceUser.uid);
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists()) {
          throw new Error('Selected user account was not found.');
        }

        const data = userSnap.data() as UserProfile;
        const currentLocked = Number(data.balance || 0);
        const currentUnlocked = Number(data.unlockedBalance || 0);

        if (amt > currentLocked + 1e-9) {
          throw new Error(`Cannot unlock $${amt.toFixed(2)}. User only has $${currentLocked.toFixed(2)} in Locked Balance.`);
        }

        const nextLocked = Math.max(0, Math.round((currentLocked - amt) * 100) / 100);
        const nextUnlocked = Math.round((currentUnlocked + amt) * 100) / 100;

        tx.update(userRef, {
          balance: nextLocked,
          unlockedBalance: nextUnlocked,
        });
      });

      await addDoc(collection(db, 'transactions'), {
        userId: selectedBalanceUser.uid,
        amount: amt,
        type: 'admin_adjustment',
        subtype: 'balance_unlock',
        status: 'completed',
        timestamp: Timestamp.now(),
        adminId: profile?.uid
      });

      showNotice(
        'success',
        `Unlocked $${amt.toFixed(2)} for ${selectedBalanceUser.username}. Locked Balance reduced and Unlocked Balance increased.`
      );
      setUnlockAmount('');
    } catch (err: any) {
      console.error(err);
      showNotice('error', err?.message || 'Failed to unlock balance.');
    } finally {
      setBalanceActionLoading(false);
    }
  };

  const handleGrantUserReward = async () => {
    if (!selectedBalanceUser) return;
    const raw = parseFloat(rewardGrantAmount);
    const amt = Math.round(raw * 100) / 100;

    if (isNaN(amt) || amt <= 0) {
      showNotice('error', 'Enter a valid reward amount greater than $0.00.');
      return;
    }

    setBalanceActionLoading(true);
    try {
      await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', selectedBalanceUser.uid);
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists()) throw new Error('Selected user account was not found.');

        const data = userSnap.data() as UserProfile;
        const nextRewards = Math.round((Number(data.rewards || 0) + amt) * 100) / 100;
        const nextUnlocked = Math.round((Number(data.unlockedBalance || 0) + amt) * 100) / 100;
        const nextTotalEarnings = Math.round((Number(data.totalEarnings || 0) + amt) * 100) / 100;
        const nextTodayEarnings = Math.round((Number(data.todayEarnings || 0) + amt) * 100) / 100;

        tx.update(userRef, {
          rewards: nextRewards,
          unlockedBalance: nextUnlocked,
          totalEarnings: nextTotalEarnings,
          todayEarnings: nextTodayEarnings,
        });
      });

      await addDoc(collection(db, 'transactions'), {
        userId: selectedBalanceUser.uid,
        amount: amt,
        type: 'reward',
        status: 'completed',
        timestamp: Timestamp.now(),
        adminId: profile?.uid
      });

      showNotice(
        'success',
        `Credited $${amt.toFixed(2)} reward to ${selectedBalanceUser.username}'s Rewards and Unlocked Balance.`
      );
      setRewardGrantAmount('');
    } catch (err: any) {
      console.error(err);
      showNotice('error', err?.message || 'Failed to grant reward.');
    } finally {
      setBalanceActionLoading(false);
    }
  };

  const handleAdjustUserBalance = async () => {
    if (!selectedBalanceUser) return;
    const raw = parseFloat(adjustAmount);
    const amt = Math.round(raw * 100) / 100;

    if (isNaN(amt) || amt === 0) {
      showNotice('error', 'Enter a non-zero adjustment amount.');
      return;
    }

    setBalanceActionLoading(true);
    try {
      await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', selectedBalanceUser.uid);
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists()) throw new Error('Selected user account was not found.');

        const data = userSnap.data() as UserProfile;
        if (adjustTarget === 'locked') {
          const nextLocked = Math.round((Number(data.balance || 0) + amt) * 100) / 100;
          if (nextLocked < 0) {
            throw new Error('Adjustment would make Locked Balance negative.');
          }
          tx.update(userRef, { balance: nextLocked });
        } else {
          const nextUnlocked = Math.round((Number(data.unlockedBalance || 0) + amt) * 100) / 100;
          if (nextUnlocked < 0) {
            throw new Error('Adjustment would make Unlocked Balance negative.');
          }
          tx.update(userRef, { unlockedBalance: nextUnlocked });
        }
      });

      await addDoc(collection(db, 'transactions'), {
        userId: selectedBalanceUser.uid,
        amount: Math.abs(amt),
        type: 'admin_adjustment',
        subtype: adjustTarget === 'locked' ? 'locked_adjustment' : 'unlocked_adjustment',
        direction: amt >= 0 ? 'credit' : 'debit',
        status: 'completed',
        timestamp: Timestamp.now(),
        adminId: profile?.uid
      });

      showNotice(
        'success',
        `${adjustTarget === 'locked' ? 'Locked' : 'Unlocked'} Balance adjusted by ${amt >= 0 ? '+' : '-'}$${Math.abs(amt).toFixed(2)} for ${selectedBalanceUser.username}.`
      );
      setAdjustAmount('');
    } catch (err: any) {
      console.error(err);
      showNotice('error', err?.message || 'Failed to adjust balance.');
    } finally {
      setBalanceActionLoading(false);
    }
  };

  const handleApproveDeposit = async (dep: Deposit) => {
    setLoading(true);
    try {
      await updateDoc(doc(db, 'deposits', dep.id), { status: 'approved' });
      await updateDoc(doc(db, 'users', dep.userId), { balance: increment(dep.amount) });
      await addDoc(collection(db, 'transactions'), {
        userId: dep.userId,
        amount: dep.amount,
        type: 'deposit',
        status: 'approved',
        depositId: dep.id,
        timestamp: Timestamp.now()
      });
      showNotice('success', `Deposit of $${dep.amount.toFixed(2)} approved.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `deposits/${dep.id}`);
    } finally {
      setLoading(false);
    }
  };

  const handleRejectDeposit = async (id: string) => {
    setLoading(true);
    try {
      await updateDoc(doc(db, 'deposits', id), { status: 'rejected' });
      showNotice('success', 'Deposit marked as rejected.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `deposits/${id}`);
    } finally {
      setLoading(false);
    }
  };

  const handleApproveWithdraw = async (withd: Withdrawal) => {
    setLoading(true);
    try {
      await updateDoc(doc(db, 'withdrawals', withd.id), { status: 'approved' });
      await addDoc(collection(db, 'transactions'), {
        userId: withd.userId,
        amount: -withd.amount,
        type: 'withdrawal',
        status: 'approved',
        withdrawalId: withd.id,
        timestamp: Timestamp.now()
      });
      showNotice('success', `Withdrawal of $${withd.amount.toFixed(2)} approved.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `withdrawals/${withd.id}`);
    } finally {
      setLoading(false);
    }
  };

  const handleRejectWithdraw = async (withd: Withdrawal) => {
    setLoading(true);
    try {
      await updateDoc(doc(db, 'withdrawals', withd.id), { status: 'rejected' });
      await updateDoc(doc(db, 'users', withd.userId), { unlockedBalance: increment(withd.amount) });
      await addDoc(collection(db, 'transactions'), {
        userId: withd.userId,
        amount: withd.amount,
        type: 'withdrawal_refund',
        status: 'completed',
        withdrawalId: withd.id,
        timestamp: Timestamp.now()
      });
      showNotice('success', `Withdrawal rejected and $${withd.amount.toFixed(2)} refunded to Unlocked Balance.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `withdrawals/${withd.id}`);
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateTicketStatus = async (ticketId: string, newStatus: 'open' | 'in_progress' | 'resolved') => {
    setTicketStatusLoading(true);
    try {
      await updateDoc(doc(db, 'supportTickets', ticketId), {
        status: newStatus,
        updatedAt: Timestamp.now()
      });
      showNotice('success', `Ticket marked as ${newStatus.replace('_', ' ')}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `supportTickets/${ticketId}`);
    } finally {
      setTicketStatusLoading(false);
    }
  };

  const handleCreateAnnouncement = async () => {
    if (!newMsg.trim()) return;
    setLoading(true);
    try {
      await addDoc(collection(db, 'announcements'), {
        message: newMsg.trim(),
        active: true,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now()
      });
      setNewMsg('');
      showNotice('success', 'Announcement published.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'announcements');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleAnnouncement = async (id: string, current: boolean) => {
    setLoading(true);
    try {
      await updateDoc(doc(db, 'announcements', id), {
        active: !current,
        updatedAt: Timestamp.now()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `announcements/${id}`);
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateAnnouncement = async (id: string, msg: string) => {
    if (!msg.trim()) return;
    setLoading(true);
    try {
      await updateDoc(doc(db, 'announcements', id), {
        message: msg.trim(),
        updatedAt: Timestamp.now()
      });
      setIsEditingAnn(null);
      setEditAnnText('');
      showNotice('success', 'Announcement updated.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `announcements/${id}`);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveMaintenance = async () => {
    setSaveLoading(true);
    try {
      await setDoc(doc(db, 'config', 'global'), {
        maintenanceMode,
        allowUsersDuringMaintenance,
        maintenanceEndDate,
        maintenanceMessage
      }, { merge: true });
      showNotice('success', 'Maintenance mode settings saved successfully.');
    } catch (err) {
      console.error(err);
      handleFirestoreError(err, OperationType.UPDATE, 'config/global');
    } finally {
      setSaveLoading(false);
    }
  };

  const handleApplyDuration = () => {
    const days = parseInt(daysHelper, 10) || 0;
    const hours = parseInt(hoursHelper, 10) || 0;
    if (days === 0 && hours === 0) {
      showNotice('error', 'Please enter a valid number of days or hours first.');
      return;
    }
    const current = new Date();
    current.setDate(current.getDate() + days);
    current.setHours(current.getHours() + hours);

    const year = current.getFullYear();
    const month = String(current.getMonth() + 1).padStart(2, '0');
    const date = String(current.getDate()).padStart(2, '0');
    const hour = String(current.getHours()).padStart(2, '0');
    const min = String(current.getMinutes()).padStart(2, '0');

    setMaintenanceEndDate(`${year}-${month}-${date}T${hour}:${min}`);
    setDaysHelper('');
    setHoursHelper('');
  };

  const formatTicketTime = (ts?: Timestamp) => {
    if (!ts?.toMillis) return '—';
    return format(ts.toMillis(), 'MMM dd, yyyy · HH:mm');
  };

  const formatTicketStatusLabel = (status: SupportTicket['status']) => {
    if (status === 'in_progress') return 'In Progress';
    if (status === 'resolved') return 'Resolved';
    return 'Open';
  };

  const tabs: { id: AdminTab; label: string; icon: typeof Users; count?: number }[] = [
    { id: 'users', label: 'Users', icon: Users },
    { id: 'balances', label: 'Balance Management', icon: ArrowRightLeft },
    { id: 'deposits', label: 'Deposits', icon: ArrowDownLeft },
    { id: 'withdrawals', label: 'Withdrawals', icon: ArrowUpRight },
    { id: 'support', label: 'Support Inbox', icon: Inbox, count: openTicketCount },
    { id: 'announcements', label: 'Announcements', icon: Megaphone },
    { id: 'maintenance', label: 'Maintenance', icon: SlidersHorizontal },
  ];

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-[#0B1026] flex items-center gap-2.5">
            <SlidersHorizontal className="text-[#6D28D9] shrink-0" size={24} />
            <span>Admin Control</span>
          </h1>
          <p className="text-sm text-slate-500 font-medium">
            Users, financials, support inbox, announcements, and maintenance
          </p>
        </div>
      </header>

      {/* Inline Feedback Banner */}
      {feedback && (
        <div
          className={cn(
            "p-4 rounded-2xl border text-sm font-medium flex items-center justify-between gap-3",
            feedback.type === 'success'
              ? "bg-[#E6FAF7] border-[#99F6E4] text-[#0F766E]"
              : "bg-red-50 border-red-200 text-red-700"
          )}
        >
          <div className="flex items-center gap-2.5">
            {feedback.type === 'success' ? (
              <CheckCircle2 size={18} className="shrink-0" />
            ) : (
              <AlertCircle size={18} className="shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-current opacity-60 hover:opacity-100"
            aria-label="Dismiss notification"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <nav className="flex items-center gap-1.5 bg-white p-1.5 rounded-2xl border border-[#E5E7F0] soft-shadow overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-xs sm:text-sm transition-all whitespace-nowrap shrink-0",
              activeTab === tab.id
                ? "brand-gradient-cta text-white shadow-xs"
                : "text-slate-600 hover:bg-[#F3EEFF] hover:text-[#6D28D9]"
            )}
          >
            <tab.icon size={16} />
            <span>{tab.label}</span>
            {typeof tab.count === 'number' && tab.count > 0 && (
              <span
                className={cn(
                  "px-1.5 py-0.5 rounded-md text-[11px] font-mono font-bold tabular-nums",
                  activeTab === tab.id
                    ? "bg-white/20 text-white"
                    : "bg-[#F3EEFF] text-[#6D28D9]"
                )}
              >
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </nav>

      {/* Main Content Container */}
      <div className="bg-white rounded-3xl border border-[#E5E7F0] soft-shadow overflow-hidden min-h-[420px]">
        {/* USERS TAB */}
        {activeTab === 'users' && (
          <div className="flex flex-col">
            <div className="p-5 sm:p-6 border-b border-[#E5E7F0] flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#F8F9FC]">
              <div>
                <h2 className="font-display font-bold text-[#0B1026] text-lg">User Registry</h2>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">{filteredUsers.length} registered accounts</p>
              </div>
              <div className="relative w-full sm:w-80">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
                <input
                  type="text"
                  placeholder="Search UID, Email, Username, Upliner..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 bg-white border border-[#E2E5F0] rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/15 focus:border-[#6D28D9] transition-colors"
                />
              </div>
            </div>

            {/* Desktop Users Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-[#F8F9FC] border-b border-[#E5E7F0] text-xs font-semibold text-slate-500">
                    <th className="px-6 py-3.5">User Information</th>
                    <th className="px-6 py-3.5">Financials</th>
                    <th className="px-6 py-3.5">Status</th>
                    <th className="px-6 py-3.5 text-right">Management</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.map((u) => {
                    const uplinerId = resolveUplinerId(u);
                    return (
                      <tr key={u.uid} className="hover:bg-[#F8F9FC] transition-colors">
                        <td className="px-6 py-4">
                          <div className="flex flex-col gap-1">
                            <span className="font-display font-bold text-[#0B1026] text-sm">{u.username}</span>
                            <span className="text-[11px] text-slate-500 font-mono">
                              ID: {u.uid}
                            </span>
                            <span className="text-xs text-slate-600">{u.email}</span>
                            <span className="text-[11px] font-mono text-slate-500">
                              Upliner ID:{' '}
                              <span className={cn("font-semibold", uplinerId ? "text-[#6D28D9]" : "text-slate-400")}>
                                {uplinerId || 'No Upliner'}
                              </span>
                            </span>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-2 text-xs">
                              <span className="text-slate-500 font-medium">Locked:</span>
                              <span className="font-display font-bold text-[#6D28D9] tabular-nums">
                                ${(u.balance || 0).toFixed(2)}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-xs">
                              <span className="text-slate-500 font-medium">Unlocked:</span>
                              <span className="font-display font-bold text-[#0D9488] tabular-nums">
                                ${(u.unlockedBalance || 0).toFixed(2)}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <span
                            className={cn(
                              "text-xs font-semibold capitalize",
                              u.status === 'active' ? "text-[#0D9488]" : "text-red-600"
                            )}
                          >
                            {u.status}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right">
                          {editingUserId === u.uid ? (
                            <div className="flex items-center justify-end gap-2">
                              <input
                                type="number"
                                step="0.01"
                                min="0.01"
                                value={editingValue}
                                onChange={(e) => setEditingValue(e.target.value)}
                                className="w-28 px-3 py-2 text-xs border border-[#E2E5F0] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/15 font-mono font-bold text-[#0B1026]"
                                placeholder="Reward $"
                                autoFocus
                              />
                              <button
                                type="button"
                                onClick={handleConfirmEdit}
                                disabled={loading}
                                className="p-2 rounded-lg bg-[#0D9488] text-white hover:bg-[#0F766E] disabled:opacity-50"
                                title="Confirm"
                              >
                                <Check size={15} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingUserId(null)}
                                disabled={loading}
                                className="p-2 rounded-lg bg-white border border-[#E5E7F0] text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                                title="Cancel"
                              >
                                <X size={15} />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                disabled={loading}
                                title={u.status === 'active' ? 'Restrict User' : 'Reactivate User'}
                                onClick={() => handleUpdateStatus(u.uid, u.status === 'active' ? 'blocked' : 'active')}
                                className={cn(
                                  "p-2.5 rounded-xl transition-colors border",
                                  u.status === 'active'
                                    ? "text-red-600 bg-white hover:bg-red-50 border-red-200"
                                    : "text-[#0D9488] bg-white hover:bg-[#E6FAF7] border-[#99F6E4]",
                                  loading && "opacity-50 cursor-not-allowed"
                                )}
                              >
                                {u.status === 'active' ? <UserX size={16} /> : <UserCheck size={16} />}
                              </button>
                              <button
                                type="button"
                                disabled={loading}
                                title="Manage & Unlock Balance"
                                onClick={() => openBalanceManager(u.uid)}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E5E7F0] bg-white text-[#6D28D9] hover:bg-[#F3EEFF] transition-colors text-xs font-semibold disabled:opacity-50"
                              >
                                <ArrowRightLeft size={14} />
                                <span>Manage</span>
                              </button>
                              <button
                                type="button"
                                disabled={loading}
                                title="Award Reward"
                                onClick={() => {
                                  setEditingUserId(u.uid);
                                  setEditType('reward');
                                  setEditingValue('');
                                }}
                                className="p-2.5 rounded-xl border border-[#99F6E4] bg-white text-[#0D9488] hover:bg-[#E6FAF7] transition-colors disabled:opacity-50"
                              >
                                <Award size={16} />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Users List */}
            <div className="md:hidden divide-y divide-slate-100">
              {filteredUsers.map((u) => {
                const uplinerId = resolveUplinerId(u);
                return (
                  <div key={u.uid} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-display font-bold text-[#0B1026] text-sm truncate">{u.username}</p>
                        <p className="text-[11px] font-mono text-slate-500 break-all">ID: {u.uid}</p>
                        <p className="text-xs text-slate-600 break-all">{u.email}</p>
                        <p className="text-[11px] font-mono text-slate-500 break-all">
                          Upliner ID:{' '}
                          <span className={cn("font-semibold", uplinerId ? "text-[#6D28D9]" : "text-slate-400")}>
                            {uplinerId || 'No Upliner'}
                          </span>
                        </p>
                      </div>
                      <div className="text-right shrink-0 space-y-0.5">
                        <p className="font-display font-bold text-[#6D28D9] text-sm tabular-nums">
                          L: ${(u.balance || 0).toFixed(2)}
                        </p>
                        <p className="font-display font-bold text-[#0D9488] text-sm tabular-nums">
                          U: ${(u.unlockedBalance || 0).toFixed(2)}
                        </p>
                        <p className={cn("text-xs font-semibold capitalize", u.status === 'active' ? "text-[#0D9488]" : "text-red-600")}>
                          {u.status}
                        </p>
                      </div>
                    </div>

                    {editingUserId === u.uid ? (
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          value={editingValue}
                          onChange={(e) => setEditingValue(e.target.value)}
                          className="flex-1 px-3 py-2 text-xs border border-[#E2E5F0] rounded-lg bg-white font-mono font-bold text-[#0B1026]"
                          placeholder="Reward $"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={handleConfirmEdit}
                          disabled={loading}
                          className="p-2.5 rounded-lg bg-[#0D9488] text-white"
                        >
                          <Check size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingUserId(null)}
                          disabled={loading}
                          className="p-2.5 rounded-lg border border-[#E5E7F0] text-slate-600"
                        >
                          <X size={15} />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => handleUpdateStatus(u.uid, u.status === 'active' ? 'blocked' : 'active')}
                          className={cn(
                            "flex-1 py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5",
                            u.status === 'active'
                              ? "text-red-600 border-red-200 bg-white"
                              : "text-[#0D9488] border-[#99F6E4] bg-white"
                          )}
                        >
                          {u.status === 'active' ? <UserX size={14} /> : <UserCheck size={14} />}
                          <span>{u.status === 'active' ? 'Block' : 'Activate'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => openBalanceManager(u.uid)}
                          className="flex-1 py-2 px-3 rounded-xl border border-[#E5E7F0] bg-white text-[#6D28D9] text-xs font-semibold flex items-center justify-center gap-1.5"
                        >
                          <ArrowRightLeft size={14} />
                          <span>Balances</span>
                        </button>
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => {
                            setEditingUserId(u.uid);
                            setEditType('reward');
                            setEditingValue('');
                          }}
                          className="flex-1 py-2 px-3 rounded-xl border border-[#99F6E4] bg-white text-[#0D9488] text-xs font-semibold flex items-center justify-center gap-1.5"
                        >
                          <Award size={14} />
                          <span>Reward</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {filteredUsers.length === 0 && (
              <div className="p-12 text-center text-sm text-slate-500">
                No users match your search criteria.
              </div>
            )}
          </div>
        )}

        {/* BALANCE MANAGEMENT TAB */}
        {activeTab === 'balances' && (
          <div className="flex flex-col">
            <div className="p-5 sm:p-6 border-b border-[#E5E7F0] bg-[#F8F9FC] space-y-1">
              <h2 className="font-display font-bold text-[#0B1026] text-lg flex items-center gap-2">
                <ArrowRightLeft size={19} className="text-[#6D28D9]" />
                <span>Balance Management</span>
              </h2>
              <p className="text-xs text-slate-500">
                Select an account to unlock Locked Balance into withdrawable Unlocked Balance, or manage balances independently.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#E5E7F0]">
              {/* User Selector Column */}
              <div className="lg:col-span-5 p-5 sm:p-6 space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 block">Select User</label>
                  <div className="relative">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input
                      type="text"
                      value={balanceUserSearch}
                      onChange={(e) => setBalanceUserSearch(e.target.value)}
                      placeholder="Filter by username, email, or UID..."
                      className="w-full pl-10 pr-4 py-2.5 bg-[#F8F9FC] border border-[#E2E5F0] rounded-xl text-sm text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#6D28D9]/15 focus:border-[#6D28D9]"
                    />
                  </div>
                </div>

                <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-100 border border-[#E5E7F0] rounded-2xl">
                  {balanceDirectoryUsers.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">No matching users found.</div>
                  ) : (
                    balanceDirectoryUsers.map((u) => {
                      const isSelected = u.uid === selectedBalanceUserId;
                      return (
                        <button
                          key={u.uid}
                          type="button"
                          onClick={() => {
                            setSelectedBalanceUserId(u.uid);
                            setUnlockAmount('');
                            setRewardGrantAmount('');
                            setAdjustAmount('');
                          }}
                          className={cn(
                            "w-full text-left p-3.5 transition-colors flex items-center justify-between gap-3",
                            isSelected ? "bg-[#F3EEFF]" : "bg-white hover:bg-[#F8F9FC]"
                          )}
                        >
                          <div className="min-w-0">
                            <p className={cn("font-display font-bold text-sm truncate", isSelected ? "text-[#6D28D9]" : "text-[#0B1026]")}>
                              {u.username}
                            </p>
                            <p className="text-xs text-slate-500 truncate">{u.email}</p>
                            <p className="text-[11px] font-mono text-slate-400 truncate">{u.uid}</p>
                          </div>
                          <div className="text-right shrink-0 space-y-0.5">
                            <p className="text-xs font-mono font-bold text-[#6D28D9] tabular-nums">
                              Locked: ${(u.balance || 0).toFixed(2)}
                            </p>
                            <p className="text-xs font-mono font-bold text-[#0D9488] tabular-nums">
                              Unlocked: ${(u.unlockedBalance || 0).toFixed(2)}
                            </p>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Selected User Balance Operations Column */}
              <div className="lg:col-span-7 p-5 sm:p-6">
                {!selectedBalanceUser ? (
                  <div className="h-full min-h-[320px] flex flex-col items-center justify-center text-center space-y-3 p-6">
                    <div className="w-12 h-12 rounded-2xl bg-[#F3EEFF] text-[#6D28D9] flex items-center justify-center">
                      <WalletCards size={24} />
                    </div>
                    <div className="space-y-1 max-w-xs">
                      <p className="font-display font-bold text-[#0B1026] text-base">Select a User Account</p>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        Choose any registered user on the left to view their Locked and Unlocked balances or unlock funds for withdrawal.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {/* Selected User Identity & Live Balances */}
                    <div className="brand-gradient-surface rounded-2xl p-5 text-white space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-white/15">
                        <div className="min-w-0">
                          <h3 className="font-display font-bold text-lg text-white truncate">
                            {selectedBalanceUser.username}
                          </h3>
                          <p className="text-xs text-slate-300 truncate">
                            {selectedBalanceUser.email} · <span className="font-mono">{selectedBalanceUser.uid}</span>
                          </p>
                        </div>
                        <span className="text-xs font-semibold text-[#5EEAD4] capitalize shrink-0">
                          {selectedBalanceUser.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                          <span className="text-[11px] text-slate-300 flex items-center gap-1.5">
                            <Lock size={12} className="text-[#C4B5FD]" />
                            Locked Balance
                          </span>
                          <p className="text-2xl font-display font-bold text-white tabular-nums mt-0.5">
                            ${(selectedBalanceUser.balance || 0).toFixed(2)}
                          </p>
                        </div>
                        <div className="sm:border-l sm:border-white/15 sm:pl-4">
                          <span className="text-[11px] text-slate-300 flex items-center gap-1.5">
                            <Unlock size={12} className="text-[#5EEAD4]" />
                            Unlocked Balance
                          </span>
                          <p className="text-2xl font-display font-bold text-[#5EEAD4] tabular-nums mt-0.5">
                            ${(selectedBalanceUser.unlockedBalance || 0).toFixed(2)}
                          </p>
                        </div>
                        <div className="sm:border-l sm:border-white/15 sm:pl-4">
                          <span className="text-[11px] text-slate-300 flex items-center gap-1.5">
                            <Award size={12} className="text-[#C4B5FD]" />
                            Total Rewards
                          </span>
                          <p className="text-2xl font-display font-bold text-white tabular-nums mt-0.5">
                            ${(selectedBalanceUser.rewards || 0).toFixed(2)}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Transfer: Unlock Balance (Locked -> Unlocked) */}
                    <div className="p-5 bg-[#F8F9FC] rounded-2xl border border-[#E5E7F0] space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h4 className="font-display font-bold text-[#0B1026] text-sm">
                            Unlock Balance (Locked → Unlocked)
                          </h4>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Adds the exact amount to Unlocked Balance and subtracts it from Locked Balance atomically.
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {[
                          { label: '25%', value: (selectedBalanceUser.balance || 0) * 0.25 },
                          { label: '50%', value: (selectedBalanceUser.balance || 0) * 0.5 },
                          { label: 'Max', value: selectedBalanceUser.balance || 0 },
                        ].map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            disabled={(selectedBalanceUser.balance || 0) <= 0}
                            onClick={() => setUnlockAmount((Math.floor(preset.value * 100) / 100).toFixed(2))}
                            className="px-3 py-1.5 rounded-lg bg-white border border-[#E2E5F0] text-xs font-semibold text-[#6D28D9] hover:border-[#6D28D9] disabled:opacity-40 transition-colors"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>

                      <div className="flex flex-col sm:flex-row gap-3">
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          max={selectedBalanceUser.balance || 0}
                          value={unlockAmount}
                          onChange={(e) => setUnlockAmount(e.target.value)}
                          placeholder="Amount to unlock ($)"
                          className="flex-1 px-4 py-3 bg-white border border-[#E2E5F0] rounded-xl font-mono font-bold text-sm text-[#0B1026] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/15 focus:border-[#6D28D9]"
                        />
                        <button
                          type="button"
                          disabled={balanceActionLoading || !unlockAmount || (selectedBalanceUser.balance || 0) <= 0}
                          onClick={handleUnlockUserBalance}
                          className="brand-gradient-cta text-white px-6 py-3 rounded-xl font-display font-bold text-sm disabled:opacity-50 transition-all whitespace-nowrap shrink-0"
                        >
                          {balanceActionLoading ? 'Processing...' : 'Unlock Amount'}
                        </button>
                      </div>

                      {parseFloat(unlockAmount) > 0 && (
                        <div className="pt-2 border-t border-[#E5E7F0] flex flex-wrap items-center justify-between gap-3 text-xs">
                          <span className="text-slate-600">
                            New Locked Balance:{' '}
                            <strong className="font-mono text-[#6D28D9] tabular-nums">
                              ${Math.max(0, (selectedBalanceUser.balance || 0) - parseFloat(unlockAmount)).toFixed(2)}
                            </strong>
                          </span>
                          <span className="text-slate-600">
                            New Unlocked Balance:{' '}
                            <strong className="font-mono text-[#0D9488] tabular-nums">
                              ${((selectedBalanceUser.unlockedBalance || 0) + parseFloat(unlockAmount)).toFixed(2)}
                            </strong>
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Grant Reward & Independent Adjustment */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="p-4 bg-white rounded-2xl border border-[#E5E7F0] space-y-3">
                        <div>
                          <h4 className="font-display font-bold text-[#0B1026] text-sm">Award Reward</h4>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Credits Rewards &amp; Unlocked Balance without duplicating Locked Balance.
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            value={rewardGrantAmount}
                            onChange={(e) => setRewardGrantAmount(e.target.value)}
                            placeholder="Amount ($)"
                            className="flex-1 min-w-0 px-3 py-2.5 bg-[#F8F9FC] border border-[#E2E5F0] rounded-xl font-mono font-bold text-xs text-[#0B1026] focus:outline-none focus:bg-white focus:border-[#0D9488]"
                          />
                          <button
                            type="button"
                            disabled={balanceActionLoading || !rewardGrantAmount}
                            onClick={handleGrantUserReward}
                            className="px-4 py-2.5 bg-[#0D9488] hover:bg-[#0F766E] text-white rounded-xl font-semibold text-xs disabled:opacity-50 transition-colors shrink-0"
                          >
                            Grant
                          </button>
                        </div>
                      </div>

                      <div className="p-4 bg-white rounded-2xl border border-[#E5E7F0] space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="font-display font-bold text-[#0B1026] text-sm">Direct Adjustment</h4>
                          <div className="flex bg-[#F8F9FC] p-0.5 rounded-lg border border-[#E5E7F0]">
                            <button
                              type="button"
                              onClick={() => setAdjustTarget('locked')}
                              className={cn(
                                "px-2 py-1 rounded-md text-[11px] font-semibold transition-colors",
                                adjustTarget === 'locked' ? "bg-[#6D28D9] text-white" : "text-slate-600"
                              )}
                            >
                              Locked
                            </button>
                            <button
                              type="button"
                              onClick={() => setAdjustTarget('unlocked')}
                              className={cn(
                                "px-2 py-1 rounded-md text-[11px] font-semibold transition-colors",
                                adjustTarget === 'unlocked' ? "bg-[#0D9488] text-white" : "text-slate-600"
                              )}
                            >
                              Unlocked
                            </button>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="number"
                            step="0.01"
                            value={adjustAmount}
                            onChange={(e) => setAdjustAmount(e.target.value)}
                            placeholder="+ / - ($)"
                            className="flex-1 min-w-0 px-3 py-2.5 bg-[#F8F9FC] border border-[#E2E5F0] rounded-xl font-mono font-bold text-xs text-[#0B1026] focus:outline-none focus:bg-white focus:border-[#6D28D9]"
                          />
                          <button
                            type="button"
                            disabled={balanceActionLoading || !adjustAmount}
                            onClick={handleAdjustUserBalance}
                            className="px-4 py-2.5 bg-[#0B1026] hover:bg-[#1E293B] text-white rounded-xl font-semibold text-xs disabled:opacity-50 transition-colors shrink-0"
                          >
                            Apply
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* DEPOSITS TAB */}
        {activeTab === 'deposits' && (
          <div className="overflow-x-auto">
            <div className="p-5 sm:p-6 border-b border-[#E5E7F0] bg-[#F8F9FC]">
              <h2 className="font-display font-bold text-[#0B1026] text-lg">Deposit Requests</h2>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">{deposits.length} total submissions</p>
            </div>
            <table className="w-full text-left">
              <thead>
                <tr className="bg-[#F8F9FC] border-b border-[#E5E7F0] text-xs font-semibold text-slate-500">
                  <th className="px-6 py-3.5">Account ID</th>
                  <th className="px-6 py-3.5">Volume</th>
                  <th className="px-6 py-3.5">Audit Trail / TXID</th>
                  <th className="px-6 py-3.5">Status</th>
                  <th className="px-6 py-3.5 text-right">Decision</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {deposits.map((dep) => (
                  <tr key={dep.id} className="hover:bg-[#F8F9FC] transition-colors">
                    <td className="px-6 py-4 font-mono text-xs text-slate-700">{dep.userId}</td>
                    <td className="px-6 py-4 font-display font-bold text-[#0D9488] text-base tabular-nums">
                      ${dep.amount.toFixed(2)}
                    </td>
                    <td className="px-6 py-4 text-xs text-slate-500 max-w-xs break-all font-mono">
                      {dep.proof || 'N/A'}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={cn(
                          "text-xs font-semibold capitalize",
                          dep.status === 'pending'
                            ? "text-[#6D28D9]"
                            : dep.status === 'approved'
                            ? "text-[#0D9488]"
                            : "text-red-600"
                        )}
                      >
                        {dep.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      {dep.status === 'pending' && (
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => handleApproveDeposit(dep)}
                            className="p-2.5 rounded-xl bg-[#0D9488] text-white hover:bg-[#0F766E] disabled:opacity-50 transition-colors"
                            title="Approve Deposit"
                          >
                            <Check size={16} />
                          </button>
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => handleRejectDeposit(dep.id)}
                            className="p-2.5 rounded-xl bg-white border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-50 transition-colors"
                            title="Reject Deposit"
                          >
                            <X size={16} />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {deposits.length === 0 && (
              <div className="p-12 text-center text-sm text-slate-500">No deposit requests found.</div>
            )}
          </div>
        )}

        {/* WITHDRAWALS TAB */}
        {activeTab === 'withdrawals' && (
          <div className="overflow-x-auto">
            <div className="p-5 sm:p-6 border-b border-[#E5E7F0] bg-[#F8F9FC]">
              <h2 className="font-display font-bold text-[#0B1026] text-lg">Withdrawal Requests</h2>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">{withdrawals.length} total requests</p>
            </div>
            <table className="w-full text-left">
              <thead>
                <tr className="bg-[#F8F9FC] border-b border-[#E5E7F0] text-xs font-semibold text-slate-500">
                  <th className="px-6 py-3.5">Account ID</th>
                  <th className="px-6 py-3.5">Volume</th>
                  <th className="px-6 py-3.5">Wallet Address</th>
                  <th className="px-6 py-3.5">Status</th>
                  <th className="px-6 py-3.5 text-right">Decision</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {withdrawals.map((withd) => (
                  <tr key={withd.id} className="hover:bg-[#F8F9FC] transition-colors">
                    <td className="px-6 py-4 font-mono text-xs text-slate-700">{withd.userId}</td>
                    <td className="px-6 py-4">
                      <span className="font-display font-bold text-[#6D28D9] text-base tabular-nums block">
                        ${withd.amount.toFixed(2)}
                      </span>
                      {typeof withd.fee === 'number' && (
                        <span className="text-[11px] font-mono text-slate-500 tabular-nums block">
                          Fee ${withd.fee.toFixed(2)} · Net ${(withd.netAmount ?? Math.max(0, withd.amount - withd.fee)).toFixed(2)}
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-xs text-slate-600 font-mono break-all max-w-[220px]">
                      {withd.walletAddress || 'N/A'}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={cn(
                          "text-xs font-semibold capitalize",
                          withd.status === 'pending'
                            ? "text-[#6D28D9]"
                            : withd.status === 'approved'
                            ? "text-[#0D9488]"
                            : "text-red-600"
                        )}
                      >
                        {withd.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      {withd.status === 'pending' && (
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => handleApproveWithdraw(withd)}
                            className="p-2.5 rounded-xl bg-[#0D9488] text-white hover:bg-[#0F766E] disabled:opacity-50 transition-colors"
                            title="Approve Withdrawal"
                          >
                            <Check size={16} />
                          </button>
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => handleRejectWithdraw(withd)}
                            className="p-2.5 rounded-xl bg-white border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-50 transition-colors"
                            title="Reject & Refund"
                          >
                            <X size={16} />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {withdrawals.length === 0 && (
              <div className="p-12 text-center text-sm text-slate-500">No withdrawal requests found.</div>
            )}
          </div>
        )}

        {/* SUPPORT INBOX TAB */}
        {activeTab === 'support' && (
          <div className="flex flex-col">
            <div className="p-5 sm:p-6 border-b border-[#E5E7F0] bg-[#F8F9FC] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display font-bold text-[#0B1026] text-lg">Support Inbox</h2>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {supportTickets.length} total tickets · {openTicketCount} open
                  </p>
                </div>

                <div className="relative w-full sm:w-80">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
                  <input
                    type="text"
                    placeholder="Search subject, user, or ID..."
                    value={ticketSearch}
                    onChange={(e) => setTicketSearch(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 bg-white border border-[#E2E5F0] rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/15 focus:border-[#6D28D9] transition-colors"
                  />
                </div>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'open', label: 'Open' },
                  { id: 'in_progress', label: 'In Progress' },
                  { id: 'resolved', label: 'Resolved' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setTicketFilter(f.id as TicketFilter)}
                    className={cn(
                      "px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0",
                      ticketFilter === f.id
                        ? "brand-gradient-cta text-white"
                        : "bg-white border border-[#E5E7F0] text-slate-600 hover:bg-[#F3EEFF] hover:text-[#6D28D9]"
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredTickets.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <Inbox size={32} className="text-slate-300 mx-auto" />
                <p className="text-sm font-semibold text-slate-600">No support tickets found</p>
                <p className="text-xs text-slate-400">User inquiries and complaints will appear here once submitted.</p>
              </div>
            ) : (
              <>
                {/* Desktop Support Table */}
                <div className="hidden lg:block overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="bg-[#F8F9FC] border-b border-[#E5E7F0] text-xs font-semibold text-slate-500">
                        <th className="px-6 py-3.5">User</th>
                        <th className="px-6 py-3.5">Subject &amp; Message</th>
                        <th className="px-6 py-3.5">Submitted</th>
                        <th className="px-6 py-3.5">Status</th>
                        <th className="px-6 py-3.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredTickets.map((ticket) => (
                        <tr
                          key={ticket.id}
                          onClick={() => setSelectedTicket(ticket)}
                          className="hover:bg-[#F8F9FC] transition-colors cursor-pointer"
                        >
                          <td className="px-6 py-4 align-top">
                            <p className="font-display font-bold text-[#0B1026] text-sm">{ticket.userName}</p>
                            <p className="text-[11px] font-mono text-slate-500 mt-0.5">ID: {ticket.userId}</p>
                          </td>
                          <td className="px-6 py-4 max-w-md align-top">
                            <p className="font-semibold text-[#0B1026] text-sm">{ticket.subject}</p>
                            <p className="text-xs text-slate-500 mt-1 truncate-2-lines">{ticket.message}</p>
                          </td>
                          <td className="px-6 py-4 text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap align-top">
                            {formatTicketTime(ticket.createdAt)}
                          </td>
                          <td className="px-6 py-4 align-top">
                            <span
                              className={cn(
                                "text-xs font-semibold whitespace-nowrap",
                                ticket.status === 'open'
                                  ? "text-[#6D28D9]"
                                  : ticket.status === 'in_progress'
                                  ? "text-[#0B1026]"
                                  : "text-[#0D9488]"
                              )}
                            >
                              {formatTicketStatusLabel(ticket.status)}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-right align-top">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedTicket(ticket);
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E5E7F0] bg-white text-[#6D28D9] hover:bg-[#F3EEFF] text-xs font-semibold transition-colors whitespace-nowrap"
                            >
                              <Eye size={14} />
                              <span>Open</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile / Tablet Ticket Cards */}
                <div className="lg:hidden divide-y divide-slate-100">
                  {filteredTickets.map((ticket) => (
                    <div
                      key={ticket.id}
                      onClick={() => setSelectedTicket(ticket)}
                      className="p-4 space-y-2.5 hover:bg-[#F8F9FC] transition-colors cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-display font-bold text-[#0B1026] text-sm truncate">
                            {ticket.userName}
                          </p>
                          <p className="text-[11px] font-mono text-slate-500 break-all">
                            ID: {ticket.userId}
                          </p>
                        </div>
                        <span
                          className={cn(
                            "text-xs font-semibold shrink-0",
                            ticket.status === 'open'
                              ? "text-[#6D28D9]"
                              : ticket.status === 'in_progress'
                              ? "text-[#0B1026]"
                              : "text-[#0D9488]"
                          )}
                        >
                          {formatTicketStatusLabel(ticket.status)}
                        </span>
                      </div>

                      <div>
                        <p className="font-semibold text-[#0B1026] text-sm">{ticket.subject}</p>
                        <p className="text-xs text-slate-600 mt-1 truncate-2-lines">{ticket.message}</p>
                      </div>

                      <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500">
                        <span className="font-mono tabular-nums">{formatTicketTime(ticket.createdAt)}</span>
                        <span className="font-semibold text-[#6D28D9]">Read full ticket →</span>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* ANNOUNCEMENTS TAB */}
        {activeTab === 'announcements' && (
          <div className="p-5 sm:p-8 space-y-8">
            <div className="bg-[#F8F9FC] p-5 sm:p-6 rounded-2xl border border-[#E5E7F0] space-y-4">
              <h2 className="font-display font-bold text-[#0B1026] text-lg">Create Announcement</h2>
              <textarea
                value={newMsg}
                onChange={(e) => setNewMsg(e.target.value)}
                placeholder="Enter official announcement message..."
                className="w-full p-4 bg-white border border-[#E2E5F0] rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/15 focus:border-[#6D28D9] transition-colors min-h-[110px]"
              />
              <button
                type="button"
                onClick={handleCreateAnnouncement}
                disabled={loading || !newMsg.trim()}
                className="brand-gradient-cta text-white px-6 py-3 rounded-xl font-display font-bold text-sm transition-all disabled:opacity-50"
              >
                Post Announcement
              </button>
            </div>

            <div className="space-y-4">
              <h2 className="font-display font-bold text-[#0B1026] text-lg">Announcement History</h2>
              <div className="space-y-3">
                {announcements.map((ann) => (
                  <div key={ann.id} className="bg-white p-5 rounded-2xl border border-[#E5E7F0]">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        {isEditingAnn === ann.id ? (
                          <div className="space-y-3">
                            <textarea
                              value={editAnnText}
                              onChange={(e) => setEditAnnText(e.target.value)}
                              className="w-full p-3.5 bg-[#F8F9FC] border border-[#E2E5F0] rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/15"
                              rows={3}
                            />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => handleUpdateAnnouncement(ann.id, editAnnText)}
                                className="brand-gradient-cta text-white px-4 py-2 rounded-lg text-xs font-semibold"
                              >
                                Save Changes
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setIsEditingAnn(null);
                                  setEditAnnText('');
                                }}
                                className="bg-slate-100 text-slate-700 px-4 py-2 rounded-lg text-xs font-semibold"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="text-slate-700 text-sm whitespace-pre-wrap leading-relaxed">{ann.message}</p>
                        )}
                        <span className="text-[11px] text-slate-400 font-mono block mt-2">
                          Created {ann.createdAt?.toMillis ? format(ann.createdAt.toMillis(), 'MMM dd, yyyy · HH:mm') : '—'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setIsEditingAnn(ann.id);
                            setEditAnnText(ann.message);
                          }}
                          className="p-2 rounded-lg border border-[#E5E7F0] text-slate-500 hover:text-[#6D28D9] hover:bg-[#F3EEFF] transition-colors"
                          title="Edit"
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleAnnouncement(ann.id, ann.active)}
                          className={cn(
                            "px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors border",
                            ann.active
                              ? "bg-[#E6FAF7] text-[#0D9488] border-[#99F6E4]"
                              : "bg-slate-50 text-slate-500 border-slate-200"
                          )}
                        >
                          {ann.active ? 'Active' : 'Disabled'}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
                {announcements.length === 0 && (
                  <div className="text-center py-14 bg-[#F8F9FC] rounded-2xl border border-dashed border-[#E5E7F0] text-sm text-slate-500">
                    No announcements found.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* MAINTENANCE TAB */}
        {activeTab === 'maintenance' && (
          <div className="p-5 sm:p-8 space-y-6">
            <div className="pb-4 border-b border-slate-100">
              <h2 className="font-display font-bold text-[#0B1026] text-lg sm:text-xl flex items-center gap-2">
                <SlidersHorizontal className="text-[#6D28D9]" size={20} />
                <span>Maintenance Mode Console</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                Configure scheduled upgrades, maintenance messaging, and user access behavior.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8">
              <div className="space-y-5">
                <div className="flex items-center justify-between p-4 bg-[#F8F9FC] border border-[#E5E7F0] rounded-2xl">
                  <div className="pr-4">
                    <h4 className="font-semibold text-[#0B1026] text-sm">Enable Maintenance Mode</h4>
                    <p className="text-xs text-slate-500">Blocks user pages and displays the maintenance screen.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMaintenanceMode(!maintenanceMode)}
                    className={cn(
                      "w-12 h-6 rounded-full p-1 transition-colors shrink-0",
                      maintenanceMode ? "bg-[#6D28D9]" : "bg-slate-300"
                    )}
                  >
                    <div
                      className={cn(
                        "w-4 h-4 rounded-full bg-white shadow transform transition-transform",
                        maintenanceMode ? "translate-x-6" : "translate-x-0"
                      )}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between p-4 bg-[#F8F9FC] border border-[#E5E7F0] rounded-2xl">
                  <div className="pr-4">
                    <h4 className="font-semibold text-[#0B1026] text-sm">Allow Users During Maintenance</h4>
                    <p className="text-xs text-slate-500">If ON, normal users can still access the site.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAllowUsersDuringMaintenance(!allowUsersDuringMaintenance)}
                    className={cn(
                      "w-12 h-6 rounded-full p-1 transition-colors shrink-0",
                      allowUsersDuringMaintenance ? "bg-[#0D9488]" : "bg-slate-300"
                    )}
                  >
                    <div
                      className={cn(
                        "w-4 h-4 rounded-full bg-white shadow transform transition-transform",
                        allowUsersDuringMaintenance ? "translate-x-6" : "translate-x-0"
                      )}
                    />
                  </button>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">Custom Maintenance Message</label>
                  <textarea
                    value={maintenanceMessage}
                    onChange={(e) => setMaintenanceMessage(e.target.value)}
                    placeholder="e.g. Website is currently under maintenance. Please stay patient while we improve our services."
                    className="w-full p-3.5 bg-white border border-[#E2E5F0] rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/15 focus:border-[#6D28D9] min-h-[100px]"
                  />
                </div>

                <div className="space-y-3">
                  <label className="block text-xs font-semibold text-slate-700">Maintenance End Date &amp; Time</label>
                  <input
                    type="datetime-local"
                    value={maintenanceEndDate}
                    onChange={(e) => setMaintenanceEndDate(e.target.value)}
                    className="w-full p-3.5 bg-white border border-[#E2E5F0] rounded-xl text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/15"
                  />

                  <div className="bg-[#F8F9FC] p-4 rounded-2xl border border-dashed border-[#CBD5E1] space-y-3">
                    <span className="text-xs font-semibold text-slate-600 block">Quick-Set Remaining Duration</span>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] text-slate-500 font-medium block mb-1">Days</label>
                        <input
                          type="number"
                          placeholder="0"
                          value={daysHelper}
                          onChange={(e) => setDaysHelper(e.target.value)}
                          className="w-full p-2.5 bg-white border border-[#E2E5F0] rounded-lg text-sm font-mono font-bold"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-500 font-medium block mb-1">Hours</label>
                        <input
                          type="number"
                          placeholder="0"
                          value={hoursHelper}
                          onChange={(e) => setHoursHelper(e.target.value)}
                          className="w-full p-2.5 bg-white border border-[#E2E5F0] rounded-lg text-sm font-mono font-bold"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleApplyDuration}
                      className="w-full py-2.5 bg-[#E5E7F0] hover:bg-slate-300 rounded-lg font-semibold text-xs text-[#0B1026] transition-colors"
                    >
                      Calculate &amp; Apply End Date
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleSaveMaintenance}
                  disabled={saveLoading}
                  className="w-full brand-gradient-cta text-white py-3.5 rounded-xl font-display font-bold text-sm transition-all disabled:opacity-50"
                >
                  {saveLoading ? 'Saving Settings...' : 'Save Maintenance Settings'}
                </button>
              </div>

              <div className="bg-[#F8F9FC] border border-[#E5E7F0] rounded-2xl p-5 sm:p-6 space-y-5 flex flex-col justify-between">
                <div className="space-y-4">
                  <span className="text-xs font-semibold text-slate-500 flex items-center gap-2">
                    <Wrench size={14} className="text-[#6D28D9] shrink-0" />
                    <span>Live Preview</span>
                  </span>

                  <div className="brand-gradient-surface text-white rounded-2xl p-6 text-center space-y-4 border border-white/10">
                    <div className="flex justify-center">
                      <BrandLogo variant="light" size="sm" />
                    </div>

                    <div className="w-11 h-11 bg-white/10 text-[#5EEAD4] rounded-xl flex items-center justify-center mx-auto">
                      <Wrench size={20} />
                    </div>

                    <div className="space-y-1.5">
                      <h4 className="text-base font-display font-bold text-white">Website Under Maintenance</h4>
                      <p className="text-slate-300 text-xs leading-relaxed max-w-xs mx-auto">
                        {maintenanceMessage || 'We are currently performing scheduled maintenance to improve our services. We will be back online shortly.'}
                      </p>
                    </div>

                    {maintenanceEndDate && (
                      <div className="bg-white/5 border border-white/10 rounded-xl py-2 px-3 inline-flex items-center gap-1.5 justify-center text-[11px] text-slate-300 tabular-nums">
                        <Clock3 size={12} className="text-[#5EEAD4]" />
                        <span>
                          Expected Return:{' '}
                          {new Date(maintenanceEndDate).toLocaleDateString('en-US', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="bg-white p-4 rounded-xl border border-[#E5E7F0] flex items-start gap-2.5">
                  <SlidersHorizontal className="text-[#6D28D9] shrink-0 mt-0.5" size={16} />
                  <p className="text-xs text-slate-600 leading-relaxed">
                    When Maintenance Mode is active and user access is off, standard users see the Maintenance screen while administrators retain full access.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Support Ticket Detail Modal */}
      <AnimatePresence>
        {selectedTicket && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-[#0B1026]/60 backdrop-blur-sm"
            onClick={() => setSelectedTicket(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.16 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl border border-[#E5E7F0] shadow-2xl max-w-xl w-full overflow-hidden max-h-[90vh] flex flex-col"
            >
              <div className="brand-gradient-surface flex items-center justify-between px-6 py-4 text-white">
                <div className="min-w-0 pr-3">
                  <span className="text-xs font-semibold text-[#5EEAD4] block">Support Ticket</span>
                  <h3 className="text-lg font-display font-bold truncate">
                    {selectedTicket.subject}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTicket(null)}
                  aria-label="Close ticket details"
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-white/70 hover:text-white hover:bg-white/15 transition-colors shrink-0"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 bg-[#F8F9FC] rounded-2xl border border-[#E5E7F0] text-xs">
                  <div>
                    <span className="text-slate-500 block">User Name</span>
                    <span className="font-semibold text-[#0B1026] text-sm">{selectedTicket.userName}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">User Account ID</span>
                    <span className="font-mono text-slate-800 break-all">{selectedTicket.userId}</span>
                  </div>
                  {selectedTicket.userEmail && (
                    <div>
                      <span className="text-slate-500 block">Email</span>
                      <span className="text-slate-800 break-all">{selectedTicket.userEmail}</span>
                    </div>
                  )}
                  <div>
                    <span className="text-slate-500 block">Submission Date &amp; Time</span>
                    <span className="font-mono text-slate-800 tabular-nums">
                      {formatTicketTime(selectedTicket.createdAt)}
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-500 block">Complete Message</span>
                  <div className="p-4 bg-white border border-[#E5E7F0] rounded-2xl text-sm text-slate-800 leading-relaxed whitespace-pre-wrap break-words max-h-64 overflow-y-auto">
                    {selectedTicket.message}
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <span className="text-xs font-semibold text-slate-700 block">Ticket Status</span>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'open', label: 'Open' },
                      { id: 'in_progress', label: 'In Progress' },
                      { id: 'resolved', label: 'Resolved' },
                    ].map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        disabled={ticketStatusLoading}
                        onClick={() => handleUpdateTicketStatus(selectedTicket.id, st.id as SupportTicket['status'])}
                        className={cn(
                          "py-2.5 px-3 rounded-xl text-xs font-semibold border transition-colors",
                          selectedTicket.status === st.id
                            ? st.id === 'resolved'
                              ? "bg-[#0D9488] text-white border-[#0D9488]"
                              : st.id === 'in_progress'
                              ? "bg-[#0B1026] text-white border-[#0B1026]"
                              : "bg-[#6D28D9] text-white border-[#6D28D9]"
                            : "bg-white text-slate-700 border-[#E5E7F0] hover:bg-[#F8F9FC]"
                        )}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
