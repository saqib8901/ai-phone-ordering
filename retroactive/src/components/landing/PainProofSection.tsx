import { useEffect, useRef } from 'react';
import { PhoneOff, Clock, TrendingDown, CheckCircle2, Phone, TrendingUp } from 'lucide-react';

export function PainProofSection() {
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
    <section ref={sectionRef} className="py-12 md:py-16 border-y border-border/50 bg-muted/20">
      <div className="container mx-auto px-4 md:px-6">
        <div className="grid md:grid-cols-2 gap-6 lg:gap-10">
          {/* Pain Points */}
          <div className="reveal bg-destructive/5 rounded-2xl p-5 md:p-6 border border-destructive/20">
            <div className="flex items-center gap-2 mb-4">
              <PhoneOff className="w-5 h-5 text-destructive" />
              <h3 className="font-semibold text-destructive">Without AI Phone</h3>
            </div>
            <ul className="space-y-2.5">
              {[
                'Missed calls = lost revenue',
                'Staff distracted from in-store service',
                'No orders after hours',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-muted-foreground text-sm">
                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-destructive flex-shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Proof Points */}
          <div className="reveal bg-success/5 rounded-2xl p-5 md:p-6 border border-success/20">
            <div className="flex items-center gap-2 mb-4">
              <Phone className="w-5 h-5 text-success" />
              <h3 className="font-semibold text-success">With AI Phone</h3>
            </div>
            <ul className="space-y-2.5">
              {[
                'Every call answered in under 3 seconds',
                'Staff focused on in-person customers',
                'Revenue 24/7, even at 2 AM',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-sm">
                  <CheckCircle2 className="w-4 h-4 text-success flex-shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
