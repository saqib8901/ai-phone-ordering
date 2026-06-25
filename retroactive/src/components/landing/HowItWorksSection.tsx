import { useEffect, useRef } from 'react';
import { Phone, Brain, Zap, CheckCircle, ArrowRight } from 'lucide-react';

const steps = [
  {
    icon: Phone,
    step: '01',
    title: 'Setup in 30 Minutes',
    description: 'Connect your phone number and upload your menu. Our wizard guides you through every step.',
  },
  {
    icon: Brain,
    step: '02',
    title: 'AI Learns Your Business',
    description: 'Our AI understands your menu, pricing, policies, and brand voice automatically.',
  },
  {
    icon: Zap,
    step: '03',
    title: 'Customers Call & Order',
    description: 'AI answers calls, takes orders accurately, and confirms all details with customers.',
  },
  {
    icon: CheckCircle,
    step: '04',
    title: 'Orders Flow to Your System',
    description: 'Orders integrate with your POS or print automatically. No manual entry needed.',
  },
];

export function HowItWorksSection() {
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
    <section id="how-it-works" ref={sectionRef} className="py-20 md:py-28 bg-background">
      <div className="container mx-auto px-4 md:px-6 max-w-landing">
        {/* Section Header */}
        <div className="text-center max-w-2xl mx-auto mb-14 md:mb-16">
          <h2 className="reveal text-3xl md:text-4xl lg:text-display-sm font-bold tracking-tight mb-4 text-foreground">
            Get Started in <span className="text-primary">4 Simple Steps</span>
          </h2>
          <p className="reveal text-lg text-muted-foreground">
            From signup to your first AI-handled call in under 30 minutes
          </p>
        </div>

        {/* Steps Timeline */}
        <div className="reveal relative">
          {/* Connection Line - Desktop */}
          <div className="hidden lg:block absolute top-20 left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-border to-transparent" />
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
            {steps.map((step, index) => (
              <div key={step.title} className="relative">
                {/* Step Card */}
                <div className="bg-card rounded-2xl border border-border/50 p-6 text-center shadow-natural card-hover h-full">
                  {/* Step Number */}
                  <div className="inline-flex items-center justify-center w-12 h-12 rounded-full gradient-primary text-primary-foreground text-lg font-bold mb-5 shadow-button">
                    {step.step}
                  </div>
                  
                  {/* Icon */}
                  <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-5">
                    <step.icon className="w-7 h-7 text-primary" />
                  </div>

                  {/* Content */}
                  <h3 className="text-lg font-bold mb-3">{step.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{step.description}</p>
                </div>

                {/* Arrow for desktop */}
                {index < steps.length - 1 && (
                  <div className="hidden lg:flex absolute top-20 -right-4 z-10 w-8 h-8 rounded-full bg-background border border-border items-center justify-center">
                    <ArrowRight className="w-4 h-4 text-primary" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}