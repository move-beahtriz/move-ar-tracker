require('dotenv').config();
const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

// Routes
app.use('/api/auth',       require('./routes/auth'));
app.use('/api/invoices',   require('./routes/invoices'));
app.use('/api/dashboard',  require('./routes/dashboard'));
app.use('/api/email-logs', require('./routes/emailLogs'));

// Health check
app.get('/api/health', (_, res) => res.json({ ok: true }));

const PORT = process.env.PORT || 3001;

// Initialize Google Sheets, then start server + background jobs
const { initSheets } = require('./services/googleSheets');
const { initJobs }   = require('./jobs/scheduledJobs');
const { startImap }  = require('./services/imapService');

initSheets()
  .then(() => {
    app.listen(PORT, () => console.log(`[Server] Running on http://localhost:${PORT}`));
    initJobs();
    startImap().catch(err => console.error('[IMAP] Startup error:', err.message));
  })
  .catch(err => {
    console.error('[Server] Failed to initialize Google Sheets:', err.message);
    console.error('→ Make sure GOOGLE_SHEET_ID, GOOGLE_SERVICE_ACCOUNT_EMAIL, and GOOGLE_PRIVATE_KEY are set in server/.env');
    process.exit(1);
  });
