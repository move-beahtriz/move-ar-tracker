import React from 'react';
import { STATUS_COLORS, getEffectiveStatus } from '../utils/helpers';

export default function StatusBadge({ invoice }) {
  const status = getEffectiveStatus(invoice);
  const cls = STATUS_COLORS[status]?.badge || 'bg-gray-100 text-gray-600';
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${cls}`}>
      {status}
    </span>
  );
}
