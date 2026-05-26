import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  IconDownload, IconPlus, IconSearch,
  IconChevronUp, IconChevronDown,
  IconCircleCheck, IconHourglass, IconAlertCircle, IconClock,
  IconFileInvoice,
} from '@tabler/icons-react';
import api from '../utils/api';
import { formatUSD, formatDate, getEffectiveStatus } from '../utils/helpers';
import InvoiceModal from '../components/InvoiceModal';
import InvoicePanel from '../components/InvoicePanel';

const STATUSES = ['', 'Paid', 'Unpaid', 'Overdue', 'Disputed', 'Sent'];
const METHODS  = ['', 'ACH', 'Wise', 'Stripe', 'Wire', 'Check', 'PayPal', 'Other'];
const PAGE_SIZE = 25;

const BADGE_MAP = {
  Paid:     { cls: 'badge-green',  Icon: IconCircleCheck },
  Unpaid:   { cls: 'badge-amber',  Icon: IconHourglass   },
  Overdue:  { cls: 'badge-red',    Icon: IconAlertCircle },
  Disputed: { cls: 'badge-amber',  Icon: IconAlertCircle },
  Sent:     { cls: 'badge-blue',   Icon: IconClock       },
};

function StatusPill({ status }) {
  // Split comma-separated statuses and render each as its own badge
  const statuses = status.split(',').map(s => s.trim()).filter(Boolean);
  if (statuses.length === 0) statuses.push('Unpaid');

  return (
    <div className="flex flex-wrap gap-1">
      {statuses.map(s => {
        const cfg = BADGE_MAP[s] || { cls: 'badge-gray', Icon: IconHourglass };
        return (
          <span key={s} className={`badge ${cfg.cls}`}>
            <cfg.Icon size={11} strokeWidth={2} />
            {s}
          </span>
        );
      })}
    </div>
  );
}

const SORTABLE = ['invoice_ref', 'client_name', 'invoice_date', 'due_date'];

function SortArrow({ col, sort }) {
  if (sort.col !== col) return <IconChevronUp size={10} style={{ opacity: 0.25 }} />;
  return sort.dir === 'asc'
    ? <IconChevronUp  size={10} style={{ color: 'var(--green)' }} />
    : <IconChevronDown size={10} style={{ color: 'var(--green)' }} />;
}

const COLS = [
  { key: 'invoice_ref',       label: 'Invoice Ref'  },
  { key: 'client_name',       label: 'Client'       },
  { key: 'biller_name',       label: 'Biller'       },
  { key: 'package_type',      label: 'Package'      },
  { key: 'invoice_date',      label: 'Invoice Date' },
  { key: 'due_date',          label: 'Due Date'     },
  { key: 'payment_method',    label: 'Method'       },
  { key: 'status',            label: 'Status'       },
  { key: 'invoice_amount',    label: 'Invoice Amt'  },
  { key: 'additional_fees',   label: 'Fees'         },
  { key: 'total_for_invoice', label: 'Total'        },
  { key: 'amount_received',   label: 'Received'     },
  { key: 'balance',           label: 'Balance'      },
  { key: 'payment_link',      label: 'Payment Link' },
];

