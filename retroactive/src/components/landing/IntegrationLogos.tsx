import type { SVGProps } from 'react';
import { LogoCarousel } from '@/components/ui/logo-carousel';

function SquareIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" {...props}>
      <rect width="120" height="120" rx="16" fill="#000000" />
      <text x="50%" y="54%" dominantBaseline="middle" textAnchor="middle" fill="white" fontSize="32" fontWeight="700" fontFamily="system-ui, sans-serif">SQ</text>
    </svg>
  );
}

function ToastIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" {...props}>
      <rect width="120" height="120" rx="16" fill="#FF6B35" />
      <text x="50%" y="54%" dominantBaseline="middle" textAnchor="middle" fill="white" fontSize="24" fontWeight="700" fontFamily="system-ui, sans-serif">TOAST</text>
    </svg>
  );
}

function CloverIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" {...props}>
      <rect width="120" height="120" rx="16" fill="#1DA462" />
      <text x="50%" y="54%" dominantBaseline="middle" textAnchor="middle" fill="white" fontSize="22" fontWeight="700" fontFamily="system-ui, sans-serif">CLOVER</text>
    </svg>
  );
}

function StripeIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" {...props}>
      <rect width="120" height="120" rx="16" fill="#635BFF" />
      <text x="50%" y="54%" dominantBaseline="middle" textAnchor="middle" fill="white" fontSize="22" fontWeight="700" fontFamily="system-ui, sans-serif">STRIPE</text>
    </svg>
  );
}

function GoHighLevelIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" {...props}>
      <rect width="120" height="120" rx="16" fill="#0062FF" />
      <text x="50%" y="54%" dominantBaseline="middle" textAnchor="middle" fill="white" fontSize="30" fontWeight="700" fontFamily="system-ui, sans-serif">GHL</text>
    </svg>
  );
}

function HealOWIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" {...props}>
      <rect width="120" height="120" rx="16" fill="#0891B2" />
      <text x="50%" y="54%" dominantBaseline="middle" textAnchor="middle" fill="white" fontSize="28" fontWeight="700" fontFamily="system-ui, sans-serif">HOW</text>
    </svg>
  );
}

const allLogos = [
  { name: 'Square', id: 1, img: SquareIcon },
  { name: 'Toast', id: 2, img: ToastIcon },
  { name: 'Clover', id: 3, img: CloverIcon },
  { name: 'Stripe', id: 4, img: StripeIcon },
  { name: 'GoHighLevel', id: 5, img: GoHighLevelIcon },
  { name: 'HealOW', id: 6, img: HealOWIcon },
];

export function IntegrationLogos() {
  return (
    <section className="py-12 md:py-16 bg-muted/20 border-y border-border/50">
      <div className="container mx-auto px-4 md:px-6 max-w-landing">
        <div className="text-center mb-8">
          <h3 className="text-lg font-semibold text-foreground mb-2">
            Works With Your Existing Tools
          </h3>
          <p className="text-sm text-muted-foreground">
            Seamless integrations with popular POS, CRM, and payment systems
          </p>
        </div>
        <div className="flex justify-center">
          <LogoCarousel columnCount={3} logos={allLogos} />
        </div>
      </div>
    </section>
  );
}
