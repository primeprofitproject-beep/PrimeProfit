/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Link, useLocation } from 'react-router-dom';
import { onAuthStateChanged, User, signOut } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from './lib/firebase';
import { UserProfile, AppConfig } from './types';
import { motion, AnimatePresence } from 'motion/react';
import { 
  LayoutGrid, 
  CandlestickChart, 
  WalletCards, 
  Network, 
  SlidersHorizontal, 
  LogOut, 
  CircleUserRound,
  Menu,
  X,
  ShieldAlert
} from 'lucide-react';
import { cn } from './lib/utils';

// Pages
import LoginPage from './pages/LoginPage';
import SignupPage from './pages/SignupPage';
import DashboardPage from './pages/Dashboard';
import EarnPage from './pages/Earn';
import AssetsPage from './pages/Assets';
import TeamPage from './pages/Team';
import AdminPage from './pages/Admin';
import ProfilePage from './pages/Profile';
import EarningsHistoryPage from './pages/EarningsHistory';
import AnnouncementPopup from './components/AnnouncementPopup';
import MaintenancePage from './pages/Maintenance';
import BrandLogo from './components/BrandLogo';

// Context
const AuthContext = createContext<{
  user: User | null;
  profile: UserProfile | null;
  config: AppConfig | null;
  loading: boolean;
}>({ user: null, profile: null, config: null, loading: true });

export const useAuth = () => useContext(AuthContext);

