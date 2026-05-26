import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import Login    from './pages/Login';
import Dashboard from './pages/Dashboard';
import ARSheet  from './pages/ARSheet';
import Clients  from './pages/Clients';
import Sidebar  from './components/Sidebar';

function RequireAuth({ children }) {
  const token = localStorage.getItem('ar_token');
  return token ? children : <Navigate to="/login" replace />;
}

function Layout({ children }) {
  return (
    <div className="flex" style={{ background: 'var(--bg-secondary)' }}>
      <Sidebar />
      <div
        className="flex-1 min-h-screen overflow-hidden"
        style={{ marginLeft: 'var(--sidebar-w)' }}
      >
        <main className="h-screen overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Toaster position="top-right" toastOptions={{ style: { fontSize: 13, borderRadius: 8 } }} />
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<RequireAuth><Layout><Dashboard /></Layout></RequireAuth>} />
        <Route path="/invoices" element={<RequireAuth><Layout><ARSheet /></Layout></RequireAuth>} />
        <Route path="/clients" element={<RequireAuth><Layout><Clients /></Layout></RequireAuth>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
