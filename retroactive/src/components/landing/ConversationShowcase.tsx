import { useEffect, useRef, useState, useCallback } from 'react';
import { Phone, ShoppingCart, CreditCard, Printer, CheckCircle, RefreshCw } from 'lucide-react';

type Message = { role: 'ai' | 'customer'; text: string; time: string };

const SCRIPT: Message[] = [
  { role: 'ai',       text: "Welcome to Mario's Pizzeria! I'd be happy to help you with your order. What would you like?", time: '0:04' },
  { role: 'customer', text: "Hi, I'd like to place an order for delivery please.", time: '0:06' },
  { role: 'customer', text: "Can I get a large pepperoni pizza, extra cheese, and a side of garlic bread?", time: '0:12' },
  { role: 'ai',       text: "Great choice! So that's one large pepperoni with extra cheese and a garlic bread side. Anything else?", time: '0:16' },
  { role: 'customer', text: "Actually, make that half pepperoni, half mushroom.", time: '0:20' },
  { role: 'ai',       text: "No problem! I've updated that to half pepperoni, half mushroom with extra cheese. Got it!", time: '0:24' },
  { role: 'customer', text: "And two Cokes please. That's it!", time: '0:28' },
  { role: 'ai',       text: "Two Cokes added. Your subtotal is $32.97. Can I get your delivery address?", time: '0:32' },
  { role: 'customer', text: "1234 Oak Street, Apartment 5B.", time: '0:36' },
  { role: 'ai',       text: "1234 Oak Street, Apt 5B. Your total with delivery is $36.97. Estimated delivery: 35 minutes. I'll send a confirmation text!", time: '0:40' },
];

// ms delay before each message appears (index into SCRIPT)
const MESSAGE_DELAYS = [400, 1600, 2800, 4600, 6400, 8000, 9600, 11200, 13000, 14800];

const BEHIND_SCENES = [
  { icon: ShoppingCart, text: 'Order created in POS system',     triggerAfter: 5 },
  { icon: CreditCard,  text: 'Payment processed: $36.97',        triggerAfter: 7 },
  { icon: Printer,     text: 'Ticket printed in kitchen',        triggerAfter: 8 },
  { icon: CheckCircle, text: 'SMS confirmation sent to customer', triggerAfter: 9 },
];

