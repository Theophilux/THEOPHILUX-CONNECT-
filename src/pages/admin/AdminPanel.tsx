import { ArrowLeft, Crown, Flag, LayoutDashboard, ScrollText, Shield, Users } from 'lucide-react';
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { MobileShell } from '../../components/MobileShell';
import { useIsAdmin } from '../../hooks/useIsAdmin';
import { AdminDashboard } from './Dashboard';
import { AdminLog } from './Log';
import { AdminReports } from './Reports';
import { AdminUsers } from './Users';

type AdminTab = 'dashboard' | 'reports' | 'users' | 'log';

export function AdminPanel() {
  const navigate = useNavigate();
  const { isAdmin, checking } = useIsAdmin();
  const [tab, setTab] = useState<AdminTab>('dashboard');

  if (checking) {
    return (
      <MobileShell>
        <div className="flex flex-1 items-center justify-center">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#EC4899] border-t-transparent" />
        </div>
      </MobileShell>
    );
  }

  // Silently redirect non-admins with zero hint
  if (!isAdmin) {
    return <Navigate to="/home" replace />;
  }

  return (
    <MobileShell>
      <div className="flex flex-1 flex-col pb-8">
        <header className="sticky top-0 z-30 border-b border-black/6 dark:border-white/8 bg-[#F6F6FA]/95 dark:bg-[#0B0B12]/95 backdrop-blur-md">
          <div className="flex h-14 items-center justify-between px-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate(-1)}
                aria-label="Go back"
                className="flex h-11 w-11 -ml-2 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <ArrowLeft size={20} />
              </button>
              <div className="flex items-center gap-1.5">
                <Shield size={18} className="text-[#EC4899]" />
                <h1 className="font-display text-base font-bold">Admin 🛡️</h1>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate('/games/caption-this?tab=admin')}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-3 text-xs font-bold text-[#F59E0B] hover:bg-[#F59E0B]/20 cursor-pointer"
            >
              <Crown size={13} />
              <span>Caption Studio</span>
            </button>
          </div>

          <div
            role="tablist"
            aria-label="Admin sections"
            className="grid grid-cols-4 border-t border-black/6 dark:border-white/6"
          >
            {(
              [
                { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
                { id: 'reports', label: 'Reports', Icon: Flag },
                { id: 'users', label: 'Users', Icon: Users },
                { id: 'log', label: 'Log', Icon: ScrollText },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(id)}
                  className={`relative flex min-h-[44px] items-center justify-center gap-1.5 text-xs font-bold transition-colors cursor-pointer ${
                    active
                      ? 'text-[#111118] dark:text-white'
                      : 'text-[#76768C] dark:text-[#9898B0]'
                  }`}
                >
                  <Icon size={14} />
                  <span>{label}</span>
                  {active && (
                    <span className="absolute bottom-0 left-3 right-3 h-[2.5px] rounded-full bg-brand-gradient" />
                  )}
                </button>
              );
            })}
          </div>
        </header>

        <main className="flex-1 p-4">
          {tab === 'dashboard' && <AdminDashboard onOpenReports={() => setTab('reports')} />}
          {tab === 'reports' && <AdminReports />}
          {tab === 'users' && <AdminUsers />}
          {tab === 'log' && <AdminLog />}
        </main>
      </div>
    </MobileShell>
  );
}