export default function ARSheet() {
  const [searchParams] = useSearchParams();
  const [invoices, setInvoices]     = useState([]);
  const [loading,  setLoading]      = useState(true);
  const [addModal, setAddModal]     = useState(false);
  const [selected, setSelected]     = useState(null);
  const [panelOpen, setPanelOpen]   = useState(false);
  const [filters,  setFilters]      = useState({
    search:         searchParams.get('client') || '',
    status:         '',
    payment_method: '',
    date_from:      '',
    date_to:        '',
  });
  const [sort, setSort] = useState({ col: 'due_date', dir: 'asc' });
  const [page, setPage] = useState(1);

  const fetchInvoices = useCallback(async () => {
    setLoading(true);
    try {
      const params = Object.fromEntries(
        Object.entries(filters).filter(([, v]) => v)
      );
      const { data } = await api.get('/invoices', { params });
      setInvoices(data);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => { fetchInvoices(); setPage(1); }, [fetchInvoices]);

  function toggleSort(col) {
    if (!SORTABLE.includes(col)) return;
    setSort(prev => prev.col === col ? { col, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { col, dir: 'asc' });
    setPage(1);
  }

  function openPanel(inv) {
    if (panelOpen) {
      setSelected(inv);
    } else {
      setSelected(inv);
      requestAnimationFrame(() => setPanelOpen(true));
    }
  }

  function closePanel() {
    setPanelOpen(false);
    setTimeout(() => setSelected(null), 260);
  }

  async function handleAdd(payload) {
    try {
      await api.post('/invoices', payload);
      toast.success('Invoice created');
      setAddModal(false);
      fetchInvoices();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to create');
    }
  }

  async function handleUpdate(payload) {
    try {
      await api.put(`/invoices/${payload.id}`, payload);
      toast.success('Invoice updated');
      closePanel();
      fetchInvoices();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Update failed');
    }
  }

  async function handleDelete() {
    if (!selected) return;
    try {
      await api.delete(`/invoices/${selected.id}`);
      toast.success('Invoice deleted');
      closePanel();
      fetchInvoices();
    } catch {
      toast.error('Failed to delete');
    }
  }

  function exportCSV() {
    const token = localStorage.getItem('ar_token');
    window.open(`/api/invoices/export/csv?token=${token}`, '_blank');
  }

  const sorted = [...invoices].sort((a, b) => {
    const av = a[sort.col] ?? '', bv = b[sort.col] ?? '';
    const cmp = typeof av === 'number' ? av - bv : String(av).localeCompare(String(bv));
    return sort.dir === 'asc' ? cmp : -cmp;
  });

  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const paged   = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const startRow = sorted.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const endRow   = Math.min(page * PAGE_SIZE, sorted.length);

  const totals = invoices.reduce((acc, inv) => ({
    total:    acc.total    + (inv.total_for_invoice || 0),
    received: acc.received + (inv.amount_received   || 0),
    balance:  acc.balance  + (inv.balance           || 0),
  }), { total: 0, received: 0, balance: 0 });

  const suggestions = useMemo(() => {
    const clients = [...new Set(invoices.map(i => i.client_name).filter(Boolean))].sort();
    const billers = [...new Set(invoices.map(i => i.biller_name).filter(Boolean))].sort();
    const emails  = [...new Set(invoices.map(i => i.email).filter(Boolean))].sort();
    const byClient = {};
    [...invoices]
      .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
      .forEach(inv => {
        if (inv.client_name && !byClient[inv.client_name]) {
          byClient[inv.client_name] = { email: inv.email || '', biller_name: inv.biller_name || '' };
        }
      });
    return { clients, billers, emails, byClient };
  }, [invoices]);

  const hasFilters = Object.values(filters).some(Boolean);

  return (
    <>
      {addModal && <InvoiceModal onClose={() => setAddModal(false)} onSave={handleAdd} suggestions={suggestions} />}

      <InvoicePanel
        invoice={selected}
        open={panelOpen}
        onClose={closePanel}
        onSave={handleUpdate}
        onDelete={handleDelete}
        suggestions={suggestions}
      />

      {/* Sticky header */}
      <div className="sticky top-0 z-20 flex items-center gap-3 px-6 border-b"
        style={{ height: 'var(--header-h)', background: 'var(--bg)', borderColor: 'var(--border)' }}>
        <h1 className="text-[15px] font-semibold flex-1" style={{ color: 'var(--text)' }}>
          AR Monitoring Sheet
        </h1>
        <button className="btn-ghost" onClick={exportCSV}><IconDownload size={14} /> Export CSV</button>
        <button className="btn-primary" onClick={() => setAddModal(true)}><IconPlus size={14} /> Add Invoice</button>
      </div>

      <div className="p-6 space-y-4">
        {/* Filter bar */}
        <div className="card p-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <IconSearch size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--text-muted)' }} />
              <input
                className="input-base"
                style={{ paddingLeft: 32, width: 220 }}
                placeholder="Search client, ref, biller…"
                value={filters.search}
                onChange={e => setFilters(p => ({ ...p, search: e.target.value }))}
              />
            </div>
            <select className="input-base" value={filters.status}
              onChange={e => setFilters(p => ({ ...p, status: e.target.value }))}>
              <option value="">All Statuses</option>
              {STATUSES.filter(Boolean).map(s => <option key={s}>{s}</option>)}
            </select>
            <select className="input-base" value={filters.payment_method}
              onChange={e => setFilters(p => ({ ...p, payment_method: e.target.value }))}>
              <option value="">All Methods</option>
              {METHODS.filter(Boolean).map(m => <option key={m}>{m}</option>)}
            </select>
            <input type="date" className="input-base" title="Due from"
              value={filters.date_from}
              onChange={e => setFilters(p => ({ ...p, date_from: e.target.value }))} />
            <input type="date" className="input-base" title="Due to"
              value={filters.date_to}
              onChange={e => setFilters(p => ({ ...p, date_to: e.target.value }))} />
            {hasFilters && (
              <button className="btn-ghost text-xs"
                onClick={() => setFilters({ search: '', status: '', payment_method: '', date_from: '', date_to: '' })}>
                Clear
              </button>
            )}
            <span className="ml-auto text-xs mono" style={{ color: 'var(--text-muted)' }}>
              {sorted.length} row{sorted.length !== 1 ? 's' : ''}
            </span>
          </div>
        </div>

        {/* Table */}
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="data-table" style={{ minWidth: 1280 }}>
              <thead>
                <tr>
                  {COLS.map(col => {
                    const sortable = SORTABLE.includes(col.key);
                    return (
                      <th key={col.key}
                        className={sortable ? 'sortable' : ''}
                        onClick={sortable ? () => toggleSort(col.key) : undefined}>
                        <span className="flex items-center gap-1">
                          {col.label}
                          {sortable && <SortArrow col={col.key} sort={sort} />}
                        </span>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={COLS.length} className="text-center py-16"
                      style={{ color: 'var(--text-muted)' }}>Loading…</td>
                  </tr>
                ) : paged.length === 0 ? (
                  <tr>
                    <td colSpan={COLS.length}>
                      <div className="flex flex-col items-center justify-center py-16 gap-3">
                        <IconFileInvoice size={36} strokeWidth={1.25} style={{ color: 'var(--text-muted)' }} />
                        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                          {hasFilters ? 'No invoices match your filters.' : 'No invoices yet. Click + Add Invoice to get started.'}
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : paged.map(inv => {
                  const effStatus = getEffectiveStatus(inv);
                  const isOverdue = effStatus === 'Overdue';
                  const isSelected = selected?.id === inv.id && panelOpen;
                  return (
                    <tr key={inv.id}
                      onClick={() => openPanel(inv)}
                      style={isSelected ? { background: 'var(--bg-active)' } : {}}
                    >
                      <td>
                        <span className="mono text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                          {inv.invoice_ref || '—'}
                        </span>
                      </td>
                      <td className="font-[500]" style={{ color: 'var(--green)' }}>{inv.client_name}</td>
                      <td style={{ color: 'var(--text-secondary)' }}>{inv.biller_name}</td>
                      <td style={{ color: 'var(--text-secondary)' }}>{inv.package_type || '—'}</td>
                      <td className="mono text-xs" style={{ color: 'var(--text-secondary)' }}>
                        {formatDate(inv.invoice_date) || '—'}
                      </td>
                      <td className={`mono text-xs${isOverdue ? ' font-bold' : ''}`}
                        style={{ color: isOverdue ? 'var(--red)' : 'var(--text-secondary)' }}>
                        {formatDate(inv.due_date) || '—'}
                      </td>
                      <td>
                        {inv.payment_method
                          ? <span className="badge badge-gray">{inv.payment_method}</span>
                          : <span style={{ color: 'var(--text-muted)' }}>—</span>}
                      </td>
                      <td><StatusPill status={effStatus} /></td>
                      <td className="mono text-right">{formatUSD(inv.invoice_amount)}</td>
                      <td className="mono text-right" style={{ color: 'var(--text-secondary)' }}>
                        {formatUSD(inv.additional_fees)}
                      </td>
                      <td className="mono text-right font-semibold">{formatUSD(inv.total_for_invoice)}</td>
                      <td className="mono text-right" style={{ color: 'var(--green)' }}>
                        {formatUSD(inv.amount_received)}
                      </td>
                      <td className="mono text-right font-semibold"
                        style={{ color: inv.balance > 0 ? 'var(--red)' : 'var(--text-muted)' }}>
                        {formatUSD(inv.balance)}
                      </td>
                      <td onClick={e => e.stopPropagation()}>
                        {inv.payment_link ? (
                          <a
                            href={inv.payment_link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-medium"
                            style={{ color: 'var(--blue)' }}
                            title={inv.payment_link}
                          >
                            Pay →
                          </a>
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Summary + pagination */}
          {invoices.length > 0 && (
            <div className="flex items-center justify-between px-4 py-2.5 border-t text-xs"
              style={{ background: 'var(--bg-secondary)', borderColor: 'var(--border)' }}>
              <div className="flex items-center gap-5" style={{ color: 'var(--text-secondary)' }}>
                <span>
                  Total Invoiced{' '}
                  <span className="mono font-semibold" style={{ color: 'var(--text)' }}>
                    {formatUSD(totals.total)}
                  </span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full" style={{ background: 'var(--green)' }} />
                  Collected{' '}
                  <span className="mono font-semibold" style={{ color: 'var(--green)' }}>
                    {formatUSD(totals.received)}
                  </span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full" style={{ background: 'var(--red)' }} />
                  Outstanding{' '}
                  <span className="mono font-semibold" style={{ color: 'var(--red)' }}>
                    {formatUSD(totals.balance)}
                  </span>
                </span>
              </div>
              <div className="flex items-center gap-2.5" style={{ color: 'var(--text-muted)' }}>
                {totalPages > 1 && (
                  <>
                    <button
                      onClick={() => setPage(p => Math.max(1, p - 1))}
                      disabled={page === 1}
                      className="w-6 h-6 flex items-center justify-center rounded border disabled:opacity-30"
                      style={{ borderColor: 'var(--border)' }}
                    >‹</button>
                    <span>Page {page} of {totalPages}</span>
                    <button
                      onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                      disabled={page === totalPages}
                      className="w-6 h-6 flex items-center justify-center rounded border disabled:opacity-30"
                      style={{ borderColor: 'var(--border)' }}
                    >›</button>
                  </>
                )}
                <span>{startRow}–{endRow} of {sorted.length} rows</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
