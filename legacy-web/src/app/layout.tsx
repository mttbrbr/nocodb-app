import type { Metadata } from 'next';
import { Providers } from '@/components/providers';
import './globals.css';
export const metadata: Metadata = {
  title: 'NocoDB Manager',
  icons: { icon: '/favicon.svg' },
  description: 'Il tuo spazio di lavoro per NocoDB self-hosted.',
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="it" suppressHydrationWarning>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
