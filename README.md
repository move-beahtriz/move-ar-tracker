# AR Tracker — Accounts Receivable Management

Full-stack web app for managing invoices, automated email reminders, inbox monitoring, and Slack notifications.

## Quick Start

### 1. Configure environment

```bash
cp .env.example server/.env
# Edit server/.env with your SMTP, IMAP, Slack, and DB settings
```

### 2. Install dependencies

```bash
npm run install:all
```

### 3. Run in development

```bash
npm run dev
```

- Frontend: http://localhost:5173
- Backend API: http://localhost:3001

Default login: `admin` / `changeme123` (set in `.env` via `ADMIN_USERNAME` / `ADMIN_PASSWORD`)

---

## Features

- **AR Sheet** — Full spreadsheet-like table with all invoice columns, inline color-coding, filters, CSV export
- **Dashboard** — Summary cards, Paid/Unpaid/Overdue charts, activity feed
- **Auto-calculated columns** — Total for Invoice, Balance, Aging (days overdue)
- **Mark as Paid** — One-click, auto-fills Payment Date
- **Email Reminders** — Scheduled via node-cron (15th, 25th, 29th of invoice month; 1st of next month; every 3 days overdue)
- **Inbox Watcher** — IMAP (imapflow) monitors replies and posts to Slack
- **Weekly Slack Summary** — Every Monday: outstanding AR, overdue count, full unpaid list
- **JWT Auth** — Single-user login

## Environment Variables

See `.env.example` for all required variables.

| Variable | Purpose |
|---|---|
| `SMTP_*` | Outbound email (Nodemailer) |
| `IMAP_*` | Inbox monitoring (imapflow) |
| `SLACK_BOT_TOKEN` | Slack bot for notifications |
| `SLACK_CHANNEL_ID` | Target Slack channel |
| `JWT_SECRET` | Auth token signing |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | Login credentials |
| `APP_URL` | Used in Slack links back to the app |
| `WEEKLY_SUMMARY_CRON` | Cron schedule for Monday summary (default: `0 8 * * 1`) |

## Tech Stack

- **Frontend**: React 18, Vite, Tailwind CSS, Recharts, React Router
- **Backend**: Node.js, Express, node-cron
- **Database**: SQLite via built-in `node:sqlite` (Node.js 22+)
- **Email**: Nodemailer (SMTP)
- **IMAP**: imapflow
- **Slack**: @slack/web-api

## Status Colors

| Status | Color |
|---|---|
| Paid | Green |
| Unpaid | White/Gray |
| Overdue | Red |
| Disputed | Orange |
| Sent | Yellow |
