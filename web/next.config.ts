import type { NextConfig } from 'next';

/**
 * Export estático, y no un servidor de Next.
 *
 * A bordo no hay internet. Una app que para dibujar una pantalla tiene que
 * pedírsela a un servidor no sirve en un barco: lo que se instala en la compu
 * tiene que ser la aplicación entera, archivos sueltos que el navegador ya tiene
 * guardados. Por eso nada de Server Components con datos, ni Server Actions, ni
 * rutas de API de Next — la API es la que ya existe, en app/, y se le habla por
 * HTTP solo cuando hay señal.
 *
 * Consecuencia práctica: `next build` deja en out/ un sitio estático que el mismo
 * Express sirve como archivos. Un solo despliegue, no dos.
 */
const nextConfig: NextConfig = {
  output: 'export',

  // Sin esto, /registro apunta a /registro.html y el fallback de Express tendría
  // que adivinar. Con barra final cada ruta es su propia carpeta con index.html,
  // que es lo que un servidor de archivos resuelve sin ayuda.
  trailingSlash: true,

  // El export estático no puede optimizar imágenes en tiempo de pedido (no hay
  // servidor que las procese). Las que usa la app son cuatro íconos propios.
  images: { unoptimized: true },

  // Que el build falle si hay un error de tipos. Un error de tipos que llega al
  // barco es una pantalla en blanco a 200 millas de la costa.
  typescript: { ignoreBuildErrors: false },

  // Oculta la versión del framework en las respuestas, igual que hace el Express.
  poweredByHeader: false,
};

export default nextConfig;
