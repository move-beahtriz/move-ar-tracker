const { ImapFlow } = require('imapflow');
const { getRows, appendRow, updateRow, TABS, INV, newId } = require('./googleSheets');
const { postReplyNotification } = require('./slackService');
require('dotenv').config();

let imapClient = null;
let running = false;

function extractInvoiceRef(text) {
  const match = text.match(/\b(INV[-#]?\d{3,}|[A-Z]{2,}-\d{3,})\b/i);
  return match ? match[1].toUpperCase() : null;
}

function extractSnippet(text, maxLen = 200) {
  return (text || '').replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

async function startImap() {
  if (!process.env.IMAP_HOST || !process.env.IMAP_USER || !process.env.IMAP_PASS) {
    console.log('[IMAP] Credentials not configured — inbox watcher disabled.');
    return;
  }
  running = true;
  while (running) {
    try {
      imapClient = new ImapFlow({
        host: process.env.IMAP_HOST,
        port: parseInt(process.env.IMAP_PORT || '993'),
        secure: true,
        auth: { user: process.env.IMAP_USER, pass: process.env.IMAP_PASS },
        logger: false,
      });
      await imapClient.connect();
      console.log('[IMAP] Connected.');

      const lock = await imapClient.getMailboxLock('INBOX');
      try {
        for await (const msg of imapClient.fetch({ seen: false }, { envelope: true, bodyStructure: true, source: true })) {
          await processMessage(msg);
          await imapClient.messageFlagsAdd(msg.seq, ['\\Seen']);
        }
      } finally {
        lock.release();
      }

      imapClient.on('exists', async () => {
        const lock2 = await imapClient.getMailboxLock('INBOX');
        try {
          for await (const msg of imapClient.fetch({ seen: false }, { envelope: true, bodyStructure: true, source: true })) {
            await processMessage(msg);
            await imapClient.messageFlagsAdd(msg.seq, ['\\Seen']);
          }
        } finally {
          lock2.release();
        }
      });

      await imapClient.idle();
    } catch (err) {
      console.error('[IMAP] Error:', err.message);
      if (imapClient) { try { await imapClient.logout(); } catch {} imapClient = null; }
      await new Promise(r => setTimeout(r, 60000));
    }
  }
}

async function processMessage(msg) {
  try {
    const subject  = msg.envelope?.subject || '';
    const fromAddr = msg.envelope?.from?.[0]?.address || '';
    const bodyText = msg.source ? msg.source.toString() : '';

    const invoiceRef = extractInvoiceRef(subject) || extractInvoiceRef(bodyText);

    // Find matching invoice in Sheets
    const invoiceRows = await getRows(TABS.INVOICES);
    let matchRow = null;

    if (invoiceRef) {
      matchRow = invoiceRows.find(({ row }) => (row[INV.INVOICE_REF] || '').toUpperCase() === invoiceRef);
    }
    if (!matchRow && fromAddr) {
      matchRow = invoiceRows.find(({ row }) => row[INV.EMAIL] === fromAddr && row[INV.STATUS] !== 'Paid');
    }
    if (!matchRow) return;

    const invoiceId = matchRow.row[INV.ID];
    const snippet   = extractSnippet(bodyText);
    const logId     = newId();
    const now       = new Date().toISOString();

    // ResponseLogs: ID | InvoiceID | FromEmail | Subject | Snippet | SlackPosted | ReceivedAt
    await appendRow(TABS.RESPONSE_LOGS, [logId, invoiceId, fromAddr, subject, snippet, '0', now]);

    // Build a minimal invoice object for the Slack notification
    const inv = {
      id:             invoiceId,
      invoice_ref:    matchRow.row[INV.INVOICE_REF],
      client_name:    matchRow.row[INV.CLIENT_NAME],
      biller_name:    matchRow.row[INV.BILLER_NAME],
      invoice_amount: parseFloat(matchRow.row[INV.INVOICE_AMOUNT]) || 0,
      additional_fees:parseFloat(matchRow.row[INV.ADDITIONAL_FEES]) || 0,
      amount_received:parseFloat(matchRow.row[INV.AMOUNT_RECEIVED]) || 0,
      status:         matchRow.row[INV.STATUS],
    };

    await postReplyNotification(inv, { snippet });

    // Mark slack_posted = 1 on the log row we just appended
    // (Re-fetch to find its rowIndex since append doesn't return it)
    const logRows = await getRows(TABS.RESPONSE_LOGS);
    const logRow  = logRows.find(({ row }) => row[0] === logId);
    if (logRow) {
      const updated = [...logRow.row];
      updated[5] = '1';
      await updateRow(TABS.RESPONSE_LOGS, logRow.rowIndex, updated);
    }

    console.log(`[IMAP] Reply from ${fromAddr} matched to invoice ${inv.invoice_ref}`);
  } catch (err) {
    console.error('[IMAP] processMessage error:', err.message);
  }
}

function stopImap() {
  running = false;
  if (imapClient) { imapClient.logout().catch(() => {}); imapClient = null; }
}

module.exports = { startImap, stopImap };
