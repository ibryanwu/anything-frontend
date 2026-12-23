import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  basePath: process.env.BASEPATH,
  redirects: async () => {
    // Only `zh` is supported (see src/configs/i18n.ts). Temporary redirects, so browsers don't cache them.
    return [
      {
        source: '/',
        destination: '/zh/login',
        permanent: false,
        locale: false
      },
      {
        // `/en/zh` comes from the old permanent `/zh` redirect that browsers may still have cached.
        source: '/:lang(en|fr|ar)/:zh(zh)?',
        destination: '/zh/login',
        permanent: false,
        locale: false
      },
      {
        source: '/:lang(en|fr|ar)/:path+',
        destination: '/zh/:path+',
        permanent: false,
        locale: false
      },
      {
        source: '/((?!(?:zh|en|fr|ar|front-pages|favicon.ico|apple-touch-icon.png|favicon-32x32.png|manifest.webmanifest)\\b)):path',
        destination: '/zh/:path',
        permanent: false,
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
