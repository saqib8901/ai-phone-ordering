import { useEffect } from 'react';
import { LandingNav } from '@/components/landing/LandingNav';
import { HeroSection } from '@/components/landing/HeroSection';
import { SocialProofSection } from '@/components/landing/SocialProofSection';
import { FeaturesSection } from '@/components/landing/FeaturesSection';
import { ConversationShowcase } from '@/components/landing/ConversationShowcase';
import { HowItWorksSection } from '@/components/landing/HowItWorksSection';
import { IntegrationLogos } from '@/components/landing/IntegrationLogos';
import { DashboardPreviewSection } from '@/components/landing/DashboardPreviewSection';
import { PricingSection } from '@/components/landing/PricingSection';
import { TestimonialsSection } from '@/components/landing/TestimonialsSection';
import { FAQSection } from '@/components/landing/FAQSection';
import { CTASection } from '@/components/landing/CTASection';
import { Footer } from '@/components/landing/Footer';

export default function Landing() {
  useEffect(() => {
    const root = document.documentElement;
    const hadDark = root.classList.contains('dark');
    root.classList.remove('dark');
    root.classList.add('light');
    return () => {
      root.classList.remove('light');
      if (hadDark) root.classList.add('dark');
    };
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <LandingNav />
      <main>
        <HeroSection />
        <SocialProofSection />
        <FeaturesSection />
        <ConversationShowcase />
        <HowItWorksSection />
        <IntegrationLogos />
        <DashboardPreviewSection />
        <PricingSection />
        <TestimonialsSection />
        <FAQSection />
        <CTASection />
      </main>
      <Footer />
    </div>
  );
}
