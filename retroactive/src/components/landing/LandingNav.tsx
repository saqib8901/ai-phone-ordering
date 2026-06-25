import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Phone, Menu, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function LandingNav() {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <nav
      className={cn(
        'fixed top-0 left-0 right-0 z-50 transition-all duration-300',
        isScrolled ? 'glass-nav-scrolled py-3' : 'py-4 bg-transparent'
      )}
    >
      <div className="container mx-auto px-4 md:px-6 max-w-landing">
        <div className="flex items-center justify-between">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="w-9 h-9 rounded-xl gradient-primary flex items-center justify-center shadow-button transition-transform group-hover:scale-105">
              <Phone className="w-4 h-4 text-primary-foreground" />
            </div>
            <span className="font-bold text-lg tracking-tight text-foreground">
              RetroActive
            </span>
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden md:flex items-center gap-8">
            {[
              { label: 'Solutions', href: '#features' },
              { label: 'How It Works', href: '#how-it-works' },
              { label: 'Plans', href: '#pricing' },
              { label: 'Testimonials', href: '#testimonials' },
              { label: 'FAQ', href: '#faq' },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
              >
                {item.label}
              </a>
            ))}
          </div>

          {/* Desktop CTA */}
          <div className="hidden md:flex items-center gap-3">
            <Link to="/admin/login">
              <Button
                variant="ghost"
                size="sm"
                className="font-medium text-muted-foreground hover:text-foreground"
              >
                Admin Portal
              </Button>
            </Link>
            <Link to="/login">
              <Button
                variant="ghost"
                size="sm"
                className="font-medium text-muted-foreground hover:text-foreground"
              >
                Sign In
              </Button>
            </Link>
            <Link to="/login">
              <Button
                size="sm"
                className="gradient-primary text-primary-foreground shadow-button font-semibold hover:shadow-deep transition-all"
              >
                Get a Demo
              </Button>
            </Link>
          </div>

          {/* Mobile Menu Button */}
          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="md:hidden p-2 rounded-lg transition-colors hover:bg-muted"
            aria-label="Toggle menu"
          >
            {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile Menu */}
        {isMobileMenuOpen && (
          <div className="md:hidden absolute top-full left-0 right-0 bg-background border-b border-border p-4 space-y-4 animate-in shadow-lg">
            <a href="#features" className="block py-2 text-sm font-medium" onClick={() => setIsMobileMenuOpen(false)}>
              Solutions
            </a>
            <a href="#how-it-works" className="block py-2 text-sm font-medium" onClick={() => setIsMobileMenuOpen(false)}>
              How It Works
            </a>
            <a href="#pricing" className="block py-2 text-sm font-medium" onClick={() => setIsMobileMenuOpen(false)}>
              Plans
            </a>
            <a href="#testimonials" className="block py-2 text-sm font-medium" onClick={() => setIsMobileMenuOpen(false)}>
              Testimonials
            </a>
            <a href="#faq" className="block py-2 text-sm font-medium" onClick={() => setIsMobileMenuOpen(false)}>
              FAQ
            </a>
            <div className="pt-4 border-t border-border space-y-2">
              <Link to="/admin/login" className="block" onClick={() => setIsMobileMenuOpen(false)}>
                <Button variant="ghost" className="w-full">Admin Portal</Button>
              </Link>
              <Link to="/login" className="block" onClick={() => setIsMobileMenuOpen(false)}>
                <Button variant="outline" className="w-full">Sign In</Button>
              </Link>
              <Link to="/login" className="block" onClick={() => setIsMobileMenuOpen(false)}>
                <Button className="w-full gradient-primary text-primary-foreground">Get a Demo</Button>
              </Link>
            </div>
          </div>
        )}
      </div>
    </nav>
  );
}
