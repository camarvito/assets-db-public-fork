import { CalendarClock, CheckCircle2, CircleAlert } from 'lucide-react';
import { STATUS_PAGAMENTO_LABELS, type StatusPagamento } from '@assets-db/shared';

const STATUS_BADGE: Record<
  StatusPagamento,
  { icon: typeof CalendarClock; classes: string }
> = {
  A_RECEBER: {
    icon: CalendarClock,
    classes: 'border-sky-500/20 bg-sky-500/5 text-sky-600 dark:text-sky-400',
  },
  PAGO: {
    icon: CheckCircle2,
    classes:
      'border-emerald-500/20 bg-emerald-500/5 text-emerald-600 dark:text-emerald-400',
  },
  PENDENTE: {
    icon: CircleAlert,
    classes: 'border-amber-500/20 bg-amber-500/5 text-amber-600 dark:text-amber-400',
  },
};

export function StatusPagamentoBadge({ status }: { status: StatusPagamento }) {
  const { icon: Icon, classes } = STATUS_BADGE[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium ${classes}`}
    >
      <Icon className="h-3.5 w-3.5" />
      {STATUS_PAGAMENTO_LABELS[status]}
    </span>
  );
}
