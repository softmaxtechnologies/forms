import './globals.css';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import AuthProvider from '@/components/AuthProvider';
import ToastProvider from '@/components/Toast';

const inter = Inter({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });
const jakarta = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-display', display: 'swap' });

export const metadata = {
  title: {
    default: 'Softmax Forms — forms that fill your Google Sheet',
    template: '%s · Softmax Forms',
  },
  description:
    'Build beautiful forms and surveys, collect responses straight into your own Google Sheet, control sign-in & captcha, and embed anywhere.',
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#6c4cf5',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className={`${inter.variable} ${jakarta.variable}`}>
        <ToastProvider>
          <AuthProvider>{children}</AuthProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
