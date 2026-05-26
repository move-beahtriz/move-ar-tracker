import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { IconSearch, IconUsers } from '@tabler/icons-react';
import { formatUSD, formatDate, getEffectiveStatus } from '../utils/helpers';
import api from '../utils/api';

const STATUS_CLS = {
  Paid:     'badge-green',
  Unpaid:   'badge-amber',
  Overdue:  'badge-red',
  Disputed: 'badge-amber',
  Sent:     'badge-blue',
};

function groupClients(invoices) {
  const today = new Date(); today.setHours(0,0,0,0);
  const map = {};

  invoices.forEach(inv => {
    const name = inv.client_name || 'Unknown';
    if (!map[name]) {
      map[name] = { name, invoices: [], totalInvoiced: 0, collected: 0, outstanding: 0, overdue: 0 };
    }
    const c = map[name];
    c.invoices.push(inv);
    c.totalInvoiced += inv.total_for_invoice || 0;
    c.collected     += inv.amount_received   || 0;
    c.outstanding   += inv.balance           || 0;
    if (inv.status !== 'Paid' && inv.due_date && new Date(inv.due_date) < today) {
      c.overdue += inv.balance || 0;
    }
  });

  return Object.values(map);
}

export default function Clients() {
  const [invoices, setInvoices] = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [search,   setSearch]   = useState('');
  const [sortBy,   setSortBy]   = useState('Name');
  const navigate = useNavigate();

  useEffect(() => {
    api.get('/invoices')
      .then(r => { setInvoices(r.data); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const clients = groupClients(invoices);

  const filtered = clients
    .filter(c => c.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      if (sortBy === 'Total Invoiced') return b.totalInvoiced - a.totalInvoiced;
      if (sortBy === 'Balance')        return b.outstanding  - a.outstanding;
      return a.name.localeCompare(b.name);
    });

  return (
    <>
      {/* Sticky header */}
      <div className="sticky top-0 z-20 flex items-center gap-3 px-6 border-b"
        style={{ height: 'var(--header-h)', background: 'var(--bg)', borderColor: 'var(--border)' }}>
        <h1 className="text-[15px] font-semibold flex-1" style={{ color: 'var(--text)' }}>Clients</h1>
        <span className="text-xs mono" style={{ color: 'var(--text-muted)' }}>
          {filtered.length} client{filtered.length !== 1 ? 's' : ''}
        </span>
      </div>

      <div className="p-6 space-y-4">
        {/* Filter bar */}
        <div className="flex items-center gap-3">
          <div className="relative" style={{ flex: '0 0 240px' }}>
            <IconSearch size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--text-muted)' }} />
            <input
              className="input-base w-full"
              style={{ paddingLeft: 32 }}
              placeholder="Search clients…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Sort by</span>
            <select className="input-base" value={sortBy} onChange={e => setSortBy(e.target.value)}>
              <option value="Name">Name</option>
              <option value="Total Invoiced">Total Invoiced</option>
              <option value="Balance">Balance</option>
            </select>
          </div>
        </div>

        {loading ? (
          <p className="text-center py-16 text-sm" style={{ color: 'var(--text-muted)' }}>Loading…</p>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3">
            <IconUsers size={40} strokeWidth={1.25} style={{ color: 'var(--text-muted)' }} />
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>No clients found</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filtered.map(client => {
              const paidPct = client.totalInvoiced > 0
                ? Math.min(100, (client.collected / client.totalInvoiced) * 100)
                : 0;

              const recent = [...client.invoices]
                .sort((a, b) => new Date(b.invoice_date || 0) - new Date(a.invoice_date || 0))
                .slice(0, 3);

              return (
                <div key={client.name} className="card p-5 flex flex-col gap-4">
                  {/* Client header */}
                  <div>
                    <p className="text-[15px] font-semibold" style={{ color: 'var(--text)' }}>
                      {client.name}
                    </p>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {client.invoices.length} invoice{client.invoices.length !== 1 ? 's' : ''}
                    </p>
                  </div>

                  {/* 4 inline stats */}
                  <div className="grid grid-cols-4 gap-2 text-center">
                    {[
                      { label: 'Invoiced',    value: formatUSD(client.totalInvoiced), color: 'var(--text)'  },
                      { label: 'Collected',   value: formatUSD(client.collected),     color: 'var(--green)' },
                      { label: 'Outstanding', value: formatUSD(client.outstanding),
                        color: client.outstanding > 0 ? 'var(--amber)' : 'var(--text-muted)' },
                      { label: 'Overdue',     value: formatUSD(client.overdue),
                        color: client.overdue > 0 ? 'var(--red)' : 'var(--text-muted)' },
                    ].map(stat => (
                      <div key={stat.label}>
                        <p className="text-[9px] font-semibold uppercase tracking-wider mb-0.5"
                          style={{ color: 'var(--text-muted)' }}>{stat.label}</p>
                        <p className="text-[11px] font-bold mono" style={{ color: stat.color }}>
                          {stat.value}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* Progress bar */}
                  <div>
                    <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-hover)' }}>
                      <div className="h-full rounded-full"
                        style={{ width: `${paidPct}%`, background: 'var(--green)', transition: 'width 0.4s ease' }} />
                    </div>
                    <div className="flex justify-between mt-1">
                      <span className="text-[10px]" style={{ color: 'var(--green)' }}>
                        {paidPct.toFixed(0)}% collected
                      </span>
                      <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {(100 - paidPct).toFixed(0)}% remaining
                      </span>
                    </div>
                  </div>

                  {/* Recent invoices */}
                  {recent.length > 0 && (
                    <ul className="space-y-1.5">
                      {recent.map(inv => {
                        const eff = getEffectiveStatus(inv);
                        return (
                          <li key={inv.id} className="flex items-center gap-2 text-xs">
                            <span className="mono shrink-0" style={{ color: 'var(--text-muted)', minWidth: 76 }}>
                              {inv.invoice_ref || '—'}
                            </span>
                            <span className="flex-1 truncate" style={{ color: 'var(--text-secondary)' }}>
                              {formatDate(inv.invoice_date) || 'No date'}
                            </span>
                            <span className="mono font-semibold shrink-0" style={{ color: 'var(--text)' }}>
                              {formatUSD(inv.total_for_invoice)}
                            </span>
                            <span className={`badge ${STATUS_CLS[eff] || 'badge-gray'} shrink-0`}
                              style={{ fontSize: 10, padding: '1px 6px' }}>
                              {eff}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {/* View all link */}
                  <button
                    onClick={() => navigate(`/invoices?client=${encodeURIComponent(client.name)}`)}
                    className="text-xs font-medium text-left"
                    style={{ color: 'var(--green)' }}
                    onMouseEnter={e => e.currentTarget.style.opacity = '0.7'}
                    onMouseLeave={e => e.currentTarget.style.opacity = '1'}
                  >
                    View all invoices →
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
