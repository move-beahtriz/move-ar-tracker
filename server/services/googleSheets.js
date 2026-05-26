/**
 * Google Sheets data layer — replaces SQLite.
 * All CRUD for invoices, users, email logs, and response logs goes through here.
 */

const { google } = require('googleapis');
const { randomUUID } = require('crypto');
const bcrypt = require('bcryptjs');
require('dotenv').config();

// ─── Auth ────────────────────────────────────────────────────────────────────

function getAuth() {
  const privateKey = (process.env.GOOGLE_PRIVATE_KEY || '').replace(/\\n/g, '\n');
  return new google.auth.GoogleAuth({
    credentials: {
      client_email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      private_key: privateKey,
    },
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
}

let _sheets = null;
async function client() {
  if (!_sheets) _sheets = google.sheets({ version: 'v4', auth: getAuth() });
  return _sheets;
}

function sid() {
  const id = process.env.GOOGLE_SHEET_ID;
  if (!id) throw new Error('GOOGLE_SHEET_ID is not set in .env');
  return id;
}

// ─── Tab names & column layouts ──────────────────────────────────────────────

const TABS = {
  INVOICES:      'Invoices',
  USERS:         'Users',
  EMAIL_LOGS:    'EmailLogs',
  RESPONSE_LOGS: 'ResponseLogs',
};

// Column headers exactly as they will appear in row 1 of the sheet
const HEADERS = {
  [TABS.INVOICES]: [
    'ID', 'Invoice Ref', 'Client Name', 'Biller Name', 'Email',
    'Package Type', 'Payment Method', 'Status',
    'Invoice Amount', 'Additional Fees', 'Total Invoice Amount',
    'Target Send Date', 'Invoice Date', 'Due Date',
    'Payment Date', 'Amount Received', 'Balance',
    'Bank Account', 'Notes', 'Enable Email Reminders',
    'Created At', 'Updated At', 'Payment Link',
  ],
  [TABS.USERS]:      ['Username', 'Password Hash', 'Role', 'Created At'],
  [TABS.EMAIL_LOGS]: ['ID', 'Invoice ID', 'Recipient', 'Email Type', 'Status', 'Error Message', 'Sent At'],
  [TABS.RESPONSE_LOGS]: ['ID', 'Invoice ID', 'From Email', 'Subject', 'Snippet', 'Slack Posted', 'Received At'],
};

// Column index constants for Invoices tab (0-based)
const INV = {
  ID: 0, INVOICE_REF: 1, CLIENT_NAME: 2, BILLER_NAME: 3, EMAIL: 4,
  PACKAGE_TYPE: 5, PAYMENT_METHOD: 6, STATUS: 7,
  INVOICE_AMOUNT: 8, ADDITIONAL_FEES: 9, TOTAL: 10,
  TARGET_SEND_DATE: 11, INVOICE_DATE: 12, DUE_DATE: 13,
  PAYMENT_DATE: 14, AMOUNT_RECEIVED: 15, BALANCE: 16,
  BANK_ACCOUNT: 17, NOTES: 18, EMAIL_REMINDERS: 19,
  CREATED_AT: 20, UPDATED_AT: 21, PAYMENT_LINK: 22,
};

// Numeric sheetId cache (needed for row deletion via batchUpdate)
const sheetIdCache = {};

// ─── Initialization ───────────────────────────────────────────────────────────

async function initSheets() {
  if (!process.env.GOOGLE_SHEET_ID) {
    console.warn('[Sheets] GOOGLE_SHEET_ID not set — Google Sheets integration disabled.');
    return;
  }
  if (!process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || !process.env.GOOGLE_PRIVATE_KEY) {
    console.warn('[Sheets] Service account credentials not set — Google Sheets integration disabled.');
    return;
  }

  try {
    const sheets = await client();
    const spreadsheetId = sid();

    // Fetch spreadsheet metadata
    const meta = await sheets.spreadsheets.get({ spreadsheetId });
    const existing = meta.data.sheets.map(s => ({
      title: s.properties.title,
      sheetId: s.properties.sheetId,
    }));
    existing.forEach(s => { sheetIdCache[s.title] = s.sheetId; });

    // Create any missing tabs
    const missingTabs = Object.values(TABS).filter(t => !existing.find(e => e.title === t));
    if (missingTabs.length > 0) {
      const result = await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: {
          requests: missingTabs.map(title => ({ addSheet: { properties: { title } } })),
        },
      });
      result.data.replies.forEach((reply, i) => {
        if (reply.addSheet) {
          sheetIdCache[missingTabs[i]] = reply.addSheet.properties.sheetId;
        }
      });
    }

    // Ensure header rows exist in every tab
    for (const [tab, headers] of Object.entries(HEADERS)) {
      const res = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range: `${tab}!A1:A1`,
      });
      if (!res.data.values || res.data.values.length === 0) {
        await sheets.spreadsheets.values.update({
          spreadsheetId,
          range: `${tab}!A1`,
          valueInputOption: 'RAW',
          requestBody: { values: [headers] },
        });
        console.log(`[Sheets] Created header row in tab "${tab}"`);
      }
    }

    // Seed default admin user if Users tab is empty
    const userRows = await getRows(TABS.USERS);
    if (userRows.length === 0) {
      const username = process.env.ADMIN_USERNAME || 'admin';
      const hash = bcrypt.hashSync(process.env.ADMIN_PASSWORD || 'changeme123', 10);
      await appendRow(TABS.USERS, [username, hash, 'admin', new Date().toISOString()]);
      console.log(`[Sheets] Seeded admin user "${username}" in Users tab`);
    }

    console.log('[Sheets] Initialization complete. Sheet IDs:', sheetIdCache);
  } catch (err) {
    console.error('[Sheets] Initialization failed:', err.message);
    throw err;
  }
}

