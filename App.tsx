import React, { useState } from 'react';
import { AppMode } from './types';
import LiveCompanion from './components/LiveCompanion';
import NDStateMonitor from './components/NDStateMonitor';
import TransparencyPanel from './components/TransparencyPanel';

function App() {
  const [mode, setMode] = useState<AppMode>(AppMode.HOME);
  const [showTransparency, setShowTransparency] = useState(false);

  const renderContent = () => {
    switch (mode) {
      case AppMode.LIVE_COMPANION:
        return <LiveCompanion onBack={() => setMode(AppMode.HOME)} />;
      case AppMode.ND_MONITOR:
        return <NDStateMonitor onBack={() => setMode(AppMode.HOME)} />;
      default:
        return (
          <div className="flex flex-col items-center justify-center min-h-screen p-6 relative overflow-hidden">
            
            {/* Ambient Background Effects */}
            <div className="absolute top-[-20%] left-[-10%] w-[600px] h-[600px] bg-indigo-900/20 rounded-full blur-[128px] pointer-events-none" />
            <div className="absolute bottom-[-20%] right-[-10%] w-[600px] h-[600px] bg-teal-900/20 rounded-full blur-[128px] pointer-events-none" />

            <div className="max-w-6xl w-full z-10 flex flex-col gap-12">
              
              {/* Hero Section */}
              <header className="text-center space-y-6">
                <div className="inline-block px-3 py-1 rounded-full border border-slate-700 bg-slate-900/50 backdrop-blur-sm">
                  <span className="text-xs font-mono font-bold text-indigo-400 tracking-widest uppercase">
                    System v2.5 • Gemini Live Enabled
                  </span>
                </div>
                <h1 className="text-6xl md:text-7xl font-extrabold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-slate-100 via-indigo-200 to-slate-300 drop-shadow-sm">
                  NeuroBridge
                </h1>
                <p className="text-lg md:text-xl text-slate-400 max-w-2xl mx-auto leading-relaxed font-light">
                  An adaptive cognitive interface for neurodivergent minds.
                  <br className="hidden md:block" />
                  Bridging the gap between internal processing and external social dynamics through real-time AI augmentation.
                </p>
              </header>

              {/* Action Grid */}
              <div className="grid md:grid-cols-2 gap-8 w-full mt-4">
                
                {/* Live Companion Card */}
                <button 
                  onClick={() => setMode(AppMode.LIVE_COMPANION)}
                  className="group relative flex flex-col h-full bg-slate-900/40 border border-slate-800 hover:border-indigo-500/50 rounded-3xl p-8 text-left transition-all duration-500 hover:bg-slate-800/60 hover:shadow-[0_0_40px_-10px_rgba(99,102,241,0.3)] backdrop-blur-sm"
                >
                  <div className="mb-6 w-14 h-14 rounded-2xl bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20 group-hover:scale-110 transition-transform duration-500">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-7 w-7 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                  </div>
                  <h2 className="text-2xl font-bold text-slate-100 mb-3 group-hover:text-indigo-300 transition-colors">
                    Sensory & Social Companion
                  </h2>
                  <p className="text-slate-400 leading-relaxed mb-8 flex-1">
                    Real-time social decoding and executive support. Analyze screen content for context, practice interactions, or receive grounding guidance during high-stress moments.
                  </p>
                  
                  <div className="flex items-center gap-2 text-sm font-semibold text-indigo-400 uppercase tracking-wide">
                    <span>Initiate Uplink</span>
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 transform group-hover:translate-x-1 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
                    </svg>
                  </div>
                </button>

                {/* ND Monitor Card */}
                <button 
                  onClick={() => setMode(AppMode.ND_MONITOR)}
                  className="group relative flex flex-col h-full bg-slate-900/40 border border-slate-800 hover:border-teal-500/50 rounded-3xl p-8 text-left transition-all duration-500 hover:bg-slate-800/60 hover:shadow-[0_0_40px_-10px_rgba(20,184,166,0.3)] backdrop-blur-sm"
                >
                  <div className="mb-6 w-14 h-14 rounded-2xl bg-teal-500/10 flex items-center justify-center border border-teal-500/20 group-hover:scale-110 transition-transform duration-500">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-7 w-7 text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                    </svg>
                  </div>
                  <h2 className="text-2xl font-bold text-slate-100 mb-3 group-hover:text-teal-300 transition-colors">
                    Bio-Social State Telemetry
                  </h2>
                  <p className="text-slate-400 leading-relaxed mb-8 flex-1">
                    Quantify the invisible. Monitor dysregulation risk, estimate masking effort, and track rapport dynamics in real-time to prevent burnout and sensory overload.
                  </p>
                  
                  <div className="flex items-center gap-2 text-sm font-semibold text-teal-400 uppercase tracking-wide">
                    <span>Start Telemetry</span>
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 transform group-hover:translate-x-1 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
                    </svg>
                  </div>
                </button>
              </div>

              {/* Footer / Specs */}
              <div className="flex justify-between items-center border-t border-slate-800 pt-8 mt-4 text-slate-500 text-sm">
                <div className="flex gap-4">
                  <span className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-green-500"></span>
                    System Nominal
                  </span>
                  <span className="hidden md:inline">|</span>
                  <span className="hidden md:inline">Secure Local Processing</span>
                </div>
                <div className="font-mono text-xs opacity-60">
                  BUILD 2.5.0-RC1
                </div>
              </div>

            </div>
          </div>
        );
    }
  };

  return (
    <div className="min-h-screen w-full bg-slate-950 text-slate-200 relative selection:bg-indigo-500/30">
      {renderContent()}

      {/* Global Transparency Button */}
      <button 
        onClick={() => setShowTransparency(true)}
        className="fixed bottom-6 right-6 z-50 p-3 bg-slate-800/80 text-slate-300 rounded-full shadow-2xl hover:bg-slate-700 hover:text-white transition-all hover:scale-105 active:scale-95 border border-slate-700 backdrop-blur-md group"
        title="View System Transparency & Technical Specs"
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 group-hover:rotate-180 transition-transform duration-700" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
      </button>

      {/* Transparency Modal */}
      {showTransparency && (
        <TransparencyPanel onClose={() => setShowTransparency(false)} />
      )}
    </div>
  );
}

export default App;