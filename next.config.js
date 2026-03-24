// ════════════════════════════════════════════════════════════════════════════
// next.config.js — Optimised for Vercel Edge Functions
// ════════════════════════════════════════════════════════════════════════════

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  // ── Enable App Router experimental features ───────────────────────────────
  experimental: {
    serverComponentsExternalPackages: ['trimesh', 'three'],
  },

  // ── Webpack: handle WASM & binary loaders for 3D libs ────────────────────
  webpack(config, { isServer }) {
    // Allow importing .stl files as static assets
    config.module.rules.push({
      test: /\.stl$/i,
      type: 'asset/resource',
    });

    // WASM support (open3d-web builds)
    config.experiments = { ...config.experiments, asyncWebAssembly: true };

    return config;
  },

  // ── Headers for CORS & security (Edge-friendly) ──────────────────────────
  async headers() {
    return [
      {
        source: '/api/:path*',
        headers: [
          { key: 'Access-Control-Allow-Origin',  value: '*'             },
          { key: 'Access-Control-Allow-Methods', value: 'GET,POST,OPTIONS' },
          { key: 'X-Content-Type-Options',       value: 'nosniff'       },
          { key: 'X-Frame-Options',              value: 'DENY'          },
        ],
      },
    ];
  },

  // ── Image domains ─────────────────────────────────────────────────────────
  images: {
    domains: [],
    formats: ['image/avif', 'image/webp'],
  },
};

module.exports = nextConfig;


// ════════════════════════════════════════════════════════════════════════════
// app/layout.tsx — Root layout with Google Fonts
// ════════════════════════════════════════════════════════════════════════════

/*
import type { Metadata } from 'next';
import { Playfair_Display, Cormorant_Garamond, DM_Sans } from 'next/font/google';
import './globals.css';

const playfair = Playfair_Display({
  subsets: ['latin'],
  variable: '--font-playfair',
  weight: ['400', '600', '700'],
  display: 'swap',
});

const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  variable: '--font-cormorant',
  weight: ['300', '400', '600'],
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  variable: '--font-dm-sans',
  weight: ['300', '400', '500', '600'],
  display: 'swap',
});

export const metadata: Metadata = {
  title:       'DentaAI — 3D Dental Diagnostic Suite',
  description: 'AI-powered STL mesh analysis for precise dental diagnostics.',
  keywords:    ['dental AI', 'STL analysis', 'caries detection', 'bone resorption'],
  authors:     [{ name: 'DentaAI Research' }],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${playfair.variable} ${cormorant.variable} ${dmSans.variable}`}>
      <body className="bg-butter-100 text-slate-dental antialiased">{children}</body>
    </html>
  );
}
*/


// ════════════════════════════════════════════════════════════════════════════
// app/api/analyse/route.ts — Vercel Edge Function for AI inference
// ════════════════════════════════════════════════════════════════════════════

/*
import { NextRequest, NextResponse } from 'next/server';

// Mark as Edge runtime for global low-latency
export const runtime = 'edge';

interface AnalysisRequest {
  modelId:   string;
  stlBase64: string;   // base64-encoded STL bytes
  threshold: number;   // confidence threshold 0-1
}

export async function POST(req: NextRequest) {
  try {
    const body: AnalysisRequest = await req.json();

    if (!body.stlBase64) {
      return NextResponse.json({ error: 'Missing STL data' }, { status: 400 });
    }

    // ── Call Python inference microservice (Cloud Run / Lambda) ──────────
    const inferResponse = await fetch(process.env.INFERENCE_API_URL!, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json', 'X-Api-Key': process.env.INFERENCE_API_KEY! },
      body:    JSON.stringify({
        stl_b64:   body.stlBase64,
        model_id:  body.modelId ?? 'dentanet-v3',
        threshold: body.threshold ?? 0.70,
      }),
    });

    if (!inferResponse.ok) {
      throw new Error(`Inference service error: ${inferResponse.status}`);
    }

    const result = await inferResponse.json();

    return NextResponse.json({
      success:     true,
      findings:    result.findings,
      annotations: result.annotations,
      meta: {
        model:         result.model_version,
        inference_ms:  result.latency_ms,
        timestamp:     new Date().toISOString(),
      },
    });

  } catch (err: any) {
    console.error('[/api/analyse]', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
*/


// ════════════════════════════════════════════════════════════════════════════
// vercel.json — Deployment config
// ════════════════════════════════════════════════════════════════════════════

/*
{
  "version": 2,
  "framework": "nextjs",
  "regions": ["iad1", "fra1"],       // US East + EU West for low latency
  "functions": {
    "app/api/analyse/route.ts": {
      "runtime": "edge",
      "maxDuration": 30
    }
  },
  "headers": [
    {
      "source": "/(.*)",
      "headers": [
        { "key": "X-DNS-Prefetch-Control", "value": "on" },
        { "key": "Strict-Transport-Security", "value": "max-age=63072000" }
      ]
    }
  ]
}
*/


// ════════════════════════════════════════════════════════════════════════════
// package.json — Dependencies
// ════════════════════════════════════════════════════════════════════════════

/*
{
  "name": "dental-ai-diagnostic",
  "version": "2.0.0",
  "private": true,
  "scripts": {
    "dev":   "next dev",
    "build": "next build",
    "start": "next start",
    "lint":  "next lint"
  },
  "dependencies": {
    "next":              "^14.2.0",
    "react":             "^18.3.0",
    "react-dom":         "^18.3.0",
    "@react-three/fiber": "^8.16.0",
    "@react-three/drei": "^9.105.0",
    "three":             "^0.165.0",
    "leva":              "^0.9.35"
  },
  "devDependencies": {
    "typescript":         "^5.4.0",
    "@types/node":        "^20.12.0",
    "@types/react":       "^18.3.0",
    "@types/three":       "^0.165.0",
    "tailwindcss":        "^3.4.0",
    "autoprefixer":       "^10.4.0",
    "postcss":            "^8.4.0"
  }
}
*/
