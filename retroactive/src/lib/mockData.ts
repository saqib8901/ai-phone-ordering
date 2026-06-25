import { addDays, subDays, format, subHours } from 'date-fns';

// Types
export interface Service {
  id: string;
  name: string;
  description: string;
  price: number;
  category: string;
  duration?: number; // in minutes
  isAvailable: boolean;
  imageUrl?: string;
  createdAt: string;
}

export interface Call {
  id: string;
  callSid: string;
  customerPhone: string;
  customerName?: string;
  status: 'completed' | 'failed' | 'escalated' | 'in-progress';
  confidence: number;
  duration: number; // in seconds
  transcript?: string;
  order?: Order;
  createdAt: string;
}

export interface Order {
  id: string;
  customerPhone: string;
  customerName?: string;
  customerEmail?: string;
  items: OrderItem[];
  total: number;
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled';
  deliveryMethod: 'pickup' | 'delivery' | 'appointment' | 'on-site';
  scheduledAt?: string;
  address?: string;
  notes?: string;
  createdAt: string;
}

export interface OrderItem {
  id: string;
  name: string;
  quantity: number;
  price: number;
  duration?: number;
  modifications?: string[];
}

export interface DailyStats {
  date: string;
  calls: number;
  revenue: number;
  successRate: number;
  avgConfidence: number;
  upsellRate: number;
  upsellRevenue: number;
}

export interface HourlyStats {
  hour: number;
  calls: number;
}

// Service categories
export const serviceCategories = [
  { id: 'all', label: 'All' },
  { id: 'main', label: 'Main' },
  { id: 'appetizer', label: 'Appetizers' },
  { id: 'dessert', label: 'Desserts' },
  { id: 'beverage', label: 'Beverages' },
  { id: 'side', label: 'Sides' },
  { id: 'haircut', label: 'Haircuts' },
  { id: 'color', label: 'Color' },
  { id: 'treatment', label: 'Treatment' },
  { id: 'styling', label: 'Styling' },
  { id: 'repair', label: 'Repair' },
  { id: 'installation', label: 'Installation' },
  { id: 'maintenance', label: 'Maintenance' },
];

// Duration options in minutes
export const durationOptions = [
  { value: 15, label: '15 min' },
  { value: 30, label: '30 min' },
  { value: 45, label: '45 min' },
  { value: 60, label: '1 hour' },
  { value: 90, label: '1.5 hours' },
  { value: 120, label: '2 hours' },
  { value: 180, label: '3 hours' },
  { value: 240, label: '4 hours' },
];

// Mock Services
export const mockServices: Service[] = [
  {
    id: '1',
    name: 'Margherita Pizza',
    description: 'Fresh tomatoes, mozzarella cheese, and basil on a crispy crust',
    price: 14.99,
    category: 'main',
    isAvailable: true,
    createdAt: subDays(new Date(), 30).toISOString(),
  },
  {
    id: '2',
    name: 'Pepperoni Pizza',
    description: 'Classic pepperoni with melted mozzarella cheese',
    price: 16.99,
    category: 'main',
    isAvailable: true,
    createdAt: subDays(new Date(), 28).toISOString(),
  },
  {
    id: '3',
    name: 'Caesar Salad',
    description: 'Romaine lettuce, parmesan, croutons with caesar dressing',
    price: 9.99,
    category: 'appetizer',
    isAvailable: true,
    createdAt: subDays(new Date(), 25).toISOString(),
  },
  {
    id: '4',
    name: 'Garlic Bread',
    description: 'Toasted bread with garlic butter and herbs',
    price: 5.99,
    category: 'side',
    isAvailable: true,
    createdAt: subDays(new Date(), 22).toISOString(),
  },
  {
    id: '5',
    name: 'Tiramisu',
    description: 'Classic Italian coffee-flavored dessert',
    price: 7.99,
    category: 'dessert',
    isAvailable: true,
    createdAt: subDays(new Date(), 20).toISOString(),
  },
  {
    id: '6',
    name: 'Coca Cola',
    description: 'Classic refreshing cola drink',
    price: 2.99,
    category: 'beverage',
    isAvailable: true,
    createdAt: subDays(new Date(), 18).toISOString(),
  },
  {
    id: '7',
    name: 'Pasta Carbonara',
    description: 'Creamy pasta with bacon and parmesan',
    price: 15.99,
    category: 'main',
    isAvailable: false,
    createdAt: subDays(new Date(), 15).toISOString(),
  },
  {
    id: '8',
    name: 'Bruschetta',
    description: 'Toasted bread topped with tomatoes and basil',
    price: 8.99,
    category: 'appetizer',
    isAvailable: true,
    createdAt: subDays(new Date(), 10).toISOString(),
  },
];

