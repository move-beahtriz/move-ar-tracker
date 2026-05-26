const nodemailer = require('nodemailer');
const fs = require('fs');
const path = require('path');
const { appendRow, TABS, newId } = require('./googleSheets');
require('dotenv').config();

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: parseInt(process.env.SMTP_PORT || '587'),
  secure: process.env.SMTP_SECURE === 'true',
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
});

function loadTemplate(name, vars) {
  const tplPath = path.join(__dirname, '../templates', `${name}.html`);
  let html = fs.readFileSync(tplPath, 'utf8');
  Object.entries(vars).forEach(([k, v]) => { html = html.replaceAll(`{{${k}}}`, v ?? ''); });
  return html;
}

function formatDate(d) {
  if (!d) return '';
  const date = new Date(d);
  return `${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getDate()).padStart(2, '0')}/${date.getFullYear()}`;
}

function formatUSD(n) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n || 0);
}

async function sendReminder(invoice, emailType) {
  if (!invoice.email) return;

  const total   = (invoice.invoice_amount || 0) + (invoice.additional_fees || 0);
  const balance = total - (invoice.amount_received || 0);

  const vars = {
    client_name:      invoice.client_name || '',
    invoice_ref:      invoice.invoice_ref || '',
    period_coverage:  invoice.period_coverage || invoice.package_type || '',
    total_for_invoice: formatUSD(total),
    due_date:         formatDate(invoice.due_date),
    balance:          formatUSD(balance),
    biller_name:      invoice.biller_name || '',
    app_url:          process.env.APP_URL || 'http://localhost:5173',
  };

  const subjectMap = {
    first_sendout:   `Invoice ${invoice.invoice_ref} – ${formatUSD(total)}`,
    gentle_reminder: `Gentle Reminder: Invoice ${invoice.invoice_ref} Due ${formatDate(invoice.due_date)}`,
    reminder:        `Reminder: Invoice ${invoice.invoice_ref} Due Soon`,
    due_today:       `Due Today: Invoice ${invoice.invoice_ref} – ${formatUSD(balance)} Balance`,
    overdue_followup:`Overdue: Invoice ${invoice.invoice_ref} – Action Required`,
  };

  const html = loadTemplate(emailType, vars);

  let status = 'sent';
  let errorMsg = '';

  try {
    await transporter.sendMail({
      from: process.env.EMAIL_FROM,
      to: invoice.email,
      subject: subjectMap[emailType] || `Invoice ${invoice.invoice_ref}`,
      html,
      headers: {
        'X-Invoice-Ref': invoice.invoice_ref,
        'X-Invoice-Id':  String(invoice.id),
      },
    });
  } catch (err) {
    status = 'failed';
    errorMsg = err.message;
    console.error(`[Email] Failed to send ${emailType} to ${invoice.email}:`, err.message);
  }

  // Log to EmailLogs sheet: ID | InvoiceID | Recipient | EmailType | Status | ErrorMsg | SentAt
  try {
    await appendRow(TABS.EMAIL_LOGS, [
      newId(), invoice.id, invoice.email,
      emailType, status, errorMsg, new Date().toISOString(),
    ]);
  } catch (logErr) {
    console.error('[Email] Failed to log to Sheets:', logErr.message);
  }

  return status === 'sent';
}

module.exports = { sendReminder };
