import type { Metadata } from 'next';
import '@fontsource/fraunces/400.css';
import '@fontsource/fraunces/600.css';
import '@fontsource/fraunces/600-italic.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'Diya: Keep the diya lit. Together.',
  description: 'A one-line diary you keep with your best friend. Your streak grows only when you both write, and your words stay private.',
  icons: { icon: '/icon.png' },
  openGraph: { title: 'Diya', description: 'Keep the diya lit. Together.', images: ['/jodi.webp'] },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
