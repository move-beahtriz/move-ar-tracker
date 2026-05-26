const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const { getRows, TABS, getAllInvoices } = require('../services/googleSheets');

router.use(authenticate);

// EmailLogs tab: ID(0) | InvoiceID(1) | Recipient(2) | EmailType(3) | Status(4) | ErrorMsg(5) | SentAt(6)
// ResponseLogs tab: ID(0) | InvoiceID(1) | FromEmail(2) | Subject(3) | Snippet(4) | SlackPosted(5) | ReceivedAt(6)

async function buildInvMap() {
  const invoices = await getAllInvoices();
  const map = {};
  invoices.forEach(i => { map[i.id] = i; });
  return map;
}

router.get('/', async (req, res) => {
  try {
    const { invoice_id } = req.query;
    const [rows, invMap] = await Promise.all([getRows(TABS.EMAIL_LOGS), buildInvMap()]);

    let logs = rows.map(({ row }) => {
      const inv = invMap[row[1]] || {};
      return {
        id: row[0], invoice_id: row[1],
        recipient: row[2], email_type: row[3], status: row[4],
        error_message: row[5], sent_at: row[6],
        invoice_ref: inv.invoice_ref || '', client_name: inv.client_name || '',
      };
    });

    if (invoice_id) logs = logs.filter(l => l.invoice_id === invoice_id);
    res.json(logs.reverse().slice(0, 100));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/responses', async (req, res) => {
  try {
    const { invoice_id } = req.query;
    const [rows, invMap] = await Promise.all([getRows(TABS.RESPONSE_LOGS), buildInvMap()]);

    let logs = rows.map(({ row }) => {
      const inv = invMap[row[1]] || {};
      return {
        id: row[0], invoice_id: row[1],
        from_email: row[2], subject: row[3], snippet: row[4],
        slack_posted: row[5] === '1', received_at: row[6],
        invoice_ref: inv.invoice_ref || '', client_name: inv.client_name || '',
      };
    });

    if (invoice_id) logs = logs.filter(l => l.invoice_id === invoice_id);
    res.json(logs.reverse().slice(0, 100));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
