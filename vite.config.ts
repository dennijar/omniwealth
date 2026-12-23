import path from "path";
import { fileURLToPath } from "url";
import type { ServerResponse } from "node:http";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type VercelHandler = (req: VercelRequest, res: VercelResponse) => Promise<unknown> | unknown;
type DevApiResponse = ServerResponse & {
  status?: (code: number) => DevApiResponse;
  json?: (data: unknown) => DevApiResponse;
  send?: (data: unknown) => DevApiResponse;
};

/**
 * Runs the Vercel serverless handlers in api/*.ts inside `vite dev`, so
 * /api/market, /api/news and /api/notify behave the same locally and on Vercel.
 */
function devApiPlugin(): Plugin {
  return {
    name: "omniwealth-dev-api",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const rawUrl = req.url ?? "";
        if (!rawUrl.startsWith("/api/")) return next();
        const url = new URL(rawUrl, "http://localhost");
        const name = url.pathname.slice("/api/".length);
        if (!/^[a-z0-9-]+$/i.test(name)) return next();

        void (async () => {
          try {
            const mod = await server.ssrLoadModule(`/api/${name}.ts`) as { default?: VercelHandler };
            if (typeof mod.default !== "function") return next();

            const query: Record<string, string | string[]> = {};
            for (const key of new Set(url.searchParams.keys())) {
              const values = url.searchParams.getAll(key);
              query[key] = values.length > 1 ? values : values[0];
            }

            let body: unknown;
            if (["POST", "PUT", "PATCH"].includes(req.method ?? "GET")) {
              const chunks: Buffer[] = [];
              for await (const chunk of req) {
                chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk as Buffer);
              }
              const raw = Buffer.concat(chunks).toString("utf8");
              if (raw) {
                try { body = JSON.parse(raw); } catch { body = raw; }
              }
            }

            const vreq = Object.assign(req, { query, body }) as unknown as VercelRequest;
            const out = res as DevApiResponse;
            out.status = (code: number) => { out.statusCode = code; return out; };
            out.json = (data: unknown) => {
              out.setHeader("Content-Type", "application/json; charset=utf-8");
              out.end(JSON.stringify(data));
              return out;
            };
            out.send = (data: unknown) => {
              if (typeof data === "string" || Buffer.isBuffer(data)) {
                out.end(data);
              } else {
                out.setHeader("Content-Type", "application/json; charset=utf-8");
                out.end(JSON.stringify(data));
              }
              return out;
            };

            await mod.default(vreq, out as unknown as VercelResponse);
          } catch (error) {
            if (!res.headersSent) {
              res.statusCode = 500;
              res.setHeader("Content-Type", "application/json; charset=utf-8");
              res.end(JSON.stringify({
                error: "DEV_API_ERROR",
                message: error instanceof Error ? error.message : "Unknown dev API error",
              }));
            } else {
              res.end();
            }
          }
        })();
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Expose server-only secrets from .env.local to the dev API handlers
  // (never prefixed with VITE_, so they are never bundled into the client).
  const env = loadEnv(mode, process.cwd(), "");
  for (const key of ["MARKETAUX_API_KEY", "RESEND_API_KEY", "TOKEN_TERMINAL_API_KEY", "FINNHUB_API_KEY"]) {
    if (env[key] && !process.env[key]) process.env[key] = env[key];
  }

  return {
  server: {
    host: '0.0.0.0',
    // Allow the Arena/Vercel-style preview hostnames in dev (Vite ≥7 blocks
    // unknown hosts by default). Never enable this in production builds.
    allowedHosts: true,
  },
  build: {
    rollupOptions: {
      output: {
        // Split large third-party libraries so no single chunk dominates the
        // first load on mobile connections.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('@supabase')) return 'vendor-supabase';
          if (id.includes('react-router') || id.includes('react-dom') || id.includes('/react/') || id.includes('scheduler')) return 'vendor-react';
          if (id.includes('lucide-react')) return 'vendor-icons';
          if (id.includes('date-fns') || id.includes('decimal.js') || id.includes('zustand') || id.includes('clsx') || id.includes('tailwind-merge')) return 'vendor-utils';
          if (id.includes('react-phone-number-input') || id.includes('libphonenumber-js')) return 'vendor-phone';
          return 'vendor-misc';
        },
      },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    devApiPlugin(),
    VitePWA({
      /**
       * autoUpdate: the new SW activates in the background and takes over
       * on the next page load — no "please refresh" prompts needed.
       */
      registerType: "autoUpdate",

      /**
       * Assets Vite will precache. These must exist in /public.
       * Required icon sizes are listed in the manifest.icons below.
       */
      includeAssets: [
        "favicon.svg",
        "apple-touch-icon.png",
        "robots.txt",
      ],

      manifest: {
        name: "OmniWealth - Smart Tracker",
        short_name: "OmniWealth",
        description: "Local-first wealth management and financial intelligence.",
        theme_color: "#060D1F",
        background_color: "#060D1F",
        display: "standalone",
        scope: "/",
        start_url: "/",
        orientation: "portrait-primary",
        icons: [
          {
            src: "/icons/pwa-192x192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "/icons/pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
          },
          {
            // Maskable variant — ensures no white border on Android adaptive icons
            src: "/icons/pwa-512x512-maskable.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },

      workbox: {
        /**
         * PRECACHE STRATEGY — App Shell (HTML / JS / CSS)
         * Everything Vite emits is fingerprinted; precache them all so the
         * app loads instantly with zero network dependency.
         */
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],

        /**
         * RUNTIME CACHING — extend to API calls / fonts / images loaded lazily.
         */
        runtimeCaching: [
          {
            // Google Fonts stylesheets
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: "CacheFirst",
            options: {
              cacheName: "google-fonts-cache",
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Google Fonts woff2 files
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: "CacheFirst",
            options: {
              cacheName: "gstatic-fonts-cache",
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            /**
             * Local API routes (adjust the regex to match your actual API base).
             * NetworkFirst means: try live data, fall back to cache if offline.
             */
            urlPattern: /^\/api\/.*/i,
            handler: "NetworkFirst",
            options: {
              cacheName: "api-cache",
              expiration: {
                maxEntries: 50,
                maxAgeSeconds: 60 * 60 * 24, // 24 h
              },
              cacheableResponse: { statuses: [0, 200] },
              networkTimeoutSeconds: 10,
            },
          },
        ],
      },

      /**
       * Enables Workbox's injectManifest or generateSW logs during `vite build`.
       * Set to false for CI to reduce noise.
       */
      devOptions: {
        enabled: true,          // register SW in dev so you can test via DevTools
        type: "module",
      },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  };
});
