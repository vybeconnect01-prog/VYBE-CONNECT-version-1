import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    base: process.env.VITE_BASE_PATH || '/',
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png'],
        manifest: {
          id: '/',
          name: 'VYBE CONNECT — Watch, Match, Create & Earn',
          short_name: 'VYBE CONNECT',
          description:
            'Short-form vertical video feed, real-time live streams, creator communities, and verified virtual economy.',
          theme_color: '#050507',
          background_color: '#050507',
          display: 'standalone',
          orientation: 'portrait',
          scope: '/',
          start_url: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
          maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
          navigateFallbackDenylist: [/^\/api\//, /^\/uploads\//],
          runtimeCaching: [
            {
              urlPattern: /^\/api\/(health|catalog\/economy|system-notifications)/,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'vybe-api-cache',
                expiration: { maxEntries: 30, maxAgeSeconds: 60 * 15 },
                networkTimeoutSeconds: 4,
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'vybe-fonts-cache',
                expiration: { maxEntries: 16, maxAgeSeconds: 60 * 60 * 24 * 365 },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      // Guards Vite 8 + vite-plugin-pwa dev SW registration against SendBeforeConnectError
      // when HMR is disabled (DISABLE_HMR=true) or before the HMR WebSocket finishes connecting.
      {
        name: 'vybe-pwa-vite8-hmr-guard',
        apply: 'serve',
        transformIndexHtml: {
          order: 'post',
          handler(html: string): string {
            if (process.env.DISABLE_HMR === 'true') {
              return html.replace(
                /<script id="vite-plugin-pwa:register-dev-sw"[^>]*>[\s\S]*?<\/script>/g,
                ''
              );
            }
            return html;
          },
        },
        transform(code: string, id: string): { code: string; map: null } | undefined {
          if (!id.includes('pwa-entry-point-loaded')) {
            return undefined;
          }
          const hmrDisabled = process.env.DISABLE_HMR === 'true';
          const patched = code.replace(
            /import\.meta\.hot\.send\(([^)]*)\);?/g,
            hmrDisabled
              ? '/* HMR disabled: skipped dev SW WS handshake */'
              : `if (import.meta.hot) {
                  import.meta.hot.on('vite:ws:connect', () => {
                    Promise.resolve(import.meta.hot?.send($1)).catch(() => {});
                  });
                }`
          );
          return { code: patched, map: null };
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
