import { useEffect, useState } from 'react';

let scriptLoaded = false;
let scriptLoading = false;
const callbacks: Array<() => void> = [];

export function useGoogleMapsScript() {
  const [isLoaded, setIsLoaded] = useState(scriptLoaded);

  useEffect(() => {
    if (scriptLoaded) {
      setIsLoaded(true);
      return;
    }

    callbacks.push(() => setIsLoaded(true));

    if (scriptLoading) return;
    scriptLoading = true;

    const apiKey = import.meta.env.VITE_GOOGLE_PLACES_API_KEY;
    if (!apiKey || apiKey === 'YOUR_GOOGLE_PLACES_API_KEY_HERE') {
      // No key — mark as loaded so components degrade gracefully
      scriptLoaded = true;
      callbacks.forEach(cb => cb());
      callbacks.length = 0;
      return;
    }

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&libraries=places`;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      scriptLoaded = true;
      scriptLoading = false;
      callbacks.forEach(cb => cb());
      callbacks.length = 0;
    };
    script.onerror = () => {
      scriptLoading = false;
    };
    document.head.appendChild(script);
  }, []);

  return isLoaded;
}
