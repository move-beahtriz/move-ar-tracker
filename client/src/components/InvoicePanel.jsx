import React, { useState, useEffect } from 'react';
import {
  IconX, IconTrash,
  IconCircleCheck, IconHourglass, IconAlertCircle, IconClock,
} from '@tabler/icons-react';
import { toInputDate, formatUSD } from '../utils/helpers';
import Combobox from './Combobox';

const STATUSES = ['Unpaid', 'Sent', 'Paid', 'Overdue', 'Disputed'];
const METHODS  = ['ACH', 'Wise', 'Stripe', 'Wire', 'Check', 'PayPal', 'Other'];

const BADGE_MAP = {
  Paid:     { cls: 'badge-green',  Icon: IconCircleCheck },
  Unpaid:   { cls: 'badge-amber',  Icon: IconHourglass   },
  Overdue:  { cls: 'badge-red',    Icon: IconAlertCircle },
  Disputed: { cls: 'badge-amber',  Icon: IconAlertCircle },
  Sent:     { cls: 'badge-blue',   Icon: IconClock       },
};

function StatusBadge({ status }) {
  // Split comma-separated statuses and render each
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

function MiniStat({ label, value, color }) {
  return (
    <div className="rounded-lg p-3.5"
      style={{ background: 'var(--bg-secondary)', border: '0.5px solid var(--border)' }}>
      <p className="text-[10px] font-semibold uppercase tracking-[0.06em] mb-1"
        style={{ color: 'var(--text-muted)' }}>{label}</p>
      <p className="text-[15px] font-bold mono" style={{ color: color || 'var(--text)' }}>{value}</p>
    </div>
  );
}

function PF({ label, children }) {
  return (
    <div className="space-y-1">
      <label className="block text-[10px] font-semibold uppercase tracking-[0.06em]"
        style={{ color: 'var(--text-muted)' }}>{label}</label>
      {children}
    </div>
  );
}

export default function InvoicePanel({ invoice, open, onClose, onSave, onDelete, suggestions = {} }) {
  const [form, setForm] = useState({});
  const [dirty, setDirty] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!invoice) return;
    setForm({
      ...invoice,
      target_send_date: toInputDate(invoice.target_send_date),
      invoice_date:     toInputDate(invoice.invoice_date),
      due_date:         toInputDate(invoice.due_date),
      payment_date:     toInputDate(invoice.payment_date),
      notes:            invoice.notes || '',
      email_reminders_enabled: invoice.email_reminders_enabled !== 0,
    });
    setDirty(false);
    setConfirmDelete(false);
  }, [invoice?.id]);

  useEffect(() => {
    function handler(e) { if (e.key === 'Escape' && open) onClose(); }
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open, onClose]);

  function set(field, value) {
    setForm(prev => ({ ...prev, [field]: value }));
    setDirty(true);
  }

  const total   = (parseFloat(form.invoice_amount) || 0) + (parseFloat(form.additional_fees) || 0);
  const balance = total - (parseFloat(form.amount_received) || 0);

  function handleSave() {
    onSave({
      ...form,
      invoice_amount:          parseFloat(form.invoice_amount)  || 0,
      additional_fees:         parseFloat(form.additional_fees) || 0,
      amount_received:         parseFloat(form.amount_received) || 0,
      email_reminders_enabled: form.email_reminders_enabled ? 1 : 0,
    });
    setDirty(false);
  }

  if (!invoice) return null;

  const panelCls = `side-panel${open ? ' panel-open' : ''}`;
  const backdropCls = `panel-backdrop${open ? ' panel-open' : ''}`;

  const inp = 'panel-input';
  const sel = 'panel-input';

  return (
    <>
      <div className={backdropCls} onClick={onClose} />

      <div className={panelCls}>
        {/* Header */}
        <div className="flex items-start gap-3 px-5 py-4 shrink-0 border-b"
          style={{ borderColor: 'var(--border)' }}>
          <div className="flex-1 min-w-0">
            <input
              className="mono text-xs font-semibold w-full bg-transparent outline-none border-0 border-b border-transparent
                hover:border-[var(--border-input)] focus:border-[var(--green)] transition-colors mb-1 pb-0.5"
              style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}
              value={form.invoice_ref || ''}
              onChange={e => set('invoice_ref', e.target.value)}
              placeholder="Invoice Ref"
            />
            <p className="text-[15px] font-semibold truncate" style={{ color: 'var(--text)' }}>
              {form.client_name}
            </p>
            <div className="mt-1.5"><StatusBadge status={form.status || 'Unpaid'} /></div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg shrink-0 transition-colors"
            style={{ color: 'var(--text-secondary)' }}
            onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-hover)'}
            onMouseLeave={e => e.currentTarget.style.background = ''}
          >
            <IconX size={17} />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto" style={{ minHeight: 0 }}>
          {/* Summary mini-cards */}
          <div className="grid grid-cols-2 gap-2.5 p-5 pb-4">
            <MiniStat label="Invoice Amount" value={formatUSD(invoice.invoice_amount)} />
            <MiniStat label="Additional Fees" value={formatUSD(invoice.additional_fees)} />
            <MiniStat label="Total" value={formatUSD(total)} />
            <MiniStat
              label="Balance Remaining"
              value={formatUSD(balance)}
              color={balance > 0 ? 'var(--red)' : 'var(--green)'}
            />
          </div>

          {/* Editable fields */}
          <div className="px-5 pb-5 space-y-3.5">
            <p className="text-[10px] font-bold uppercase tracking-[0.08em]"
              style={{ color: 'var(--text-muted)' }}>Invoice Details</p>

            <PF label="Client Name">
              <Combobox
                className={inp}
                value={form.client_name || ''}
                onChange={v => set('client_name', v)}
                options={suggestions.clients || []}
                placeholder="Type or select…"
              />
            </PF>
            <PF label="Biller Name">
              <Combobox
                className={inp}
                value={form.biller_name || ''}
                onChange={v => set('biller_name', v)}
                options={suggestions.billers || []}
                placeholder="Type or select…"
              />
            </PF>
            <PF label="Email">
              <Combobox
                className={inp}
                type="email"
                value={form.email || ''}
                onChange={v => set('email', v)}
                options={suggestions.emails || []}
                placeholder="client@example.com"
              />
            </PF>
            <div className="grid grid-cols-2 gap-3">
              <PF label="Package Type">
                <input className={inp} value={form.package_type || ''} onChange={e => set('package_type', e.target.value)} />
              </PF>
              <PF label="Payment Method">
                <select className={sel} value={form.payment_method || ''} onChange={e => set('payment_method', e.target.value)}>
                  <option value="">—</option>
                  {METHODS.map(m => <option key={m}>{m}</option>)}
                </select>
              </PF>
            </div>
            <PF label="Payment Link">
              <input
                className={inp}
                type="url"
                value={form.payment_link || ''}
                onChange={e => set('payment_link', e.target.value)}
                placeholder="https://…"
              />
            </PF>

            <p className="text-[10px] font-bold uppercase tracking-[0.08em] pt-1"
              style={{ color: 'var(--text-muted)' }}>Dates</p>
            <div className="grid grid-cols-2 gap-3">
              <PF label="Invoice Date">
                <input type="date" className={inp} value={form.invoice_date || ''} onChange={e => set('invoice_date', e.target.value)} />
              </PF>
              <PF label="Due Date">
                <input type="date" className={inp} value={form.due_date || ''} onChange={e => set('due_date', e.target.value)} />
              </PF>
              <PF label="Target Send">
                <input type="date" className={inp} value={form.target_send_date || ''} onChange={e => set('target_send_date', e.target.value)} />
              </PF>
              <PF label="Payment Date">
                <input type="date" className={inp} value={form.payment_date || ''} onChange={e => set('payment_date', e.target.value)} />
              </PF>
            </div>

            <p className="text-[10px] font-bold uppercase tracking-[0.08em] pt-1"
              style={{ color: 'var(--text-muted)' }}>Financials</p>
            <div className="grid grid-cols-2 gap-3">
              <PF label="Invoice Amount ($)">
                <input type="number" min="0" step="0.01" className={inp}
                  value={form.invoice_amount || ''} onChange={e => set('invoice_amount', e.target.value)} />
              </PF>
              <PF label="Additional Fees ($)">
                <input type="number" min="0" step="0.01" className={inp}
                  value={form.additional_fees || ''} onChange={e => set('additional_fees', e.target.value)} />
              </PF>
              <PF label="Amount Received ($)">
                <input type="number" min="0" step="0.01" className={inp}
                  value={form.amount_received || ''} onChange={e => set('amount_received', e.target.value)} />
              </PF>
              <PF label="Status">
                <select className={sel} value={form.status || ''} onChange={e => set('status', e.target.value)}>
                  {/* Allow selecting multiple statuses by holding Ctrl/Cmd */}
                  <option value="">— Select Statuses —</option>
                  {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
                <p className="text-[9px] text-center" style={{ color: 'var(--text-muted)' }}>
                  Hold Ctrl/Cmd to select multiple
                </p>
              </PF>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <PF label="Bank Account">
                <input className={inp} value={form.bank_account || ''} onChange={e => set('bank_account', e.target.value)} />
              </PF>
            </div>

            <PF label="Notes">
              <textarea className={`${inp} panel-input`} rows={3}
                value={form.notes || ''} onChange={e => set('notes', e.target.value)}
                placeholder="Add notes…"
                style={{ height: 'auto', resize: 'vertical', padding: '8px 10px' }}
              />
            </PF>

            <label className="flex items-center gap-2.5 cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={form.email_reminders_enabled || false}
                onChange={e => set('email_reminders_enabled', e.target.checked)}
                className="w-4 h-4 rounded"
                style={{ accentColor: 'var(--green)' }}
              />
              <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>Email reminders enabled</span>
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="shrink-0 px-5 py-4 border-t flex items-center gap-2.5"
          style={{ borderColor: 'var(--border)' }}>
          <button onClick={handleSave} className="btn-primary flex-1 justify-center" style={{ height: 38 }}>
            Save Changes
          </button>
          {dirty && (
            <span className="flex items-center gap-1 text-xs whitespace-nowrap" style={{ color: 'var(--amber)' }}>
              <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: 'var(--amber)' }} />
              Unsaved
            </span>
          )}
          {!confirmDelete ? (
            <button
              onClick={() => setConfirmDelete(true)}
              className="btn-ghost w-9 justify-center"
              style={{ color: 'var(--red)', borderColor: 'var(--red-border)', padding: 0 }}
              title="Delete invoice"
            >
              <IconTrash size={14} />
            </button>
          ) : (
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-xs font-medium" style={{ color: 'var(--red)' }}>Delete?</span>
              <button onClick={onDelete}
                className="btn-ghost"
                style={{ color: 'var(--red)', padding: '0 8px', height: 30, fontSize: 12 }}>Yes</button>
              <button onClick={() => setConfirmDelete(false)}
                className="btn-ghost"
                style={{ padding: '0 8px', height: 30, fontSize: 12 }}>No</button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
