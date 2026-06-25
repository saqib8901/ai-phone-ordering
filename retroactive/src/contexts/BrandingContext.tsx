import { createContext, useContext, useState, useEffect, ReactNode } from 'react';

interface BrandingSettings {
  logoUrl: string;
  businessName: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  useDarkSidebar: boolean;
}

interface BrandingContextType {
  branding: BrandingSettings;
  updateBranding: (settings: Partial<BrandingSettings>) => void;
  resetBranding: () => void;
}

const defaultBranding: BrandingSettings = {
  logoUrl: '',
  businessName: 'My Business',
  primaryColor: '220 90% 56%',
  secondaryColor: '220 14% 96%',
  accentColor: '262 83% 58%',
  useDarkSidebar: true,
};

const BrandingContext = createContext<BrandingContextType | undefined>(undefined);

export function BrandingProvider({ children }: { children: ReactNode }) {
  const [branding, setBranding] = useState<BrandingSettings>(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('branding');
      if (stored) {
        try {
          return { ...defaultBranding, ...JSON.parse(stored) };
        } catch {
          return defaultBranding;
        }
      }
    }
    return defaultBranding;
  });

  useEffect(() => {
    // Apply custom colors to CSS variables
    const root = document.documentElement;
    root.style.setProperty('--primary', branding.primaryColor);
    root.style.setProperty('--accent', branding.accentColor);
    localStorage.setItem('branding', JSON.stringify(branding));
  }, [branding]);

  const updateBranding = (settings: Partial<BrandingSettings>) => {
    setBranding(prev => ({ ...prev, ...settings }));
  };

  const resetBranding = () => {
    setBranding(defaultBranding);
    localStorage.removeItem('branding');
  };

  return (
    <BrandingContext.Provider value={{ branding, updateBranding, resetBranding }}>
      {children}
    </BrandingContext.Provider>
  );
}

export function useBranding() {
  const context = useContext(BrandingContext);
  if (context === undefined) {
    throw new Error('useBranding must be used within a BrandingProvider');
  }
  return context;
}
