import React, { useState, useEffect } from 'react';
import { Clock3, Wrench, LogOut } from 'lucide-react';
import { motion } from 'motion/react';
import { signOut } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { AppConfig } from '../types';
import BrandLogo from '../components/BrandLogo';

interface MaintenancePageProps {
  config: AppConfig | null;
}

export default function MaintenancePage({ config }: MaintenancePageProps) {
  const [timeLeft, setTimeLeft] = useState<{ days: number; hours: number; minutes: number; seconds: number } | null>(null);

  useEffect(() => {
    if (!config?.maintenanceEndDate) return;

    const update = () => {
      const difference = +new Date(config.maintenanceEndDate!) - +new Date();
      if (difference <= 0) {
        setTimeLeft({ days: 0, hours: 0, minutes: 0, seconds: 0 });
      } else {
        setTimeLeft({
          days: Math.floor(difference / (1000 * 60 * 60 * 24)),
          hours: Math.floor((difference / (1000 * 60 * 60)) % 24),
          minutes: Math.floor((difference / 1000 / 60) % 60),
          seconds: Math.floor((difference / 1000) % 60),
        });
      }
    };

    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [config?.maintenanceEndDate]);

  const endFormatted = config?.maintenanceEndDate
    ? new Date(config.maintenanceEndDate).toLocaleDateString('en-US', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  const handleSignOut = async () => {
    try {
      await signOut(auth);
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="min-h-screen bg-brand-bg flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="mb-8">
        <BrandLogo variant="dark" size="lg" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="bg-white rounded-3xl border border-[#E5E7F0] soft-shadow p-6 sm:p-10 max-w-xl w-full text-center space-y-6 relative overflow-hidden"
      >
        <div className="absolute top-0 left-0 right-0 h-1.5 brand-gradient-cta" />

        <div className="w-14 h-14 bg-[#F3EEFF] border border-[#DDD6FE] text-[#6D28D9] rounded-2xl flex items-center justify-center mx-auto">
          <Wrench size={26} strokeWidth={2} />
        </div>

        <div className="space-y-2.5">
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-[#0B1026]">
            Website Under Maintenance
          </h1>
          <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
            {config?.maintenanceMessage || "We are currently performing scheduled maintenance to improve our services. We'll be back online shortly."}
          </p>
        </div>

        {endFormatted && (
          <div className="py-3 px-4 bg-[#F8F9FC] border border-[#E5E7F0] rounded-xl inline-flex items-center justify-center gap-2 text-xs sm:text-sm text-slate-600 font-medium">
            <Clock3 className="text-[#0D9488] w-4 h-4 shrink-0" />
            <span>
              Expected Return: <strong className="text-[#0B1026] font-semibold tabular-nums">{endFormatted}</strong>
            </span>
          </div>
        )}

        {timeLeft && (
          <div className="space-y-3 pt-4 border-t border-slate-100">
            <p className="text-xs font-semibold text-slate-500">Maintenance Ends In</p>
            <div className="grid grid-cols-4 gap-2 sm:gap-3 max-w-md mx-auto">
              {[
                { label: 'Days', value: timeLeft.days },
                { label: 'Hours', value: timeLeft.hours },
                { label: 'Mins', value: timeLeft.minutes },
                { label: 'Secs', value: timeLeft.seconds },
              ].map((item) => (
                <div
                  key={item.label}
                  className="brand-gradient-surface text-white rounded-2xl py-3 px-2 flex flex-col items-center justify-center"
                >
                  <span className="text-xl sm:text-2xl font-mono font-bold tabular-nums leading-none">
                    {String(item.value).padStart(2, '0')}
                  </span>
                  <span className="text-[11px] text-[#5EEAD4] font-semibold mt-1">
                    {item.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </motion.div>

      {auth.currentUser && (
        <div className="mt-6 flex items-center justify-center">
          <button
            onClick={handleSignOut}
            className="flex items-center gap-2 text-slate-500 hover:text-red-600 transition-colors px-4 py-2 rounded-xl hover:bg-white text-sm font-semibold"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      )}
    </div>
  );
}
