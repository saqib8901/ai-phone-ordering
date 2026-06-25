import { useEffect, useRef } from 'react';
import { CheckCircle } from 'lucide-react';
import { DemoLeadCapture } from './DemoLeadCapture';

export function CTASection() {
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
    <section ref={sectionRef} className="py-20 md:py-28 bg-gradient-to-b from-primary/5 to-background relative overflow-hidden">
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute top-0 left-1/3 w-[600px] h-[600px] bg-primary/5 rounded-full blur-[150px] opacity-25" />
        <div className="absolute bottom-0 right-1/4 w-[500px] h-[500px] bg-primary/3 rounded-full blur-[120px] opacity-20" />
      </div>

      <div className="container mx-auto px-4 md:px-6 max-w-landing relative">
        <div className="reveal text-center max-w-2xl mx-auto">
          <h2 className="text-3xl md:text-4xl lg:text-display-sm font-bold text-foreground mb-4">
            Ready to Stop Missing Calls?
          </h2>

          <p className="text-lg md:text-xl text-muted-foreground mb-8">
            Get a free demo call in 60 seconds. No credit card required.
          </p>

          <DemoLeadCapture variant="mini" />

          <div className="flex flex-wrap justify-center gap-6 mt-8 text-sm text-muted-foreground">
            <div className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-success" />
              <span>30-minute setup</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-success" />
              <span>No credit card required</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-success" />
              <span>Cancel anytime</span>
            </div>
          </div>

          <p className="mt-8 text-muted-foreground/70 text-sm">
            Join 200+ restaurants increasing revenue with AI
          </p>
        </div>
      </div>
    </section>
  );
}
