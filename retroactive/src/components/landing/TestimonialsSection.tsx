import { useEffect, useRef, useState } from 'react';
import { Star, Quote, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
const testimonials = [{
  quote: "We went from missing 30% of calls during dinner rush to capturing every single one. Revenue increased by $12,000 in the first month alone.",
  name: 'Sarah Johnson',
  role: 'Owner',
  business: 'Downtown Pizza',
  avatar: 'SJ',
  rating: 5
}, {
  quote: "Our after-hours calls used to go to voicemail. Now AI Phone handles everything and we wake up to orders already in our system.",
  name: 'Michael Chen',
  role: 'Manager',
  business: 'Golden Dragon Chinese',
  avatar: 'MC',
  rating: 5
}, {
  quote: "The AI understands complex orders perfectly. 'Half pepperoni, half veggie with extra cheese on one side' - no problem. Our customers love it.",
  name: 'Maria Rodriguez',
  role: 'Owner',
  business: "Maria's Italian Kitchen",
  avatar: 'MR',
  rating: 5
}, {
  quote: "Setup took 20 minutes and we were live. The ROI was visible within the first week. Best investment we've made this year.",
  name: 'David Park',
  role: 'Franchise Owner',
  business: 'Quick Bites Chain',
  avatar: 'DP',
  rating: 5
}, {
  quote: "My staff can finally focus on making great food instead of being glued to the phone. Customer satisfaction is up 40%.",
  name: 'Emily Thompson',
  role: 'Head Chef & Owner',
  business: 'Fresh Fusion Cafe',
  avatar: 'ET',
  rating: 5
}];
export function TestimonialsSection() {
  const sectionRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const visibleCount = 3;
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
    const elements = sectionRef.current?.querySelectorAll('.reveal, .reveal-scale');
    elements?.forEach(el => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  // Auto-rotate
  useEffect(() => {
    const interval = setInterval(() => {
      setActiveIndex(prev => (prev + 1) % (testimonials.length - visibleCount + 1));
    }, 5000);
    return () => clearInterval(interval);
  }, []);
  const handlePrev = () => {
    setActiveIndex(prev => Math.max(0, prev - 1));
  };
  const handleNext = () => {
    setActiveIndex(prev => Math.min(testimonials.length - visibleCount, prev + 1));
  };
  const visibleTestimonials = testimonials.slice(activeIndex, activeIndex + visibleCount);
  return <section id="testimonials" ref={sectionRef} className="py-20 md:py-28 bg-light-section">
      <div className="container mx-auto px-4 md:px-6 max-w-landing">
        {/* Section Header */}
        <div className="text-center max-w-2xl mx-auto mb-14 md:mb-16">
          <div className="reveal">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-warning/10 text-warning text-sm font-medium mb-4">
              <Star className="w-3.5 h-3.5 fill-current" />
              Testimonials
            </div>
          </div>
          <h2 className="reveal md:text-4xl lg:text-display-sm font-bold tracking-tight mb-4 text-foreground text-4xl">
            Loved by Restaurants
            <span className="text-primary block">Just Like Yours</span>
          </h2>
          <p className="reveal text-lg text-muted-foreground">
            Join 200+ restaurant owners who've transformed their operations.
          </p>
        </div>

        {/* Testimonials Carousel */}
        <div className="reveal relative">
          {/* Navigation Buttons */}
          <div className="hidden md:flex absolute -left-4 top-1/2 -translate-y-1/2 z-10">
            <Button variant="outline" size="icon" onClick={handlePrev} disabled={activeIndex === 0} className="rounded-full shadow-natural bg-background">
              <ChevronLeft className="w-4 h-4" />
            </Button>
          </div>
          <div className="hidden md:flex absolute -right-4 top-1/2 -translate-y-1/2 z-10">
            <Button variant="outline" size="icon" onClick={handleNext} disabled={activeIndex >= testimonials.length - visibleCount} className="rounded-full shadow-natural bg-background">
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>

          {/* Testimonials Grid */}
          <div className="grid md:grid-cols-3 gap-6 lg:gap-8 overflow-hidden">
            {visibleTestimonials.map((testimonial, index) => <div key={testimonial.name} className="animate-fade-in">
                <div className="h-full bg-card rounded-2xl border border-border/50 p-6 md:p-8 shadow-natural card-hover flex flex-col">
                  {/* Quote Icon */}
                  <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center mb-4">
                    <Quote className="w-5 h-5 text-primary" />
                  </div>

                  {/* Rating */}
                  <div className="flex gap-1 mb-4">
                    {[...Array(testimonial.rating)].map((_, i) => <Star key={i} className="w-4 h-4 text-warning fill-warning" />)}
                  </div>

                  {/* Quote */}
                  <blockquote className="text-foreground leading-relaxed mb-6 flex-grow">
                    "{testimonial.quote}"
                  </blockquote>

                  {/* Author */}
                  <div className="flex items-center gap-3 pt-4 border-t border-border/50">
                    <div className="w-11 h-11 rounded-full gradient-primary flex items-center justify-center text-primary-foreground font-semibold text-sm">
                      {testimonial.avatar}
                    </div>
                    <div>
                      <p className="font-semibold text-sm">{testimonial.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {testimonial.role}, {testimonial.business}
                      </p>
                    </div>
                  </div>
                </div>
              </div>)}
          </div>

          {/* Mobile Navigation Dots */}
          <div className="flex justify-center gap-2 mt-6 md:hidden">
            {testimonials.slice(0, testimonials.length - visibleCount + 1).map((_, i) => <button key={i} onClick={() => setActiveIndex(i)} className={`w-2 h-2 rounded-full transition-all ${i === activeIndex ? 'bg-primary w-6' : 'bg-border'}`} />)}
          </div>
        </div>

        {/* Trust Metrics */}
        <div className="reveal flex flex-wrap justify-center gap-8 md:gap-16 mt-16 pt-8 border-t border-border/50">
          {[{
          value: '4.9/5',
          label: 'Average Rating'
        }, {
          value: '200+',
          label: 'Active Restaurants'
        }, {
          value: '1M+',
          label: 'Calls Handled'
        }, {
          value: '$5M+',
          label: 'Revenue Generated'
        }].map((metric, index) => <div key={metric.label} className="text-center">
              <p className="text-2xl md:text-3xl font-bold text-primary">{metric.value}</p>
              <p className="text-sm text-muted-foreground">{metric.label}</p>
            </div>)}
        </div>
      </div>
    </section>;
}