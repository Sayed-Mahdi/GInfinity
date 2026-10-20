import type { Metadata } from 'next';
import { ClerkProvider } from '@clerk/nextjs';
import { AppShell } from '@/components/app-shell';
import './globals.css';

export const metadata: Metadata = {
  title: 'GInfinity — Your Financial Picture',
  description: 'GInfinity financial dashboard, local development preview.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" suppressHydrationWarning>
    <body><ClerkProvider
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
