import React, { useState } from 'react';
import { IconX } from '@tabler/icons-react';
import { formatUSD } from '../utils/helpers';
import Combobox from './Combobox';

const EMPTY = {
  client_name: '', biller_name: '', email: '', package_type: '',
  target_send_date: '', invoice_date: '', due_date: '',
  payment_method: '', invoice_amount: '', additional_fees: '',
  status: '', notes: '', email_reminders_enabled: true, payment_link: '',
};

const METHODS = ['ACH', 'Wise', 'Stripe', 'Wire', 'Check', 'PayPal', 'Other'];

export default function InvoiceModal({ onClose, onSave, suggestions = {} }) {
  const [form, setForm] = useState(EMPTY);

  function set(field, value) {
    setForm(prev => ({ ...prev, [field]: value }));
  }

  // When a client is picked from the dropdown, auto-fill email + biller if still empty
  function handleClientSelect(name) {
    const meta = suggestions.byClient?.[name];
    if (!meta) return;
    setForm(prev => ({
      ...prev,
      client_name:  name,
      email:        prev.email       || meta.email,
      biller_name:  prev.biller_name || meta.biller_name,
    }));
  }

  const total = (parseFloat(form.invoice_amount) || 0) + (parseFloat(form.additional_fees) || 0);

  function handleSubmit(e) {
    e.preventDefault();
    onSave({
      ...form,
      invoice_amount:          parseFloat(form.invoice_amount)  || 0,
      additional_fees:         parseFloat(form.additional_fees) || 0,
      email_reminders_enabled: form.email_reminders_enabled ? 1 : 0,
    });
  }

  const cb = 'form-input';

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header">
          <h2 className="text-[15px] font-semibold" style={{ color: 'var(--text)' }}>New Invoice</h2>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg transition-colors"
            style={{ color: 'var(--text-secondary)' }}
            onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-hover)'}
            onMouseLeave={e => e.currentTarget.style.background = ''}
          >
            <IconX size={17} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body space-y-4">

            <div className="grid grid-cols-2 gap-4">
              <div className="form-group">
                <label className="form-label">Client Name <span className="required-star">*</span></label>
                <Combobox
                  className={cb}
                  value={form.client_name}
                  onChange={v => set('client_name', v)}
                  onSelect={handleClientSelect}
                  options={suggestions.clients || []}
                  placeholder="Type or select…"
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Biller Name <span className="required-star">*</span></label>
                <Combobox
                  className={cb}
                  value={form.biller_name}
                  onChange={v => set('biller_name', v)}
                  options={suggestions.billers || []}
                  placeholder="Type or select…"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="form-group">
                <label className="form-label">Email <span className="required-star">*</span></label>
                <Combobox
                  className={cb}
                  type="email"
                  value={form.email}
                  onChange={v => set('email', v)}
                  options={suggestions.emails || []}
                  placeholder="client@example.com"
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Package Type</label>
                <input className="form-input" value={form.package_type}
                  placeholder="e.g. Standard"
                  onChange={e => set('package_type', e.target.value)} />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div className="form-group">
                <label className="form-label">Target Send</label>
                <input type="date" className="form-input" value={form.target_send_date}
                  onChange={e => set('target_send_date', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Invoice Date</label>
                <input type="date" className="form-input" value={form.invoice_date}
                  onChange={e => set('invoice_date', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Due Date</label>
                <input type="date" className="form-input" value={form.due_date}
                  onChange={e => set('due_date', e.target.value)} />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Payment Method <span className="required-star">*</span></label>
              <select className="form-input" required value={form.payment_method}
                onChange={e => set('payment_method', e.target.value)}>
                <option value="">Select…</option>
                {METHODS.map(m => <option key={m}>{m}</option>)}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="form-group">
                <label className="form-label">Invoice Amount ($)</label>
                <input type="number" min="0" step="0.01" className="form-input"
                  value={form.invoice_amount} onChange={e => set('invoice_amount', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Additional Fees ($)</label>
                <input type="number" min="0" step="0.01" className="form-input"
                  value={form.additional_fees} onChange={e => set('additional_fees', e.target.value)} />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Total</label>
              <input className="form-input readonly mono" readOnly value={formatUSD(total)} />
            </div>

            <div className="form-group">
              <label className="form-label">Payment Link</label>
              <input type="url" className="form-input" value={form.payment_link}
                placeholder="https://…"
                onChange={e => set('payment_link', e.target.value)} />
            </div>

          </div>

          <div className="modal-footer">
            <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-primary">Save Invoice</button>
          </div>
        </form>
      </div>
    </div>
  );
}
