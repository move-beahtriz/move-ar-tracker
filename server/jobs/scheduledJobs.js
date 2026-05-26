const cron = require('node-cron');
const { getAllInvoices } = require('../services/googleSheets');
const { sendReminder } = require('../services/emailService');
const { postWeeklySummary } = require('../services/slackService');
require('dotenv').config();

function getTodayParts() {
  const now = new Date();
  return {
    day:   now.getDate(),
    month: now.getMonth() + 1,
    year:  now.getFullYear(),
    today: new Date(now.getFullYear(), now.getMonth(), now.getDate()),
  };
}

async function runDailyEmailJobs() {
  const { day, month, year, today } = getTodayParts();

  let invoices;
  try {
    invoices = await getAllInvoices();
  } catch (err) {
    console.error('[Jobs] Failed to fetch invoices from Sheets:', err.message);
    return;
  }

  const eligible = invoices.filter(i => i.status !== 'Paid' && i.email_reminders_enabled);

  for (const inv of eligible) {
    if (!inv.invoice_date && !inv.due_date) continue;

    const invoiceDate = inv.invoice_date ? new Date(inv.invoice_date) : null;
    const dueDate     = inv.due_date     ? new Date(inv.due_date)     : null;

    if (invoiceDate) {
      const invMonth = invoiceDate.getMonth() + 1;
      const invYear  = invoiceDate.getFullYear();

      if (invYear === year && invMonth === month) {
        if (day === 15) await sendReminder(inv, 'first_sendout');
        if (day === 25) await sendReminder(inv, 'gentle_reminder');
        if (day === 29) await sendReminder(inv, 'reminder');
      }

      const nextMonth = invMonth === 12 ? 1 : invMonth + 1;
      const nextYear  = invMonth === 12 ? invYear + 1 : invYear;
      if (day === 1 && month === nextMonth && year === nextYear) {
        await sendReminder(inv, 'due_today');
      }
    }

    if (dueDate && today > dueDate) {
      const daysOverdue = Math.floor((today - dueDate) / 86400000);
      if (daysOverdue > 0 && daysOverdue % 3 === 0) {
        await sendReminder(inv, 'overdue_followup');
      }
    }
  }

  console.log(`[Jobs] Daily email job ran at ${new Date().toISOString()}`);
}

function initJobs() {
  cron.schedule('0 8 * * *', runDailyEmailJobs, { timezone: 'America/New_York' });

  const weeklyCron = process.env.WEEKLY_SUMMARY_CRON || '0 8 * * 1';
  cron.schedule(weeklyCron, postWeeklySummary, { timezone: 'America/New_York' });

  console.log('[Jobs] Scheduled jobs initialized.');
}

module.exports = { initJobs, runDailyEmailJobs };
