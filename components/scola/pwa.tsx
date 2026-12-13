'use client';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
export function PwaSupport() {
  const [install, setInstall] = useState<InstallEvent | null>(null);
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {
        // The web app stays usable if the browser blocks service workers.
      });
    }
    const onPrompt = (event: Event) => { event.preventDefault(); setInstall(event as InstallEvent); };
    const onInstalled = () => setInstall(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled); };
  }, []);
  return install ? <div className="pwa-install"><Button onClick={async () => {
    const pending = install; setInstall(null);
    try { await pending.prompt(); await pending.userChoice; } catch { /* Browser dismissed the request. */ }
  }}>Instalar Scola</Button><button type="button" aria-label="Pechar opción de instalación" onClick={() => setInstall(null)}>×</button></div> : null;
}
