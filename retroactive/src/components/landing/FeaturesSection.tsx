import { useEffect, useRef } from 'react';
import { Phone, TrendingUp, Clock, CheckCircle } from 'lucide-react';
const features = [{
  icon: Phone,
  iconBg: 'bg-success/10',
  iconColor: 'text-success',
  title: '24/7 Availability',
  subtitle: 'Never Miss a Call',
  description: 'AI answers every call instantly, even during rush hours. No more busy signals or voicemail.',
  metric: '99.9%',
  metricLabel: 'answer rate'
}, {
  icon: TrendingUp,
  iconBg: 'bg-primary/10',
  iconColor: 'text-primary',
  title: '50% More Orders',
  subtitle: 'Increase Revenue',
  description: 'Capture every ordering opportunity. Customers get instant responses, leading to higher conversion.',
  metric: '+50%',
  metricLabel: 'revenue increase'
}, {
  icon: Clock,
  iconBg: 'bg-warning/10',
  iconColor: 'text-warning',
  title: '200+ Hours Saved Monthly',
  subtitle: 'Save Time & Money',
  description: 'Eliminate manual phone order-taking. Staff focuses on in-person customers and food quality.',
  metric: '200+',
  metricLabel: 'hours saved/month'
}];
export function FeaturesSection() {
  const sectionRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
        }
      });
    }, {
      threshold: 0.1,
      rootMargin: '-50px'
    });
    const elements = sectionRef.current?.querySelectorAll('.reveal');
    elements?.forEach(el => observer.observe(el));
    return () => observer.disconnect();
  }, []);
  return <section id="features" ref={sectionRef} className="py-20 md:py-28 bg-light-section">
      <div className="container mx-auto px-4 md:px-6 max-w-landing">
        {/* Section Header */}
        <div className="text-center max-w-2xl mx-auto mb-14 md:mb-16">
          <h2 className="reveal md:text-4xl lg:text-display-sm font-bold tracking-tight mb-4 text-foreground text-5xl">
            Everything You Need to
            <span className="text-primary block">Automate Phone Orders</span>
          </h2>
          <p className="reveal text-lg text-muted-foreground">
            From taking orders to answering FAQs, AI handles it all so you can focus on what matters.
          </p>
        </div>

        {/* Features Grid */}
        <div className="grid md:grid-cols-3 gap-6 lg:gap-8">
          {features.map((feature, index) => <div key={feature.title} className="reveal benefit-card group" style={{
          transitionDelay: `${index * 100}ms`
        }}>
              {/* Icon */}
              <div className={`w-14 h-14 rounded-2xl ${feature.iconBg} flex items-center justify-center mb-6 group-hover:scale-110 transition-transform`}>
                <feature.icon className={`w-7 h-7 ${feature.iconColor}`} />
              </div>

              {/* Subtitle */}
              <p className="text-sm font-medium text-primary mb-2">{feature.subtitle}</p>

              {/* Title */}
              <h3 className="text-xl font-bold mb-3 text-foreground">{feature.title}</h3>

              {/* Description */}
              <p className="text-muted-foreground mb-6 leading-relaxed">{feature.description}</p>

              {/* Metric */}
              <div className="flex items-baseline gap-2 pt-4 border-t border-border">
                <span className="text-3xl font-bold text-primary">{feature.metric}</span>
                <span className="text-sm text-muted-foreground">{feature.metricLabel}</span>
              </div>
            </div>)}
        </div>
      </div>
    </section>;
}