// Mock Calls
export const mockCalls: Call[] = [
  {
    id: '1',
    callSid: 'CA001',
    customerPhone: '+1 (555) 123-4567',
    customerName: 'John Smith',
    status: 'completed',
    confidence: 0.94,
    duration: 185,
    transcript: `Customer: Hi, I'd like to order a large pepperoni pizza please.
AI: Great choice! Would you like any sides or drinks with that?
Customer: Yes, add garlic bread and a Coca Cola.
AI: Perfect! That's one large pepperoni pizza, garlic bread, and a Coca Cola. Your total is $25.97. Will this be for pickup or delivery?
Customer: Pickup please.
AI: Excellent! Your order will be ready in 25 minutes. Thank you!`,
    order: {
      id: 'O001',
      customerPhone: '+1 (555) 123-4567',
      customerName: 'John Smith',
      items: [
        { id: 'i1', name: 'Pepperoni Pizza', quantity: 1, price: 16.99 },
        { id: 'i2', name: 'Garlic Bread', quantity: 1, price: 5.99 },
        { id: 'i3', name: 'Coca Cola', quantity: 1, price: 2.99 },
      ],
      total: 25.97,
      status: 'completed',
      deliveryMethod: 'pickup',
      createdAt: subHours(new Date(), 1).toISOString(),
    },
    createdAt: subHours(new Date(), 1).toISOString(),
  },
  {
    id: '2',
    callSid: 'CA002',
    customerPhone: '+1 (555) 987-6543',
    customerName: 'Sarah Johnson',
    status: 'completed',
    confidence: 0.89,
    duration: 245,
    transcript: `Customer: Hello, I need to place a delivery order.
AI: Of course! What would you like to order today?
Customer: I'll take two margherita pizzas and a tiramisu.
AI: Two margherita pizzas and one tiramisu. Anything else?
Customer: No, that's all.
AI: Your total is $37.97. May I have your delivery address?
Customer: 456 Oak Street, Apartment 2B.
AI: Order confirmed for delivery to 456 Oak Street, Apt 2B. Estimated delivery time is 40 minutes.`,
    order: {
      id: 'O002',
      customerPhone: '+1 (555) 987-6543',
      customerName: 'Sarah Johnson',
      items: [
        { id: 'i4', name: 'Margherita Pizza', quantity: 2, price: 29.98 },
        { id: 'i5', name: 'Tiramisu', quantity: 1, price: 7.99 },
      ],
      total: 37.97,
      status: 'confirmed',
      deliveryMethod: 'delivery',
      address: '456 Oak Street, Apartment 2B',
      createdAt: subHours(new Date(), 3).toISOString(),
    },
    createdAt: subHours(new Date(), 3).toISOString(),
  },
  {
    id: '3',
    callSid: 'CA003',
    customerPhone: '+1 (555) 456-7890',
    status: 'failed',
    confidence: 0.42,
    duration: 65,
    transcript: `Customer: [unclear audio] ... pizza ...
AI: I'm sorry, I'm having difficulty understanding. Could you please repeat that?
Customer: [background noise]
AI: I apologize for the inconvenience. Let me transfer you to a team member who can assist you better.`,
    createdAt: subHours(new Date(), 5).toISOString(),
  },
  {
    id: '4',
    callSid: 'CA004',
    customerPhone: '+1 (555) 321-0987',
    customerName: 'Mike Davis',
    status: 'escalated',
    confidence: 0.68,
    duration: 120,
    transcript: `Customer: I have a complaint about my last order. The pizza was cold when it arrived.
AI: I'm very sorry to hear that. I understand your frustration. Let me connect you with a manager who can help resolve this issue and ensure you're taken care of.
Customer: Thank you, I appreciate that.`,
    createdAt: subHours(new Date(), 8).toISOString(),
  },
  {
    id: '5',
    callSid: 'CA005',
    customerPhone: '+1 (555) 111-2222',
    customerName: 'Emily Chen',
    status: 'completed',
    confidence: 0.96,
    duration: 155,
    order: {
      id: 'O003',
      customerPhone: '+1 (555) 111-2222',
      customerName: 'Emily Chen',
      items: [
        { id: 'i6', name: 'Caesar Salad', quantity: 2, price: 19.98 },
        { id: 'i7', name: 'Bruschetta', quantity: 1, price: 8.99 },
        { id: 'i8', name: 'Coca Cola', quantity: 2, price: 5.98 },
      ],
      total: 34.95,
      status: 'completed',
      deliveryMethod: 'pickup',
      createdAt: subHours(new Date(), 24).toISOString(),
    },
    createdAt: subHours(new Date(), 24).toISOString(),
  },
  {
    id: '6',
    callSid: 'CA006',
    customerPhone: '+1 (555) 333-4444',
    customerName: 'Robert Wilson',
    status: 'completed',
    confidence: 0.91,
    duration: 210,
    order: {
      id: 'O004',
      customerPhone: '+1 (555) 333-4444',
      customerName: 'Robert Wilson',
      items: [
        { id: 'i9', name: 'Pepperoni Pizza', quantity: 3, price: 50.97 },
        { id: 'i10', name: 'Garlic Bread', quantity: 2, price: 11.98 },
        { id: 'i11', name: 'Tiramisu', quantity: 3, price: 23.97 },
      ],
      total: 86.92,
      status: 'completed',
      deliveryMethod: 'delivery',
      address: '789 Pine Avenue',
      createdAt: subHours(new Date(), 28).toISOString(),
    },
    createdAt: subHours(new Date(), 28).toISOString(),
  },
  {
    id: '7',
    callSid: 'CA007',
    customerPhone: '+1 (555) 555-6666',
    status: 'in-progress',
    confidence: 0.85,
    duration: 45,
    createdAt: new Date().toISOString(),
  },
];

