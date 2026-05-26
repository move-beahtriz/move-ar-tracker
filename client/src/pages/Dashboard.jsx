import React, { useEffect, useState, useMemo } from 'react';
import {
  Chart, ArcElement, BarElement,
  CategoryScale, LinearScale, Tooltip as ChartTooltip,
} from 'chart.js';
import { Doughnut, Bar } from 'react-chartjs-2';
import {
  IconDownload, IconPlus,
  IconTrendingUp, IconCircleCheck, IconHourglass, IconAlertCircle,
  IconFileInvoice,
} from '@tabler/icons-react';
import { formatUSD, formatDate } from '../utils/helpers';
import api from '../utils/api';
import InvoiceModal from '../components/InvoiceModal';
import toast from 'react-hot-toast';

Chart.register(ArcElement, BarElement, CategoryScale, LinearScale, ChartTooltip);

const STATUS_COLOR = {
  Paid:     '#16a34a',
  Unpaid:   '#d97706',
  Overdue:  '#dc2626',
  Disputed: '#d97706',
  Sent:     '#2563eb',
};

const centerTextPlugin = {
  id: 'centerText',
  beforeDraw(chart) {
    const total = chart.data.datasets[0]?.data?.reduce((a, b) => a + b, 0) ?? 0;
    const { ctx, chartArea: { top, bottom, left, right } } = chart;
    const cx = (left + right) / 2, cy = (top + bottom) / 2;
    ctx.save();
    ctx.font = 'bold 24px DM Sans, system-ui, sans-serif';
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(total, cx, cy - 9);
    ctx.font = '11px DM Sans, system-ui, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('invoices', cx, cy + 11);
    ctx.restore();
  },
};

function MetricCard({ label, value, sub, accent, Icon }) {
  return (
    <div className="card overflow-hidden">
      <div style={{ height: 3, background: accent }} />
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.05em]"
              style={{ color: 'var(--text-muted)' }}>{label}</p>
            <p className="text-[22px] font-bold mt-1.5 mono leading-none" style={{ color: 'var(--text)' }}>
              {value ?? '—'}
            </p>
          </div>
          <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={{ background: accent + '1a' }}>
            <Icon size={18} style={{ color: accent }} strokeWidth={1.75} />
          </div>
        </div>
        {sub && <p className="text-xs mt-2" style={{ color: 'var(--text-muted)' }}>{sub}</p>}
      </div>
    </div>
  );
}

