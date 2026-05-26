import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  IconLayoutDashboard,
  IconFileInvoice,
  IconUsers,
  IconLogout,
} from '@tabler/icons-react';

const NAV = [
  { to: '/',         icon: IconLayoutDashboard, label: 'Dashboard', end: true },
  { to: '/invoices', icon: IconFileInvoice,      label: 'AR Sheet'            },
  { to: '/clients',  icon: IconUsers,            label: 'Clients'             },
];

export default function Sidebar() {
  const navigate  = useNavigate();
  const username  = localStorage.getItem('ar_user') || 'Admin';

  function logout() {
    localStorage.removeItem('ar_token');
    localStorage.removeItem('ar_user');
    navigate('/login');
  }

  return (
    <aside
      style={{ width: 'var(--sidebar-w)', background: 'var(--sidebar-bg)' }}
      className="fixed inset-y-0 left-0 flex flex-col z-40"
    >
      {/* Logo */}
      <div
        className="flex items-center px-5 shrink-0"
        style={{ height: 'var(--header-h)', borderBottom: '0.5px solid var(--sidebar-border)' }}
      >
        <img
          src="/move-logo.png"
          alt="Move"
          className="h-7 w-auto object-contain select-none"
          draggable={false}
        />
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto py-3 space-y-0.5">
        {NAV.map(({ to, icon: Icon, label, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex items-center gap-3 mx-2 rounded-lg text-[13px] font-medium transition-colors
              ${isActive
                ? 'text-white bg-white/10 border-l-2 border-[var(--sidebar-active-border)]'
                : 'text-[var(--sidebar-text)] hover:bg-white/[0.06] hover:text-white'
              }`
            }
            style={({ isActive }) => ({
              paddingTop: 10, paddingBottom: 10,
              paddingLeft: isActive ? 10 : 12, paddingRight: 12,
            })}
          >
            <Icon size={17} strokeWidth={1.75} className="shrink-0" />
            {label}
          </NavLink>
        ))}
      </nav>

      {/* User + logout */}
      <div
        className="px-3 py-4 shrink-0"
        style={{ borderTop: '0.5px solid var(--sidebar-border)' }}
      >
        <div className="flex items-center gap-2.5 px-2 mb-2">
          <div
            className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0"
            style={{ background: 'rgba(255,255,255,0.15)' }}
          >
            {username[0]?.toUpperCase()}
          </div>
          <span className="text-xs truncate" style={{ color: 'rgba(255,255,255,0.5)' }}>
            {username}
          </span>
        </div>
        <button
          onClick={logout}
          className="flex items-center gap-2.5 w-full px-2 py-2 rounded-lg text-[13px] transition-colors"
          style={{ color: 'rgba(255,255,255,0.4)' }}
          onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; e.currentTarget.style.color = '#fff'; }}
          onMouseLeave={e => { e.currentTarget.style.background = ''; e.currentTarget.style.color = 'rgba(255,255,255,0.4)'; }}
        >
          <IconLogout size={16} strokeWidth={1.75} />
          Logout
        </button>
      </div>
    </aside>
  );
}
