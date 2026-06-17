/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import ShootingGame from './components/ShootingGame';

export default function App() {
  return (
    <div className="min-h-screen bg-[#020205] text-slate-100 flex flex-col justify-between overflow-x-hidden antialiased">
      {/* Background radial atmosphere glow */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-950/20 via-slate-950/0 to-slate-950/0 pointer-events-none z-0" />
      
      {/* Spacer center content */}
      <main className="flex-grow flex items-center justify-center p-4 relative z-10">
        <ShootingGame />
      </main>

      {/* Retro bottom carbon bar */}
      <footer className="py-4 text-center border-t border-slate-950 bg-slate-950/40 text-xs text-slate-500 font-mono relative z-10">
        <div className="max-w-6xl mx-auto px-4 flex flex-col sm:flex-row justify-between items-center gap-2">
          <span>SPACE SHIFT ARCADE — v1.0.0</span>
          <span>© 2026 PILOT COMMAND. ALL RIGHTS RESERVED.</span>
        </div>
      </footer>
    </div>
  );
}

