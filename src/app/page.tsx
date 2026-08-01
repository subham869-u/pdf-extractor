'use client';

import dynamic from 'next/dynamic';
import { Sparkles } from 'lucide-react';

// Dynamically load the main app component with SSR disabled
const ImporterApp = dynamic(
  () => import('../components/importer-app').then((mod) => mod.ImporterApp),
  {
    ssr: false,
    loading: () => (
      <div className="flex-1 flex flex-col items-center justify-center min-h-screen bg-zinc-950 text-zinc-100">
        <div className="flex flex-col items-center space-y-4 animate-pulse">
          <Sparkles className="w-12 h-12 text-indigo-400 animate-spin" />
          <h3 className="text-xl font-bold text-zinc-200">Initializing SSC PDF Importer...</h3>
          <p className="text-xs text-zinc-550">Loading local worker and database schemas</p>
        </div>
      </div>
    ),
  }
);

export default function Home() {
  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      <ImporterApp />
    </main>
  );
}
