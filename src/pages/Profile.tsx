/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useAuth } from '../App';
import { 
  UserRound, 
  AtSign, 
  Fingerprint, 
  Pencil, 
  Check, 
  X,
  ShieldCheck,
  CalendarDays,
  AlertCircle
} from 'lucide-react';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { cn } from '../lib/utils';
import { format } from 'date-fns';

export default function ProfilePage() {
  const { profile } = useAuth();
  const [isEditing, setIsEditing] = useState(false);
  const [newUsername, setNewUsername] = useState(profile?.username || '');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  const handleUpdateUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !newUsername || newUsername === profile.username) {
      setIsEditing(false);
      return;
    }

    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      await updateDoc(doc(db, 'users', profile.uid), {
        username: newUsername
      });
      setMessage({ type: 'success', text: 'Username updated successfully!' });
      setIsEditing(false);
    } catch (err) {
      console.error("Update username error:", err);
      setMessage({ type: 'error', text: 'Failed to update username. Please try again.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-10">
      <header className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-display font-bold text-[#0B1026]">My Profile</h1>
        <p className="text-sm text-slate-500 font-medium">Manage your account identity and verification details.</p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Profile Summary Card */}
        <section className="lg:col-span-1">
          <div className="bg-white rounded-3xl border border-[#E5E7F0] soft-shadow overflow-hidden">
            <div className="h-22 brand-gradient-surface relative">
              <div className="absolute -bottom-9 left-1/2 -translate-x-1/2">
                <div className="w-18 h-18 rounded-2xl bg-white p-1 border border-[#E5E7F0] shadow-sm">
                  <div className="w-full h-full rounded-xl brand-gradient-cta flex items-center justify-center text-white text-2xl font-display font-bold">
                    {profile?.username?.charAt(0).toUpperCase()}
                  </div>
                </div>
              </div>
            </div>
            <div className="pt-12 pb-6 px-5 text-center space-y-4">
              <div>
                <h2 className="text-lg font-display font-bold text-[#0B1026]">{profile?.username}</h2>
                <p className="text-xs font-semibold text-[#0D9488] mt-0.5">Prime Partner</p>
              </div>
              
              <div className="space-y-2 pt-2 border-t border-slate-100 text-xs">
                <div className="flex items-center justify-between py-2.5 px-3.5 bg-[#F8F9FC] rounded-xl border border-[#E5E7F0]">
                  <span className="font-semibold text-slate-500">UID</span>
                  <span className="font-mono font-semibold text-[#6D28D9]">{profile?.uid.slice(0, 12)}...</span>
                </div>
                <div className="flex items-center justify-between py-2.5 px-3.5 bg-[#F8F9FC] rounded-xl border border-[#E5E7F0]">
                  <span className="font-semibold text-slate-500">Joined</span>
                  <span className="font-mono font-semibold text-[#0B1026] tabular-nums">
                    {profile?.createdAt ? format(profile.createdAt.toMillis(), 'MMM yyyy') : 'N/A'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Account Details Form */}
        <div className="lg:col-span-2 space-y-6">
          <section className="bg-white p-6 sm:p-8 rounded-3xl border border-[#E5E7F0] soft-shadow space-y-6">
            <div className="flex items-center gap-2.5">
              <Pencil size={18} className="text-[#6D28D9]" />
              <h2 className="text-lg font-display font-bold text-[#0B1026]">Account Details</h2>
            </div>

            <form onSubmit={handleUpdateUsername} className="space-y-5">
              <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <label className="text-xs font-semibold text-slate-600">User Identity</label>
                  {!isEditing && (
                    <button 
                      type="button"
                      onClick={() => {
                        setNewUsername(profile?.username || '');
                        setIsEditing(true);
                      }}
                      className="text-xs font-semibold text-[#6D28D9] hover:text-[#0D9488] transition-colors flex items-center gap-1"
                    >
                      <Pencil size={13} />
                      <span>Modify</span>
                    </button>
                  )}
                </div>
                
                <div className="relative">
                  <UserRound size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                  {isEditing ? (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newUsername}
                        onChange={(e) => setNewUsername(e.target.value)}
                        className="flex-1 pl-11 pr-4 py-3 bg-[#F8F9FC] border border-[#E2E5F0] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#6D28D9]/15 focus:border-[#6D28D9] font-semibold text-sm text-[#0B1026]"
                        placeholder="Enter new username"
                        autoFocus
                      />
                      <button 
                        type="submit"
                        disabled={loading}
                        className="px-4 brand-gradient-cta text-white rounded-xl disabled:opacity-50 transition-all"
                      >
                        <Check size={18} />
                      </button>
                      <button 
                        type="button"
                        onClick={() => {
                          setIsEditing(false);
                          setNewUsername(profile?.username || '');
                        }}
                        className="px-4 bg-white border border-[#E5E7F0] text-slate-500 rounded-xl hover:bg-slate-50 transition-colors"
                      >
                        <X size={18} />
                      </button>
                    </div>
                  ) : (
                    <div className="pl-11 pr-4 py-3 bg-[#F8F9FC] border border-[#E5E7F0] rounded-xl font-semibold text-sm text-[#0B1026]">
                      {profile?.username}
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600 block">Registered Email (Verified)</label>
                <div className="relative">
                  <AtSign size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                  <div className="pl-11 pr-10 py-3 bg-[#F8F9FC] border border-[#E5E7F0] rounded-xl font-medium text-sm text-slate-600 truncate">
                    {profile?.email}
                  </div>
                  <ShieldCheck size={16} className="absolute right-4 top-1/2 -translate-y-1/2 text-[#0D9488]" />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600 block">Internal Reference (UID)</label>
                <div className="relative">
                  <Fingerprint size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                  <div className="pl-11 pr-4 py-3 bg-[#F8F9FC] border border-[#E5E7F0] rounded-xl font-mono text-xs text-slate-500 truncate">
                    {profile?.uid}
                  </div>
                </div>
              </div>

              {message.text && (
                <div
                  className={cn(
                    "p-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 border",
                    message.type === 'success'
                      ? "bg-[#E6FAF7] text-[#0F766E] border-[#99F6E4]"
                      : "bg-red-50 text-red-600 border-red-200"
                  )}
                >
                  <AlertCircle size={16} />
                  <span>{message.text}</span>
                </div>
              )}
            </form>
          </section>

          <section className="brand-gradient-surface p-6 rounded-3xl text-white flex flex-col sm:flex-row items-center gap-4 border border-white/10 soft-shadow">
            <div className="w-12 h-12 bg-white/10 border border-white/10 rounded-xl flex items-center justify-center text-[#5EEAD4] shrink-0">
              <CalendarDays size={24} />
            </div>
            <div className="text-center sm:text-left space-y-1">
              <h3 className="text-base font-display font-bold">Secure Verification</h3>
              <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
                To update your registered email, please submit a support ticket from your dashboard for manual verification.
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