// Mock Orders (extracted from calls + additional)
export const mockOrders: Order[] = [
  ...mockCalls.filter(c => c.order).map(c => c.order!),
  {
    id: 'O005',
    customerPhone: '+1 (555) 777-8888',
    customerName: 'Lisa Anderson',
    items: [
      { id: 'i12', name: 'Margherita Pizza', quantity: 1, price: 14.99 },
      { id: 'i13', name: 'Caesar Salad', quantity: 1, price: 9.99 },
    ],
    total: 24.98,
    status: 'pending',
    deliveryMethod: 'appointment',
    scheduledAt: addDays(new Date(), 1).toISOString(),
    createdAt: subHours(new Date(), 2).toISOString(),
  },
  {
    id: 'O006',
    customerPhone: '+1 (555) 999-0000',
    customerName: 'David Thompson',
    items: [
      { id: 'i14', name: 'Pasta Carbonara', quantity: 2, price: 31.98 },
      { id: 'i15', name: 'Bruschetta', quantity: 2, price: 17.98 },
      { id: 'i16', name: 'Coca Cola', quantity: 4, price: 11.96 },
    ],
    total: 61.92,
    status: 'confirmed',
    deliveryMethod: 'delivery',
    address: '321 Maple Lane',
    createdAt: subHours(new Date(), 4).toISOString(),
  },
];

