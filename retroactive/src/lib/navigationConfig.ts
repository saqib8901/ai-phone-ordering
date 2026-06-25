import {
  LayoutDashboard,
  Phone,
  Calendar,
  BarChart3,
  Settings,
  UtensilsCrossed,
  Scissors,
  Wrench,
  ShoppingBag,
  Stethoscope,
  ClipboardList,
  Package,
  Users,
  Plug,
} from 'lucide-react';

export interface NavItem {
  icon: React.ElementType;
  label: string;
  href: string;
}

export interface BusinessNavConfig {
  icon: React.ElementType;
  navItems: NavItem[];
}

// Common nav items that appear for all business types
const commonNavItems: NavItem[] = [
  { icon: LayoutDashboard, label: 'Dashboard', href: '/dashboard' },
];

const commonEndItems: NavItem[] = [
  { icon: Phone, label: 'Calls', href: '/dashboard/calls' },
  { icon: BarChart3, label: 'Analytics', href: '/dashboard/analytics' },
  { icon: Plug, label: 'Integrations', href: '/dashboard/integrations' },
  { icon: Settings, label: 'Settings', href: '/dashboard/settings' },
];

// Business-type specific navigation configurations
const navigationConfigs: Record<string, BusinessNavConfig> = {
  restaurant: {
    icon: UtensilsCrossed,
    navItems: [
      ...commonNavItems,
      { icon: UtensilsCrossed, label: 'Menu', href: '/dashboard/services' },
      { icon: ShoppingBag, label: 'Orders', href: '/dashboard/bookings' },
      ...commonEndItems,
    ],
  },
  salon: {
    icon: Scissors,
    navItems: [
      ...commonNavItems,
      { icon: ClipboardList, label: 'Services', href: '/dashboard/services' },
      { icon: Calendar, label: 'Appointments', href: '/dashboard/appointments' },
      { icon: Users, label: 'Clients', href: '/dashboard/bookings' },
      ...commonEndItems,
    ],
  },
  barbershop: {
    icon: Scissors,
    navItems: [
      ...commonNavItems,
      { icon: ClipboardList, label: 'Services', href: '/dashboard/services' },
      { icon: Calendar, label: 'Appointments', href: '/dashboard/appointments' },
      { icon: Users, label: 'Clients', href: '/dashboard/bookings' },
      ...commonEndItems,
    ],
  },
  dental: {
    icon: Stethoscope,
    navItems: [
      ...commonNavItems,
      { icon: ClipboardList, label: 'Treatments', href: '/dashboard/services' },
      { icon: Calendar, label: 'Appointments', href: '/dashboard/appointments' },
      { icon: Users, label: 'Patients', href: '/dashboard/bookings' },
      ...commonEndItems,
    ],
  },
  medical: {
    icon: Stethoscope,
    navItems: [
      ...commonNavItems,
      { icon: ClipboardList, label: 'Services', href: '/dashboard/services' },
      { icon: Calendar, label: 'Appointments', href: '/dashboard/appointments' },
      { icon: Users, label: 'Patients', href: '/dashboard/bookings' },
      ...commonEndItems,
    ],
  },
  hvac: {
    icon: Wrench,
    navItems: [
      ...commonNavItems,
      { icon: ClipboardList, label: 'Services', href: '/dashboard/services' },
      { icon: Calendar, label: 'Jobs', href: '/dashboard/appointments' },
      { icon: Users, label: 'Customers', href: '/dashboard/bookings' },
      ...commonEndItems,
    ],
  },
  automotive: {
    icon: Wrench,
    navItems: [
      ...commonNavItems,
      { icon: ClipboardList, label: 'Services', href: '/dashboard/services' },
      { icon: Calendar, label: 'Appointments', href: '/dashboard/appointments' },
      { icon: Users, label: 'Customers', href: '/dashboard/bookings' },
      ...commonEndItems,
    ],
  },
  retail: {
    icon: ShoppingBag,
    navItems: [
      ...commonNavItems,
      { icon: Package, label: 'Products', href: '/dashboard/services' },
      { icon: ShoppingBag, label: 'Orders', href: '/dashboard/bookings' },
      ...commonEndItems,
    ],
  },
  cleaning: {
    icon: ClipboardList,
    navItems: [
      ...commonNavItems,
      { icon: ClipboardList, label: 'Services', href: '/dashboard/services' },
      { icon: Calendar, label: 'Bookings', href: '/dashboard/appointments' },
      { icon: Users, label: 'Clients', href: '/dashboard/bookings' },
      ...commonEndItems,
    ],
  },
  // Default fallback for 'other' or unknown types
  other: {
    icon: LayoutDashboard,
    navItems: [
      ...commonNavItems,
      { icon: ClipboardList, label: 'Services', href: '/dashboard/services' },
      { icon: Calendar, label: 'Appointments', href: '/dashboard/appointments' },
      { icon: Users, label: 'Customers', href: '/dashboard/bookings' },
      ...commonEndItems,
    ],
  },
};

export function getNavigationConfig(businessType: string | undefined): BusinessNavConfig {
  const normalizedType = (businessType || 'other').toLowerCase();
  return navigationConfigs[normalizedType] || navigationConfigs.other;
}

export function getBusinessIcon(businessType: string | undefined): React.ElementType {
  return getNavigationConfig(businessType).icon;
}

export function getNavItems(businessType: string | undefined): NavItem[] {
  return getNavigationConfig(businessType).navItems;
}
