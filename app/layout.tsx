import type { Metadata } from 'next';
import './globals.css';
import './workspace.css';
import './calendar.css';
import './theme.css';
import { AppProvider } from '@/components/scola/provider';
import { PwaSupport } from '@/components/scola/pwa';
import './gradebook.css';
import './attendance.css';
export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#0070c0' };
export const metadata: Metadata = {
  title: 'Scola · Axenda docente',
  description:
    'O teu espazo persoal para organizar alumnado, clases, axenda e diario docente.',
  robots: { index: false, follow: false },
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'Scola', statusBarStyle: 'default' },
  icons: { icon: { url: '/scola-app-icon.png', type: 'image/png' }, apple: '/pwa-192.png' },
  openGraph: {
    title: 'Scola · Axenda docente',
    description: 'Espazo para ensinar. Tempo para o que importa.',
    locale: 'gl_ES',
    type: 'website',
  },
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="gl">
      <body>
        <AppProvider>{children}</AppProvider>
        <PwaSupport />
      </body>
    </html>
  );
}
