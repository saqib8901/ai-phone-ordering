import { addDays, subDays, format, subHours, subMinutes } from 'date-fns';

// Admin Types
export interface Tenant {
  id: string;
  businessName: string;
  businessType: 'restaurant' | 'barbershop' | 'salon' | 'hvac' | 'plumber' | 'auto-repair' | 'cleaning' | 'other';
  phone: string;
  email: string;
  address?: string;
  status: 'active' | 'inactive' | 'suspended';
  createdAt: string;
  lastActiveAt: string;
  totalCalls: number;
  totalRevenue: number;
  successRate: number;
  avgConfidence: number;
  plan: 'free' | 'starter' | 'pro' | 'enterprise';
  adminEmail: string;
  adminName: string;
}

export interface PlatformUser {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'user';
  tenantId: string;
  tenantName: string;
  status: 'active' | 'suspended';
  lastLogin: string;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  tenantId?: string;
  tenantName?: string;
  adminUserId?: string;
  adminUserName?: string;
  action: string;
  actionType: 'create' | 'update' | 'delete' | 'login' | 'logout' | 'impersonate' | 'settings' | 'call' | 'order';
  details?: string;
  ipAddress?: string;
  createdAt: string;
}

export interface SystemAlert {
  id: string;
  type: 'warning' | 'error' | 'info' | 'success';
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface PlatformStats {
  totalTenants: number;
  activeTenants: number;
  inactiveTenants: number;
  suspendedTenants: number;
  totalCalls: number;
  totalRevenue: number;
  avgSuccessRate: number;
  systemHealth: 'healthy' | 'degraded' | 'down';
}

// Business type labels
export const businessTypeLabels: Record<Tenant['businessType'], string> = {
  restaurant: 'Restaurant',
  barbershop: 'Barbershop',
  salon: 'Salon',
  hvac: 'HVAC',
  plumber: 'Plumber',
  'auto-repair': 'Auto Repair',
  cleaning: 'Cleaning',
  other: 'Other',
};

// Plan labels
export const planLabels: Record<Tenant['plan'], string> = {
  free: 'Free',
  starter: 'Starter',
  pro: 'Pro',
  enterprise: 'Enterprise',
};

// Mock Tenants
export const mockTenants: Tenant[] = [
  {
    id: 't1',
    businessName: 'Downtown Pizza Co.',
    businessType: 'restaurant',
    phone: '+1 (555) 100-1001',
    email: 'orders@downtownpizza.com',
    address: '123 Main Street, New York, NY 10001',
    status: 'active',
    createdAt: subDays(new Date(), 180).toISOString(),
    lastActiveAt: subMinutes(new Date(), 15).toISOString(),
    totalCalls: 2847,
    totalRevenue: 142350,
    successRate: 94.2,
    avgConfidence: 0.91,
    plan: 'pro',
    adminEmail: 'admin@downtownpizza.com',
    adminName: 'Marco Rossi',
  },
  {
    id: 't2',
    businessName: 'Elite Barber Studio',
    businessType: 'barbershop',
    phone: '+1 (555) 100-1002',
    email: 'book@elitebarber.com',
    address: '456 Oak Avenue, Los Angeles, CA 90001',
    status: 'active',
    createdAt: subDays(new Date(), 120).toISOString(),
    lastActiveAt: subHours(new Date(), 2).toISOString(),
    totalCalls: 1523,
    totalRevenue: 76150,
    successRate: 89.7,
    avgConfidence: 0.88,
    plan: 'starter',
    adminEmail: 'james@elitebarber.com',
    adminName: 'James Wilson',
  },
  {
    id: 't3',
    businessName: 'Glamour Hair Salon',
    businessType: 'salon',
    phone: '+1 (555) 100-1003',
    email: 'appointments@glamourhair.com',
    address: '789 Beverly Blvd, Beverly Hills, CA 90210',
    status: 'active',
    createdAt: subDays(new Date(), 90).toISOString(),
    lastActiveAt: subHours(new Date(), 1).toISOString(),
    totalCalls: 2156,
    totalRevenue: 215600,
    successRate: 92.3,
    avgConfidence: 0.90,
    plan: 'pro',
    adminEmail: 'sarah@glamourhair.com',
    adminName: 'Sarah Chen',
  },
  {
    id: 't4',
    businessName: 'CoolAir HVAC Services',
    businessType: 'hvac',
    phone: '+1 (555) 100-1004',
    email: 'service@coolairhvac.com',
    address: '321 Industrial Way, Chicago, IL 60601',
    status: 'active',
    createdAt: subDays(new Date(), 200).toISOString(),
    lastActiveAt: subHours(new Date(), 4).toISOString(),
    totalCalls: 3421,
    totalRevenue: 512300,
    successRate: 87.5,
    avgConfidence: 0.85,
    plan: 'enterprise',
    adminEmail: 'ops@coolairhvac.com',
    adminName: 'Mike Thompson',
  },
  {
    id: 't5',
    businessName: 'QuickFix Plumbing',
    businessType: 'plumber',
    phone: '+1 (555) 100-1005',
    email: 'help@quickfixplumbing.com',
    address: '555 Water Street, Houston, TX 77001',
    status: 'active',
    createdAt: subDays(new Date(), 150).toISOString(),
    lastActiveAt: subHours(new Date(), 6).toISOString(),
    totalCalls: 1876,
    totalRevenue: 187600,
    successRate: 85.2,
    avgConfidence: 0.83,
    plan: 'pro',
    adminEmail: 'bob@quickfixplumbing.com',
    adminName: 'Bob Martinez',
  },
  {
    id: 't6',
    businessName: 'AutoCare Pro',
    businessType: 'auto-repair',
    phone: '+1 (555) 100-1006',
    email: 'repairs@autocarepro.com',
    address: '888 Mechanic Lane, Detroit, MI 48201',
    status: 'inactive',
    createdAt: subDays(new Date(), 60).toISOString(),
    lastActiveAt: subDays(new Date(), 30).toISOString(),
    totalCalls: 234,
    totalRevenue: 23400,
    successRate: 78.4,
    avgConfidence: 0.79,
    plan: 'free',
    adminEmail: 'john@autocarepro.com',
    adminName: 'John Davis',
  },
  {
    id: 't7',
    businessName: 'Sparkle Cleaning Co.',
    businessType: 'cleaning',
    phone: '+1 (555) 100-1007',
    email: 'clean@sparkleco.com',
    address: '777 Clean Street, Miami, FL 33101',
    status: 'active',
    createdAt: subDays(new Date(), 45).toISOString(),
    lastActiveAt: subMinutes(new Date(), 45).toISOString(),
    totalCalls: 892,
    totalRevenue: 89200,
    successRate: 91.8,
    avgConfidence: 0.89,
    plan: 'starter',
    adminEmail: 'maria@sparkleco.com',
    adminName: 'Maria Garcia',
  },
  {
    id: 't8',
    businessName: 'Sunset Sushi Bar',
    businessType: 'restaurant',
    phone: '+1 (555) 100-1008',
    email: 'orders@sunsetsushi.com',
    address: '999 Sunset Blvd, San Francisco, CA 94102',
    status: 'suspended',
    createdAt: subDays(new Date(), 100).toISOString(),
    lastActiveAt: subDays(new Date(), 15).toISOString(),
    totalCalls: 567,
    totalRevenue: 42525,
    successRate: 82.1,
    avgConfidence: 0.81,
    plan: 'starter',
    adminEmail: 'ken@sunsetsushi.com',
    adminName: 'Ken Tanaka',
  },
];

// Mock Platform Users
export const mockPlatformUsers: PlatformUser[] = [
  ...mockTenants.map((t) => ({
    id: `u-${t.id}-admin`,
    name: t.adminName,
    email: t.adminEmail,
    role: 'admin' as const,
    tenantId: t.id,
    tenantName: t.businessName,
    status: t.status === 'active' ? 'active' as const : 'suspended' as const,
    lastLogin: t.lastActiveAt,
    createdAt: t.createdAt,
  })),
  {
    id: 'u-t1-user1',
    name: 'Tony Soprano',
    email: 'tony@downtownpizza.com',
    role: 'user',
    tenantId: 't1',
    tenantName: 'Downtown Pizza Co.',
    status: 'active',
    lastLogin: subHours(new Date(), 3).toISOString(),
    createdAt: subDays(new Date(), 150).toISOString(),
  },
  {
    id: 'u-t3-user1',
    name: 'Lisa Park',
    email: 'lisa@glamourhair.com',
    role: 'user',
    tenantId: 't3',
    tenantName: 'Glamour Hair Salon',
    status: 'active',
    lastLogin: subHours(new Date(), 5).toISOString(),
    createdAt: subDays(new Date(), 60).toISOString(),
  },
  {
    id: 'u-t4-user1',
    name: 'Dave Smith',
    email: 'dave@coolairhvac.com',
    role: 'user',
    tenantId: 't4',
    tenantName: 'CoolAir HVAC Services',
    status: 'active',
    lastLogin: subHours(new Date(), 8).toISOString(),
    createdAt: subDays(new Date(), 180).toISOString(),
  },
];

// Mock Activity Logs
export const mockActivityLogs: ActivityLog[] = [
  {
    id: 'log1',
    tenantId: 't1',
    tenantName: 'Downtown Pizza Co.',
    action: 'New order placed',
    actionType: 'order',
    details: 'Order #12847 - $45.99',
    createdAt: subMinutes(new Date(), 5).toISOString(),
  },
  {
    id: 'log2',
    tenantId: 't3',
    tenantName: 'Glamour Hair Salon',
    action: 'Appointment booked',
    actionType: 'order',
    details: 'Haircut & Color - Sarah Chen',
    createdAt: subMinutes(new Date(), 12).toISOString(),
  },
  {
    id: 'log3',
    adminUserId: 'admin1',
    adminUserName: 'Platform Admin',
    action: 'Tenant settings updated',
    actionType: 'settings',
    tenantId: 't4',
    tenantName: 'CoolAir HVAC Services',
    details: 'Updated AI confidence threshold to 85%',
    ipAddress: '192.168.1.100',
    createdAt: subMinutes(new Date(), 25).toISOString(),
  },
  {
    id: 'log4',
    tenantId: 't2',
    tenantName: 'Elite Barber Studio',
    action: 'Call completed',
    actionType: 'call',
    details: 'Duration: 3m 42s, Confidence: 92%',
    createdAt: subMinutes(new Date(), 35).toISOString(),
  },
  {
    id: 'log5',
    adminUserId: 'admin1',
    adminUserName: 'Platform Admin',
    action: 'New tenant created',
    actionType: 'create',
    tenantId: 't7',
    tenantName: 'Sparkle Cleaning Co.',
    ipAddress: '192.168.1.100',
    createdAt: subDays(new Date(), 45).toISOString(),
  },
  {
    id: 'log6',
    adminUserId: 'admin1',
    adminUserName: 'Platform Admin',
    action: 'Tenant suspended',
    actionType: 'update',
    tenantId: 't8',
    tenantName: 'Sunset Sushi Bar',
    details: 'Reason: Payment overdue',
    ipAddress: '192.168.1.100',
    createdAt: subDays(new Date(), 15).toISOString(),
  },
  {
    id: 'log7',
    tenantId: 't5',
    tenantName: 'QuickFix Plumbing',
    action: 'Emergency call escalated',
    actionType: 'call',
    details: 'Low confidence - transferred to human',
    createdAt: subHours(new Date(), 2).toISOString(),
  },
  {
    id: 'log8',
    adminUserId: 'admin1',
    adminUserName: 'Platform Admin',
    action: 'Impersonated tenant',
    actionType: 'impersonate',
    tenantId: 't1',
    tenantName: 'Downtown Pizza Co.',
    ipAddress: '192.168.1.100',
    createdAt: subHours(new Date(), 4).toISOString(),
  },
];

// Mock System Alerts
export const mockSystemAlerts: SystemAlert[] = [
  {
    id: 'alert1',
    type: 'warning',
    title: 'High Error Rate Detected',
    message: 'Elite Barber Studio experiencing 15% call failure rate in the last hour.',
    isRead: false,
    createdAt: subMinutes(new Date(), 30).toISOString(),
  },
  {
    id: 'alert2',
    type: 'info',
    title: 'New Tenant Signup',
    message: 'Sparkle Cleaning Co. has registered and completed onboarding.',
    isRead: true,
    createdAt: subHours(new Date(), 2).toISOString(),
  },
  {
    id: 'alert3',
    type: 'error',
    title: 'Payment Failed',
    message: 'Sunset Sushi Bar payment declined. Account suspended.',
    isRead: false,
    createdAt: subDays(new Date(), 15).toISOString(),
  },
  {
    id: 'alert4',
    type: 'success',
    title: 'System Maintenance Complete',
    message: 'Scheduled maintenance completed successfully. All systems operational.',
    isRead: true,
    createdAt: subDays(new Date(), 3).toISOString(),
  },
];

// Platform Stats
export const getPlatformStats = (): PlatformStats => {
  const activeTenants = mockTenants.filter((t) => t.status === 'active').length;
  const inactiveTenants = mockTenants.filter((t) => t.status === 'inactive').length;
  const suspendedTenants = mockTenants.filter((t) => t.status === 'suspended').length;
  const totalCalls = mockTenants.reduce((sum, t) => sum + t.totalCalls, 0);
  const totalRevenue = mockTenants.reduce((sum, t) => sum + t.totalRevenue, 0);
  const avgSuccessRate =
    mockTenants.reduce((sum, t) => sum + t.successRate, 0) / mockTenants.length;

  return {
    totalTenants: mockTenants.length,
    activeTenants,
    inactiveTenants,
    suspendedTenants,
    totalCalls,
    totalRevenue,
    avgSuccessRate,
    systemHealth: 'healthy',
  };
};

// Generate tenant growth data
export const generateTenantGrowthData = (months: number = 12) => {
  const data = [];
  let cumulative = 0;

  for (let i = months - 1; i >= 0; i--) {
    const date = subDays(new Date(), i * 30);
    const newTenants = Math.floor(Math.random() * 5) + 1;
    cumulative += newTenants;

    data.push({
      date: format(date, 'MMM yyyy'),
      newTenants,
      totalTenants: cumulative,
    });
  }

  return data;
};

// Generate platform call volume data
export const generatePlatformCallVolumeData = (days: number = 30) => {
  const data = [];

  for (let i = days - 1; i >= 0; i--) {
    const date = subDays(new Date(), i);
    const isWeekend = date.getDay() === 0 || date.getDay() === 6;
    const baseCalls = isWeekend ? 150 : 120;
    const calls = baseCalls + Math.floor(Math.random() * 80);

    data.push({
      date: format(date, 'MMM dd'),
      calls,
      revenue: calls * (35 + Math.random() * 25),
    });
  }

  return data;
};

// Generate revenue by tenant type
export const generateRevenueByTenantType = () => {
  const types: Tenant['businessType'][] = [
    'restaurant',
    'barbershop',
    'salon',
    'hvac',
    'plumber',
    'auto-repair',
    'cleaning',
  ];

  return types.map((type) => {
    const tenants = mockTenants.filter((t) => t.businessType === type);
    return {
      type: businessTypeLabels[type],
      revenue: tenants.reduce((sum, t) => sum + t.totalRevenue, 0),
      count: tenants.length,
    };
  });
};

// Top performing tenants
export const getTopPerformingTenants = (limit: number = 5) => {
  return [...mockTenants]
    .filter((t) => t.status === 'active')
    .sort((a, b) => b.totalRevenue - a.totalRevenue)
    .slice(0, limit);
};
