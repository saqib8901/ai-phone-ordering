import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Search,
  Bell,
  Sun,
  Moon,
  Monitor,
  ChevronRight,
  User,
  Settings,
  LogOut,
  Phone,
  AlertTriangle,
  CheckCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useBranding } from '@/contexts/BrandingContext';
import { useCallHistory } from '@/hooks/useCallData';
import { formatDistanceToNow } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
  DropdownMenuPortal,
} from '@/components/ui/dropdown-menu';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';

const breadcrumbMap: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/dashboard/services': 'Services',
  '/dashboard/calls': 'Calls',
  '/dashboard/bookings': 'Bookings',
  '/dashboard/analytics': 'Analytics',
  '/dashboard/settings': 'Settings',
};

export function TopBar() {
  const [commandOpen, setCommandOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { theme, setTheme, resolvedTheme } = useTheme();
  const { branding } = useBranding();

  const { data: recentCalls } = useCallHistory({ limit: 5 });

  const notifications = (recentCalls || []).slice(0, 5).map(call => ({
    title: call.status === 'completed' ? 'Call completed' :
           call.status === 'escalated' ? 'Call escalated' :
           call.status === 'failed' ? 'Call failed' : 'Call in progress',
    description: `${call.customerPhone} — ${call.status}`,
    time: call.created_at,
    status: call.status,
  }));

  const currentPage = breadcrumbMap[location.pathname] || 'Dashboard';
  const initials = user?.name
    ?.split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase() || 'U';

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  // Keyboard shortcut for command palette
  useState(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setCommandOpen((open) => !open);
      }
    };
    document.addEventListener('keydown', down);
    return () => document.removeEventListener('keydown', down);
  });

  return (
    <>
      <header className="sticky top-0 z-20 h-16 bg-background/95 backdrop-blur-sm border-b border-border">
        <div className="flex items-center justify-between h-full px-4 lg:px-6">
          {/* Breadcrumbs */}
          <div className="flex items-center gap-2 text-sm ml-12 lg:ml-0">
            <span className="text-muted-foreground">Dashboard</span>
            {currentPage !== 'Dashboard' && (
              <>
                <ChevronRight className="w-4 h-4 text-muted-foreground" />
                <span className="font-medium">{currentPage}</span>
              </>
            )}
          </div>

          {/* Right Side */}
          <div className="flex items-center gap-2">
            {/* Search Button */}
            <Button
              variant="outline"
              size="sm"
              className="hidden sm:flex items-center gap-2 text-muted-foreground h-9 px-3"
              onClick={() => setCommandOpen(true)}
            >
              <Search className="w-4 h-4" />
              <span className="text-sm">Search...</span>
              <kbd className="hidden md:inline-flex h-5 select-none items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium text-muted-foreground">
                <span className="text-xs">⌘</span>K
              </kbd>
            </Button>

            {/* Mobile Search */}
            <Button
              variant="ghost"
              size="icon"
              className="sm:hidden"
              onClick={() => setCommandOpen(true)}
            >
              <Search className="w-5 h-5" />
            </Button>

            {/* Notifications */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="relative">
                  <Bell className="w-5 h-5" />
                  {notifications.length > 0 && (
                    <Badge className="absolute -top-1 -right-1 h-4 w-4 p-0 flex items-center justify-center text-[10px] gradient-primary border-0">
                      {notifications.length}
                    </Badge>
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-80">
                <DropdownMenuLabel>Recent Activity</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <div className="max-h-[300px] overflow-y-auto">
                  {notifications.length > 0 ? notifications.map((n, i) => (
                    <DropdownMenuItem key={i} className="flex items-start gap-3 py-3">
                      <div className="mt-0.5">
                        {n.status === 'completed' ? (
                          <CheckCircle className="w-4 h-4 text-green-500" />
                        ) : n.status === 'escalated' ? (
                          <AlertTriangle className="w-4 h-4 text-yellow-500" />
                        ) : (
                          <Phone className="w-4 h-4 text-muted-foreground" />
                        )}
                      </div>
                      <div className="flex flex-col gap-1">
                        <span className="font-medium text-sm">{n.title}</span>
                        <span className="text-xs text-muted-foreground">{n.description}</span>
                        <span className="text-xs text-muted-foreground">
                          {(() => { try { return formatDistanceToNow(new Date(n.time), { addSuffix: true }); } catch { return ''; } })()}
                        </span>
                      </div>
                    </DropdownMenuItem>
                  )) : (
                    <div className="py-6 text-center text-sm text-muted-foreground">
                      No recent activity
                    </div>
                  )}
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="justify-center text-primary"
                  onClick={() => navigate('/dashboard/calls')}
                >
                  View all calls
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Theme Toggle */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon">
                  {resolvedTheme === 'dark' ? (
                    <Moon className="w-5 h-5" />
                  ) : (
                    <Sun className="w-5 h-5" />
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setTheme('light')}>
                  <Sun className="w-4 h-4 mr-2" />
                  Light
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setTheme('dark')}>
                  <Moon className="w-4 h-4 mr-2" />
                  Dark
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setTheme('system')}>
                  <Monitor className="w-4 h-4 mr-2" />
                  System
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* User Menu */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="rounded-full">
                  <Avatar className="h-8 w-8">
                    <AvatarFallback className="bg-primary text-primary-foreground text-sm">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col space-y-1">
                    <p className="text-sm font-medium">{user?.name || 'User'}</p>
                    <p className="text-xs text-muted-foreground">{user?.email}</p>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => navigate('/dashboard/settings')}>
                  <Settings className="w-4 h-4 mr-2" />
                  Settings
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleLogout} className="text-destructive">
                  <LogOut className="w-4 h-4 mr-2" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      {/* Command Palette */}
      <CommandDialog open={commandOpen} onOpenChange={setCommandOpen}>
        <CommandInput placeholder="Search for anything..." />
        <CommandList>
          <CommandEmpty>No results found.</CommandEmpty>
          <CommandGroup heading="Navigation">
            {Object.entries(breadcrumbMap).map(([path, label]) => (
              <CommandItem
                key={path}
                onSelect={() => {
                  navigate(path);
                  setCommandOpen(false);
                }}
              >
                {label}
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandGroup heading="Actions">
            <CommandItem
              onSelect={() => {
                navigate('/dashboard/services');
                setCommandOpen(false);
              }}
            >
              Add new service
            </CommandItem>
            <CommandItem
              onSelect={() => {
                navigate('/dashboard/calls');
                setCommandOpen(false);
              }}
            >
              View recent calls
            </CommandItem>
            <CommandItem
              onSelect={() => {
                navigate('/dashboard/analytics');
                setCommandOpen(false);
              }}
            >
              View analytics
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </>
  );
}
