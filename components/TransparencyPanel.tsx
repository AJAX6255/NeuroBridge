import React from 'react';

interface TransparencyPanelProps {
  onClose: () => void;
}

const TransparencyPanel: React.FC<TransparencyPanelProps> = ({ onClose }) => {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full overflow-hidden border border-slate-200 flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="bg-slate-900 px-6 py-4 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-500/20 rounded-lg">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19.428 15.428a2 2 0 00-1.022-.547l-2.384-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
              </svg>
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">System Transparency</h2>
              <p className="text-xs text-slate-400 font-mono">Technical Specifications & Data Flow</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="text-slate-400 hover:text-white transition-colors p-2"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto custom-scrollbar space-y-8 bg-slate-50">
          
          {/* Section 1: Data Pipeline */}
          <section>
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 uppercase tracking-wider mb-4 border-b border-slate-200 pb-2">
              <span className="w-2 h-2 bg-emerald-500 rounded-full"></span>
              Data Ingestion & Formatting
            </h3>
            <div className="grid md:grid-cols-2 gap-4">
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <div className="text-xs text-slate-500 font-semibold mb-1">Audio Stream</div>
                <div className="font-mono text-sm text-slate-700">PCM 16kHz (16-bit)</div>
                <p className="text-xs text-slate-500 mt-2">
                  Client-side downsampling occurs via <code>utils/audioUtils.ts</code> before transmission.
                </p>
              </div>
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <div className="text-xs text-slate-500 font-semibold mb-1">Video Stream</div>
                <div className="font-mono text-sm text-slate-700">JPEG Frames @ 1 FPS</div>
                <p className="text-xs text-slate-500 mt-2">
                  Frames extracted from HTML5 Canvas, resized to 480x360, encoded as base64.
                </p>
              </div>
            </div>
          </section>

          {/* Section 2: Processing Engine */}
          <section>
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 uppercase tracking-wider mb-4 border-b border-slate-200 pb-2">
              <span className="w-2 h-2 bg-indigo-500 rounded-full"></span>
              Processing Logic
            </h3>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
              <div>
                <div className="font-bold text-slate-800 mb-1">Engine: Google Gemini 2.5 Flash</div>
                <p className="text-sm text-slate-600 leading-relaxed">
                  The application uses a <span className="font-semibold text-indigo-600">Multimodal Large Language Model (LLM)</span>. 
                  Unlike statistical regression models (e.g., SVM, Random Forest) which rely on rigid feature extraction, 
                  this system uses <strong>in-context reasoning</strong> to analyze inputs.
                </p>
              </div>
              
              <div className="bg-indigo-50 p-4 rounded-lg border border-indigo-100">
                <div className="text-xs font-bold text-indigo-800 uppercase mb-2">Inference Chain</div>
                <ol className="list-decimal list-inside text-sm text-indigo-900 space-y-1 font-medium">
                  <li>User video/audio received by model context window.</li>
                  <li>System Prompt defines "ND Interaction Schema" (EDI factors).</li>
                  <li>Model performs internal "Chain of Thought" reasoning.</li>
                  <li>Model executes <code>report_interaction_state</code> tool call.</li>
                  <li>JSON payload drives the React UI dashboard.</li>
                </ol>
              </div>
            </div>
          </section>

          {/* Section 3: Privacy */}
          <section>
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 uppercase tracking-wider mb-4 border-b border-slate-200 pb-2">
              <span className="w-2 h-2 bg-rose-500 rounded-full"></span>
              Data Retention & Privacy
            </h3>
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
               <li className="flex items-start gap-3 bg-white p-3 rounded-lg border border-slate-200">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-emerald-500 flex-shrink-0" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                  </svg>
                  <span className="text-sm text-slate-600">No database storage of video/audio.</span>
               </li>
               <li className="flex items-start gap-3 bg-white p-3 rounded-lg border border-slate-200">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-emerald-500 flex-shrink-0" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                  </svg>
                  <span className="text-sm text-slate-600">Ephemeral RAM processing only.</span>
               </li>
               <li className="flex items-start gap-3 bg-white p-3 rounded-lg border border-slate-200">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-emerald-500 flex-shrink-0" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                  </svg>
                  <span className="text-sm text-slate-600">Client-side API Key usage.</span>
               </li>
               <li className="flex items-start gap-3 bg-white p-3 rounded-lg border border-slate-200">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-emerald-500 flex-shrink-0" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                  </svg>
                  <span className="text-sm text-slate-600">Session context cleared on disconnect.</span>
               </li>
            </ul>
          </section>
        </div>
        
        {/* Footer */}
        <div className="bg-slate-100 p-4 flex justify-end border-t border-slate-200">
          <button 
            onClick={onClose}
            className="px-6 py-2 bg-slate-800 text-white rounded-lg hover:bg-slate-900 transition-colors font-medium text-sm"
          >
            Close Panel
          </button>
        </div>
      </div>
    </div>
  );
};

export default TransparencyPanel;