// ─── Low-level CRUD ───────────────────────────────────────────────────────────

/**
 * Returns all data rows (skipping header row 1).
 * Each element: { row: string[], rowIndex: number } where rowIndex is 1-based sheet row.
 */
async function getRows(tab) {
  const sheets = await client();
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: sid(),
    range: `${tab}!A2:ZZ`,
  });
  const values = res.data.values || [];
  return values
    .map((row, i) => ({ row, rowIndex: i + 2 }))
    .filter(({ row }) => row.some(cell => cell !== '' && cell !== undefined));
}

/** Append a new row after the last existing row. */
async function appendRow(tab, values) {
  const sheets = await client();
  await sheets.spreadsheets.values.append({
    spreadsheetId: sid(),
    range: `${tab}!A1`,
    valueInputOption: 'RAW',
    insertDataOption: 'INSERT_ROWS',
    requestBody: { values: [values.map(v => v === null || v === undefined ? '' : v)] },
  });
}

/** Overwrite a specific row (1-based rowIndex, so 2 = first data row). */
async function updateRow(tab, rowIndex, values) {
  const sheets = await client();
  await sheets.spreadsheets.values.update({
    spreadsheetId: sid(),
    range: `${tab}!A${rowIndex}`,
    valueInputOption: 'RAW',
    requestBody: { values: [values.map(v => v === null || v === undefined ? '' : v)] },
  });
}

/** Delete a row by 1-based rowIndex using batchUpdate (requires numeric sheetId). */
async function deleteRow(tab, rowIndex) {
  const sheets = await client();
  const sheetId = sheetIdCache[tab];
  if (sheetId === undefined) throw new Error(`Tab "${tab}" not found — did initSheets() run?`);
  await sheets.spreadsheets.batchUpdate({
    spreadsheetId: sid(),
    requestBody: {
      requests: [{
        deleteDimension: {
          range: {
            sheetId,
            dimension: 'ROWS',
            startIndex: rowIndex - 1, // 0-based inclusive
            endIndex: rowIndex,       // 0-based exclusive
          },
        },
      }],
    },
  });
}

// ─── Invoice helpers ──────────────────────────────────────────────────────────

function g(row, idx) {
  return row[idx] !== undefined && row[idx] !== '' ? row[idx] : null;
}

function parseNum(val) {
  if (val === null || val === undefined || val === '') return 0;
  return parseFloat(String(val).replace(/,/g, '')) || 0;
}

function computeAging(dueDate, status) {
  if (!dueDate || status === 'Paid') return null;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.floor((today - new Date(dueDate)) / 86400000);
  return diff > 0 ? diff : 0;
}

function rowToInvoice(row, rowIndex) {
  const invoiceAmount  = parseNum(g(row, INV.INVOICE_AMOUNT));
  const additionalFees = parseNum(g(row, INV.ADDITIONAL_FEES));
  const amountReceived = parseNum(g(row, INV.AMOUNT_RECEIVED));
  // Use the sheet's stored Total Invoice Amount if present (direct sheet entry);
  // fall back to computing from invoice_amount + additional_fees.
  const storedTotal = parseNum(g(row, INV.TOTAL));
  const total   = storedTotal > 0 ? storedTotal : (invoiceAmount + additionalFees);
  const balance = total - amountReceived;
  const rawStatus = g(row, INV.STATUS) || '';
  // Handle both single status and comma-separated statuses
  const status = rawStatus.split(',').map(s => s.trim()).filter(Boolean).join(', ') || 'Unpaid';
  const dueDate = g(row, INV.DUE_DATE) || '';

  return {
    id:                       g(row, INV.ID) || String(rowIndex),
    _rowIndex:                rowIndex,
    invoice_ref:              g(row, INV.INVOICE_REF)       || '',
    client_name:              g(row, INV.CLIENT_NAME)       || '',
    biller_name:              g(row, INV.BILLER_NAME)       || '',
    email:                    g(row, INV.EMAIL)             || '',
    package_type:             g(row, INV.PACKAGE_TYPE)      || '',
    payment_method:           g(row, INV.PAYMENT_METHOD)    || '',
    status,
    invoice_amount:           invoiceAmount,
    additional_fees:          additionalFees,
    total_for_invoice:        total,
    target_send_date:         g(row, INV.TARGET_SEND_DATE)  || '',
    invoice_date:             g(row, INV.INVOICE_DATE)      || '',
    due_date:                 dueDate,
    payment_date:             g(row, INV.PAYMENT_DATE)      || '',
    amount_received:          amountReceived,
    balance,
    bank_account:             g(row, INV.BANK_ACCOUNT)      || '',
    notes:                    g(row, INV.NOTES)             || '',
    email_reminders_enabled:  g(row, INV.EMAIL_REMINDERS) === '0' ? 0 : 1,
    created_at:               g(row, INV.CREATED_AT)        || '',
    updated_at:               g(row, INV.UPDATED_AT)        || '',
    payment_link:             g(row, INV.PAYMENT_LINK)      || '',
    aging:                    computeAging(dueDate, status),
  };
}

