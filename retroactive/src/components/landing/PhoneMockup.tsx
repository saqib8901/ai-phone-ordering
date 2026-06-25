import { Phone, TrendingUp, Clock, Users } from 'lucide-react';

const metrics = [
  { icon: Phone, value: '147', label: 'Calls Today', change: '+23%' },
  { icon: TrendingUp, value: '$4,840', label: 'Revenue', change: '+50%' },
  { icon: Clock, value: '8.5h', label: 'Hours Saved', change: 'Today' },
  { icon: Users, value: '98%', label: 'Satisfaction', change: '+5%' },
];

const recentOrders = [
  { name: 'John D.', order: 'Large Pepperoni', amount: '$24.99', status: 'Completed' },
  { name: 'Sarah M.', order: '2x Margherita', amount: '$35.98', status: 'Completed' },
  { name: 'Mike T.', order: 'Family Combo', amount: '$52.00', status: 'In Progress' },
];

export function PhoneMockup() {
  return (
    <div className="relative mx-auto w-[280px] md:w-[320px]">
      {/* Phone Frame */}
      <div className="relative rounded-[2.5rem] border-[6px] border-foreground/90 bg-card shadow-premium overflow-hidden">
        {/* Notch */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-28 h-6 bg-foreground/90 rounded-b-2xl z-10" />

        {/* Screen Content */}
        <div className="pt-8 pb-4 px-3">
          {/* Status Bar */}
          <div className="flex items-center justify-between px-2 mb-3">
            <span className="text-[10px] font-semibold text-foreground">4:03</span>
            <div className="flex items-center gap-1">
              <div className="w-3 h-2 border border-foreground/60 rounded-sm">
                <div className="w-2 h-1 bg-success rounded-sm m-[1px]" />
              </div>
            </div>
          </div>

          {/* App Header */}
          <div className="flex items-center gap-2 px-2 mb-3">
            <div className="w-6 h-6 rounded-lg gradient-primary flex items-center justify-center">
              <Phone className="w-3 h-3 text-primary-foreground" />
            </div>
            <span className="text-xs font-bold text-foreground">RetroActive</span>
            <span className="ml-auto text-[9px] bg-success/20 text-success px-1.5 py-0.5 rounded-full font-medium">
              Active
            </span>
          </div>

          {/* Greeting */}
          <div className="px-2 mb-3">
            <p className="text-sm font-bold text-foreground">Good afternoon, John</p>
            <p className="text-[10px] text-muted-foreground">Monday 4:03 PM</p>
          </div>

          {/* Metrics Grid */}
          <div className="grid grid-cols-2 gap-1.5 mb-3">
            {metrics.map((metric) => (
              <div key={metric.label} className="bg-muted/50 rounded-lg p-2 border border-border/50">
                <div className="flex items-center gap-1 mb-1">
                  <metric.icon className="w-2.5 h-2.5 text-primary" />
                  <span className="text-[8px] text-muted-foreground">{metric.label}</span>
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-sm font-bold text-foreground">{metric.value}</span>
                  <span className="text-[8px] text-success">{metric.change}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Mini Chart */}
          <div className="h-16 bg-muted/30 rounded-lg border border-border/50 p-2 mb-3 flex items-end justify-between gap-1">
            {[40, 65, 45, 80, 55, 90, 70].map((height, i) => (
              <div
                key={i}
                className="flex-1 rounded-t gradient-primary opacity-80"
                style={{ height: `${height}%` }}
              />
            ))}
          </div>

          {/* Recent Orders */}
          <div className="space-y-1.5">
            {recentOrders.map((order, i) => (
              <div key={i} className="flex items-center justify-between p-2 bg-muted/30 rounded-lg border border-border/50">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center text-[8px] font-medium text-primary">
                    {order.name.split(' ').map(n => n[0]).join('')}
                  </div>
                  <div>
                    <p className="text-[10px] font-medium text-foreground">{order.name}</p>
                    <p className="text-[8px] text-muted-foreground">{order.order}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-medium text-foreground">{order.amount}</p>
                  <p className={`text-[8px] ${order.status === 'Completed' ? 'text-success' : 'text-warning'}`}>
                    {order.status}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Home Indicator */}
      <div className="absolute bottom-2 left-1/2 -translate-x-1/2 w-24 h-1 bg-foreground/30 rounded-full" />
    </div>
  );
}
