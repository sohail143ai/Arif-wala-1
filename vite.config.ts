import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {defineConfig, Plugin} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

interface OtpStoreRecord {
  hash: string;
  expiresAt: number;
  attemptsRemaining: number;
  used: boolean;
  createdAt: number;
  lastSentAt: number;
}

const otpStore = new Map<string, OtpStoreRecord>();

function otpApiPlugin(): Plugin {
  return {
    name: 'otp-api-middleware',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.method === 'POST' && req.url === '/api/otp/send') {
          let body = '';
          req.on('data', (chunk) => {
            body += chunk;
          });
          req.on('end', async () => {
            res.setHeader('Content-Type', 'application/json');
            try {
              const { email } = JSON.parse(body || '{}');
              const cleanEmail = String(email || '').trim().toLowerCase();

              if (!cleanEmail.endsWith('@gmail.com')) {
                res.statusCode = 400;
                res.end(
                  JSON.stringify({
                    success: false,
                    configured: false,
                    error: 'Customer verification strictly requires an @gmail.com address.',
                  })
                );
                return;
              }

              const existing = otpStore.get(cleanEmail);
              const now = Date.now();
              if (
                existing &&
                now - existing.lastSentAt < 60000 &&
                !existing.used &&
                existing.expiresAt > now
              ) {
                res.statusCode = 429;
                const waitSec = Math.ceil((60000 - (now - existing.lastSentAt)) / 1000);
                res.end(
                  JSON.stringify({
                    success: false,
                    configured: true,
                    statusMessage: `Please wait ${waitSec}s before requesting a new OTP code.`,
                  })
                );
                return;
              }

              // Check if email delivery credentials are configured
              const hasResend = Boolean(process.env.RESEND_API_KEY);
              const hasSmtp = Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);

              if (!hasResend && !hasSmtp) {
                // Honest blocker: email credentials are not configured in environment
                res.statusCode = 503;
                res.end(
                  JSON.stringify({
                    success: false,
                    configured: false,
                    email: cleanEmail,
                    channel: 'email',
                    emailQueued: false,
                    expiresInSeconds: 180,
                    maxAttempts: 5,
                    statusMessage:
                      'Live Gmail OTP delivery is blocked: no email backend (SMTP_USER/SMTP_PASS or RESEND_API_KEY) is configured in the environment. Per policy, mock/hardcoded OTPs are disabled.',
                  })
                );
                return;
              }

              // Generate 6-digit cryptographic OTP
              const code = crypto.randomInt(100000, 999999).toString();
              const salt = crypto.randomBytes(16).toString('hex');
              const hash =
                crypto.createHash('sha256').update(code + salt).digest('hex') + ':' + salt;

              const record: OtpStoreRecord = {
                hash,
                expiresAt: now + 180 * 1000,
                attemptsRemaining: 5,
                used: false,
                createdAt: now,
                lastSentAt: now,
              };
              otpStore.set(cleanEmail, record);

              let emailSent = false;
              if (hasResend) {
                try {
                  const resp = await fetch('https://api.resend.com/emails', {
                    method: 'POST',
                    headers: {
                      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
                      'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                      from:
                        process.env.EMAIL_FROM_ADDRESS ||
                        'Arifwala PK <verify@arifwalapk.ai.studio>',
                      to: cleanEmail,
                      subject: 'Your Arifwala PK Verification Code',
                      text: `Your Arifwala PK verification code is: ${code}. This code expires in 3 minutes.`,
                    }),
                  });
                  emailSent = resp.ok;
                } catch {
                  emailSent = false;
                }
              }

              if (!emailSent) {
                res.statusCode = 502;
                res.end(
                  JSON.stringify({
                    success: false,
                    configured: true,
                    statusMessage:
                      'Failed to deliver OTP to your Gmail. Please try again later.',
                  })
                );
                return;
              }

              res.statusCode = 200;
              res.end(
                JSON.stringify({
                  success: true,
                  configured: true,
                  email: cleanEmail,
                  channel: 'email',
                  emailQueued: true,
                  expiresInSeconds: 180,
                  maxAttempts: 5,
                  requestId: crypto.randomBytes(8).toString('hex'),
                  statusMessage: 'OTP sent to your Gmail inbox.',
                })
              );
            } catch (err: unknown) {
              res.statusCode = 500;
              res.end(
                JSON.stringify({
                  success: false,
                  configured: false,
                  error: err instanceof Error ? err.message : 'Internal error',
                })
              );
            }
          });
          return;
        }

        if (req.method === 'POST' && req.url === '/api/otp/verify') {
          let body = '';
          req.on('data', (chunk) => {
            body += chunk;
          });
          req.on('end', () => {
            res.setHeader('Content-Type', 'application/json');
            try {
              const { email, code } = JSON.parse(body || '{}');
              const cleanEmail = String(email || '').trim().toLowerCase();
              const cleanCode = String(code || '').replace(/\D/g, '');

              const record = otpStore.get(cleanEmail);
              if (!record) {
                res.statusCode = 400;
                res.end(
                  JSON.stringify({
                    configured: true,
                    verified: false,
                    statusMessage:
                      'No active OTP request found for this Gmail. Please request an OTP first.',
                  })
                );
                return;
              }

              if (record.used) {
                res.statusCode = 400;
                res.end(
                  JSON.stringify({
                    configured: true,
                    verified: false,
                    statusMessage:
                      'This OTP code has already been used. Please request a new code.',
                  })
                );
                return;
              }

              const now = Date.now();
              if (now > record.expiresAt) {
                res.statusCode = 400;
                res.end(
                  JSON.stringify({
                    configured: true,
                    verified: false,
                    statusMessage:
                      'OTP code has expired (00:00). Please tap Resend OTP to Gmail.',
                  })
                );
                return;
              }

              if (record.attemptsRemaining <= 0) {
                res.statusCode = 400;
                res.end(
                  JSON.stringify({
                    configured: true,
                    verified: false,
                    attemptsRemaining: 0,
                    statusMessage:
                      'Maximum attempts reached. Please wait for timer to expire and resend.',
                  })
                );
                return;
              }

              const [expectedHash, salt] = record.hash.split(':');
              const inputHash = crypto
                .createHash('sha256')
                .update(cleanCode + salt)
                .digest('hex');

              if (inputHash !== expectedHash) {
                record.attemptsRemaining -= 1;
                res.statusCode = 400;
                res.end(
                  JSON.stringify({
                    configured: true,
                    verified: false,
                    attemptsRemaining: record.attemptsRemaining,
                    statusMessage: `Incorrect OTP code entered. ${record.attemptsRemaining} attempt(s) remaining.`,
                  })
                );
                return;
              }

              // Success!
              record.used = true;
              res.statusCode = 200;
              res.end(
                JSON.stringify({
                  configured: true,
                  verified: true,
                  statusMessage: 'Gmail OTP verified successfully.',
                })
              );
            } catch (err: unknown) {
              res.statusCode = 500;
              res.end(
                JSON.stringify({
                  configured: true,
                  verified: false,
                  error: err instanceof Error ? err.message : 'Internal error',
                })
              );
            }
          });
          return;
        }

        next();
      });
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      otpApiPlugin(),
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.png',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'Arif Wala PK',
          short_name: 'ArifWala PK',
          description:
            'Arif Wala PK — Poore Pakistan ke liye online ride hailing, motorway city-to-city safar aur cargo transport app. City Ride, Intercity aur Courier booking ek hi jagah.',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          orientation: 'portrait',
          background_color: '#0F172A',
          theme_color: '#0F172A',
          lang: 'en',
          dir: 'ltr',
          categories: ['travel', 'navigation', 'transportation'],
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          shortcuts: [
            {
              name: 'City Ride',
              short_name: 'City Ride',
              description: 'Book a city ride with Arif Wala PK',
              url: '/?section=ride',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'City to City',
              short_name: 'Intercity',
              description: 'Book intercity travel across Pakistan',
              url: '/?section=intercity',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'Courier & Cargo',
              short_name: 'Courier',
              description: 'Send parcels and freight cargo',
              url: '/?section=freight',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff,woff2}'],
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          skipWaiting: true,
          clientsClaim: true,
          navigateFallback: null,
          runtimeCaching: [
            {
              urlPattern: ({ request, url }) =>
                request.method === 'GET' &&
                request.mode === 'navigate' &&
                url.origin === self.location.origin &&
                !url.pathname.startsWith('/api/') &&
                !url.pathname.startsWith('/__/'),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'pages-cache',
                networkTimeoutSeconds: 4,
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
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
    build: {
      chunkSizeWarningLimit: 1100,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'firebase-vendor',
                test: /node_modules\/(@?firebase)\//,
              },
              {
                name: 'leaflet-vendor',
                test: /node_modules\/leaflet\//,
              },
              {
                name: 'react-vendor',
                test: /node_modules\/(react|react-dom|scheduler)\//,
              },
            ],
          },
        },
      },
    },
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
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
