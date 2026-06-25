import { useState } from 'react';
import { CheckCircle } from 'lucide-react';
import { DemoLeadCapture } from './DemoLeadCapture';
import { PhoneMockup } from './PhoneMockup';
import { FloatingChatBubbles } from './FloatingChatBubbles';
import { VideoPlayer } from './VideoPlayer';

export function HeroSection() {
  const [showDemo, setShowDemo] = useState(false);

  return (
    <>
    <VideoPlayer isOpen={showDemo} onClose={() => setShowDemo(false)} src="/videos/demo.mp4" />
    <section className="bg-warm-cream relative overflow-hidden pt-28 pb-16 md:pt-32 md:pb-24">
      {/* Background blobs */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-[600px] h-[600px] bg-primary/5 rounded-full blur-[120px]" />
        <div className="absolute -bottom-40 -left-40 w-[500px] h-[500px] bg-primary/3 rounded-full blur-[100px]" />
      </div>

      <div className="container mx-auto px-4 md:px-6 max-w-landing relative">
        <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">
          {/* Left Column */}
          <div>
            {/* Trust Badge */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-primary/10 text-primary text-sm font-medium mb-6 border border-primary/20">
              <span>✨</span>
              <span>Trusted by 200+ restaurants &middot; 1M+ calls handled</span>
            </div>

            {/* Headline */}
            <h1 className="text-4xl md:text-5xl lg:text-display font-extrabold tracking-tight mb-5">
              <span className="text-foreground">Your AI Employee That</span>
              <br />
              <span className="text-primary">Never Misses a Call</span>
            </h1>

            {/* Subtitle */}
            <p className="text-lg text-muted-foreground mb-8 max-w-xl leading-relaxed">
              RetroActive answers every call, takes orders perfectly, and books
              appointments &mdash; 24/7. No missed calls. No busy signals. Setup
              in 30 minutes.
            </p>

            {/* Lead Capture */}
            <DemoLeadCapture />

            {/* Trust Row */}
            <div className="flex flex-wrap gap-5 mt-6 text-sm text-muted-foreground">
              {['No credit card required', '30-minute setup', 'Cancel anytime'].map((item) => (
                <div key={item} className="flex items-center gap-1.5">
                  <CheckCircle className="w-4 h-4 text-success" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Right Column - Phone Mockup with Chat Bubbles */}
          <div className="relative hidden lg:block">
            <FloatingChatBubbles />
            <PhoneMockup />
          </div>
        </div>
      </div>
    </section>

      {/* Watch demo link below hero on mobile */}
      <div className="bg-warm-cream pb-4 text-center lg:hidden">
        <button
          onClick={() => setShowDemo(true)}
          className="text-sm text-primary hover:underline font-medium"
        >
          Watch 2-min demo →
        </button>
      </div>
    </>
  );
}
