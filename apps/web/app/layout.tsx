import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, getLocale } from 'next-intl/server';
import { Inter } from 'next/font/google';
import localFont from 'next/font/local';
import './globals.css';
import { Providers } from './components/providers/Providers';
import Chat from './components/Chat';
import { getServerBranding, getServerAnalytics, getServerChatWidget, getServerSupportLinks } from './lib/branding.server';
import { AnalyticsScripts } from './components/AnalyticsScripts';
import { SignupSourceCapture } from './components/SignupSourceCapture';
import { PluginProviders, PluginSlot } from './lib/plugin-slots';
import { PluginInitializer } from './components/PluginInitializer';
import GlossaryTooltipProvider from './components/glossary/GlossaryTooltipProvider';
import { getDemoRole } from './demo/server-cookie';
import { cookies } from 'next/headers';
import { THEME_COOKIE, parseThemePreference, themeBootScript } from './lib/theme';

const inter = Inter({
  subsets: ['latin', 'cyrillic'],
  weight: ['300', '400', '500', '600'],
  variable: '--font-inter',
  display: 'swap',
});

const geistMono = localFont({
  src: './fonts/GeistMonoVF.woff',
  variable: '--font-geist-mono',
  preload: false,
});

export async function generateMetadata(): Promise<Metadata> {
  const branding = await getServerBranding();

  const schoolName = branding.schoolName || 'CosmicLMS';
  const description = branding.schoolTagline && branding.schoolTagline !== 'Education OS'
    ? branding.schoolTagline
    : schoolName;

  return {
    title: {
      default: schoolName,
      template: `%s — ${schoolName}`,
    },
    description,
    openGraph: {
      title: schoolName,
      description,
      siteName: schoolName,
    },
    twitter: {
      card: 'summary',
      title: schoolName,
      description,
    },
    icons: {
      icon: branding.schoolIcon || '/default-favicon.ico',
      apple: branding.schoolIcon || '/default-favicon.ico',
    },
  };
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = await getLocale();
  const messages = await getMessages();
  const initialBranding = await getServerBranding();
  const analytics = await getServerAnalytics();
  const chatWidget = await getServerChatWidget();
  const supportLinks = await getServerSupportLinks();
  // Read here rather than in the client: the server and the browser have to
  // agree about whether the demo is on, or hydration repaints the whole tree.
  const demoRole = await getDemoRole();
  const themePreference = parseThemePreference((await cookies()).get(THEME_COOKIE)?.value);

  return (
    // "system" is resolved by the boot script before paint, so the attribute
    // can differ from the server render.
    <html
      lang={locale}
      data-theme={themePreference === 'system' ? undefined : themePreference}
      // Palette for @uiw markdown previews/editors; mirrors data-theme.
      data-color-mode={themePreference === 'system' ? undefined : themePreference}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body className={`${inter.variable} ${geistMono.variable}`}>
        <NextIntlClientProvider messages={messages}>
          <Providers initialBranding={initialBranding} demoRole={demoRole}>
            {/* The demo has no model behind it — see plugin-init's withoutAi. */}
            <PluginInitializer withoutAi={demoRole !== null} />
            <PluginProviders>
              {children}
              <PluginSlot name="layout.fab" supportLinks={supportLinks} />
              <GlossaryTooltipProvider />
            </PluginProviders>
          </Providers>
          <Chat code={chatWidget.code} />
        </NextIntlClientProvider>
        <AnalyticsScripts analytics={analytics} />
        <SignupSourceCapture />
      </body>
    </html>
  );
}

