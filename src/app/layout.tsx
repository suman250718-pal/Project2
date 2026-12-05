import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'The AI Learning Companion — Binary Search',
  description:
    'Interactive Socratic Binary Search tutor with progressive hints, Boundary Replay, and privacy-first weekly and monthly learning reviews.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
