import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import MoveLogo from './MoveLogo';

export default function Navbar() {
  const navigate = useNavigate();
  const user = localStorage.getItem('ar_user') || 'Admin';

  function logout() {
    localStorage.removeItem('ar_token');
    localStorage.removeItem('ar_user');
    navigate('/login');
  }

  const linkClass = ({ isActive }) =>
    `px-4 py-1.5 rounded-md text-sm font-semibold transition-colors ${
      isActive
        ? 'bg-move-green text-white'
        : 'text-navy hover:bg-navy hover:text-white'
    }`;

  return (
    <nav className="bg-white border-b border-gray-200 shadow-sm">
      <div className="max-w-screen-2xl mx-auto px-5 flex items-center justify-between h-14">
        <div className="flex items-center gap-6">
          <MoveLogo size="nav" />
          <div className="flex gap-1">
            <NavLink to="/" end className={linkClass}>Dashboard</NavLink>
            <NavLink to="/invoices" className={linkClass}>AR Sheet</NavLink>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-gray-400 text-sm">{user}</span>
          <button
            onClick={logout}
            className="text-sm text-navy/70 hover:text-navy border border-gray-300 hover:border-navy px-3 py-1 rounded-md transition-colors"
          >
            Logout
          </button>
        </div>
      </div>
    </nav>
  );
}
