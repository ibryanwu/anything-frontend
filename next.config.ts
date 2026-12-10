import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  basePath: process.env.BASEPATH,
  redirects: async () => {
    return [
      {
        source: '/',
        destination: '/en/login',
        permanent: true,
        locale: false
      },
      {
        source: '/:lang(en|fr|ar)',
        destination: '/:lang/login',
        permanent: true,
        locale: false
      },
      {
        source: '/((?!(?:en|fr|ar|front-pages|favicon.ico|apple-touch-icon.png|favicon-32x32.png|manifest.webmanifest)\\b)):path',
        destination: '/en/:path',
        permanent: true,
        locale: false
      },
      {
        source: '/:lang/me',
        destination: '/:lang/settings',
        permanent: false,
        locale: false
      }
    ];
  },
  eslint: {
    ignoreDuringBuilds: true // 确保 ESLint 不会在构建时报错
  }
};

export default nextConfig;
