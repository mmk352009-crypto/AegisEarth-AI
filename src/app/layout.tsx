import type { Metadata } from 'next';
import 'leaflet/dist/leaflet.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'AegisEarth AI — ISRO DMSP Agentic Disaster Assessment & Response',
  description:
    'Production-grade, security-hardened multi-agent disaster assessment, <=10m UAV photogrammetric georeferencing, and emergency dispatch system aligned with ISRO DMSP.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#050912] text-slate-100 antialiased selection:bg-cyan-500/30 selection:text-cyan-100">
        {children}
      </body>
    </html>
  );
}
