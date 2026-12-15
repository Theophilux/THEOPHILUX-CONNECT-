import { Home, MessageCircle, Plus, Trophy, User } from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';
import { useConversations } from '../hooks/useConversations';

const NAV_ITEMS = [
  { to: '/home', label: 'Home', icon: Home },
  { to: '/challenges', label: 'Challenges', icon: Trophy },
  { to: '/add', label: 'Add', icon: Plus, isCenterAction: true },
  { to: '/chats', label: 'Chats', icon: MessageCircle },
  { to: '/profile', label: 'Profile', icon: User },
] as const;

export function BottomNav() {
  const location = useLocation();
  const { totalUnread } = useConversations();

  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-0 left-1/2 z-40 w-full max-w-[480px] -translate-x-1/2 border-t border-black/8 dark:border-white/8 bg-white/90 dark:bg-[#15151F]/92 backdrop-blur-lg pb-safe sm:rounded-b-[28px]"
    >
      <div className="grid h-16 grid-cols-5 items-center px-2">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive =
            item.to === '/chats'
              ? location.pathname.startsWith('/chats') || location.pathname.startsWith('/classes')
              : item.to === '/challenges'
                ? location.pathname.startsWith('/challenges') ||
                  location.pathname.startsWith('/games')
                : location.pathname === item.to;

          if ('isCenterAction' in item && item.isCenterAction) {
            return (
              <NavLink
                key={item.to}
                to={item.to}
                aria-label="Create post"
                className="flex min-h-[44px] items-center justify-center"
              >
                <span
                  className={`flex h-11 w-11 items-center justify-center rounded-full bg-brand-gradient text-white shadow-brand-glow transition-transform active:scale-95 ${
                    isActive ? 'ring-2 ring-white/50' : ''
                  }`}
                >
                  <Icon size={22} strokeWidth={2.5} />
                </span>
              </NavLink>
            );
          }

          const showBadge = item.to === '/chats' && totalUnread > 0;

          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EC4899] ${
                isActive
                  ? 'text-[#EC4899]'
                  : 'text-[#76768C] dark:text-[#8E8EA8] hover:text-[#111118] dark:hover:text-white'
              }`}
            >
              <span className="relative inline-flex items-center justify-center">
                <Icon size={21} strokeWidth={isActive ? 2.4 : 1.9} />
                {showBadge && (
                  <span
                    aria-label={`${totalUnread} unread messages`}
                    className="absolute -right-2.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brand-gradient px-1 text-[9.5px] font-bold leading-none text-white shadow-sm tabular-nums"
                  >
                    {totalUnread > 99 ? '99+' : totalUnread}
                  </span>
                )}
              </span>
              <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
                {item.label}
              </span>
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}
