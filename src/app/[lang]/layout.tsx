// Next Imports
import { headers } from 'next/headers';

// MUI Imports
import InitColorSchemeScript from '@mui/material/InitColorSchemeScript';

// Third-party Imports
import 'react-perfect-scrollbar/dist/css/styles.css';

// Type Imports
import type { ChildrenType } from '@core/types';
import type { Locale } from '@configs/i18n';

// Component Imports

// HOC Imports
import TranslationWrapper from '@/hocs/TranslationWrapper';

// Config Imports
import { i18n } from '@configs/i18n';

// Util Imports
import { getSystemMode } from '@core/utils/serverHelpers';
import { resolveLocale } from '@/utils/getDictionary';

// Style Imports
import '@/app/globals.css';

// Generated Icon CSS Imports
import '@assets/iconify-icons/generated-icons.css';
import QueryProvider from '@/rest/client/query-provider';
import { NavigationGuardProvider } from 'next-navigation-guard';
import ProgressProvider from '@/contexts/progressProvider';
import TokenCheckProvider from '@/contexts/TokenCheckProvider';
import AppReactToastify from '@/libs/styles/AppReactToastify';

export const metadata = {
  title: '树洞',
  description: '安全、私密的即时通讯',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icons/icon-192x192.png', sizes: '192x192', type: 'image/png' }
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }]
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: '树洞'
  }
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#7367F0'
};

const RootLayout = async (props: ChildrenType & { params: Promise<{ lang: Locale }> }) => {
  const params = await props.params;
  const { children } = props;

  // Vars
  const headersList = await headers();
  const systemMode = await getSystemMode();
  const lang = resolveLocale(params.lang);
  const direction = i18n.langDirection[lang];

  return (
    <TranslationWrapper headersList={headersList} lang={lang}>
      <html id='__next' lang={lang} dir={direction} suppressHydrationWarning>
        <body className='flex is-full min-bs-full flex-auto flex-col'>
          <InitColorSchemeScript attribute='data' defaultMode={systemMode} />
          <TokenCheckProvider>
            <NavigationGuardProvider>
              <ProgressProvider>
                <QueryProvider>
                  {children}
                  <AppReactToastify position='bottom-center' autoClose={1000} />
                </QueryProvider>
              </ProgressProvider>
            </NavigationGuardProvider>
          </TokenCheckProvider>
        </body>
      </html>
    </TranslationWrapper>
  );
};

export default RootLayout;
