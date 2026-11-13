import './globals.css';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import AuthProvider from '@/components/AuthProvider';
import ToastProvider from '@/components/Toast';

const inter = Inter({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });
const jakarta = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-display', display: 'swap' });
export const metadata = {
  title: {
    default: 'Softmax Forms — forms built by AI, shared in seconds',
    template: '%s · Softmax Forms',
  },
  description:
    'Describe a form in plain words and let AI build it. Collect responses, control sign-in and captcha, and embed anywhere — in one place.',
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
