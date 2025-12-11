import React, { useEffect, useRef, useState, useCallback } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import { ConnectionStatus } from '../types';
import { createBlob, decode, decodeAudioData, blobToBase64, downsampleTo16k } from '../utils/audioUtils';

interface LiveCompanionProps {
  onBack: () => void;
}

type MediaSourceType = 'camera' | 'screen' | 'file';

const FRAME_RATE = 1; // Frames per second sent to model
const JPEG_QUALITY = 0.5; // Reduced quality to prevent network congestion

const LiveCompanion: React.FC<LiveCompanionProps> = ({ onBack }) => {
  const [status, setStatus] = useState<ConnectionStatus>(ConnectionStatus.DISCONNECTED);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [activeSource, setActiveSource] = useState<MediaSourceType>('camera');
  const [isDragOver, setIsDragOver] = useState(false);
  
  // Refs for media management
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileURLRef = useRef<string | null>(null);
  
  // Audio Contexts
  const audioContextRef = useRef<AudioContext | null>(null); // Output (Speaker)
  const inputContextRef = useRef<AudioContext | null>(null); // Input (Mic/System)
  
  // Processing Nodes
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const muteNodeRef = useRef<GainNode | null>(null);
  
  // Timing & Session
  const nextStartTimeRef = useRef<number>(0);
  const frameIntervalRef = useRef<number | null>(null);
  const sessionPromiseRef = useRef<Promise<any> | null>(null);
  const sessionActiveRef = useRef<boolean>(false);
  const mountedRef = useRef<boolean>(true);

  // --- Session Management ---

  const connectToGemini = async (retries = 3) => {
    if (!mountedRef.current) return;
    
    // Check API Key existence before attempting connection
    if (!process.env.API_KEY) {
      setStatus(ConnectionStatus.ERROR);
      setErrorMsg("Missing API_KEY in environment.");
      return;
    }

    try {
      setStatus(ConnectionStatus.CONNECTING);
      setErrorMsg('');

      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      
      // Initialize Audio Contexts if not present
      // FIX: Removed { sampleRate: 16000 } constraint to allow native hardware rate (48k/44.1k)
      // This prevents crashes when system audio doesn't support 16k natively.
      if (!inputContextRef.current) {
        inputContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      }

      const inputCtx = inputContextRef.current!;
      const outputCtx = audioContextRef.current!;

      // Resume contexts safely. 
      try {
        if (inputCtx.state === 'suspended') await inputCtx.resume();
        if (outputCtx.state === 'suspended') await outputCtx.resume();
      } catch (e) {
        console.warn("Audio context resume failed (waiting for user interaction):", e);
      }

      // Connect to Gemini Live
      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-09-2025',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } },
          },
          systemInstruction: `You are a supportive, calm, and observant companion for a neurodivergent individual. 
          Your goal is to help interpret social situations, organize thoughts, or provide reassurance. 
          If the user shares a screen or video, analyze the content, explain social cues, or summarize what is happening.
          Keep responses concise, clear, and warm. Do not stop analyzing unless asked.`
        },
        callbacks: {
          onopen: async () => {
            if (!mountedRef.current) return;
            setStatus(ConnectionStatus.CONNECTED);
            sessionActiveRef.current = true;
            // Start default media (Camera) if no stream active
            if (!streamRef.current && !fileURLRef.current) {
              await switchMediaSource('camera');
            }
          },
          onmessage: async (message: LiveServerMessage) => {
            if (!mountedRef.current) return;
            const base64Audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
            if (base64Audio && outputCtx) {
              const outputNode = outputCtx.createGain();
              outputNode.connect(outputCtx.destination);
              
              nextStartTimeRef.current = Math.max(nextStartTimeRef.current, outputCtx.currentTime);
              
              const audioBuffer = await decodeAudioData(
                decode(base64Audio),
                outputCtx,
                24000,
                1
              );
              
              const source = outputCtx.createBufferSource();
              source.buffer = audioBuffer;
              source.connect(outputNode);
              source.start(nextStartTimeRef.current);
              nextStartTimeRef.current += audioBuffer.duration;
            }
          },
          onclose: (e) => {
             console.log("Session closed", e);
             if (mountedRef.current && sessionActiveRef.current) {
                setStatus(ConnectionStatus.DISCONNECTED);
                setErrorMsg("Session ended unexpectedly.");
             }
          },
          onerror: (e) => {
            console.error("Session Error:", e);
            if (mountedRef.current) {
               setStatus(ConnectionStatus.ERROR);
               setErrorMsg("Connection interrupted.");
            }
          }
        }
      });
      
      sessionPromiseRef.current = sessionPromise;
      await sessionPromise;

    } catch (err: any) {
      console.error("Connection attempt failed:", err);
      if (mountedRef.current) {
        if (retries > 0) {
            const delay = 1000 * (4 - retries);
            console.log(`Retrying connection in ${delay}ms... (${retries} attempts left)`);
            setTimeout(() => connectToGemini(retries - 1), delay);
        } else {
            setStatus(ConnectionStatus.ERROR);
            setErrorMsg(err.message || "Service unavailable.");
        }
      }
    }
  };

  const initializeSession = async () => {
    sessionActiveRef.current = true; 
    await connectToGemini();
  };

  // --- Media Switching Logic ---

  const cleanupCurrentMedia = async () => {
    // Stop video capture loop
    if (frameIntervalRef.current) {
      window.clearInterval(frameIntervalRef.current);
      frameIntervalRef.current = null;
    }

    // Stop audio processing nodes
    if (sourceRef.current) {
      try { sourceRef.current.disconnect(); } catch (e) {}
      sourceRef.current = null;
    }
    if (processorRef.current) {
      try { processorRef.current.disconnect(); } catch (e) {}
      processorRef.current = null;
    }
    if (muteNodeRef.current) {
      try { muteNodeRef.current.disconnect(); } catch (e) {}
      muteNodeRef.current = null;
    }

    // Stop tracks
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    
    // Revoke file URL if exists
    if (fileURLRef.current) {
      URL.revokeObjectURL(fileURLRef.current);
      fileURLRef.current = null;
    }
    
    // CRITICAL: Close and nullify the input context to prevent sample rate mismatches
    // when switching between Mic (mono/16k) and System Audio (stereo/48k).
    if (inputContextRef.current) {
      try {
        await inputContextRef.current.close();
      } catch (e) {
        console.warn("Error closing input context:", e);
      }
      inputContextRef.current = null;
    }
  };

  const switchMediaSource = async (type: MediaSourceType, file?: File) => {
    // Temporarily set status to show we are working
    const previousSource = activeSource;
    
    const videoEl = videoRef.current;
    if (!videoEl) return;

    let newStream: MediaStream | null = null;
    let newFileURL: string | null = null;

    try {
      // 1. Acquire new media FIRST
      if (type === 'camera') {
        newStream = await navigator.mediaDevices.getUserMedia({ 
          audio: { echoCancellation: true }, 
          video: { width: 640, height: 480, facingMode: "user" } 
        });
      } 
      else if (type === 'screen') {
        try {
          newStream = await navigator.mediaDevices.getDisplayMedia({ 
            video: true, 
            audio: true 
          });
        } catch (err) {
          console.log("Screen share cancelled by user.");
          return; 
        }
      } 
      else if (type === 'file' && file) {
        newFileURL = URL.createObjectURL(file);
      }

      // 2. Cleanup old media (and fully reset AudioContext)
      await cleanupCurrentMedia();
      
      // 3. Re-initialize Input Audio Context
      // FIX: Use default constructor without forced sampleRate to handle system audio correctly
      inputContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      const inputCtx = inputContextRef.current;

      setActiveSource(type);

      // 4. Apply new media
      if (type === 'file' && newFileURL) {
        fileURLRef.current = newFileURL;
        videoEl.srcObject = null;
        videoEl.src = newFileURL;
        videoEl.muted = false; 
        videoEl.loop = true;
        await videoEl.play();
        
        // @ts-ignore 
        newStream = videoEl.captureStream ? videoEl.captureStream() : videoEl.mozCaptureStream();
      } else if (newStream) {
        videoEl.src = "";
        videoEl.srcObject = newStream;
        videoEl.muted = true; // Mute local echo for mic/screen
        await videoEl.play();

        if (type === 'screen') {
           newStream.getVideoTracks()[0].onended = () => {
            switchMediaSource('camera'); 
          };
        }
      }

      streamRef.current = newStream;
      if (!newStream) return;

      // Small delay to ensure stream audio tracks are ready (YouTube/System audio latency)
      await new Promise(resolve => setTimeout(resolve, 500));

      // 5. Setup Audio Processing
      if (inputCtx) {
        const audioTracks = newStream.getAudioTracks();
        if (audioTracks.length > 0) {
          // Use the specific stream for the source
          const source = inputCtx.createMediaStreamSource(newStream);
          sourceRef.current = source;
          
          const processor = inputCtx.createScriptProcessor(4096, 1, 1);
          processorRef.current = processor;
          
          // Use dynamic sample rate from the context we just created
          const actualSampleRate = inputCtx.sampleRate;

          processor.onaudioprocess = (e) => {
            if (!sessionActiveRef.current) return;
            
            const inputData = e.inputBuffer.getChannelData(0);
            // Downsample safely using the actual detected rate
            const downsampledData = downsampleTo16k(inputData, actualSampleRate);
            const pcmBlob = createBlob(downsampledData);
            
            if (sessionPromiseRef.current) {
                sessionPromiseRef.current.then((session: any) => {
                    try {
                        session.sendRealtimeInput({ media: pcmBlob });
                    } catch (e) {
                        // Silent catch for closed sockets
                    }
                });
            }
          };
          
          source.connect(processor);
          
          const muteNode = inputCtx.createGain();
          muteNode.gain.value = 0;
          muteNode.connect(inputCtx.destination);
          processor.connect(muteNode);
          muteNodeRef.current = muteNode;
        } else {
            console.warn("No audio track found in stream. Sending video only.");
        }
      }

      // 6. Setup Video Processing
      const ctx = canvasRef.current?.getContext('2d');
      if (canvasRef.current && ctx) {
        frameIntervalRef.current = window.setInterval(() => {
          if (videoEl.readyState >= 2 && sessionActiveRef.current) {
            const canvasEl = canvasRef.current!;
            
            // FIX: Reduced max width to 480px to save bandwidth and prevent disconnects
            canvasEl.width = videoEl.videoWidth > 480 ? 480 : videoEl.videoWidth; 
            canvasEl.height = videoEl.videoHeight * (canvasEl.width / videoEl.videoWidth);
            
            ctx.drawImage(videoEl, 0, 0, canvasEl.width, canvasEl.height);
            
            canvasEl.toBlob(async (blob) => {
              if (blob) {
                const base64Data = await blobToBase64(blob);
                if (sessionPromiseRef.current) {
                    sessionPromiseRef.current.then((session: any) => {
                        try {
                            session.sendRealtimeInput({
                                media: { data: base64Data, mimeType: 'image/jpeg' }
                            });
                        } catch (e) {}
                    });
                }
              }
            }, 'image/jpeg', JPEG_QUALITY);
          }
        }, 1000 / FRAME_RATE);
      }

    } catch (error: any) {
      console.error("Media Switch Error:", error);
      setErrorMsg("Error switching media: " + error.message);
      if (type !== 'camera') {
        setTimeout(() => switchMediaSource('camera'), 1000);
      }
    }
  };

  // --- UI Handlers ---

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      if (file.type.startsWith('video/')) {
        await switchMediaSource('file', file);
      } else {
        alert("Please drop a valid video file.");
      }
    }
  }, []);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      await switchMediaSource('file', e.target.files[0]);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  // --- Lifecycle ---

  useEffect(() => {
    mountedRef.current = true;
    initializeSession();
    return () => {
      mountedRef.current = false;
      sessionActiveRef.current = false;
      cleanupCurrentMedia();
      
      if (sessionPromiseRef.current) {
        sessionPromiseRef.current.then(session => {
            try { session.close(); } catch(e) {}
        });
      }
      
      // Close output context
      if (audioContextRef.current) audioContextRef.current.close();
      audioContextRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div 
      className="flex flex-col h-full bg-slate-900 text-white p-4"
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
    >
      {/* Header */}
      <div className="flex justify-between items-center mb-4">
        <button 
          onClick={onBack}
          className="text-slate-300 hover:text-white flex items-center gap-2 transition-colors"
        >
          ← Exit Session
        </button>
        <div className="flex items-center gap-3 bg-slate-800 px-4 py-1.5 rounded-full border border-slate-700">
          <div className={`w-2.5 h-2.5 rounded-full ${
            status === ConnectionStatus.CONNECTED ? 'bg-green-500 animate-pulse' :
            status === ConnectionStatus.CONNECTING ? 'bg-yellow-500' : 'bg-red-500'
          }`}></div>
          <span className="text-xs font-mono uppercase tracking-wider text-slate-300">{status}</span>
        </div>
      </div>

      {/* Main Viewport */}
      <div className={`flex-1 relative rounded-2xl overflow-hidden bg-black border border-slate-700 shadow-2xl transition-all duration-300 ${isDragOver ? 'ring-4 ring-indigo-500 scale-[0.99]' : ''}`}>
        
        <video 
          ref={videoRef} 
          className="w-full h-full object-contain bg-black"
          playsInline 
          autoPlay 
        />
        <canvas ref={canvasRef} className="hidden" />

        {/* Drag Overlay */}
        {isDragOver && (
          <div className="absolute inset-0 bg-indigo-500/30 backdrop-blur-sm flex items-center justify-center z-20 pointer-events-none">
            <div className="bg-white/10 p-6 rounded-2xl border border-white/20 backdrop-blur-md">
              <p className="text-2xl font-bold text-white">Drop Video to Analyze</p>
            </div>
          </div>
        )}

        {/* Status Overlay */}
        <div className="absolute top-6 left-1/2 -translate-x-1/2 pointer-events-none z-10 w-full max-w-md flex flex-col items-center gap-2">
           {errorMsg && (
              <div className="bg-red-500/90 text-white px-4 py-2 rounded-lg shadow-lg backdrop-blur text-sm font-medium animate-pulse">
                {errorMsg}
              </div>
           )}
           {activeSource === 'screen' && (
             <div className="bg-red-600/80 text-white px-4 py-1.5 rounded-full shadow-lg backdrop-blur text-xs font-bold uppercase tracking-wide flex items-center gap-2">
               <span className="w-2 h-2 bg-white rounded-full animate-pulse"></span>
               System Audio Active
             </div>
           )}
        </div>

        {/* Controls Overlay */}
        <div className="absolute bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-black/90 via-black/50 to-transparent">
          <div className="max-w-3xl mx-auto flex flex-col gap-4">
            
            <p className="text-center text-slate-200 font-light text-lg">
               {activeSource === 'camera' && "Listening & Watching you..."}
               {activeSource === 'screen' && "Analyzing shared screen (YouTube)..."}
               {activeSource === 'file' && "Analyzing video file..."}
            </p>

            {/* Media Source Switcher */}
            <div className="flex items-center justify-center gap-3">
              <button 
                onClick={() => switchMediaSource('camera')}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  activeSource === 'camera' 
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/25' 
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M4 5a2 2 0 00-2 2v8a2 2 0 002 2h12a2 2 0 002-2V7a2 2 0 00-2-2h-1.586a1 1 0 01-.707-.293l-1.121-1.121A2 2 0 0011.172 3H8.828a2 2 0 00-1.414.586L6.293 4.707A1 1 0 015.586 5H4zm6 9a3 3 0 100-6 3 3 0 000 6z" clipRule="evenodd" />
                </svg>
                Camera
              </button>

              <button 
                onClick={() => switchMediaSource('screen')}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  activeSource === 'screen' 
                  ? 'bg-red-600 text-white shadow-lg shadow-red-500/25' 
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M3 5a2 2 0 012-2h10a2 2 0 012 2v8a2 2 0 01-2 2h-2.22l.9 1.348a1 1 0 01-.832 1.554h-5.7a1 1 0 01-.832-1.554l.9-1.35H5a2 2 0 01-2-2V5zm11 4a1 1 0 10-2 0 1 1 0 002 0z" clipRule="evenodd" />
                </svg>
                Share Tab (YouTube)
              </button>

              <div className="relative">
                <input 
                  type="file" 
                  accept="video/*" 
                  className="hidden" 
                  id="video-upload"
                  onChange={handleFileSelect}
                />
                <label 
                  htmlFor="video-upload"
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${
                    activeSource === 'file' 
                    ? 'bg-teal-600 text-white shadow-lg shadow-teal-500/25' 
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM6.293 6.707a1 1 0 010-1.414l3-3a1 1 0 011.414 0l3 3a1 1 0 01-1.414 1.414L11 5.414V13a1 1 0 11-2 0V5.414L7.707 6.707a1 1 0 01-1.414 0z" clipRule="evenodd" />
                  </svg>
                  Upload Video
                </label>
              </div>
            </div>
          </div>
        </div>
      </div>
      
      <div className="mt-4 text-center text-slate-500 text-xs flex justify-center gap-6">
        <span>Drag & Drop a video file anywhere to play</span>
        <span>•</span>
        <span>Share a Tab to analyze YouTube</span>
        <span>•</span>
        <span>Gemini 2.5 Flash Live</span>
      </div>
    </div>
  );
};

export default LiveCompanion;