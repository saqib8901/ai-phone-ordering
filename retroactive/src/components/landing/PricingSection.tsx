import { Link } from 'react-router-dom';
import { Pricing } from '@/components/ui/pricing';

const plans = [
  {
    name: 'CONNECT',
    price: '199',
    yearlyPrice: '159',
    period: 'per month',
    features: [
      '24/7 AI phone answering',
      'CRM integration (1 system)',
      'Appointment booking & order handling',
      'Call summaries & lead capture',
      '1 language (English, Spanish, or Chinese)',
      'Standard AI voice',
      '50 AI credits per month',
    ],
    description: 'Always on, never miss a call. $0.10/min overtime rate.',
    buttonText: 'Get Started',
    href: '/signup',
    isPopular: false,
  },
  {
    name: 'ENGAGE',
    price: '299',
    yearlyPrice: '239',
    period: 'per month',
    features: [
      'Everything in Connect, plus:',
      'Multi-language support (up to 3)',
      'Customizable AI voice (tone, gender, accent)',
      'Two-way CRM sync (read + write)',
      'SMS confirmations & follow-ups',
      'Advanced call summaries & tagging',
      '120 AI credits per month',
    ],
    description: 'Turn conversations into conversions. $0.09/min overtime rate.',
    buttonText: 'Get Started',
    href: '/signup',
    isPopular: true,
  },
  {
    name: 'COMMAND',
    price: '499',
    yearlyPrice: '399',
    period: 'per month',
    features: [
      'Everything in Engage, plus:',
      'Intent detection & call prioritization',
      'Conversion & performance analytics',
      'Multi-location & department routing',
      'After-hours & emergency call logic',
      'Priority onboarding & support',
      '700 AI credits per month',
    ],
    description: 'Total control at scale. $0.08/min overtime rate.',
    buttonText: 'Get Started',
    href: '/signup',
    isPopular: false,
  },
];

export function PricingSection() {
  return (
    <section id="pricing" className="section-padding bg-muted/30">
      <Pricing
        plans={plans}
        title="Choose Your Command Center"
        description={"Enterprise-grade AI phone handling. Scale as you grow, no hidden fees.\nAll plans include HIPAA-compliant infrastructure and 24/7 monitoring."}
      />
      <div className="text-center mt-4">
        <p className="text-sm text-muted-foreground">
          Need a custom solution?{' '}
          <Link to="/signup?plan=enterprise" className="text-primary hover:underline font-medium">
            Talk to our team
          </Link>{' '}
          for enterprise pricing with unlimited usage, white-label options, and SLA guarantees.
        </p>
      </div>
    </section>
  );
}