function invoiceToRow(inv) {
  const invoiceAmount  = parseNum(inv.invoice_amount);
  const additionalFees = parseNum(inv.additional_fees);
  const amountReceived = parseNum(inv.amount_received);
  const total   = invoiceAmount + additionalFees;
  const balance = total - amountReceived;

  return [
    inv.id              || '',
    inv.invoice_ref     || '',
    inv.client_name     || '',
    inv.biller_name     || '',
    inv.email           || '',
    inv.package_type    || '',
    inv.payment_method  || '',
    inv.status          || 'Unpaid',  // Comma-separated statuses like "Sent, Unpaid"
    invoiceAmount,
    additionalFees,
    total,
    inv.target_send_date  || '',
    inv.invoice_date      || '',
    inv.due_date          || '',
    inv.payment_date      || '',
    amountReceived,
    balance,
    inv.bank_account || '',
    inv.notes        || '',
    (inv.email_reminders_enabled === 0 || inv.email_reminders_enabled === '0') ? '0' : '1',
    inv.created_at || new Date().toISOString(),
    new Date().toISOString(),
    inv.payment_link || '',
  ];
}

/** Fetch all invoices and return as enriched objects.
 *  Rows added directly in Google Sheets (no ID in column A) get a UUID
 *  auto-assigned and written back so the app can track them normally.
 */
async function getAllInvoices() {
  const rows = await getRows(TABS.INVOICES);

  console.log(`[Sheets] getAllInvoices: ${rows.length} raw rows found`);

  // Identify rows that have data but no ID yet
  const needsId = rows.filter(
    ({ row }) => !g(row, INV.ID) && row.some(cell => cell && String(cell).trim())
  );

  if (needsId.length > 0) {
    console.log(`[Sheets] ${needsId.length} row(s) missing an ID — auto-assigning UUIDs…`);

    // Assign UUIDs in memory first (rows appear even if the write-back fails)
    needsId.forEach(item => { item.row[INV.ID] = randomUUID(); });

    // Best-effort write-back — a failure here must NOT block the response
    try {
      const sheets = await client();
      await Promise.all(needsId.map(({ row, rowIndex }) =>
        sheets.spreadsheets.values.update({
          spreadsheetId: sid(),
          range: `${TABS.INVOICES}!A${rowIndex}`,
          valueInputOption: 'RAW',
          requestBody: { values: [[row[INV.ID]]] },
        })
      ));
      console.log(`[Sheets] IDs written back to column A for ${needsId.length} row(s).`);
    } catch (err) {
      console.error('[Sheets] Could not write auto-assigned IDs back to sheet:', err.message);
      // Rows still have IDs in memory — they'll show this request.
      // They'll get new IDs on the next request until a write succeeds.
    }
  }

  const invoices = rows
    .filter(({ row }) => g(row, INV.ID))
    .map(({ row, rowIndex }) => rowToInvoice(row, rowIndex));

  console.log(`[Sheets] Returning ${invoices.length} invoice(s)`);
  return invoices;
}

/** Find a single invoice by its UUID. Returns { invoice, rowIndex } or null. */
async function findInvoiceById(id) {
  const rows = await getRows(TABS.INVOICES);
  const found = rows.find(({ row }) => g(row, INV.ID) === id);
  if (!found) return null;
  return { invoice: rowToInvoice(found.row, found.rowIndex), rowIndex: found.rowIndex };
}

// ─── Exports ──────────────────────────────────────────────────────────────────

module.exports = {
  initSheets,
  // Low-level
  getRows, appendRow, updateRow, deleteRow,
  // Invoice helpers
  TABS, INV, HEADERS,
  rowToInvoice, invoiceToRow,
  getAllInvoices, findInvoiceById,
  computeAging,
  // UUID generator
  newId: () => randomUUID(),
};
