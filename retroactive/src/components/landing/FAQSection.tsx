import { useEffect, useRef } from 'react';
import { HelpCircle } from 'lucide-react';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';

const faqs = [
  {
    question: 'How accurate is the AI at taking orders?',
    answer: 'Our AI achieves 99%+ accuracy on order taking. It\'s trained on thousands of real restaurant conversations and understands context, modifications, and special requests. Complex orders like "half pepperoni, half veggie with extra cheese on one side" are handled flawlessly.',
  },
  {
    question: 'What if a customer has a complex request?',
    answer: 'The AI handles most complex requests automatically. For truly unusual situations, it politely takes a message or offers to transfer to staff (if available). You can customize escalation rules based on your preferences.',
  },
  {
    question: 'How long does setup take?',
    answer: 'Most restaurants are live in under 30 minutes. Simply connect your phone number (forward existing or get new), upload your menu, and you\'re ready. Our onboarding wizard guides you through every step.',
  },
  {
    question: 'Can it integrate with my POS system?',
    answer: 'Yes! We integrate with major POS systems including Square, Toast, Clover, and many others. Orders flow directly into your existing workflow with no manual entry needed.',
  },
  {
    question: 'What happens if the AI can\'t understand a customer?',
    answer: 'The AI will politely ask for clarification. If it still can\'t understand after a few attempts, it offers to take a message, transfer to staff, or schedule a callback. You never lose a customer.',
  },
  {
    question: 'Is my customer data secure?',
    answer: 'Absolutely. All calls are encrypted end-to-end, data is stored in SOC 2 compliant facilities, and we never sell or share customer data. You own your data, always.',
  },
  {
    question: 'Can I customize how the AI sounds and responds?',
    answer: 'Yes! Choose from multiple voice options, set the tone (professional, friendly, casual), and customize greetings, responses, and scripts. The AI adapts to match your brand personality.',
  },
  {
    question: 'What if I want to cancel?',
    answer: 'No long-term contracts. Cancel anytime from your dashboard. We\'ll help you transition smoothly and export all your data. We\'re confident you\'ll stay because you love the service.',
  },
];

export function FAQSection() {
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
    <section id="faq" ref={sectionRef} className="py-20 md:py-28 bg-background">
      <div className="container mx-auto px-4 md:px-6 max-w-landing">
        {/* Section Header */}
        <div className="text-center max-w-2xl mx-auto mb-12 md:mb-16">
          <div className="reveal">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-info/10 text-info text-sm font-medium mb-4">
              <HelpCircle className="w-3.5 h-3.5" />
              FAQ
            </div>
          </div>
          <h2 className="reveal text-3xl md:text-4xl lg:text-display-sm font-bold tracking-tight mb-4 text-foreground">
            Frequently Asked
            <span className="text-primary"> Questions</span>
          </h2>
          <p className="reveal text-lg text-muted-foreground">
            Everything you need to know about AI Phone Ordering
          </p>
        </div>

        {/* FAQ Accordion */}
        <div className="reveal max-w-3xl mx-auto">
          <Accordion type="single" collapsible className="space-y-4">
            {faqs.map((faq, index) => (
              <AccordionItem
                key={index}
                value={`item-${index}`}
                className="bg-card rounded-xl border border-border/50 px-6 shadow-natural data-[state=open]:shadow-deep transition-shadow"
              >
                <AccordionTrigger className="text-left hover:no-underline py-5">
                  <span className="font-semibold pr-4">{faq.question}</span>
                </AccordionTrigger>
                <AccordionContent className="text-muted-foreground pb-5 leading-relaxed">
                  {faq.answer}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>

        {/* Still have questions */}
        <div className="reveal text-center mt-12">
          <p className="text-muted-foreground">
            Still have questions?{' '}
            <a href="mailto:support@aiphoneordering.com" className="text-primary font-medium hover:underline">
              Contact our team
            </a>
          </p>
        </div>
      </div>
    </section>
  );
}