import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Inter, JetBrains_Mono } from 'next/font/google';
import { AppShell } from '@/components/shell';
import './globals.css';

const inter = Inter({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-inter' });
const mono = JetBrains_Mono({ subsets: ['latin'], weight: ['400'], variable: '--font-jetbrains' });

export const metadata: Metadata = {
  // Link previews need a full address. Without this the build writes localhost into them.
  metadataBase: new URL('https://redline.sergushkin.dev'),
  alternates: { canonical: './' },
  // Each screen names itself, so tabs, bookmarks and history can be told apart.
  title: { default: 'Redline Supply', template: '%s · Redline Supply' },
  description: 'Ask suppliers once. Approve every change. Keep the history.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${mono.variable}`}>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