function InvoiceListCard({ title, count, items, headerColor, emptyText, renderAmount, renderSub, footer }) {
  return (
    <div className="card flex flex-col overflow-hidden">
      <div className="flex items-center justify-between px-5 pt-4 pb-3">
        <p className="text-sm font-semibold" style={{ color: headerColor }}>{title}</p>
        <span className="text-xs font-bold rounded-full px-2 py-0.5"
          style={{ background: headerColor + '1a', color: headerColor }}>{count}</span>
      </div>
      <div className="flex-1 px-5 overflow-y-auto" style={{ maxHeight: 248 }}>
        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 gap-2">
            <IconFileInvoice size={28} strokeWidth={1.25} style={{ color: 'var(--text-muted)' }} />
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{emptyText}</p>
          </div>
        ) : (
          <ul>
            {items.slice(0, 10).map(inv => (
              <li key={inv.id}
                className="py-2.5 flex items-center justify-between gap-3 border-b last:border-0"
                style={{ borderColor: 'var(--border)' }}>
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate" style={{ color: 'var(--text)' }}>{inv.client_name}</p>
                  <p className="text-xs mt-0.5 mono" style={{ color: 'var(--text-muted)' }}>
                    {inv.invoice_ref} · {renderSub(inv)}
                  </p>
                </div>
                <span className="text-sm font-semibold mono shrink-0" style={{ color: headerColor }}>
                  {renderAmount(inv)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {footer && items.length > 0 && (
        <div className="px-5 py-3 border-t flex items-center justify-between"
          style={{ borderColor: 'var(--border)', background: 'var(--bg-secondary)' }}>
          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Total collected</span>
          <span className="text-sm font-bold mono" style={{ color: 'var(--green)' }}>{footer}</span>
        </div>
      )}
    </div>
  );
}

export default function Dashboard() {
  const [summary,  setSummary]  = useState(null);
  const [charts,   setCharts]   = useState(null);
  const [invoices, setInvoices] = useState([]);
  const [addModal, setAddModal] = useState(false);

  function reload() {
    api.get('/dashboard/summary').then(r => setSummary(r.data)).catch(() => {});
    api.get('/dashboard/charts').then(r => setCharts(r.data)).catch(() => {});
    api.get('/invoices').then(r => setInvoices(r.data)).catch(() => {});
  }

  useEffect(reload, []);

  const today = new Date(); today.setHours(0,0,0,0);
  const paid    = invoices.filter(i => i.status === 'Paid').sort((a,b)=>new Date(b.payment_date||0)-new Date(a.payment_date||0));
  const unpaid  = invoices.filter(i => i.status !== 'Paid').sort((a,b)=>new Date(a.due_date||0)-new Date(b.due_date||0));
  const overdue = unpaid.filter(i => i.due_date && new Date(i.due_date) < today);
  const totalCollected = paid.reduce((s,i)=>s+(i.amount_received||0),0);

  const barLabels = charts ? Object.keys(charts.values).filter(k=>(charts.values[k]||0)>0) : [];
  const barData   = {
    labels: barLabels,
    datasets: [{
      data: barLabels.map(k=>charts.values[k]),
      backgroundColor: barLabels.map(k=>STATUS_COLOR[k]||'#94a3b8'),
      borderRadius: 6, borderSkipped: false,
    }],
  };

  const donutLabels = charts ? Object.keys(charts.counts).filter(k=>(charts.counts[k]||0)>0) : [];
  const donutBg = donutLabels.map(k=>STATUS_COLOR[k]||'#94a3b8');
  const donutData = {
    labels: donutLabels,
    datasets: [{ data: donutLabels.map(k=>charts.counts[k]), backgroundColor: donutBg, borderWidth: 0, hoverOffset: 4 }],
  };

  const suggestions = useMemo(() => {
    const clients = [...new Set(invoices.map(i => i.client_name).filter(Boolean))].sort();
    const billers = [...new Set(invoices.map(i => i.biller_name).filter(Boolean))].sort();
    const emails  = [...new Set(invoices.map(i => i.email).filter(Boolean))].sort();
    const byClient = {};
    [...invoices]
      .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
      .forEach(inv => {
        if (inv.client_name && !byClient[inv.client_name]) {
          byClient[inv.client_name] = { email: inv.email || '', biller_name: inv.biller_name || '' };
        }
      });
    return { clients, billers, emails, byClient };
  }, [invoices]);

  async function handleAdd(payload) {
    try {
      await api.post('/invoices', payload);
      toast.success('Invoice created');
      setAddModal(false);
      reload();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to create');
    }
  }

  function exportCSV() {
    const token = localStorage.getItem('ar_token');
    window.open(`/api/invoices/export/csv?token=${token}`, '_blank');
  }

  return (
    <>
      {addModal && <InvoiceModal onClose={() => setAddModal(false)} onSave={handleAdd} suggestions={suggestions} />}

      {/* Sticky header */}
      <div className="sticky top-0 z-20 flex items-center gap-3 px-6 border-b"
        style={{ height: 'var(--header-h)', background: 'var(--bg)', borderColor: 'var(--border)' }}>
        <h1 className="text-[15px] font-semibold flex-1" style={{ color: 'var(--text)' }}>Dashboard</h1>
        <button className="btn-ghost" onClick={exportCSV}><IconDownload size={14} /> Export CSV</button>
        <button className="btn-primary" onClick={() => setAddModal(true)}><IconPlus size={14} /> Add Invoice</button>
      </div>

      <div className="p-6 space-y-5">
        {/* Metric cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard label="Total AR Outstanding" value={formatUSD(summary?.totalAR)}
            sub={`${summary?.countUnpaid ?? 0} open invoices`} accent="var(--blue)" Icon={IconTrendingUp} />
          <MetricCard label="Total Paid" value={formatUSD(summary?.totalPaid)}
            sub={`${summary?.countPaid ?? 0} invoices paid`} accent="var(--green)" Icon={IconCircleCheck} />
          <MetricCard label="Total Unpaid" value={formatUSD(summary?.totalUnpaid)}
            sub={`${summary?.countUnpaid ?? 0} invoices`} accent="var(--amber)" Icon={IconHourglass} />
          <MetricCard label="Total Overdue" value={formatUSD(summary?.totalOverdue)}
            sub={`${summary?.countOverdue ?? 0} past due`} accent="var(--red)" Icon={IconAlertCircle} />
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Bar chart */}
          <div className="card p-5">
            <p className="text-sm font-semibold mb-1" style={{ color: 'var(--text)' }}>AR Value by Status</p>
            {barLabels.length > 0 ? (
              <>
                <div className="flex flex-wrap gap-3 mb-4">
                  {barLabels.map((k, i) => (
                    <div key={k} className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ background: barData.datasets[0].backgroundColor[i] }} />
                      <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>{k}</span>
                      <span className="text-xs font-semibold mono" style={{ color: 'var(--text)' }}>
                        {formatUSD(charts.values[k])}
                      </span>
                    </div>
                  ))}
                </div>
                <Bar data={barData} options={{
                  responsive: true,
                  plugins: {
                    legend: { display: false },
                    tooltip: { callbacks: { label: ctx => formatUSD(ctx.raw) } },
                  },
                  scales: {
                    x: { grid: { display: false }, ticks: { font: { size: 11 }, color: '#94a3b8' } },
                    y: {
                      grid: { color: 'rgba(0,0,0,0.04)' },
                      border: { dash: [4, 4] },
                      ticks: { font: { size: 11 }, color: '#94a3b8', callback: v => `$${(v/1000).toFixed(0)}k` },
                    },
                  },
                }} />
              </>
            ) : (
              <p className="text-sm py-16 text-center" style={{ color: 'var(--text-muted)' }}>No data yet</p>
            )}
          </div>

          {/* Donut chart */}
          <div className="card p-5">
            <p className="text-sm font-semibold mb-1" style={{ color: 'var(--text)' }}>Invoice Count by Status</p>
            {donutLabels.length > 0 ? (
              <>
                <div className="flex flex-wrap gap-3 mb-4">
                  {donutLabels.map((k, i) => (
                    <div key={k} className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: donutBg[i] }} />
                      <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>{k}</span>
                      <span className="text-xs font-semibold mono" style={{ color: 'var(--text)' }}>
                        {charts.counts[k]}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="flex justify-center">
                  <div style={{ width: 200, height: 200 }}>
                    <Doughnut data={donutData} plugins={[centerTextPlugin]} options={{
                      cutout: '72%',
                      plugins: {
                        legend: { display: false },
                        tooltip: { callbacks: { label: ctx => `${ctx.label}: ${ctx.raw}` } },
                      },
                    }} />
                  </div>
                </div>
              </>
            ) : (
              <p className="text-sm py-16 text-center" style={{ color: 'var(--text-muted)' }}>No data yet</p>
            )}
          </div>
        </div>

        {/* Invoice lists */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <InvoiceListCard
            title="Overdue" count={overdue.length} items={overdue}
            headerColor="var(--red)" emptyText="No overdue invoices"
            renderAmount={inv => formatUSD(inv.balance)}
            renderSub={inv => `${inv.aging ?? 0}d overdue`}
          />
          <InvoiceListCard
            title="Unpaid" count={unpaid.length} items={unpaid}
            headerColor="var(--amber)" emptyText="No unpaid invoices"
            renderAmount={inv => formatUSD(inv.balance)}
            renderSub={inv => `Due ${formatDate(inv.due_date) || 'N/A'}`}
          />
          <InvoiceListCard
            title="Paid" count={paid.length} items={paid}
            headerColor="var(--green)" emptyText="No paid invoices yet"
            renderAmount={inv => formatUSD(inv.amount_received)}
            renderSub={inv => `Paid ${formatDate(inv.payment_date) || 'N/A'}`}
            footer={formatUSD(totalCollected)}
          />
        </div>
      </div>
    </>
  );
}
