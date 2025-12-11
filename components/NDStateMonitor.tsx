import React, { useEffect, useRef, useState } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality, Type, FunctionDeclaration } from '@google/genai';
import { ConnectionStatus } from '../types';
import { createBlob, decode, decodeAudioData, blobToBase64, downsampleTo16k } from '../utils/audioUtils';

interface NDStateMonitorProps {
  onBack: () => void;
}

interface InteractionState {
  reactivity_score: number;
  dysphoria_score: number;
  overload_risk: 'low' | 'medium' | 'high';
  valence: number;
  arousal: number;
  uncertainty_intolerance: number;
  masking_effort: number;
  rapport_level: number;
  communication_effort: number;
  confidence: number;
  reasoning: string;
}

interface HistoryEntry extends InteractionState {
  timestamp: number;
}

const DEFAULT_STATE: InteractionState = {
  reactivity_score: 0.1, // Slight non-zero start for visual feedback
  dysphoria_score: 0,
  overload_risk: 'low',
  valence: 0,
  arousal: 0.2,
  uncertainty_intolerance: 0,
  masking_effort: 0.1, // Assume slight masking by default on camera
  rapport_level: 0.5,
  communication_effort: 0,
  confidence: 0,
  reasoning: "Waiting for analysis..."
};

// Define the tool for reporting state
const interactionStateTool: FunctionDeclaration = {
  name: "report_interaction_state",
  description: "Reports the estimated interaction state of the user based on multimodal analysis.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      reactivity_score: { type: Type.NUMBER, description: "Intensity of negative affect (0.0-1.0)" },
      dysphoria_score: { type: Type.NUMBER, description: "Sustained distress/sadness (0.0-1.0)" },
      overload_risk: { type: Type.STRING, enum: ["low", "medium", "high"], description: "Overall dysregulation risk" },
      valence: { type: Type.NUMBER, description: "Pleasantness (-1.0 to 1.0)" },
      arousal: { type: Type.NUMBER, description: "Activation level (0.0-1.0)" },
      uncertainty_intolerance: { type: Type.NUMBER, description: "Discomfort with ambiguity (0.0-1.0)" },
      masking_effort: { type: Type.NUMBER, description: "Social Performance Load / Camouflaging (0.0-1.0). Evaluate facial tension, maintenance of 'neutral' expression, and cognitive load required to appear attentive." },
      rapport_level: { type: Type.NUMBER, description: "Mutual engagement (0.0-1.0)" },
      communication_effort: { type: Type.NUMBER, description: "Difficulty communicating (0.0-1.0)" },
      confidence: { type: Type.NUMBER, description: "Model confidence in estimation (0.0-1.0)" },
      reasoning: { type: Type.STRING, description: "Brief explanation of the assessment" }
    },
    // CRITICAL: All fields must be required to ensure the UI indicators update actively.
    required: [
      "reactivity_score",
      "dysphoria_score", 
      "overload_risk",
      "valence", 
      "arousal",
      "uncertainty_intolerance", 
      "masking_effort", 
      "rapport_level",
      "communication_effort",
      "confidence", 
      "reasoning"
    ]
  }
};

