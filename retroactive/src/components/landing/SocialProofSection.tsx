import { useEffect, useRef } from 'react';
import { PhoneOff, Phone, CheckCircle2 } from 'lucide-react';

const logos = [
  { name: 'Downtown Pizza', initials: 'DP' },
  { name: 'Fresh Bites', initials: 'FB' },
  { name: 'Urban Eats', initials: 'UE' },
  { name: 'The Kitchen', initials: 'TK' },
  { name: 'Gourmet Hub', initials: 'GH' },
  { name: 'Quick Serve', initials: 'QS' },
];

export function SocialProofSection() {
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
    <section ref={sectionRef} className="py-12 md:py-16 bg-background border-b border-border/50">
      <div className="container mx-auto px-4 md:px-6 max-w-landing">
        <div className="text-center mb-10">
          <p className="reveal text-sm font-medium text-muted-foreground uppercase tracking-wider">
            Trusted by 200+ Restaurants Nationwide
          </p>
        </div>

        {/* Logo Grid */}
        <div className="reveal grid grid-cols-3 md:grid-cols-6 gap-8 md:gap-12 items-center justify-center mb-10">
          {logos.map((logo, index) => (
            <div
              key={logo.name}
              className="flex items-center justify-center group cursor-pointer"
              style={{ animationDelay: `${index * 50}ms` }}
            >
              <div className="flex items-center gap-2 opacity-40 hover:opacity-100 transition-all duration-300 grayscale hover:grayscale-0">
                <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center">
                  <span className="font-bold text-sm text-muted-foreground group-hover:text-primary transition-colors">
                    {logo.initials}
                  </span>
                </div>
                <span className="hidden sm:block text-sm font-medium text-muted-foreground group-hover:text-foreground transition-colors">
                  {logo.name}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Before/After Comparison */}
        <div className="reveal grid md:grid-cols-2 gap-4 lg:gap-6">
          <div className="bg-destructive/5 rounded-xl p-4 md:p-5 border border-destructive/20">
            <div className="flex items-center gap-2 mb-3">
              <PhoneOff className="w-4 h-4 text-destructive" />
              <h3 className="font-semibold text-sm text-destructive">Without RetroActive</h3>
            </div>
            <ul className="space-y-2">
              {[
                'Missed calls = lost revenue',
                'Staff distracted from in-store service',
                'No orders after hours',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2 text-muted-foreground text-sm">
                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-destructive flex-shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-success/5 rounded-xl p-4 md:p-5 border border-success/20">
            <div className="flex items-center gap-2 mb-3">
              <Phone className="w-4 h-4 text-success" />
              <h3 className="font-semibold text-sm text-success">With RetroActive</h3>
            </div>
            <ul className="space-y-2">
              {[
                'Every call answered in under 3 seconds',
                'Staff focused on in-person customers',
                'Revenue 24/7, even at 2 AM',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2 text-sm">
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
