import type { Metadata } from 'next';
import { Manrope } from 'next/font/google';
import './globals.css';

const manrope = Manrope({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  display: 'swap',
  variable: '--font-manrope',
});

export const metadata: Metadata = {
  title: 'FYP Git Governance Portal',
  description: 'Role-Based GitHub Governance for Final Year Projects',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={`${manrope.className} ${manrope.variable} font-medium text-slate-900 min-h-screen antialiased selection:bg-violet-200 selection:text-violet-900 relative overflow-x-hidden`}>
        {/* Liquid Morphism Background Orbs */}
        <div className="fixed -top-24 -left-24 w-[30rem] h-[30rem] bg-violet-400/30 blur-3xl pointer-events-none liquid-blob -z-10" />
        <div className="fixed top-1/4 -right-24 w-[32rem] h-[32rem] bg-cyan-400/25 blur-3xl pointer-events-none liquid-blob -z-10" />
        <div className="fixed -bottom-24 left-1/3 w-[28rem] h-[28rem] bg-fuchsia-300/25 blur-3xl pointer-events-none liquid-blob -z-10" />
        {children}
      </body>
    </html>
  );
}
