import { useState, useEffect, useCallback } from 'react';
import { Activity, RefreshCw, Wifi, WifiOff, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

type Status = 'online' | 'degraded' | 'offline';

const API_BASE_URL = 'https://ai-phone-ordering-tv3y.onrender.com';

export function BackendStatus() {
  const [status, setStatus] = useState<Status>('offline');
  const [latency, setLatency] = useState<number | null>(null);
  const [lastChecked, setLastChecked] = useState<Date | null>(null);
  const [checking, setChecking] = useState(false);

  const checkHealth = useCallback(async () => {
    setChecking(true);
    const startTime = Date.now();

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      const response = await fetch(`${API_BASE_URL}/`, {
        method: 'GET',
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      const responseTime = Date.now() - startTime;
      setLatency(responseTime);
      setLastChecked(new Date());

      if (response.ok) {
        if (responseTime < 2000) {
          setStatus('online');
        } else {
          setStatus('degraded');
        }
      } else {
        setStatus('offline');
      }
    } catch (err) {
      setStatus('offline');
      setLatency(null);
      setLastChecked(new Date());
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    checkHealth();
    const interval = setInterval(checkHealth, 30000);
    return () => clearInterval(interval);
  }, [checkHealth]);

  const statusConfig = {
    online: {
      color: 'text-green-500',
      bg: 'bg-green-500/10',
      border: 'border-green-500/30',
      icon: Wifi,
      label: 'Online',
    },
    degraded: {
      color: 'text-yellow-500',
      bg: 'bg-yellow-500/10',
      border: 'border-yellow-500/30',
      icon: AlertTriangle,
      label: 'Slow',
    },
    offline: {
      color: 'text-red-500',
      bg: 'bg-red-500/10',
      border: 'border-red-500/30',
      icon: WifiOff,
      label: 'Offline',
    },
  };

  const config = statusConfig[status];
  const StatusIcon = config.icon;

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <div
            className={cn(
              'flex items-center gap-2 px-3 py-1.5 rounded-full border',
              config.bg,
              config.border
            )}
          >
            <StatusIcon className={cn('w-4 h-4', config.color)} />
            <span className={cn('text-xs font-medium', config.color)}>
              {config.label}
            </span>
            {latency !== null && status !== 'offline' && (
              <span className="text-xs text-muted-foreground">
                {latency}ms
              </span>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="h-5 w-5 ml-1"
              onClick={(e) => {
                e.stopPropagation();
                checkHealth();
              }}
              disabled={checking}
            >
              <RefreshCw className={cn('w-3 h-3', checking && 'animate-spin')} />
            </Button>
          </div>
        </TooltipTrigger>
        <TooltipContent side="bottom">
          <div className="text-xs space-y-1">
            <p className="font-medium">Backend Status: {config.label}</p>
            {latency !== null && <p>Response time: {latency}ms</p>}
            {lastChecked && (
              <p className="text-muted-foreground">
                Last checked: {lastChecked.toLocaleTimeString()}
              </p>
            )}
            <p className="text-muted-foreground">Auto-refreshes every 30s</p>
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
