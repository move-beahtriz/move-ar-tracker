const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const {
  TABS, getAllInvoices, findInvoiceById,
  appendRow, updateRow, deleteRow,
  rowToInvoice, invoiceToRow, getRows, INV, newId,
} = require('../services/googleSheets');
const { createObjectCsvWriter } = require('csv-writer');
const path = require('path');
const fs = require('fs');
const os = require('os');

router.use(authenticate);

// ─── List / filter ────────────────────────────────────────────────────────────

router.get('/', async (req, res) => {
  try {
    const { status, client_name, payment_method, date_from, date_to, search } = req.query;
    let invoices = await getAllInvoices();

    if (status) {
      // Filter by checking if the status is in the comma-separated list
      invoices = invoices.filter(i => {
        const statuses = i.status.split(',').map(s => s.trim().toLowerCase());
        return statuses.includes(status.toLowerCase());
      });
    }
    if (payment_method) invoices = invoices.filter(i => i.payment_method === payment_method);
    if (client_name)    invoices = invoices.filter(i => i.client_name.toLowerCase().includes(client_name.toLowerCase()));
    if (date_from)      invoices = invoices.filter(i => i.due_date && i.due_date >= date_from);
    if (date_to)        invoices = invoices.filter(i => i.due_date && i.due_date <= date_to);
    if (search) {
      const s = search.toLowerCase();
      invoices = invoices.filter(i =>
        i.invoice_ref.toLowerCase().includes(s) ||
        i.client_name.toLowerCase().includes(s) ||
        i.biller_name.toLowerCase().includes(s)
      );
    }

    // Newest first (rows are oldest-first in the sheet, so reverse)
    res.json(invoices.reverse());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Get one ──────────────────────────────────────────────────────────────────

router.get('/:id', async (req, res) => {
  try {
    const result = await findInvoiceById(req.params.id);
    if (!result) return res.status(404).json({ error: 'Not found' });
    res.json(result.invoice);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Create ───────────────────────────────────────────────────────────────────

router.post('/', async (req, res) => {
  try {
    let {
      invoice_ref, client_name, biller_name, email, package_type,
      target_send_date, payment_method, invoice_date, due_date,
      invoice_amount, additional_fees, amount_received,
      status, payment_date, bank_account, email_reminders_enabled, notes,
    } = req.body;

    // Auto-generate invoice_ref if blank
    if (!invoice_ref) {
      const existing = await getAllInvoices();
      invoice_ref = `INV-${String(existing.length + 1).padStart(4, '0')}`;
    }

    // Check uniqueness
    const existing = await getAllInvoices();
    if (existing.find(i => i.invoice_ref === invoice_ref)) {
      return res.status(409).json({ error: 'Invoice ref already exists' });
    }

    const id  = newId();
    const now = new Date().toISOString();

    const inv = {
      id, invoice_ref, client_name, biller_name, email, package_type,
      target_send_date, payment_method, invoice_date, due_date,
      invoice_amount: parseFloat(invoice_amount) || 0,
      additional_fees: parseFloat(additional_fees) || 0,
      amount_received: parseFloat(amount_received) || 0,
      status: status || 'Unpaid',
      payment_date, bank_account,
      email_reminders_enabled: email_reminders_enabled === 0 || email_reminders_enabled === '0' ? 0 : 1,
      notes,
      created_at: now,
      updated_at: now,
    };

    await appendRow(TABS.INVOICES, invoiceToRow(inv));

    // Re-fetch to get the actual row (with rowIndex) for the response
    const rows = await getRows(TABS.INVOICES);
    const appended = rows.find(({ row }) => row[INV.ID] === id);
    const created = appended
      ? rowToInvoice(appended.row, appended.rowIndex)
      : rowToInvoice(invoiceToRow(inv), -1);

    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Update ───────────────────────────────────────────────────────────────────

router.put('/:id', async (req, res) => {
  try {
    const result = await findInvoiceById(req.params.id);
    if (!result) return res.status(404).json({ error: 'Not found' });

    const { invoice, rowIndex } = result;

    // Merge — only update fields that were sent
    const merged = { ...invoice };
    const updatable = [
      'invoice_ref', 'client_name', 'biller_name', 'email', 'package_type',
      'target_send_date', 'payment_method', 'invoice_date', 'due_date',
      'invoice_amount', 'additional_fees', 'amount_received',
      'status', 'payment_date', 'bank_account', 'email_reminders_enabled', 'notes', 'payment_link',
    ];
    updatable.forEach(f => {
      if (req.body[f] !== undefined) {
        merged[f] = req.body[f] === '' ? null : req.body[f];
      }
    });

    await updateRow(TABS.INVOICES, rowIndex, invoiceToRow(merged));
    res.json(rowToInvoice(invoiceToRow(merged), rowIndex));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Mark paid ────────────────────────────────────────────────────────────────

router.patch('/:id/mark-paid', async (req, res) => {
  try {
    const result = await findInvoiceById(req.params.id);
    if (!result) return res.status(404).json({ error: 'Not found' });

    const { invoice, rowIndex } = result;
    const total = (invoice.invoice_amount || 0) + (invoice.additional_fees || 0);
    const today = new Date().toISOString().split('T')[0];

    const updated = { ...invoice, status: 'Paid', payment_date: today, amount_received: total };
    await updateRow(TABS.INVOICES, rowIndex, invoiceToRow(updated));
    res.json(rowToInvoice(invoiceToRow(updated), rowIndex));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Toggle reminders ─────────────────────────────────────────────────────────

router.patch('/:id/toggle-reminders', async (req, res) => {
  try {
    const result = await findInvoiceById(req.params.id);
    if (!result) return res.status(404).json({ error: 'Not found' });

    const { invoice, rowIndex } = result;
    const newVal = invoice.email_reminders_enabled ? 0 : 1;
    const updated = { ...invoice, email_reminders_enabled: newVal };
    await updateRow(TABS.INVOICES, rowIndex, invoiceToRow(updated));
    res.json({ email_reminders_enabled: newVal === 1 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Delete ───────────────────────────────────────────────────────────────────

router.delete('/:id', async (req, res) => {
  try {
    const result = await findInvoiceById(req.params.id);
    if (!result) return res.status(404).json({ error: 'Not found' });
    await deleteRow(TABS.INVOICES, result.rowIndex);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── CSV export ───────────────────────────────────────────────────────────────

router.get('/export/csv', async (req, res) => {
  try {
    const invoices = await getAllInvoices();
    const tmpFile = path.join(os.tmpdir(), `ar_export_${Date.now()}.csv`);
    const writer = createObjectCsvWriter({
      path: tmpFile,
      header: [
        { id: 'invoice_ref',       title: 'Invoice Ref' },
        { id: 'client_name',       title: 'Client Name' },
        { id: 'biller_name',       title: 'Biller Name' },
        { id: 'email',             title: 'Email' },
        { id: 'package_type',      title: 'Package Type' },
        { id: 'target_send_date',  title: 'Target Send Date' },
        { id: 'payment_method',    title: 'Payment Method' },
        { id: 'invoice_date',      title: 'Invoice Date' },
        { id: 'due_date',          title: 'Due Date' },
        { id: 'invoice_amount',    title: 'Invoice Amount ($)' },
        { id: 'additional_fees',   title: 'Additional Fees' },
        { id: 'total_for_invoice', title: 'Total for Invoice ($)' },
        { id: 'amount_received',   title: 'Amount Received ($)' },
        { id: 'balance',           title: 'Balance ($)' },
        { id: 'status',            title: 'Status' },
        { id: 'payment_date',      title: 'Payment Date' },
        { id: 'bank_account',      title: 'Bank Account' },
        { id: 'aging',             title: 'Aging (days)' },
        { id: 'notes',             title: 'Notes' },
      ],
    });
    await writer.writeRecords(invoices);
    res.download(tmpFile, 'ar_export.csv', () => {
      try { fs.unlinkSync(tmpFile); } catch {}
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
