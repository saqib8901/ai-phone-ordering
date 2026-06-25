import { cn } from '@/lib/utils';

type StatusType = 'completed' | 'failed' | 'escalated' | 'in-progress' | 'pending' | 'confirmed' | 'cancelled';

interface StatusBadgeProps {
  status: StatusType;
  className?: string;
}

const statusConfig: Record<StatusType, { label: string; className: string }> = {
  completed: {
    label: 'Completed',
    className: 'bg-success/10 text-success border-success/20',
  },
  confirmed: {
    label: 'Confirmed',
    className: 'bg-success/10 text-success border-success/20',
  },
  failed: {
    label: 'Failed',
    className: 'bg-destructive/10 text-destructive border-destructive/20',
  },
  cancelled: {
    label: 'Cancelled',
    className: 'bg-destructive/10 text-destructive border-destructive/20',
  },
  escalated: {
    label: 'Escalated',
    className: 'bg-warning/10 text-warning border-warning/20',
  },
  pending: {
    label: 'Pending',
    className: 'bg-warning/10 text-warning border-warning/20',
  },
  'in-progress': {
    label: 'In Progress',
    className: 'bg-info/10 text-info border-info/20',
  },
};

const defaultConfig = {
  label: 'Unknown',
  className: 'bg-muted/10 text-muted-foreground border-muted/20',
};

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const config = statusConfig[status] || defaultConfig;

  return (
    <span
      className={cn(
        'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border',
        config.className,
        className
      )}
    >
      <span className={cn(
        'w-1.5 h-1.5 rounded-full mr-1.5',
        status === 'completed' || status === 'confirmed' ? 'bg-success' :
        status === 'failed' || status === 'cancelled' ? 'bg-destructive' :
        status === 'escalated' || status === 'pending' ? 'bg-warning' :
        'bg-muted-foreground'
      )} />
      {config.label}
    </span>
  );
}
