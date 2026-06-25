import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Phone, TrendingUp, Clock, Users, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

const metrics = [
  { icon: Phone, value: '147', label: 'Calls Today', change: '+23%' },
  { icon: TrendingUp, value: '$4,840', label: 'Revenue', change: '+50%' },
  { icon: Clock, value: '8.5h', label: 'Hours Saved', change: 'Today' },
  { icon: Users, value: '98%', label: 'Satisfaction', change: '+5%' },
];

export function DashboardPreviewSection() {
  const sectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
          }
        });
      },
      { threshold: 0.1, rootMargin: '-50px' }
    );

    const elements = sectionRef.current?.querySelectorAll('.reveal');
    elements?.forEach((el) => observer.observe(el));

    return () => observer.disconnect();
  }, []);

  return (
    <section ref={sectionRef} className="py-20 md:py-28 bg-muted/30 relative overflow-hidden">
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute top-1/2 left-1/4 w-[500px] h-[500px] bg-primary/5 rounded-full blur-[120px] opacity-30" />
        <div className="absolute bottom-0 right-1/3 w-[400px] h-[400px] bg-primary/3 rounded-full blur-[100px] opacity-25" />
      </div>

      <div className="container mx-auto px-4 md:px-6 max-w-landing relative">
        <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">
          <div className="reveal">
            <h2 className="text-3xl md:text-4xl lg:text-display-sm font-bold tracking-tight mb-4 text-foreground">
              See Your Performance{' '}
              <span className="text-primary">in Real-Time</span>
            </h2>
            <p className="text-lg text-muted-foreground mb-8 leading-relaxed">
              Track every call, order, and customer interaction. Get insights that help you grow your business.
            </p>

            <div className="grid grid-cols-2 gap-4 mb-8">
              {metrics.map((metric) => (
                <div key={metric.label} className="bg-card rounded-xl p-4 border border-border shadow-natural">
                  <div className="flex items-center gap-2 mb-2">
                    <metric.icon className="w-4 h-4 text-primary" />
                    <span className="text-xs text-muted-foreground">{metric.label}</span>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-bold text-foreground">{metric.value}</span>
                    <span className="text-xs text-success">{metric.change}</span>
                  </div>
                </div>
              ))}
            </div>

            <Link to="/login">
              <Button size="lg" className="gradient-primary text-primary-foreground shadow-button hover:shadow-deep transition-all px-8 h-14 text-base font-semibold group">
                Access Your Dashboard
                <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
              </Button>
            </Link>
          </div>

          <div className="reveal relative">
            <div className="absolute inset-0 gradient-primary rounded-3xl blur-3xl opacity-10 scale-110" />

            <div className="relative rounded-2xl border border-border bg-card overflow-hidden shadow-premium">
              <div className="flex items-center gap-2 px-4 py-3 border-b border-border bg-muted/50">
                <div className="flex gap-1.5">
                  <div className="w-3 h-3 rounded-full bg-destructive/60" />
                  <div className="w-3 h-3 rounded-full bg-warning/60" />
                  <div className="w-3 h-3 rounded-full bg-success/60" />
                </div>
              </div>

              <div className="p-4 space-y-4">
                <div className="h-32 bg-muted/30 rounded-xl border border-border p-4 flex items-end justify-between gap-2">
                  {[40, 65, 45, 80, 55, 90, 70].map((height, i) => (
                    <div
                      key={i}
                      className="flex-1 rounded-t gradient-primary opacity-80"
                      style={{ height: `${height}%` }}
                    />
                  ))}
                </div>

                <div className="space-y-2">
                  {[
                    { name: 'John D.', order: 'Large Pepperoni', amount: '$24.99', status: 'Completed' },
                    { name: 'Sarah M.', order: '2x Margherita', amount: '$35.98', status: 'Completed' },
                    { name: 'Mike T.', order: 'Family Combo', amount: '$52.00', status: 'In Progress' },
                  ].map((call, i) => (
                    <div key={i} className="flex items-center justify-between p-3 bg-muted/30 rounded-lg border border-border">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-xs font-medium text-primary">
                          {call.name.split(' ').map(n => n[0]).join('')}
                        </div>
                        <div>
                          <p className="text-sm font-medium text-foreground">{call.name}</p>
                          <p className="text-xs text-muted-foreground">{call.order}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-medium text-foreground">{call.amount}</p>
                        <p className={`text-xs ${call.status === 'Completed' ? 'text-success' : 'text-warning'}`}>{call.status}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
