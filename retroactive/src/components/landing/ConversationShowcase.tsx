import { useEffect, useRef } from 'react';
import { Phone, ShoppingCart, CreditCard, Printer, CheckCircle } from 'lucide-react';

const customerMessages = [
  { text: "Hi, I'd like to place an order for delivery please.", time: '0:02' },
  { text: "Can I get a large pepperoni pizza, extra cheese, and a side of garlic bread?", time: '0:08' },
  { text: "Actually, make that half pepperoni, half mushroom.", time: '0:15' },
  { text: "And two Cokes please. That's it!", time: '0:22' },
  { text: "1234 Oak Street, Apartment 5B.", time: '0:30' },
  { text: "Perfect, thanks!", time: '0:38' },
];

const aiMessages = [
  { text: "Welcome to Mario's Pizzeria! I'd be happy to help you with your order. What would you like?", time: '0:04' },
  { text: "Great choice! So that's one large pepperoni with extra cheese and a garlic bread side. Anything else?", time: '0:12' },
  { text: "No problem! I've updated that to half pepperoni, half mushroom with extra cheese. Got it!", time: '0:18' },
  { text: "Two Cokes added. Your subtotal is $32.97. Can I get your delivery address?", time: '0:25' },
  { text: "1234 Oak Street, Apt 5B. Your total with delivery is $36.97. Estimated delivery: 35 minutes. I'll send a confirmation text!", time: '0:33' },
];

const behindScenes = [
  { icon: ShoppingCart, text: 'Order created in POS system', delay: '0:12' },
  { icon: CreditCard, text: 'Payment processed: $36.97', delay: '0:25' },
  { icon: Printer, text: 'Ticket printed in kitchen', delay: '0:33' },
  { icon: CheckCircle, text: 'SMS confirmation sent to customer', delay: '0:35' },
];

export function ConversationShowcase() {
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
    <section ref={sectionRef} className="py-20 md:py-28 bg-background">
      <div className="container mx-auto px-4 md:px-6 max-w-landing">
        <div className="text-center max-w-2xl mx-auto mb-14 md:mb-16">
          <h2 className="reveal text-3xl md:text-4xl lg:text-display-sm font-bold tracking-tight mb-4 text-foreground">
            See a Real <span className="text-primary">AI Conversation</span>
          </h2>
          <p className="reveal text-lg text-muted-foreground">
            Here's what happens when a customer calls your restaurant with RetroActive
          </p>
        </div>

        <div className="reveal grid lg:grid-cols-5 gap-8 lg:gap-10">
          {/* Phone Conversation - Left */}
          <div className="lg:col-span-3">
            <div className="bg-card rounded-2xl border border-border shadow-natural overflow-hidden">
              {/* Call Header */}
              <div className="flex items-center gap-3 px-5 py-3 border-b border-border bg-muted/50">
                <div className="w-8 h-8 rounded-full gradient-primary flex items-center justify-center">
                  <Phone className="w-4 h-4 text-primary-foreground" />
                </div>
                <div>
                  <p className="text-sm font-semibold">Incoming Call</p>
                  <p className="text-xs text-muted-foreground">(555) 123-4567 &middot; Mario's Pizzeria</p>
                </div>
                <span className="ml-auto text-xs bg-success/20 text-success px-2 py-0.5 rounded-full font-medium">
                  Live
                </span>
              </div>

              {/* Messages */}
              <div className="p-4 md:p-5 space-y-3 max-h-[420px] overflow-y-auto">
                {customerMessages.map((msg, i) => (
                  <div key={`conv-${i}`}>
                    {/* AI Response */}
                    {aiMessages[i] && (
                      <div className="flex gap-2.5 mb-3">
                        <div className="w-7 h-7 rounded-full gradient-primary flex items-center justify-center flex-shrink-0 mt-0.5">
                          <Phone className="w-3 h-3 text-primary-foreground" />
                        </div>
                        <div>
                          <div className="bg-muted/50 rounded-2xl rounded-tl-md px-3.5 py-2.5 max-w-sm">
                            <p className="text-sm text-foreground">{aiMessages[i].text}</p>
                          </div>
                          <span className="text-[10px] text-muted-foreground ml-1 mt-0.5">{aiMessages[i].time}</span>
                        </div>
                      </div>
                    )}
                    {/* Customer Message */}
                    <div className="flex gap-2.5 justify-end">
                      <div>
                        <div className="bg-amber-50 border border-amber-200 rounded-2xl rounded-tr-md px-3.5 py-2.5 max-w-sm">
                          <p className="text-sm text-foreground">{msg.text}</p>
                        </div>
                        <span className="text-[10px] text-muted-foreground mr-1 mt-0.5 text-right block">{msg.time}</span>
                      </div>
                      <div className="w-7 h-7 rounded-full bg-muted flex items-center justify-center flex-shrink-0 mt-0.5">
                        <span className="text-[9px] font-bold text-muted-foreground">JD</span>
                      </div>
                    </div>
                  </div>
                ))}
                {/* Final AI message */}
                {aiMessages[aiMessages.length - 1] && customerMessages.length < aiMessages.length && (
                  <div className="flex gap-2.5">
                    <div className="w-7 h-7 rounded-full gradient-primary flex items-center justify-center flex-shrink-0 mt-0.5">
                      <Phone className="w-3 h-3 text-primary-foreground" />
                    </div>
                    <div>
                      <div className="bg-muted/50 rounded-2xl rounded-tl-md px-3.5 py-2.5 max-w-sm">
                        <p className="text-sm text-foreground">{aiMessages[aiMessages.length - 1].text}</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Behind the Scenes - Right */}
          <div className="lg:col-span-2">
            <h3 className="text-lg font-bold mb-4 text-foreground">Behind the Scenes</h3>
            <p className="text-sm text-muted-foreground mb-6">
              While the AI handles the call, here's what happens automatically:
            </p>
            <div className="space-y-4">
              {behindScenes.map((item, i) => (
                <div
                  key={i}
                  className="flex items-start gap-3 bg-card rounded-xl p-4 border border-border/50 shadow-natural"
                >
                  <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
                    <item.icon className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-foreground">{item.text}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">at {item.delay}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
