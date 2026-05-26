const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const { getAllInvoices, getRows, TABS } = require('../services/googleSheets');

router.use(authenticate);

// ─── Summary cards ────────────────────────────────────────────────────────────

router.get('/summary', async (req, res) => {
  try {
    const invoices = await getAllInvoices();
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const sevenDaysAgo = new Date(today); sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    let totalAR = 0, totalPaid = 0, totalUnpaid = 0, totalOverdue = 0;
    let countPaid = 0, countUnpaid = 0, countOverdue = 0;
    let recentPayments = 0;

    invoices.forEach(inv => {
      const total = inv.total_for_invoice || 0;
      if (inv.status === 'Paid') {
        totalPaid += total;
        countPaid++;
      } else {
        totalAR     += total;
        totalUnpaid += total;
        countUnpaid++;
        if (inv.due_date && new Date(inv.due_date) < today) {
          totalOverdue += total;
          countOverdue++;
        }
      }
      if (inv.payment_date && new Date(inv.payment_date) >= sevenDaysAgo) {
        recentPayments += total;
      }
    });

    res.json({
      totalAR, totalPaid, totalUnpaid, totalOverdue,
      countPaid, countUnpaid, countOverdue,
      recentPayments,
      totalInvoices: invoices.length,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Chart data ───────────────────────────────────────────────────────────────

router.get('/charts', async (req, res) => {
  try {
    const invoices = await getAllInvoices();
    const today = new Date(); today.setHours(0, 0, 0, 0);

    const counts = { Paid: 0, Unpaid: 0, Overdue: 0, Disputed: 0, Sent: 0 };
    const values = { Paid: 0, Unpaid: 0, Overdue: 0, Disputed: 0, Sent: 0 };

    invoices.forEach(inv => {
      let bucket = inv.status;
      if ((inv.status === 'Unpaid' || inv.status === 'Sent') && inv.due_date && new Date(inv.due_date) < today) {
        bucket = 'Overdue';
      }
      counts[bucket] = (counts[bucket] || 0) + 1;
      values[bucket] = (values[bucket] || 0) + (inv.total_for_invoice || 0);
    });

    res.json({ counts, values });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Activity feed ────────────────────────────────────────────────────────────

router.get('/activity', async (req, res) => {
  try {
    const [emailRows, responseRows, invoices] = await Promise.all([
      getRows(TABS.EMAIL_LOGS),
      getRows(TABS.RESPONSE_LOGS),
      getAllInvoices(),
    ]);

    // Build invoice lookup by ID for joining client_name / invoice_ref
    const invMap = {};
    invoices.forEach(i => { invMap[i.id] = i; });

    const emailLogs = emailRows.map(({ row }) => {
      const inv = invMap[row[1]] || {};
      return {
        type: 'email_sent',
        timestamp: row[6] || '',
        invoice_ref: inv.invoice_ref || row[1],
        client_name: inv.client_name || '',
        detail: `${row[3]} sent to ${row[2]}`,
        status: row[4],
      };
    });

    const responseLogs = responseRows.map(({ row }) => {
      const inv = invMap[row[1]] || {};
      return {
        type: 'response_received',
        timestamp: row[6] || '',
        invoice_ref: inv.invoice_ref || row[1],
        client_name: inv.client_name || '',
        detail: row[4] || '',
        slack_posted: row[5] === '1',
      };
    });

    const activity = [...emailLogs, ...responseLogs]
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
      .slice(0, 50);

    res.json(activity);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
