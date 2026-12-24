'use client';

import { useState, useEffect } from 'react';
import { ArrowUp } from 'lucide-react';

export default function ScrollToTop() {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      const mainContainer = document.querySelector('main.overflow-y-auto');
      const containerScroll = mainContainer ? mainContainer.scrollTop : 0;
      const windowScroll =
        window.pageYOffset ||
        document.documentElement?.scrollTop ||
        document.body?.scrollTop ||
        window.scrollY ||
        0;

      setIsVisible(containerScroll > 200 || windowScroll > 200);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    document.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('touchmove', handleScroll, { passive: true });

    const mainContainer = document.querySelector('main.overflow-y-auto');
    if (mainContainer) {
      mainContainer.addEventListener('scroll', handleScroll, { passive: true });
    }

    handleScroll();

    return () => {
      window.removeEventListener('scroll', handleScroll);
      document.removeEventListener('scroll', handleScroll);
      window.removeEventListener('touchmove', handleScroll);
      if (mainContainer) {
        mainContainer.removeEventListener('scroll', handleScroll);
      }
    };
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    document.documentElement?.scrollTo({ top: 0, behavior: 'smooth' });
    document.body?.scrollTo({ top: 0, behavior: 'smooth' });
    const mainContainer = document.querySelector('main.overflow-y-auto');
    if (mainContainer) {
      mainContainer.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Only render on desktop (hidden md:flex) when scrolled down
  if (!isVisible) return null;

  return (
    <div className="fixed bottom-6 left-5 lg:left-6 z-40 hidden md:flex pointer-events-none">
      <button
        type="button"
        onClick={scrollToTop}
        className="pointer-events-auto flex items-center justify-center h-10 w-10 rounded-full bg-blue-600 hover:bg-blue-700 text-white shadow-xl ring-2 ring-blue-600/20 transition-all active:scale-90 animate-in fade-in duration-200 cursor-pointer"
        title="Scroll to top"
        aria-label="Scroll to top"
      >
        <ArrowUp className="h-5 w-5" />
      </button>
    </div>
  );
}