function Layout({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const location = useLocation();

  const mainNavItems = [
    { name: 'Dashboard', path: '/', icon: LayoutGrid },
    { name: 'Earn', path: '/earn', icon: CandlestickChart },
    { name: 'Assets', path: '/assets', icon: WalletCards },
    { name: 'Team', path: '/team', icon: Network },
    { name: 'Profile', path: '/profile', icon: CircleUserRound },
  ];

  const sidebarNavItems = [...mainNavItems];
  if (profile?.isAdmin) {
    sidebarNavItems.push({ name: 'Admin', path: '/admin', icon: SlidersHorizontal });
  }

  // Items to show in the hamburger menu on mobile (Admin only when applicable)
  const mobileMenuNavItems: { name: string; path: string; icon: typeof SlidersHorizontal }[] = [];
  if (profile?.isAdmin) {
    mobileMenuNavItems.push({ name: 'Admin', path: '/admin', icon: SlidersHorizontal });
  }

  return (
    <div className="min-h-screen bg-brand-bg flex flex-col md:flex-row pb-16 md:pb-0">
      <AnnouncementPopup />

      {/* Mobile Header */}
      <header className="md:hidden flex items-center justify-between px-4 h-14 bg-white/95 backdrop-blur-md border-b border-[#E5E7F0] sticky top-0 z-50">
        <Link to="/" className="whitespace-nowrap shrink-0">
          <BrandLogo variant="dark" size="sm" />
        </Link>
        <button
          onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          aria-label="Toggle Menu"
          className="w-10 h-10 flex items-center justify-center rounded-xl text-[#0B1026] hover:bg-[#F3EEFF] hover:text-[#6D28D9] transition-colors"
        >
          {isMobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </header>

      {/* Bottom Nav (Mobile Only) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-md border-t border-[#E5E7F0] px-2 pt-1.5 pb-safe flex items-center justify-around z-40">
        {mainNavItems.map((item) => {
          const isActive = location.pathname === item.path;
          return (
            <Link
              key={item.path}
              to={item.path}
              className={cn(
                "relative flex flex-col items-center justify-center gap-0.5 min-w-[56px] min-h-[44px] px-2 py-1 rounded-xl transition-colors duration-150",
                isActive ? "text-[#6D28D9]" : "text-slate-500 hover:text-[#0B1026]"
              )}
            >
              <item.icon size={19} strokeWidth={isActive ? 2.3 : 1.85} />
              <span className={cn("text-[10px] tracking-tight whitespace-nowrap", isActive ? "font-bold" : "font-medium")}>
                {item.name}
              </span>
              {isActive && (
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-7 h-0.5 bg-gradient-to-r from-[#6D28D9] to-[#14B8A6] rounded-full" />
              )}
            </Link>
          );
        })}
      </nav>

      {/* Mobile Drawer Backdrop */}
      {isMobileMenuOpen && (
        <div
          onClick={() => setIsMobileMenuOpen(false)}
          className="md:hidden fixed inset-0 bg-[#0B1026]/50 backdrop-blur-[2px] z-30"
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 bg-gradient-to-b from-[#0B1026] via-[#121638] to-[#1C1445] w-64 transform transition-transform duration-200 ease-out md:relative md:translate-x-0 pt-14 md:pt-0 shrink-0 border-r border-white/10",
          isMobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="h-full flex flex-col px-4 py-6">
          <div className="hidden md:flex items-center mb-8 px-2">
            <Link to="/">
              <BrandLogo variant="light" size="md" />
            </Link>
          </div>

          <nav className="flex-1 space-y-1.5">
            {/* On mobile, only show Admin in hamburger menu when applicable */}
            <div className="md:hidden space-y-1.5">
              {mobileMenuNavItems.map((item) => {
                const isActive = location.pathname === item.path;
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={cn(
                      "flex items-center gap-3 px-3.5 py-3 rounded-xl transition-all duration-150 font-semibold text-sm whitespace-nowrap",
                      isActive
                        ? "bg-gradient-to-r from-[#6D28D9] to-[#0D9488] text-white shadow-sm"
                        : "text-slate-300 hover:text-white hover:bg-white/10"
                    )}
                  >
                    <item.icon size={18} strokeWidth={1.9} />
                    <span>{item.name}</span>
                  </Link>
                );
              })}
            </div>

            {/* On desktop, show all navigation items */}
            <div className="hidden md:block space-y-1.5">
              {sidebarNavItems.map((item) => {
                const isActive = location.pathname === item.path;
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    className={cn(
                      "flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-all duration-150 font-semibold text-sm whitespace-nowrap",
                      isActive
                        ? "bg-gradient-to-r from-[#6D28D9] to-[#0D9488] text-white shadow-sm"
                        : "text-slate-300 hover:text-white hover:bg-white/10"
                    )}
                  >
                    <item.icon size={18} strokeWidth={isActive ? 2.2 : 1.85} />
                    <span>{item.name}</span>
                  </Link>
                );
              })}
            </div>
          </nav>

          <div className="mt-auto border-t border-white/10 pt-5 space-y-3">
            <div className="flex items-center gap-3 px-2">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#6D28D9]/40 to-[#0D9488]/40 border border-white/15 flex items-center justify-center text-[#5EEAD4] font-display font-bold shrink-0">
                {profile?.username?.charAt(0).toUpperCase() || <CircleUserRound size={17} />}
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-semibold text-white text-sm truncate">{profile?.username}</span>
                <span className="text-slate-400 text-xs truncate">
                  {profile?.isAdmin ? 'Administrator' : 'Member'}
                </span>
              </div>
            </div>
            <button
              onClick={() => signOut(auth)}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-slate-300 hover:text-rose-300 hover:bg-rose-500/10 transition-colors duration-150 w-full font-semibold text-sm whitespace-nowrap"
            >
              <LogOut size={18} strokeWidth={1.9} />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 overflow-auto bg-brand-bg">
        <div className="max-w-6xl mx-auto py-6 sm:py-8 px-4 sm:px-6 lg:px-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}

function PrivateRoute({ children }: { children: ReactNode }) {
  const { user, profile, config, loading } = useAuth();

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-brand-bg">
      <div className="flex flex-col items-center gap-3">
        <div className="w-9 h-9 border-2 border-[#E5E7F0] border-t-[#6D28D9] rounded-full animate-spin" />
        <span className="text-xs font-semibold text-slate-500">Loading PrimeProfit...</span>
      </div>
    </div>
  );

  if (!user) return <Navigate to="/login" />;

  // Maintenance Mode Interception
  const isMaintenanceActive = config?.maintenanceMode && !config?.allowUsersDuringMaintenance;
  if (isMaintenanceActive && !profile?.isAdmin) {
    return <MaintenancePage config={config} />;
  }

  if (profile?.status === 'blocked') return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center bg-brand-bg">
      <div className="bg-white border border-[#E5E7F0] rounded-3xl p-8 max-w-md w-full soft-shadow space-y-4">
        <div className="w-12 h-12 bg-red-50 text-red-600 rounded-xl flex items-center justify-center mx-auto">
          <ShieldAlert size={24} />
        </div>
        <h1 className="text-xl font-display font-bold text-[#0B1026]">Account Blocked</h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          Your account has been restricted. Please contact an administrator for assistance.
        </p>
        <div className="flex flex-col gap-2 pt-2">
          <button
            onClick={() => auth.signOut()}
            className="w-full py-2.5 px-4 brand-gradient-cta text-white rounded-xl text-sm font-semibold transition-all"
          >
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );

  return <Layout>{children}</Layout>;
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Listen to global config setting
    const configUnsub = onSnapshot(doc(db, 'config', 'global'), (docSnap) => {
      if (docSnap.exists()) {
        setConfig(docSnap.data() as AppConfig);
      }
    }, (err) => {
      console.error("Config fetch error:", err);
    });

    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      if (u) {
        // Listen for profile changes
        const profileUnsub = onSnapshot(doc(db, 'users', u.uid), (doc) => {
          if (doc.exists()) {
            setProfile({ uid: doc.id, ...doc.data() } as UserProfile);
          }
          setLoading(false);
        });
        return () => profileUnsub();
      } else {
        setProfile(null);
        setLoading(false);
      }
    });

    return () => {
      configUnsub();
      unsubscribe();
    };
  }, []);

  const isMaintenanceActive = config?.maintenanceMode && !config?.allowUsersDuringMaintenance;

  return (
    <AuthContext.Provider value={{ user, profile, config, loading }}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={user ? <Navigate to="/" /> : <LoginPage />} />
          <Route path="/signup" element={
            isMaintenanceActive 
              ? <MaintenancePage config={config} /> 
              : (user ? <Navigate to="/" /> : <SignupPage />)
          } />
          <Route path="/" element={<PrivateRoute><DashboardPage /></PrivateRoute>} />
          <Route path="/earn" element={<PrivateRoute><EarnPage /></PrivateRoute>} />
          <Route path="/assets" element={<PrivateRoute><AssetsPage /></PrivateRoute>} />
          <Route path="/team" element={<PrivateRoute><TeamPage /></PrivateRoute>} />
          <Route path="/profile" element={<PrivateRoute><ProfilePage /></PrivateRoute>} />
          <Route path="/earnings-history" element={<PrivateRoute><EarningsHistoryPage /></PrivateRoute>} />
          <Route path="/admin" element={<PrivateRoute><AdminPage /></PrivateRoute>} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </BrowserRouter>
    </AuthContext.Provider>
  );
}