export function ConversationShowcase() {
  const sectionRef    = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const timeoutIds    = useRef<ReturnType<typeof setTimeout>[]>([]);

  const [visibleMessages, setVisibleMessages] = useState<number>(0);
  const [typing, setTyping] = useState(false);
  const [visibleBehind, setVisibleBehind] = useState<number[]>([]);
  const [started, setStarted] = useState(false);
  const [done, setDone] = useState(false);

  const clearAll = useCallback(() => {
    timeoutIds.current.forEach(clearTimeout);
    timeoutIds.current = [];
  }, []);

  const runAnimation = useCallback(() => {
    clearAll();
    setVisibleMessages(0);
    setVisibleBehind([]);
    setTyping(false);
    setDone(false);
    setStarted(true);

    SCRIPT.forEach((msg, i) => {
      // Show typing indicator before AI message
      if (msg.role === 'ai') {
        const t1 = setTimeout(() => setTyping(true), MESSAGE_DELAYS[i] - 900);
        timeoutIds.current.push(t1);
      }
      const t2 = setTimeout(() => {
        setTyping(false);
        setVisibleMessages(i + 1);
        if (i === SCRIPT.length - 1) setDone(true);
      }, MESSAGE_DELAYS[i]);
      timeoutIds.current.push(t2);
    });

    BEHIND_SCENES.forEach((item, bi) => {
      const triggerDelay = MESSAGE_DELAYS[item.triggerAfter] + 300;
      const t = setTimeout(() => {
        setVisibleBehind(prev => [...prev, bi]);
      }, triggerDelay);
      timeoutIds.current.push(t);
    });
  }, [clearAll]);

  // Trigger when scrolled into view (once)
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !started) {
          runAnimation();
          observer.disconnect();
        }
      },
      { threshold: 0.25 }
    );
    if (sectionRef.current) observer.observe(sectionRef.current);
    return () => { observer.disconnect(); clearAll(); };
  }, [started, runAnimation, clearAll]);

  // Auto-scroll chat to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [visibleMessages, typing]);

  return (
    <section ref={sectionRef} className="py-20 md:py-28 bg-background">
      <div className="container mx-auto px-4 md:px-6 max-w-landing">
        {/* Header */}
        <div className="text-center max-w-2xl mx-auto mb-14 md:mb-16">
          <h2 className="text-3xl md:text-4xl lg:text-display-sm font-bold tracking-tight mb-4 text-foreground">
            See a Real <span className="text-primary">AI Conversation</span>
          </h2>
          <p className="text-lg text-muted-foreground">
            Here's what happens when a customer calls your restaurant with RetroActive
          </p>
        </div>

        <div className="grid lg:grid-cols-5 gap-8 lg:gap-10">
          {/* Left — Phone Conversation */}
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
                <span className="ml-auto flex items-center gap-1.5 text-xs bg-success/20 text-success px-2 py-0.5 rounded-full font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
                  Live
                </span>
              </div>

              {/* Messages */}
              <div className="p-4 md:p-5 space-y-3 h-[380px] overflow-y-auto scroll-smooth">
                {SCRIPT.slice(0, visibleMessages).map((msg, i) => (
                  <div
                    key={i}
                    className="flex gap-2.5 animate-in fade-in slide-in-from-bottom-2 duration-300"
                    style={{ justifyContent: msg.role === 'customer' ? 'flex-end' : 'flex-start' }}
                  >
                    {msg.role === 'ai' && (
                      <div className="w-7 h-7 rounded-full gradient-primary flex items-center justify-center flex-shrink-0 mt-0.5">
                        <Phone className="w-3 h-3 text-primary-foreground" />
                      </div>
                    )}
                    <div className={msg.role === 'customer' ? 'items-end flex flex-col' : ''}>
                      <div className={`rounded-2xl px-3.5 py-2.5 max-w-[260px] ${
                        msg.role === 'ai'
                          ? 'bg-muted/50 rounded-tl-md'
                          : 'bg-amber-50 border border-amber-200 rounded-tr-md'
                      }`}>
                        <p className="text-sm text-foreground">{msg.text}</p>
                      </div>
                      <span className="text-[10px] text-muted-foreground mt-0.5 mx-1">{msg.time}</span>
                    </div>
                    {msg.role === 'customer' && (
                      <div className="w-7 h-7 rounded-full bg-muted flex items-center justify-center flex-shrink-0 mt-0.5">
                        <span className="text-[9px] font-bold text-muted-foreground">JD</span>
                      </div>
                    )}
                  </div>
                ))}

                {/* Typing indicator */}
                {typing && (
                  <div className="flex gap-2.5 animate-in fade-in duration-200">
                    <div className="w-7 h-7 rounded-full gradient-primary flex items-center justify-center flex-shrink-0 mt-0.5">
                      <Phone className="w-3 h-3 text-primary-foreground" />
                    </div>
                    <div className="bg-muted/50 rounded-2xl rounded-tl-md px-4 py-3 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground animate-bounce [animation-delay:0ms]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground animate-bounce [animation-delay:150ms]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground animate-bounce [animation-delay:300ms]" />
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Replay button */}
              {done && (
                <div className="px-5 py-3 border-t border-border bg-muted/30 flex justify-center animate-in fade-in duration-500">
                  <button
                    onClick={runAnimation}
                    className="flex items-center gap-2 text-xs text-muted-foreground hover:text-primary transition-colors font-medium"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Replay demo
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right — Behind the Scenes */}
          <div className="lg:col-span-2">
            <h3 className="text-lg font-bold mb-2 text-foreground">Behind the Scenes</h3>
            <p className="text-sm text-muted-foreground mb-6">
              While the AI handles the call, here's what happens automatically:
            </p>
            <div className="space-y-4">
              {BEHIND_SCENES.map((item, i) => (
                <div
                  key={i}
                  className={`flex items-start gap-3 bg-card rounded-xl p-4 border shadow-natural transition-all duration-500 ${
                    visibleBehind.includes(i)
                      ? 'border-primary/30 opacity-100 translate-y-0'
                      : 'border-border/30 opacity-30 translate-y-1'
                  }`}
                >
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors duration-500 ${
                    visibleBehind.includes(i) ? 'bg-primary/10' : 'bg-muted'
                  }`}>
                    <item.icon className={`w-5 h-5 transition-colors duration-500 ${
                      visibleBehind.includes(i) ? 'text-primary' : 'text-muted-foreground'
                    }`} />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-foreground">{item.text}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {visibleBehind.includes(i) ? `at ${SCRIPT[item.triggerAfter].time}` : 'pending...'}
                    </p>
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