const NDStateMonitor: React.FC<NDStateMonitorProps> = ({ onBack }) => {
  const [status, setStatus] = useState<ConnectionStatus>(ConnectionStatus.DISCONNECTED);
  const [currentState, setCurrentState] = useState<InteractionState>(DEFAULT_STATE);
  const [lastUpdateTimestamp, setLastUpdateTimestamp] = useState<number>(0);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [showDashboard, setShowDashboard] = useState(false);

  // Refs
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const inputContextRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  
  const nextStartTimeRef = useRef<number>(0);
  const frameIntervalRef = useRef<number | null>(null);
  const sessionPromiseRef = useRef<Promise<any> | null>(null);
  const activeConnectionIdRef = useRef<string | null>(null);

  const connect = async (retries = 3) => {
    // Generate a unique ID for this connection attempt
    const connectionId = crypto.randomUUID();
    activeConnectionIdRef.current = connectionId;

    try {
      setStatus(ConnectionStatus.CONNECTING);
      setErrorMsg('');

      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      
      // Audio Contexts - request 16k but browser might give more
      // FIX: Removed fixed sample rate constraint to improve stability
      inputContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      
      // Camera Stream
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, 
        video: { width: 640, height: 480, facingMode: "user" } 
      });
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.muted = true;
        videoRef.current.play();
      }

      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-09-2025',
        config: {
          responseModalities: [Modality.AUDIO],
          tools: [{ functionDeclarations: [interactionStateTool] }],
          systemInstruction: `You are an ND-affirming multimodal assistant acting as a "service-center" agent.
          
          CORE DIRECTIVE: continually estimate the user's interaction state using the 'report_interaction_state' tool. 
          
          SCORING GUIDELINES (Use granular decimals, e.g., 0.15, 0.42, 0.88):
          - Masking Effort (CRITICAL): Almost NO ONE has 0.0 masking on camera. 
            * 0.1-0.3: Low effort, mostly relaxed but aware of being observed.
            * 0.4-0.6: Moderate effort, maintaining specific posture, facial control, or precise speech.
            * 0.7-1.0: High effort, suppression of stims, forced eye contact, rigid expression.
            * LOOK FOR: Micro-expressions of tension, lack of natural movement, or overly "perfect" social performance.
          
          - Reactivity: Speed and intensity of emotional shifts.
          - Dysphoria: Signs of underlying distress or unease.
          - Overload Risk: Monitor for sensory overload signs (looking away, covering ears, rapid breathing).
          
          IMPORTANT INSTRUCTIONS FOR VOCALIZATION:
          1. This tool call is for the system dashboard only. Just perform the tool call silently.
          2. Do NOT verbally announce that you are "updating the state" or "logging data". 
          3. Do NOT repeat your previous statements.
          4. If you have nothing new to add to the conversation, remain SILENT after calling the tool. 
          5. Only speak if you need to provide a specific therapeutic intervention, ask a clarifying question, or respond to the user's direct input.
          
          Do not pathologize. Treat these metrics as assistive tools. Be supportive, calm, and transparent.`,
        },
        callbacks: {
          onopen: () => {
             if (activeConnectionIdRef.current !== connectionId) return;
             setStatus(ConnectionStatus.CONNECTED);
             startMediaProcessing(stream);
          },
          onmessage: async (message: LiveServerMessage) => {
            if (activeConnectionIdRef.current !== connectionId) return;

            // Handle Tool Calls (State Updates)
            if (message.toolCall) {
              for (const fc of message.toolCall.functionCalls) {
                if (fc.name === 'report_interaction_state') {
                  const rawArgs = fc.args as any;
                  // Debug logging to verify model output
                  console.debug("Gemini State Update:", rawArgs);

                  // Merge with DEFAULT_STATE to ensure we always have valid numbers for the UI
                  // This fixes "missing" or "static" indicators if the model returns partial data
                  const newState: InteractionState = {
                    ...DEFAULT_STATE, // Fallbacks
                    ...currentState,  // Preserve previous state for stability
                    ...rawArgs        // Apply new values
                  };

                  const now = Date.now();
                  const timestampedEntry = { ...newState, timestamp: now };
                  
                  setCurrentState(newState);
                  setLastUpdateTimestamp(now);
                  setHistory(prev => [...prev, timestampedEntry]);
                  
                  // Send generic success response to keep session flowing
                  sessionPromiseRef.current?.then(session => {
                    session.sendToolResponse({
                      functionResponses: {
                        id: fc.id,
                        name: fc.name,
                        response: { result: "OK" } 
                      }
                    });
                  });
                }
              }
            }

            // Handle Audio Output
            const base64Audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
            if (base64Audio && audioContextRef.current) {
               const ctx = audioContextRef.current;
               const outputNode = ctx.createGain();
               outputNode.connect(ctx.destination);
               nextStartTimeRef.current = Math.max(nextStartTimeRef.current, ctx.currentTime);
               
               const audioBuffer = await decodeAudioData(decode(base64Audio), ctx, 24000, 1);
               const source = ctx.createBufferSource();
               source.buffer = audioBuffer;
               source.connect(outputNode);
               source.start(nextStartTimeRef.current);
               nextStartTimeRef.current += audioBuffer.duration;
            }
          },
          onclose: () => {
            if (activeConnectionIdRef.current === connectionId) {
              setStatus(ConnectionStatus.DISCONNECTED);
            }
          },
          onerror: (e) => {
            if (activeConnectionIdRef.current === connectionId) {
              console.error(e);
              setStatus(ConnectionStatus.ERROR);
              setErrorMsg("Connection interrupted.");
            }
          }
        }
      });
      sessionPromiseRef.current = sessionPromise;

      // Wait for connection to actually establish to catch initialization errors (e.g. 503)
      await sessionPromise;

    } catch (e: any) {
      console.error("Connection Error:", e);
      
      // If we are still the active connection attempt, handle the error
      if (activeConnectionIdRef.current === connectionId) {
         // Clean up partially initialized resources from this failed attempt
         partialCleanup();

         if (retries > 0) {
            const delay = 1000 * (4 - retries); // 1s, 2s, 3s
            console.log(`Retrying connection in ${delay}ms...`);
            setTimeout(() => connect(retries - 1), delay);
         } else {
            setStatus(ConnectionStatus.ERROR);
            setErrorMsg(e.message || "Service currently unavailable.");
         }
      }
    }
  };

  const startMediaProcessing = (stream: MediaStream) => {
    // Audio Input
    const inputCtx = inputContextRef.current;
    if (inputCtx) {
       const source = inputCtx.createMediaStreamSource(stream);
       sourceRef.current = source;
       const processor = inputCtx.createScriptProcessor(4096, 1, 1);
       processorRef.current = processor;
       
       const actualSampleRate = inputCtx.sampleRate;
       
       processor.onaudioprocess = (e) => {
         const inputData = e.inputBuffer.getChannelData(0);
         // Downsample to 16000Hz if necessary (fixes tokenizer errors)
         const downsampledData = downsampleTo16k(inputData, actualSampleRate);
         const pcmBlob = createBlob(downsampledData);
         sessionPromiseRef.current?.then(session => session.sendRealtimeInput({ media: pcmBlob }));
       };
       
       source.connect(processor);
       
       // CRITICAL: Connect processor to a MUTE gain node, then to destination.
       // This keeps the processor alive (required by browser) but prevents input echo (hearing yourself).
       const muteNode = inputCtx.createGain();
       muteNode.gain.value = 0;
       muteNode.connect(inputCtx.destination);
       processor.connect(muteNode);
    }

    // Video Input (1 FPS)
    const ctx = canvasRef.current?.getContext('2d');
    const videoEl = videoRef.current;
    if (ctx && videoEl) {
      frameIntervalRef.current = window.setInterval(() => {
        if (videoEl.readyState >= 2) {
          const canvasEl = canvasRef.current!;
          // Use standard low resolution for consistency
          canvasEl.width = 480;
          canvasEl.height = 360;
          ctx.drawImage(videoEl, 0, 0, canvasEl.width, canvasEl.height);
          canvasEl.toBlob(async (blob) => {
             if (blob) {
                const base64 = await blobToBase64(blob);
                sessionPromiseRef.current?.then(session => 
                   session.sendRealtimeInput({ media: { data: base64, mimeType: 'image/jpeg' } })
                );
             }
          }, 'image/jpeg', 0.6);
        }
      }, 1000);
    }
  };

  const partialCleanup = () => {
    if (frameIntervalRef.current) clearInterval(frameIntervalRef.current);
    if (processorRef.current) {
        processorRef.current.disconnect();
        processorRef.current = null;
    }
    if (sourceRef.current) {
        sourceRef.current.disconnect();
        sourceRef.current = null;
    }
    if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop());
    if (inputContextRef.current) inputContextRef.current.close();
    if (audioContextRef.current) audioContextRef.current.close();
  };

  const cleanup = () => {
    // Invalidate the current connection ID so callbacks stop processing
    activeConnectionIdRef.current = null;

    // Close the session to prevent double audio (critical for StrictMode)
    sessionPromiseRef.current?.then(session => {
        try {
            session.close();
        } catch(e) {
            console.error("Failed to close session:", e);
        }
    });

    partialCleanup();
  };

  useEffect(() => {
    connect();
    return () => cleanup();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Helpers for visualization
  const getRiskColor = (risk: string) => {
    switch(risk) {
      case 'high': return 'bg-red-500 text-white';
      case 'medium': return 'bg-yellow-500 text-black';
      case 'low': return 'bg-teal-500 text-white';
      default: return 'bg-slate-500 text-white';
    }
  };

  const MetricBar = ({ label, value, colorClass = "bg-indigo-500", lastUpdate }: { label: string, value: number, colorClass?: string, lastUpdate: number }) => {
    const [active, setActive] = useState(false);
    
    useEffect(() => {
        // Trigger flash when lastUpdate changes
        setActive(true);
        const timer = setTimeout(() => setActive(false), 200); 
        return () => clearTimeout(timer);
    }, [lastUpdate]);

    return (
      <div className="mb-3">
        <div className="flex justify-between text-xs font-semibold uppercase tracking-wider mb-1 text-slate-400">
          <div className="flex items-center gap-2">
             {/* LED Indicator */}
             <div className={`w-2 h-2 rounded-full transition-all duration-300 ${active ? 'bg-green-400 shadow-[0_0_8px_rgba(74,222,128,0.9)] scale-125' : 'bg-slate-700'}`}></div>
             <span>{label}</span>
          </div>
          <span>{(value * 100).toFixed(0)}%</span>
        </div>
        <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
          <div 
            className={`h-full transition-all duration-500 ${colorClass}`} 
            style={{ width: `${Math.min(100, Math.max(0, value * 100))}%` }} 
          />
        </div>
      </div>
    );
  };

  // --- Dashboard Components ---
  const formatTime = (ts: number) => new Date(ts).toLocaleTimeString([], { hour12: false, minute: '2-digit', second: '2-digit' });

  const SessionChart = ({ data }: { data: HistoryEntry[] }) => {
    if (data.length < 2) return <div className="h-32 flex items-center justify-center text-slate-500 text-sm">Gathering more data points for chart...</div>;
    const width = 600;
    const height = 150;
    
    const getPoints = (key: keyof InteractionState) => {
      return data.map((d, i) => {
         const x = (i / (data.length - 1)) * width;
         const val = typeof d[key] === 'number' ? d[key] as number : 0;
         const y = height - (val * height);
         return `${x},${y}`;
      }).join(' ');
    };

    return (
      <div className="w-full h-40 bg-slate-900/50 rounded-lg border border-slate-700 relative overflow-hidden mb-6">
        <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className="w-full h-full">
           <line x1="0" y1={height} x2={width} y2={height} stroke="#334155" strokeWidth="1" />
           <line x1="0" y1={height/2} x2={width} y2={height/2} stroke="#334155" strokeWidth="1" strokeDasharray="4" />
           
           <polyline points={getPoints('reactivity_score')} fill="none" stroke="#f43f5e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
           <polyline points={getPoints('rapport_level')} fill="none" stroke="#10b981" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
           <polyline points={getPoints('masking_effort')} fill="none" stroke="#a855f7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <div className="absolute top-2 right-2 bg-black/60 rounded px-2 py-1 text-[10px] flex gap-3 text-slate-300">
           <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-rose-500"></span> Reactivity</span>
           <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500"></span> Rapport</span>
           <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-purple-500"></span> Masking</span>
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full bg-slate-900 text-slate-200 p-4 relative">
      {/* Header */}
      <div className="flex justify-between items-center mb-4">
        <button onClick={onBack} className="text-slate-300 hover:text-white flex items-center gap-2">
           ← End Monitoring
        </button>
        <div className="flex items-center gap-3">
           {/* Dashboard Toggle */}
           <button 
             onClick={() => setShowDashboard(true)}
             className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-full text-xs font-bold transition-all shadow-lg hover:shadow-indigo-500/25"
           >
             <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
               <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
             </svg>
             Analytics
           </button>

           {status === ConnectionStatus.ERROR && <span className="text-red-400 text-sm">{errorMsg}</span>}
           <div className={`px-3 py-1 rounded-full text-xs font-bold ${
             status === ConnectionStatus.CONNECTED ? 'bg-teal-900 text-teal-300 border border-teal-700' : 'bg-slate-800'
           }`}>
             {status}
           </div>
        </div>
      </div>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-3 gap-6 overflow-hidden">
        
        {/* Main Video Area */}
        <div className="lg:col-span-2 flex flex-col gap-4">
          <div className="relative flex-1 bg-black rounded-2xl overflow-hidden border border-slate-700 shadow-xl">
             <video ref={videoRef} className="w-full h-full object-contain" playsInline muted autoPlay />
             <canvas ref={canvasRef} className="hidden" />
             
             {/* Overlay State Badge */}
             <div className="absolute top-4 right-4 animate-fade-in">
               <div className={`px-4 py-2 rounded-xl shadow-lg backdrop-blur-md font-bold text-sm uppercase tracking-wide ${getRiskColor(currentState.overload_risk)}`}>
                 Overload Risk: {currentState.overload_risk}
               </div>
             </div>
          </div>
          
          <div className="bg-slate-800/50 p-4 rounded-xl border border-slate-700">
             <h3 className="text-sm font-bold text-slate-400 uppercase mb-2">Latest Analysis</h3>
             <p className="text-slate-200 italic leading-relaxed">"{currentState.reasoning}"</p>
          </div>
        </div>

        {/* Metrics Sidebar */}
        <div className="bg-slate-800 rounded-2xl p-6 border border-slate-700 overflow-y-auto custom-scrollbar">
          <h2 className="text-lg font-bold text-white mb-6 border-b border-slate-700 pb-4">Interaction State</h2>
          
          <div className="space-y-6">
            <section>
              <h3 className="text-xs font-bold text-slate-500 uppercase mb-3">Core Factors (EDI)</h3>
              <MetricBar label="Reactivity" value={currentState.reactivity_score} colorClass="bg-rose-500" lastUpdate={lastUpdateTimestamp} />
              <MetricBar label="Dysphoria" value={currentState.dysphoria_score} colorClass="bg-orange-400" lastUpdate={lastUpdateTimestamp} />
            </section>

            <section>
              <h3 className="text-xs font-bold text-slate-500 uppercase mb-3">Communication & Rapport</h3>
              <MetricBar label="Masking Effort" value={currentState.masking_effort} colorClass="bg-purple-500" lastUpdate={lastUpdateTimestamp} />
              <MetricBar label="Uncertainty Intolerance" value={currentState.uncertainty_intolerance} colorClass="bg-amber-400" lastUpdate={lastUpdateTimestamp} />
              <MetricBar label="Communication Load" value={currentState.communication_effort} colorClass="bg-blue-400" lastUpdate={lastUpdateTimestamp} />
              <MetricBar label="Rapport" value={currentState.rapport_level} colorClass="bg-emerald-500" lastUpdate={lastUpdateTimestamp} />
            </section>
            
            <section>
              <h3 className="text-xs font-bold text-slate-500 uppercase mb-3">Valence / Arousal</h3>
              <div className="grid grid-cols-2 gap-2">
                 <div className="bg-slate-900 p-3 rounded-lg text-center">
                    <div className="text-xs text-slate-400 flex justify-center items-center gap-1">
                      <div className={`w-1.5 h-1.5 rounded-full ${lastUpdateTimestamp > 0 ? 'bg-green-500 animate-pulse' : 'bg-slate-700'}`}></div>
                      Valence
                    </div>
                    <div className="text-lg font-mono font-bold text-white">{currentState.valence.toFixed(2)}</div>
                 </div>
                 <div className="bg-slate-900 p-3 rounded-lg text-center">
                    <div className="text-xs text-slate-400 flex justify-center items-center gap-1">
                      <div className={`w-1.5 h-1.5 rounded-full ${lastUpdateTimestamp > 0 ? 'bg-green-500 animate-pulse' : 'bg-slate-700'}`}></div>
                      Arousal
                    </div>
                    <div className="text-lg font-mono font-bold text-white">{currentState.arousal.toFixed(2)}</div>
                 </div>
              </div>
            </section>

             <section>
              <h3 className="text-xs font-bold text-slate-500 uppercase mb-3">Model Confidence</h3>
              <MetricBar label="Confidence" value={currentState.confidence} colorClass="bg-slate-400" lastUpdate={lastUpdateTimestamp} />
            </section>
          </div>
        </div>
      </div>

      {/* DASHBOARD OVERLAY */}
      {showDashboard && (
        <div className="absolute inset-4 z-50 bg-slate-900/95 backdrop-blur-xl rounded-2xl border border-slate-700 shadow-2xl flex flex-col overflow-hidden animate-fade-in">
          {/* Dashboard Header */}
          <div className="p-4 border-b border-slate-700 flex justify-between items-center bg-slate-800/50">
            <div className="flex items-center gap-3">
               <div className="bg-indigo-500/20 p-2 rounded-lg">
                 <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                   <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                 </svg>
               </div>
               <div>
                  <h2 className="text-xl font-bold text-white">Session Analytics</h2>
                  <div className="flex items-center gap-2">
                     <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
                     <span className="text-xs text-slate-400 uppercase tracking-wide">Live Stream • {history.length} events logged</span>
                  </div>
               </div>
            </div>
            
            <div className="flex items-center gap-4">
              <div className="px-3 py-1 bg-amber-500/10 border border-amber-500/30 rounded-full text-amber-500 text-xs font-bold flex items-center gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Ephemeral Session Data / RAM Only
              </div>
              <button onClick={() => setShowDashboard(false)} className="p-2 hover:bg-slate-700 rounded-full transition-colors text-slate-400 hover:text-white">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>

          {/* Dashboard Content */}
          <div className="flex-1 overflow-y-auto custom-scrollbar p-6">
            <h3 className="text-xs font-bold text-slate-500 uppercase mb-4 tracking-wider">Metric Trends</h3>
            <SessionChart data={history} />
            
            <h3 className="text-xs font-bold text-slate-500 uppercase mb-4 tracking-wider mt-8">Event Log</h3>
            <div className="border border-slate-700 rounded-xl overflow-hidden bg-slate-900">
               <table className="w-full text-left text-sm">
                 <thead className="bg-slate-800 text-slate-400 uppercase text-xs font-bold">
                    <tr>
                       <th className="px-4 py-3">Time</th>
                       <th className="px-4 py-3">Risk</th>
                       <th className="px-4 py-3">Analysis Reasoning</th>
                       <th className="px-4 py-3">Confidence</th>
                    </tr>
                 </thead>
                 <tbody className="divide-y divide-slate-800">
                    {history.slice().reverse().map((entry, idx) => (
                      <tr key={idx} className="hover:bg-slate-800/50 transition-colors">
                         <td className="px-4 py-3 font-mono text-slate-400 whitespace-nowrap">{formatTime(entry.timestamp)}</td>
                         <td className="px-4 py-3">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              entry.overload_risk === 'high' ? 'bg-red-500/20 text-red-400' :
                              entry.overload_risk === 'medium' ? 'bg-yellow-500/20 text-yellow-400' :
                              'bg-teal-500/20 text-teal-400'
                            }`}>
                              {entry.overload_risk}
                            </span>
                         </td>
                         <td className="px-4 py-3 text-slate-300 max-w-lg">{entry.reasoning}</td>
                         <td className="px-4 py-3 text-slate-500 font-mono">{(entry.confidence * 100).toFixed(0)}%</td>
                      </tr>
                    ))}
                    {history.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-4 py-8 text-center text-slate-500 italic">No events logged yet. Waiting for model analysis...</td>
                      </tr>
                    )}
                 </tbody>
               </table>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default NDStateMonitor;