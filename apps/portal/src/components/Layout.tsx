import type { ReactNode } from 'react';
import { NavLink, Outlet } from 'react-router';
import { useAuth } from '../app/auth.js';
import { useUnreadCount } from '../app/useUnreadCount.js';
import { badgeText } from '../lib/notifications.js';
import { BrandLogo } from './BrandLogo.js';
import { BellIcon, BoxIcon, ClockIcon, HomeIcon, ListIcon } from './Icons.js';

// Two shells (D57 redesign). Managers work at a desk: a black side menu.
// Agents work on a phone in the field: a top bar and a bottom tab bar within
// thumb reach.
export function Layout() {
  const { user } = useAuth();
  return user?.role === 'MANAGER' ? <ManagerShell /> : <AgentShell />;
}

function useAlerts() {
  const { user } = useAuth();
  const unread = useUnreadCount(user !== null);
  const label =
    unread > 0 ? `Notifications, ${unread} unread` : 'Notifications';
  return { unread, label };
}

const sideLink = ({ isActive }: { isActive: boolean }) =>
  `flex min-h-11 items-center justify-between px-3 no-underline ${
    isActive
      ? 'bg-grey-200 font-extrabold text-ink'
      : 'text-paper hover:bg-grey-800'
  }`;

function ManagerShell() {
  const { user, signOut } = useAuth();
  const { unread, label } = useAlerts();
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="flex flex-col gap-4 bg-ink p-4 text-paper md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:gap-7 md:py-5">
        <div className="flex items-center justify-between gap-3">
          <span className="bg-paper px-2 py-1.5">
            <BrandLogo />
          </span>
          <button
            type="button"
            className="link text-paper md:hidden"
            onClick={() => void signOut()}
          >
            Sign out
          </button>
        </div>
        <nav
          aria-label="Main"
          className="-mx-1 flex gap-1 overflow-x-auto md:mx-0 md:flex-col md:overflow-visible"
        >
          <NavLink to="/manager/orders" className={sideLink}>
            Orders
          </NavLink>
          <NavLink to="/manager/agents" className={sideLink}>
            Agents
          </NavLink>
          <NavLink to="/manager/stock" className={sideLink}>
            Stock
          </NavLink>
          <NavLink to="/manager/payments" className={sideLink}>
            Payments
          </NavLink>
          <NavLink to="/manager/sync" className={sideLink}>
            Sync
          </NavLink>
          <NavLink to="/notifications" className={sideLink} aria-label={label}>
            <span className="flex items-center gap-2">
              <BellIcon size={18} />
              Alerts
            </span>
            {unread > 0 && <span className="count">{badgeText(unread)}</span>}
          </NavLink>
        </nav>
        <div className="mt-auto hidden flex-col gap-1 border-t border-grey-600 pt-4 text-[0.95rem] md:flex">
          <span className="text-grey-200">{user?.name}</span>
          <button
            type="button"
            className="link self-start px-0 text-paper"
            onClick={() => void signOut()}
          >
            Sign out
          </button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 md:px-10 md:py-8">
        <div className="mx-auto max-w-6xl">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

function Tab({
  to,
  end,
  icon,
  children,
}: {
  to: string;
  end?: boolean;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <NavLink
      to={to}
      end={end ?? false}
      className={({ isActive }) =>
        `flex flex-col items-center justify-center gap-1 text-[0.8rem] no-underline ${
          isActive ? 'bg-grey-200 font-extrabold' : 'font-semibold'
        }`
      }
    >
      {icon}
      {children}
    </NavLink>
  );
}

function AgentShell() {
  const { user, signOut } = useAuth();
  const { unread, label } = useAlerts();
  return (
    <div className="min-h-screen pb-[76px]">
      <header className="sticky top-0 z-10 flex items-center gap-3 border-b-2 border-ink bg-paper px-4 py-2">
        <BrandLogo />
        <span className="flex-1" />
        <span className="hidden text-sm text-grey-600 sm:inline">
          {user?.name}
        </span>
        <NavLink
          to="/notifications"
          aria-label={label}
          className="relative flex size-11 items-center justify-center"
        >
          <BellIcon size={24} />
          {unread > 0 && (
            <span className="count absolute top-1 right-0">
              {badgeText(unread)}
            </span>
          )}
        </NavLink>
        <button type="button" className="link" onClick={() => void signOut()}>
          Sign out
        </button>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-5">
        <Outlet />
      </main>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-10 grid h-[72px] grid-cols-4 border-t-2 border-ink bg-paper pb-[env(safe-area-inset-bottom)]"
      >
        <Tab to="/agent" end icon={<HomeIcon />}>
          Home
        </Tab>
        <Tab to="/agent/orders" icon={<ListIcon />}>
          Orders
        </Tab>
        <Tab to="/agent/history" icon={<ClockIcon />}>
          History
        </Tab>
        <Tab to="/agent/stock" icon={<BoxIcon />}>
          My stock
        </Tab>
      </nav>
    </div>
  );
}