// Generate daily stats for the last 30 days
export const generateDailyStats = (days: number = 30): DailyStats[] => {
  const stats: DailyStats[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = subDays(new Date(), i);
    const baseCalls = 15 + Math.floor(Math.random() * 20);
    const isWeekend = date.getDay() === 0 || date.getDay() === 6;
    const calls = isWeekend ? Math.floor(baseCalls * 1.3) : baseCalls;
    const upsellRate = 25 + Math.random() * 35; // 25-60% upsell rate
    const baseRevenue = calls * (40 + Math.random() * 30);
    const upsellRevenue = baseRevenue * (upsellRate / 100) * 0.3; // Upsells contribute ~30% extra on average
    
    stats.push({
      date: format(date, 'yyyy-MM-dd'),
      calls,
      revenue: baseRevenue + upsellRevenue,
      successRate: 75 + Math.random() * 20,
      avgConfidence: 0.8 + Math.random() * 0.15,
      upsellRate,
      upsellRevenue,
    });
  }
  return stats;
};

// Generate hourly stats
export const generateHourlyStats = (): HourlyStats[] => {
  const stats: HourlyStats[] = [];
  const peakHours = [11, 12, 13, 17, 18, 19, 20];
  
  for (let hour = 0; hour < 24; hour++) {
    const isPeak = peakHours.includes(hour);
    const baseCalls = isPeak ? 8 + Math.floor(Math.random() * 12) : 2 + Math.floor(Math.random() * 5);
    stats.push({ hour, calls: baseCalls });
  }
  return stats;
};

// Dashboard stats
export const getDashboardStats = () => {
  const completedCalls = mockCalls.filter(c => c.status === 'completed');
  const totalRevenue = mockOrders.reduce((sum, o) => sum + o.total, 0);
  const dailyStats = generateDailyStats(30);
  const avgUpsellRate = dailyStats.reduce((sum, d) => sum + d.upsellRate, 0) / dailyStats.length;
  const totalUpsellRevenue = dailyStats.reduce((sum, d) => sum + d.upsellRevenue, 0);
  
  return {
    totalCalls: mockCalls.length,
    completedCalls: completedCalls.length,
    failedCalls: mockCalls.filter(c => c.status === 'failed').length,
    escalatedCalls: mockCalls.filter(c => c.status === 'escalated').length,
    inProgressCalls: mockCalls.filter(c => c.status === 'in-progress').length,
    successRate: (completedCalls.length / mockCalls.length) * 100,
    conversionRate: (mockOrders.length / mockCalls.length) * 100,
    totalRevenue,
    avgOrderValue: totalRevenue / mockOrders.length,
    avgConfidence: completedCalls.reduce((sum, c) => sum + c.confidence, 0) / completedCalls.length,
    upsellRate: avgUpsellRate,
    upsellRevenue: totalUpsellRevenue,
  };
};

// Top services
export const getTopServices = () => {
  const serviceCount: Record<string, { name: string; count: number; revenue: number }> = {};
  
  mockOrders.forEach(order => {
    order.items.forEach(item => {
      if (!serviceCount[item.name]) {
        serviceCount[item.name] = { name: item.name, count: 0, revenue: 0 };
      }
      serviceCount[item.name].count += item.quantity;
      serviceCount[item.name].revenue += item.price;
    });
  });
  
  return Object.values(serviceCount)
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);
};

// Call status distribution
export const getCallStatusDistribution = () => {
  const statusCount = {
    completed: mockCalls.filter(c => c.status === 'completed').length,
    failed: mockCalls.filter(c => c.status === 'failed').length,
    escalated: mockCalls.filter(c => c.status === 'escalated').length,
    'in-progress': mockCalls.filter(c => c.status === 'in-progress').length,
  };
  
  return Object.entries(statusCount).map(([status, count]) => ({
    status,
    count,
    percentage: (count / mockCalls.length) * 100,
  }));
};
