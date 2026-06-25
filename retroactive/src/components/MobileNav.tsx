import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, LayoutDashboard, Phone, Calendar, BarChart3, X, PhoneCall, MapPin } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { useBusiness } from '@/contexts/BusinessContext';
import { Button } from '@/components/ui/button';

const quickActions = [
  { icon: PhoneCall, label: 'New Call', href: '/dashboard/calls', color: 'bg-primary' },
  { icon: Calendar, label: 'New Booking', href: '/dashboard/bookings', color: 'bg-success' },
  { icon: MapPin, label: 'Add Service', href: '/dashboard/services', color: 'bg-accent' },
];

export function FloatingActionButton() {
  const [isOpen, setIsOpen] = useState(false);
  const { terminology } = useBusiness();

  return (
    <div className="fixed bottom-20 right-4 z-50 lg:hidden">
      <AnimatePresence>
        {isOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-background/60 backdrop-blur-sm"
              onClick={() => setIsOpen(false)}
            />
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.8 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.8 }}
              className="absolute bottom-16 right-0 flex flex-col gap-3 items-end"
            >
              {quickActions.map((action, i) => (
                <motion.div
                  key={action.label}
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.05 }}
                >
                  <Link
                    to={action.href}
                    onClick={() => setIsOpen(false)}
                    className="flex items-center gap-3 px-4 py-2.5 bg-card rounded-full shadow-lg border"
                  >
                    <span className="text-sm font-medium">{action.label}</span>
                    <div className={cn('w-10 h-10 rounded-full flex items-center justify-center', action.color)}>
                      <action.icon className="w-5 h-5 text-white" />
                    </div>
                  </Link>
                </motion.div>
              ))}
            </motion.div>
          </>
        )}
      </AnimatePresence>
      <motion.button
        whileTap={{ scale: 0.9 }}
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          'w-14 h-14 rounded-full shadow-lg flex items-center justify-center transition-colors',
          isOpen ? 'bg-muted' : 'gradient-primary'
        )}
      >
        <motion.div animate={{ rotate: isOpen ? 45 : 0 }}>
          {isOpen ? <X className="w-6 h-6" /> : <Plus className="w-6 h-6 text-white" />}
        </motion.div>
      </motion.button>
    </div>
  );
}

const navItems = [
  { icon: LayoutDashboard, label: 'Home', href: '/dashboard' },
  { icon: Calendar, label: 'Bookings', href: '/dashboard/bookings' },
  { icon: Phone, label: 'Calls', href: '/dashboard/calls' },
  { icon: BarChart3, label: 'Analytics', href: '/dashboard/analytics' },
];

export function MobileBottomTabs() {
  const location = useLocation();
  const { terminology } = useBusiness();

  const isActive = (href: string) => {
    if (href === '/dashboard') return location.pathname === '/dashboard';
    return location.pathname.startsWith(href);
  };

  // Update labels based on business type
  const adaptedItems = navItems.map(item => {
    if (item.href === '/dashboard/bookings') {
      return { ...item, label: terminology.orders };
    }
    return item;
  });

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 lg:hidden bg-card border-t border-border safe-area-bottom">
      <div className="flex items-center justify-around h-16">
        {adaptedItems.map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              to={item.href}
              className={cn(
                'flex flex-col items-center justify-center w-full h-full gap-1 transition-colors',
                active ? 'text-primary' : 'text-muted-foreground'
              )}
            >
              <item.icon className={cn('w-5 h-5', active && 'text-primary')} />
              <span className="text-[10px] font-medium">{item.label}</span>
              {active && (
                <motion.div
                  layoutId="activeTab"
                  className="absolute top-0 w-12 h-0.5 bg-primary rounded-full"
                />
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

// Swipe handler hook
export function useSwipeNavigation() {
  const location = useLocation();
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const [touchEnd, setTouchEnd] = useState<number | null>(null);

  const routes = ['/dashboard', '/dashboard/bookings', '/dashboard/calls', '/dashboard/analytics'];
  const currentIndex = routes.findIndex(r => 
    r === '/dashboard' ? location.pathname === '/dashboard' : location.pathname.startsWith(r)
  );

  const minSwipeDistance = 50;

  const onTouchStart = (e: TouchEvent) => {
    setTouchEnd(null);
    setTouchStart(e.targetTouches[0].clientX);
  };

  const onTouchMove = (e: TouchEvent) => {
    setTouchEnd(e.targetTouches[0].clientX);
  };

  const onTouchEnd = () => {
    if (!touchStart || !touchEnd) return;
    
    const distance = touchStart - touchEnd;
    const isLeftSwipe = distance > minSwipeDistance;
    const isRightSwipe = distance < -minSwipeDistance;

    if (isLeftSwipe && currentIndex < routes.length - 1) {
      window.location.href = routes[currentIndex + 1];
    }
    if (isRightSwipe && currentIndex > 0) {
      window.location.href = routes[currentIndex - 1];
    }
  };

  useEffect(() => {
    document.addEventListener('touchstart', onTouchStart);
    document.addEventListener('touchmove', onTouchMove);
    document.addEventListener('touchend', onTouchEnd);

    return () => {
      document.removeEventListener('touchstart', onTouchStart);
      document.removeEventListener('touchmove', onTouchMove);
      document.removeEventListener('touchend', onTouchEnd);
    };
  }, [touchStart, touchEnd, currentIndex]);

  return { currentIndex, totalRoutes: routes.length };
}
