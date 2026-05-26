const { WebClient } = require('@slack/web-api');
const { getAllInvoices } = require('./googleSheets');
require('dotenv').config();

const slack = new WebClient(process.env.SLACK_BOT_TOKEN);
const CHANNEL = process.env.SLACK_CHANNEL_ID;

function formatUSD(n) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n || 0);
}

function formatDate(d) {
  if (!d) return 'N/A';
  const date = new Date(d);
  return `${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getDate()).padStart(2, '0')}/${date.getFullYear()}`;
}

async function postReplyNotification(invoice, replyData) {
  if (!CHANNEL || !process.env.SLACK_BOT_TOKEN) return;

  const total   = (invoice.invoice_amount || 0) + (invoice.additional_fees || 0);
  const balance = total - (invoice.amount_received || 0);
  const appUrl  = process.env.APP_URL || 'http://localhost:5173';

  try {
    await slack.chat.postMessage({
      channel: CHANNEL,
      text: `📩 Reply received from *${invoice.client_name}* re Invoice ${invoice.invoice_ref}`,
      blocks: [
        { type: 'header', text: { type: 'plain_text', text: '📩 Invoice Reply Received' } },
        {
          type: 'section',
          fields: [
            { type: 'mrkdwn', text: `*Client:*\n${invoice.client_name}` },
            { type: 'mrkdwn', text: `*Biller:*\n${invoice.biller_name || 'N/A'}` },
            { type: 'mrkdwn', text: `*Invoice Ref:*\n${invoice.invoice_ref}` },
            { type: 'mrkdwn', text: `*Total Amount:*\n${formatUSD(total)}` },
            { type: 'mrkdwn', text: `*Balance:*\n${formatUSD(balance)}` },
            { type: 'mrkdwn', text: `*Status:*\n${invoice.status}` },
          ],
        },
        { type: 'section', text: { type: 'mrkdwn', text: `*Reply Preview:*\n> ${replyData.snippet || '(no preview)'}` } },
        {
          type: 'actions',
          elements: [{
            type: 'button',
            text: { type: 'plain_text', text: 'View Invoice →' },
            url: `${appUrl}/invoices/${invoice.id}`,
            action_id: 'view_invoice',
          }],
        },
      ],
    });
  } catch (err) {
    console.error('[Slack] Failed to post reply notification:', err.message);
  }
}

async function postWeeklySummary() {
  if (!CHANNEL || !process.env.SLACK_BOT_TOKEN) return;

  const invoices = await getAllInvoices();
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const sevenDaysAgo = new Date(today); sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

  let totalOutstanding = 0, countUnpaid = 0, countOverdue = 0, collectedLastWeek = 0;
  const unpaidList = [];

  invoices.forEach(inv => {
    if (inv.status !== 'Paid') {
      totalOutstanding += inv.balance;
      countUnpaid++;
      const dueDate  = inv.due_date ? new Date(inv.due_date) : null;
      const isOverdue = dueDate && dueDate < today;
      if (isOverdue) countOverdue++;
      unpaidList.push({ ...inv, isOverdue, daysOverdue: isOverdue ? Math.floor((today - dueDate) / 86400000) : 0 });
    }
    if (inv.payment_date && new Date(inv.payment_date) >= sevenDaysAgo) {
      collectedLastWeek += inv.amount_received || 0;
    }
  });

  unpaidList.sort((a, b) => new Date(a.due_date || 0) - new Date(b.due_date || 0));

  const invoiceLines = unpaidList.map(inv =>
    `• *${inv.client_name}* | ${inv.invoice_ref} | Total: ${formatUSD(inv.total_for_invoice)} | Balance: ${formatUSD(inv.balance)} | Due: ${formatDate(inv.due_date)}${inv.isOverdue ? ` ⚠️ _${inv.daysOverdue}d overdue_` : ''}`
  ).join('\n') || '_No unpaid invoices_';

  try {
    await slack.chat.postMessage({
      channel: CHANNEL,
      text: `📊 Weekly AR Summary – ${formatDate(today.toISOString())}`,
      blocks: [
        { type: 'header', text: { type: 'plain_text', text: `📊 Weekly AR Summary – ${formatDate(today.toISOString())}` } },
        {
          type: 'section',
          fields: [
            { type: 'mrkdwn', text: `*Total Outstanding AR:*\n${formatUSD(totalOutstanding)}` },
            { type: 'mrkdwn', text: `*Collected Last 7 Days:*\n${formatUSD(collectedLastWeek)}` },
            { type: 'mrkdwn', text: `*Unpaid Invoices:*\n${countUnpaid}` },
            { type: 'mrkdwn', text: `*Overdue Invoices:*\n${countOverdue}` },
          ],
        },
        { type: 'divider' },
        { type: 'section', text: { type: 'mrkdwn', text: `*All Unpaid Invoices:*\n${invoiceLines}` } },
      ],
    });
    console.log('[Slack] Weekly summary posted.');
  } catch (err) {
    console.error('[Slack] Failed to post weekly summary:', err.message);
  }
}

module.exports = { postReplyNotification, postWeeklySummary };
