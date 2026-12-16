import type { ReactNode } from 'react';
import { NavLink, Outlet } from 'react-router';
import { useAuth } from '../app/auth.js';
import { useUnreadCount } from '../app/useUnreadCount.js';
import { badgeText } from '../lib/notifications.js';
import { BrandLogo } from './BrandLogo.js';
import { LivePopup } from './LivePopup.js';
import {
  BellIcon,
  BoxIcon,
  ChartIcon,
  ClockIcon,
  HomeIcon,
  ListIcon,
  OrdersIcon,
  SyncIcon,
  TagIcon,
  UsersIcon,
  WalletIcon,
} from './Icons.js';

// Two shells (D57, D60). Both work on a phone: a top bar with the alerts bell
// and a bottom tab bar within thumb reach. On a wide screen the manager gets a
// side menu instead of the bottom tabs.
export function Layout() {
  const { user } = useAuth();
  return (
    <>
      {user?.role === 'MANAGER' ? <ManagerShell /> : <AgentShell />}
      <LivePopup />
    </>
  );
}

// `tab: false` keeps an item out of the phone's bottom tabs, which fit six at
// most; it stays in the wide-screen side menu and is linked from another page.
type NavItem = {
  to: string;
  label: string;
  icon: ReactNode;
  end?: boolean;
  tab?: false;
};

const MANAGER_NAV: NavItem[] = [
  { to: '/manager/orders', label: 'Orders', icon: <OrdersIcon /> },
  { to: '/manager/agents', label: 'Agents', icon: <UsersIcon /> },
  { to: '/manager/stock', label: 'Stock', icon: <BoxIcon /> },
  {
    to: '/manager/products',
    label: 'Products',
    icon: <TagIcon />,
    tab: false,
  },
  { to: '/manager/payments', label: 'Payments', icon: <WalletIcon /> },
  {
    to: '/manager/cash',
    label: 'Cash with agents',
    icon: <WalletIcon />,
    tab: false,
  },
  { to: '/manager/ads', label: 'Ads', icon: <ChartIcon /> },
  { to: '/manager/sync', label: 'Sync', icon: <SyncIcon /> },
];

const AGENT_NAV: NavItem[] = [
  { to: '/agent', label: 'Home', icon: <HomeIcon />, end: true },
  { to: '/agent/orders', label: 'Orders', icon: <ListIcon /> },
  { to: '/agent/history', label: 'History', icon: <ClockIcon /> },
  { to: '/agent/stock', label: 'My stock', icon: <BoxIcon /> },
  { to: '/agent/cash', label: 'Cash', icon: <WalletIcon /> },
];

function useAlerts() {
  const { user } = useAuth();
  const unread = useUnreadCount(user !== null);
  const label =
    unread > 0 ? `Notifications, ${unread} unread` : 'Notifications';
  return { unread, label };
}

function TopBar({ wideHidden }: { wideHidden: boolean }) {
  const { user, signOut } = useAuth();
  const { unread, label } = useAlerts();
  return (
    <header
      className={`sticky top-0 z-20 flex items-center gap-3 border-b border-grey-200 bg-paper/95 px-4 py-2 backdrop-blur ${
        wideHidden ? 'md:hidden' : ''
      }`}
    >
      <BrandLogo />
      <span className="flex-1" />
      <span className="hidden text-sm text-grey-600 sm:inline">
        {user?.name}
      </span>
      <NavLink
        to="/notifications"
        aria-label={label}
        className="relative flex size-11 items-center justify-center rounded-full hover:bg-grey-100"
      >
        <BellIcon size={24} />
        {unread > 0 && (
          <span className="count absolute top-0.5 right-0">
            {badgeText(unread)}
          </span>
        )}
      </NavLink>
      <button type="button" className="link" onClick={() => void signOut()}>
        Sign out
      </button>
    </header>
  );
}

function BottomTabs({
  items,
  wideHidden,
}: {
  items: NavItem[];
  wideHidden: boolean;
}) {
  const tabs = items.filter((item) => item.tab !== false);
  return (
    <nav
      aria-label="Main"
      className={`fixed inset-x-0 bottom-0 z-20 grid border-t border-grey-200 bg-paper px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] ${
        wideHidden ? 'md:hidden' : ''
      }`}
      style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
    >
      {tabs.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end ?? false}
          className={({ isActive }) =>
            `flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl text-[0.75rem] no-underline ${
              isActive
                ? 'bg-grey-100 font-extrabold'
                : 'font-semibold text-grey-600'
            }`
          }
        >
          {item.icon}
          {item.label}
        </NavLink>
      ))}
    </nav>
  );
}

function ManagerShell() {
  const { user, signOut } = useAuth();
  const { unread, label } = useAlerts();
  const side = ({ isActive }: { isActive: boolean }) =>
    `flex min-h-11 items-center gap-3 rounded-xl px-3 no-underline ${
      isActive
        ? 'bg-paper font-extrabold text-ink'
        : 'text-grey-200 hover:bg-grey-800 hover:text-paper'
    }`;
  return (
    <div className="min-h-screen md:flex">
      <TopBar wideHidden />
      <aside className="hidden bg-ink p-4 text-paper md:sticky md:top-0 md:flex md:h-screen md:w-64 md:shrink-0 md:flex-col md:gap-8">
        <span className="self-start rounded-xl bg-paper px-2.5 py-1.5">
          <BrandLogo />
        </span>
        <nav aria-label="Main" className="flex flex-col gap-1">
          {MANAGER_NAV.map((item) => (
            <NavLink key={item.to} to={item.to} className={side}>
              {item.icon}
              {item.label}
            </NavLink>
          ))}
          <NavLink to="/notifications" className={side} aria-label={label}>
            <BellIcon />
            <span className="flex-1">Alerts</span>
            {unread > 0 && <span className="count">{badgeText(unread)}</span>}
          </NavLink>
        </nav>
        <div className="mt-auto flex flex-col gap-1 border-t border-grey-600 pt-4 text-[0.95rem]">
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
      <main className="min-w-0 flex-1 px-5 pt-7 pb-28 md:px-10 md:py-10">
        <div className="mx-auto max-w-6xl">
          <Outlet />
        </div>
      </main>
      <BottomTabs items={MANAGER_NAV} wideHidden />
    </div>
  );
}

function AgentShell() {
  return (
    <div className="min-h-screen pb-24">
      <TopBar wideHidden={false} />
      <main className="mx-auto max-w-2xl px-5 py-7">
        <Outlet />
      </main>
      <BottomTabs items={AGENT_NAV} wideHidden={false} />
    </div>
  );
}
