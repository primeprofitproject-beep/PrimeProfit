import React, { useEffect, useState } from 'react';
import { collection, query, onSnapshot, orderBy } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { motion, AnimatePresence } from 'motion/react';
import { X, BellRing } from 'lucide-react';
import { useAuth } from '../App';

interface Announcement {
  id: string;
  message: string;
  active: boolean;
}

export default function AnnouncementPopup() {
  const { user } = useAuth();
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [timeLeft, setTimeLeft] = useState(5);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setAnnouncement(null);
      setIsOpen(false);
      setLoading(false);
      return;
    }

    const q = query(
      collection(db, 'announcements'),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const activeAnn = snapshot.docs
        .map(d => ({ id: d.id, ...d.data() } as Announcement))
        .find(a => a.active);

      if (activeAnn) {
        setAnnouncement(activeAnn);
        setIsOpen(true);
        setTimeLeft(5);
      } else {
        setAnnouncement(null);
        setIsOpen(false);
      }
      setLoading(false);
    }, (error) => {
      console.error("Announcement listener error:", error);
      setLoading(false);
      if (error.code === 'permission-denied') {
        setIsOpen(false);
      } else {
        try {
          handleFirestoreError(error, OperationType.LIST, 'announcements');
        } catch (e) {}
      }
    });

    return () => unsubscribe();
  }, [user]);

  useEffect(() => {
    if (isOpen && timeLeft > 0) {
      const timer = setInterval(() => {
        setTimeLeft((prev) => prev - 1);
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [isOpen, timeLeft]);

  if (loading || !announcement || !isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[100] flex items-start sm:items-center justify-center p-4 pt-6 sm:p-6 bg-[#0B1026]/65 backdrop-blur-sm"
      >
        <motion.div
          initial={{ scale: 0.96, y: -12 }}
          animate={{ scale: 1, y: 0 }}
          exit={{ scale: 0.96, y: -12 }}
          transition={{ duration: 0.18 }}
          className="bg-white rounded-3xl shadow-2xl max-w-[94vw] sm:max-w-lg w-full overflow-hidden border border-[#E5E7F0] flex flex-col max-h-[85vh]"
        >
          {/* Header */}
          <div className="brand-gradient-surface px-4 py-3.5 sm:px-6 sm:py-4 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 sm:w-9 sm:h-9 bg-white/15 border border-white/15 rounded-xl flex items-center justify-center text-[#5EEAD4] shrink-0">
                <BellRing size={17} strokeWidth={2.2} />
              </div>
              <h2 className="text-base sm:text-lg font-display font-bold text-white truncate">
                Official Announcement
              </h2>
            </div>
            <button
              onClick={() => timeLeft === 0 && setIsOpen(false)}
              disabled={timeLeft > 0}
              aria-label="Close announcement"
              className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors shrink-0 ${
                timeLeft > 0
                  ? 'bg-white/10 text-white/50 cursor-not-allowed'
                  : 'bg-white/20 text-white hover:bg-white/30'
              }`}
            >
              {timeLeft > 0 ? (
                <span className="text-xs font-mono font-bold tabular-nums">{timeLeft}s</span>
              ) : (
                <X size={18} strokeWidth={2.3} />
              )}
            </button>
          </div>

          {/* Content */}
          <div className="p-4 sm:p-6 overflow-y-auto space-y-5">
            <p className="text-slate-700 text-sm sm:text-base leading-relaxed font-medium whitespace-pre-wrap">
              {announcement.message}
            </p>

            <button
              onClick={() => timeLeft === 0 && setIsOpen(false)}
              disabled={timeLeft > 0}
              className={`w-full py-3.5 rounded-xl font-display font-bold text-sm sm:text-base transition-all ${
                timeLeft > 0
                  ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                  : 'brand-gradient-cta text-white shadow-sm'
              }`}
            >
              {timeLeft > 0 ? `Please wait ${timeLeft}s...` : 'Acknowledge'}
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
