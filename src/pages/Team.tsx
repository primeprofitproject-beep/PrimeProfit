/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { useAuth } from '../App';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { 
  Network, 
  Link2, 
  Copy, 
  Check,
  Award,
  BadgeDollarSign,
  AtSign,
  UserCheck
} from 'lucide-react';
import { cn } from '../lib/utils';
import { UserProfile } from '../types';

interface TeamMemberItem {
  uid: string;
  username: string;
  email: string;
  level: 'A' | 'B' | 'C';
  createdAtMillis: number;
}

export default function TeamPage() {
  const { profile } = useAuth();
  const [copied, setCopied] = useState(false);
  const [loadingMembers, setLoadingMembers] = useState(true);
  const [membersError, setMembersError] = useState('');
  const [teamMembers, setTeamMembers] = useState<{
    A: TeamMemberItem[];
    B: TeamMemberItem[];
    C: TeamMemberItem[];
  }>({ A: [], B: [], C: [] });

  useEffect(() => {
    if (!profile?.uid) return;

    let cancelled = false;

    const loadTeamMembers = async () => {
      setLoadingMembers(true);
      setMembersError('');

      try {
        const allUsersMap = new Map<string, UserProfile>();

        // 1. Fetch users who have current user in uplinePath [A, B, C]
        const uplineSnap = await getDocs(
          query(collection(db, 'users'), where('uplinePath', 'array-contains', profile.uid))
        );
        uplineSnap.forEach((docSnap) => {
          const data = docSnap.data() as UserProfile;
          allUsersMap.set(docSnap.id, { ...data, uid: docSnap.id });
        });

        // 2. Fetch direct referrals via referredBy (covers legacy users missing uplinePath)
        const directSnap = await getDocs(
          query(collection(db, 'users'), where('referredBy', '==', profile.uid))
        );
        directSnap.forEach((docSnap) => {
          const data = docSnap.data() as UserProfile;
          allUsersMap.set(docSnap.id, { ...data, uid: docSnap.id });
        });

        // Determine Level A UIDs so we can catch any legacy Level B / C users lacking uplinePath
        const levelAUids = new Set<string>();
        allUsersMap.forEach((u, uid) => {
          if (uid === profile.uid) return;
          if (u.uplinePath?.[0] === profile.uid || u.referredBy === profile.uid) {
            levelAUids.add(uid);
          }
        });

        const fetchByReferrerUids = async (uids: string[]) => {
          for (let i = 0; i < uids.length; i += 30) {
            const chunk = uids.slice(i, i + 30);
            if (chunk.length === 0) continue;
            const snap = await getDocs(
              query(collection(db, 'users'), where('referredBy', 'in', chunk))
            );
            snap.forEach((docSnap) => {
              const data = docSnap.data() as UserProfile;
              if (!allUsersMap.has(docSnap.id)) {
                allUsersMap.set(docSnap.id, { ...data, uid: docSnap.id });
              }
            });
          }
        };

        if (levelAUids.size > 0) {
          await fetchByReferrerUids(Array.from(levelAUids));
        }

        const levelBUids = new Set<string>();
        allUsersMap.forEach((u, uid) => {
          if (uid === profile.uid || levelAUids.has(uid)) return;
          if (u.uplinePath?.[1] === profile.uid || (u.referredBy && levelAUids.has(u.referredBy))) {
            levelBUids.add(uid);
          }
        });

        if (levelBUids.size > 0) {
          await fetchByReferrerUids(Array.from(levelBUids));
        }

        const levelA: TeamMemberItem[] = [];
        const levelB: TeamMemberItem[] = [];
        const levelC: TeamMemberItem[] = [];

        allUsersMap.forEach((u, uid) => {
          if (uid === profile.uid) return;

          let assignedLevel: 'A' | 'B' | 'C' | null = null;
          if (u.uplinePath?.[0] === profile.uid || u.referredBy === profile.uid) {
            assignedLevel = 'A';
          } else if (u.uplinePath?.[1] === profile.uid || (u.referredBy && levelAUids.has(u.referredBy))) {
            assignedLevel = 'B';
          } else if (u.uplinePath?.[2] === profile.uid || (u.referredBy && levelBUids.has(u.referredBy))) {
            assignedLevel = 'C';
          }

          if (!assignedLevel) return;

          const item: TeamMemberItem = {
            uid,
            username: u.username || 'Registered User',
            email: u.email || '—',
            level: assignedLevel,
            createdAtMillis: u.createdAt?.toMillis ? u.createdAt.toMillis() : 0,
          };

          if (assignedLevel === 'A') levelA.push(item);
          else if (assignedLevel === 'B') levelB.push(item);
          else levelC.push(item);
        });

        const sortNewest = (a: TeamMemberItem, b: TeamMemberItem) => b.createdAtMillis - a.createdAtMillis;
        levelA.sort(sortNewest);
        levelB.sort(sortNewest);
        levelC.sort(sortNewest);

        if (!cancelled) {
          setTeamMembers({ A: levelA, B: levelB, C: levelC });
        }
      } catch (err: any) {
        console.error("Load team members error:", err);
        if (!cancelled) {
          if (err?.message?.includes('permission')) {
            try {
              handleFirestoreError(err, OperationType.LIST, 'users');
            } catch {
              setMembersError('Unable to load team members due to permissions.');
            }
          } else {
            setMembersError('Failed to load team members. Please refresh to try again.');
          }
        }
      } finally {
        if (!cancelled) {
          setLoadingMembers(false);
        }
      }
    };

    loadTeamMembers();

    return () => {
      cancelled = true;
    };
  }, [profile?.uid]);

  const directCount = loadingMembers && profile?.teamStats ? profile.teamStats.levelA : teamMembers.A.length;
  const levelBCount = loadingMembers && profile?.teamStats ? profile.teamStats.levelB : teamMembers.B.length;
  const levelCCount = loadingMembers && profile?.teamStats ? profile.teamStats.levelC : teamMembers.C.length;
  const indirectCount = levelBCount + levelCCount;
  const totalCount = directCount + indirectCount;

  const directProgress = Math.min(100, Math.round((directCount / 10) * 100));
  const indirectProgress = Math.min(100, Math.round((indirectCount / 30) * 100));
  const isSalaryQualified = directCount >= 10 && indirectCount >= 30;

  const referralLink = profile?.referralCode
    ? `${window.location.origin}/signup?ref=${encodeURIComponent(profile.referralCode)}`
    : '';

  const copyLink = () => {
    if (!referralLink) return;
    navigator.clipboard.writeText(referralLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-8 pb-10">
      {/* Header */}
      <header className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-display font-bold text-[#0B1026]">
          My Team
        </h1>
        <p className="text-sm text-slate-500 font-medium">
          Multi-level referral network · Registered partners &amp; salary milestones
        </p>
      </header>

      {/* Top Row: Invite + Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Invite Card */}
        <section className="brand-gradient-surface p-6 sm:p-8 rounded-3xl text-white border border-white/10 flex flex-col justify-between gap-6 soft-shadow">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-white/10 border border-white/15 rounded-xl flex items-center justify-center text-[#5EEAD4]">
                <Link2 size={20} />
              </div>
              <h2 className="text-lg font-display font-bold text-white">Invite Friends</h2>
            </div>
            <p className="text-slate-300 text-sm leading-relaxed">
              Share your unique referral link to grow your network across three levels and unlock team commissions and monthly salary milestones.
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span className="font-semibold">Your Unique Referral Link</span>
              {profile?.referralCode && (
                <span className="font-mono text-[#5EEAD4]">Code: {profile.referralCode}</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <div className="flex-1 bg-white/10 px-4 py-3 rounded-xl border border-white/10 font-mono text-xs text-slate-200 truncate select-all">
                {referralLink || 'Generating unique link...'}
              </div>
              <button
                type="button"
                onClick={copyLink}
                disabled={!referralLink}
                className={cn(
                  "px-4 py-3 rounded-xl font-semibold text-xs transition-colors shrink-0 flex items-center gap-1.5 min-h-[44px] disabled:opacity-50",
                  copied ? "bg-[#059669] text-white" : "bg-[#14B8A6] text-[#0B1026] hover:bg-[#5EEAD4]"
                )}
              >
                {copied ? <Check size={16} /> : <Copy size={16} />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>
        </section>

        {/* Team Overview Totals */}
        <section className="bg-white p-6 sm:p-8 rounded-3xl border border-[#E5E7F0] soft-shadow flex flex-col justify-between gap-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-[#F3EEFF] rounded-xl flex items-center justify-center text-[#6D28D9]">
                <Network size={20} />
              </div>
              <h2 className="text-lg font-display font-bold text-[#0B1026]">Team Overview</h2>
            </div>
            <span className="text-xs font-medium text-slate-500">All Registered</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-4 bg-[#F8F9FC] rounded-2xl border border-[#E5E7F0]">
              <span className="text-xs font-semibold text-slate-500 block">Total</span>
              <span className="text-2xl font-display font-bold text-[#0B1026] tabular-nums mt-1 block">{totalCount}</span>
            </div>
            <div className="p-4 bg-[#F8F9FC] rounded-2xl border border-[#E5E7F0]">
              <span className="text-xs font-semibold text-slate-500 block">Level A</span>
              <span className="text-2xl font-display font-bold text-[#6D28D9] tabular-nums mt-1 block">{directCount}</span>
            </div>
            <div className="p-4 bg-[#F8F9FC] rounded-2xl border border-[#E5E7F0]">
              <span className="text-xs font-semibold text-slate-500 block">Level B</span>
              <span className="text-2xl font-display font-bold text-[#0D9488] tabular-nums mt-1 block">{levelBCount}</span>
            </div>
            <div className="p-4 bg-[#F8F9FC] rounded-2xl border border-[#E5E7F0]">
              <span className="text-xs font-semibold text-slate-500 block">Level C</span>
              <span className="text-2xl font-display font-bold text-[#0B1026] tabular-nums mt-1 block">{levelCCount}</span>
            </div>
          </div>
        </section>
      </div>

      {/* Monthly Salary Criteria Card */}
      <section className="bg-white p-6 sm:p-8 rounded-3xl border border-[#E5E7F0] soft-shadow space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#E6FAF7] text-[#0D9488] flex items-center justify-center shrink-0">
              <Award size={22} />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg sm:text-xl font-display font-bold text-[#0B1026]">
                Monthly Salary Criteria
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed max-w-2xl">
                To qualify for a monthly salary of <strong className="text-[#0B1026] font-bold">$200</strong>, a member must meet the requirement of <strong className="text-[#0B1026] font-semibold">10 Direct Members</strong> and <strong className="text-[#0B1026] font-semibold">30 Indirect Members</strong>.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 brand-gradient-surface text-white px-5 py-3.5 rounded-2xl shrink-0 self-start sm:self-center">
            <BadgeDollarSign size={20} className="text-[#5EEAD4]" />
            <div>
              <span className="text-[11px] text-slate-300 block leading-none">Monthly Salary</span>
              <span className="text-xl font-display font-bold tabular-nums leading-tight">$200</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Direct Members Progress */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-slate-800">Direct Members (Level A)</span>
              <span className="font-mono font-bold text-[#6D28D9] tabular-nums">
                {directCount} / 10
              </span>
            </div>
            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={cn(
                  "h-full rounded-full transition-all duration-300",
                  directCount >= 10 ? "bg-[#0D9488]" : "bg-[#6D28D9]"
                )}
                style={{ width: `${directProgress}%` }}
              />
            </div>
            <p className="text-xs text-slate-500 tabular-nums">
              {directCount >= 10
                ? 'Requirement met · 10+ Direct Members registered'
                : `${10 - directCount} more direct member${10 - directCount === 1 ? '' : 's'} required`}
            </p>
          </div>

          {/* Indirect Members Progress */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-slate-800">Indirect Members (Level B + Level C)</span>
              <span className="font-mono font-bold text-[#0D9488] tabular-nums">
                {indirectCount} / 30
              </span>
            </div>
            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300 bg-[#0D9488]"
                style={{ width: `${indirectProgress}%` }}
              />
            </div>
            <p className="text-xs text-slate-500 tabular-nums">
              {indirectCount >= 30
                ? 'Requirement met · 30+ Indirect Members registered'
                : `${30 - indirectCount} more indirect member${30 - indirectCount === 1 ? '' : 's'} required`}
            </p>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <span className="text-slate-500">
            Criteria summary: 10 Direct Members · 30 Indirect Members · $200 / month
          </span>
          <span className={cn("font-semibold", isSalaryQualified ? "text-[#0D9488]" : "text-slate-600")}>
            {isSalaryQualified ? 'Status: Criteria Met' : 'Status: In Progress'}
          </span>
        </div>
      </section>

      {/* Registered Team Members Section (Level A Only) */}
      <section className="space-y-5">
        <div>
          <h2 className="text-lg sm:text-xl font-display font-bold text-[#0B1026]">
            Team Directory
          </h2>
          <p className="text-xs sm:text-sm text-slate-500">
            All registered Level A direct referrals in your team
          </p>
        </div>

        {membersError && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-2xl text-sm font-medium text-red-600">
            {membersError}
          </div>
        )}

        {loadingMembers ? (
          <div className="bg-white rounded-3xl border border-[#E5E7F0] p-10 text-center space-y-3">
            <div className="w-8 h-8 border-2 border-[#E5E7F0] border-t-[#6D28D9] rounded-full animate-spin mx-auto" />
            <p className="text-xs font-semibold text-slate-500">Loading registered team members...</p>
          </div>
        ) : (
          <div className="bg-white rounded-3xl border border-[#E5E7F0] soft-shadow overflow-hidden">
            <div className="px-5 py-4 sm:px-6 border-b border-[#E5E7F0] bg-[#F8F9FC] flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <UserCheck size={17} className="text-[#6D28D9] shrink-0" />
                <h3 className="font-display font-bold text-[#0B1026] text-sm sm:text-base">
                  Level A Members
                </h3>
                <span className="text-xs text-slate-500 hidden sm:inline">
                  · Direct Referrals
                </span>
              </div>
              <span className="text-xs font-mono font-semibold text-slate-600 tabular-nums">
                {teamMembers.A.length} {teamMembers.A.length === 1 ? 'member' : 'members'}
              </span>
            </div>

            {teamMembers.A.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No registered members in Level A yet.
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-slate-100 text-xs font-semibold text-slate-500">
                        <th className="px-6 py-3">User Name</th>
                        <th className="px-6 py-3">Email Address</th>
                        <th className="px-6 py-3 text-right">Team Level</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {teamMembers.A.map((member) => (
                        <tr key={member.uid} className="hover:bg-[#F8F9FC] transition-colors">
                          <td className="px-6 py-3.5 font-semibold text-[#0B1026]">
                            {member.username}
                          </td>
                          <td className="px-6 py-3.5 text-slate-600 font-mono text-xs">
                            {member.email}
                          </td>
                          <td className="px-6 py-3.5 text-right font-semibold text-[#6D28D9]">
                            Level {member.level}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile List */}
                <div className="md:hidden divide-y divide-slate-100">
                  {teamMembers.A.map((member) => (
                    <div key={member.uid} className="p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-sm font-semibold text-[#0B1026] truncate">
                          {member.username}
                        </p>
                        <p className="text-xs text-slate-500 font-mono truncate flex items-center gap-1.5">
                          <AtSign size={12} className="shrink-0 text-slate-400" />
                          <span className="truncate">{member.email}</span>
                        </p>
                      </div>
                      <span className="text-xs font-bold text-[#6D28D9] shrink-0 whitespace-nowrap">
                        Level {member.level}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
