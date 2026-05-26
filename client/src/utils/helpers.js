export function formatUSD(amount) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  }).format(amount || 0);
}

export function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  if (isNaN(d)) return dateStr;
  return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}/${d.getFullYear()}`;
}

export function toInputDate(dateStr) {
  if (!dateStr) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const d = new Date(dateStr);
  if (isNaN(d)) return '';
  return d.toISOString().split('T')[0];
}

// Row background / badge colors using Move brand palette
export const STATUS_COLORS = {
  Paid:     { row: 'bg-move-green-50',  badge: 'bg-move-green-100 text-move-green-800' },
  Unpaid:   { row: 'bg-white',          badge: 'bg-gray-100 text-gray-600' },
  Overdue:  { row: 'bg-coral-50',       badge: 'bg-coral-100 text-coral-700' },
  Disputed: { row: 'bg-orange-50',      badge: 'bg-orange-100 text-orange-700' },
  Sent:     { row: 'bg-yellow-50',      badge: 'bg-yellow-100 text-yellow-700' },
};

export function getEffectiveStatus(inv) {
  // Handle comma-separated statuses
  const statuses = (inv.status || '').split(',').map(s => s.trim().toLowerCase());

  // If Paid is in the list, return Paid
  if (statuses.includes('paid')) return 'Paid';

  // If Overdue is in the list, return Overdue
  if (statuses.includes('overdue')) return 'Overdue';

  // If Disputed is in the list, return Disputed
  if (statuses.includes('disputed')) return 'Disputed';

  // If Sent is in the list, return Sent
  if (statuses.includes('sent')) return 'Sent';

  // Default to Unpaid
  return 'Unpaid';
}
