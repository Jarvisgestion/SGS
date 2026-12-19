import type { Metadata, Viewport } from 'next';
import './globals.css';
import RegistrarServiceWorker from '@/componentes/RegistrarServiceWorker';

export const metadata: Metadata = {
  title: 'SGS — Sistema de Gestión de Seguridad',
  description: 'Carga de registros del SGS a bordo, con o sin internet.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icono-192.png', apple: '/icono-192.png' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#10212e',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-AR">
      <body>
        <RegistrarServiceWorker />
        {children}
      </body>
    </html>
  );
}
