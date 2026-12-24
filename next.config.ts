import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  compress: true,
  async headers() {
    return [
      {
        source: '/:path(favicon\\.ico|favicon\\.svg|icon\\.png|apple-icon\\.png)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/manifest.webmanifest',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=86400',
          },
        ],
      },
    ];
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
      },
    ],
  },
  allowedDevOrigins: [

    '10.74.254.227',
    '10.60.123.227',
    '10.51.93.227',
    '10.206.176.227',
    '10.206.176.227:3000',
    '172.20.193.227',
    '172.20.193.227:3000',
    '192.168.166.227',
    '192.168.166.227:3000',
    'localhost',
    'localhost:3000',
    '127.0.0.1',
    '127.0.0.1:3000',
    '10.38.89.227'
  ],
  experimental: {
    optimizePackageImports: ['lucide-react'],
    serverActions: {
      allowedOrigins: [
        '10.38.89.227',
        '10.74.254.227:3000',
        '10.206.176.227:3000',
        '172.20.193.227:3000',
        '172.20.193.227',
        'localhost:3000',
        'localhost',
        '127.0.0.1:3000',
        '192.168.166.227:3000',
        '192.168.166.227',
      ],
    },
  },
};

export default nextConfig;
