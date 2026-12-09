import type { Metadata, Viewport } from 'next';
import { ClerkProvider } from '@clerk/nextjs';
import { AppShell } from '@/components/app-shell';
import { PhoneScaleLock } from '@/components/phone-scale-lock';
import './globals.css';
import './midnight-blue.css';
import './carbon-cobalt.css';
import './transaction-layout-fix.css';
import './feature-chrome-v213.css';
import './overview-compact-v214.css';
import './finance-view-v227.css'; // GINFINITY_V227_DESKTOP_FIT
import './finance-view-v228.css'; // GINFINITY_V228_EXACT_DESKTOP
import './finance-view-v229.css'; // GINFINITY_V229_UNIFIED_PHONE_LAYOUT
import './phone-layout-consistency-v2.css';
import './phone-zoom-lock.css';
import './phone-scale-lock.css';
import './brand-refresh.css'; // StalkMoney brand refresh: solid surfaces, one typeface, brand lime


export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export const metadata: Metadata = {
  title: 'StalkMoney — Your Financial Picture',
  description: 'StalkMoney: see all your money in one place. Accounts, budgets, goals, receipts and split bills.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" data-appearance="carbon-signal" data-theme="light" suppressHydrationWarning>
    <body><PhoneScaleLock /><ClerkProvider
      signInUrl="/login"
      signUpUrl="/signup"
      signInFallbackRedirectUrl="/"
      signUpFallbackRedirectUrl="/"
      appearance={{
        options: { unsafe_disableDevelopmentModeWarnings: process.env.NODE_ENV === "development" },
        variables: {
          colorPrimary: 'var(--accent)',
          colorBackground: 'var(--surface)',
          borderRadius: '0.75rem',
          fontFamily: 'inherit',
        },
      }}
    ><AppShell>{children}</AppShell></ClerkProvider></body>
  </html>;
}