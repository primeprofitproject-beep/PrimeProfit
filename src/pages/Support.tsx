/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { HelpCircle, MessageCircle, Info, ExternalLink, ShieldQuestion } from 'lucide-react';

export default function SupportPage() {
  const faqs = [
    { q: "What is the minimum balance to start a cycle?", a: "The minimum balance to start an earning cycle is $15.00 USDT." },
    { q: "How long is a profit cycle?", a: "Each cycle lasts 24 hours from the moment of activation." },
    { q: "What is the referral profit rate?", a: "Rewards are structured up to 3 levels: Level A (5%), Level B (2%), and Level C (1%)." },
    { q: "What is the withdrawal processing time?", a: "Standard manual audits take up to 72 hours for all withdrawal requests." }
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-10">
      <header className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 flex items-center gap-3">
          <HelpCircle size={28} className="text-brand-blue" />
          <span>Support Center</span>
        </h1>
        <p className="text-sm text-slate-500 font-medium">We're here to help you with any questions or issues.</p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 soft-shadow flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="w-12 h-12 bg-emerald-50 rounded-xl flex items-center justify-center text-brand-green">
              <MessageCircle size={24} />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-display font-bold text-slate-900">Official Telegram</h2>
              <p className="text-slate-600 text-sm leading-relaxed">
                Join our Telegram community for real-time announcements, peer support, and direct administrator assistance.
              </p>
            </div>
          </div>
          <a
            href="https://t.me/primesprofit"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 w-full bg-brand-blue text-white py-3.5 px-6 rounded-xl font-display font-bold text-sm hover:bg-brand-blue-soft transition-colors min-h-[44px]"
          >
            <span>Join Community</span>
            <ExternalLink size={16} />
          </a>
        </section>

        <section className="bg-brand-blue p-6 sm:p-8 rounded-2xl text-white border border-brand-blue-soft space-y-5">
          <div className="w-12 h-12 bg-white/10 rounded-xl flex items-center justify-center text-brand-gold">
            <ShieldQuestion size={24} />
          </div>
          <div className="space-y-3">
            <h2 className="text-xl font-display font-bold">Password Security</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Password recovery is a manual verification process for your account security.
            </p>
            <div className="p-4 bg-white/10 rounded-xl border border-white/10 space-y-1.5">
              <p className="font-display font-bold text-xs text-brand-gold">Instruction</p>
              <p className="text-slate-200 leading-relaxed text-xs sm:text-sm">
                Contact an administrator on Telegram to reset your password. Provide your unique UID and registered email address for verification.
              </p>
            </div>
          </div>
        </section>
      </div>

      <section className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 soft-shadow space-y-6">
        <div className="flex items-center gap-2.5">
          <Info size={20} className="text-brand-blue" />
          <h2 className="text-lg font-display font-bold text-slate-900">Financial FAQ</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {faqs.map((faq) => (
            <div key={faq.q} className="p-5 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
              <h3 className="font-display font-bold text-sm text-brand-blue">{faq.q}</h3>
              <p className="text-slate-600 text-xs sm:text-sm leading-relaxed">{faq.a}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
