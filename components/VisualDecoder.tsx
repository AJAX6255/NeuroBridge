import React, { useRef, useState, useCallback } from 'react';
import Webcam from 'react-webcam'; // Using native video/canvas manually in Live, but demonstrating simple webcam usage here.
import { GoogleGenAI } from '@google/genai';

interface VisualDecoderProps {
  onBack: () => void;
}

const VisualDecoder: React.FC<VisualDecoderProps> = ({ onBack }) => {
  const webcamRef = useRef<Webcam>(null);
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const capture = useCallback(() => {
    if (webcamRef.current) {
      const imageSrc = webcamRef.current.getScreenshot();
      if (imageSrc) {
        setImageSrc(imageSrc);
        analyzeImage(imageSrc);
      } else {
        setCameraError("Could not capture image. Please try again.");
      }
    }
  }, [webcamRef]);

  const analyzeImage = async (base64Data: string | null) => {
    if (!base64Data) return;
    
    setLoading(true);
    setAnalysis('');

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const cleanBase64 = base64Data.split(',')[1];

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: 'image/jpeg',
                data: cleanBase64
              }
            },
            {
              text: `Analyze this image for a neurodivergent user who needs clarity. 
              1. List the 3 most important items in the scene.
              2. Read any visible text clearly.
              3. If the scene looks cluttered, suggest one simple action to start organizing.
              Format with clear bullet points.`
            }
          ]
        }
      });

      setAnalysis(response.text || "I couldn't clearly see the image.");

    } catch (error) {
      console.error(error);
      setAnalysis("Sorry, I had trouble connecting to the brain. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setImageSrc(null);
    setAnalysis('');
    setCameraError(null);
  };

  return (
    <div className="flex flex-col h-full bg-teal-50 text-teal-900 p-4">
      <button onClick={onBack} className="self-start mb-4 text-teal-700 font-semibold hover:underline">
        ← Back to Home
      </button>

      <div className="flex-1 flex flex-col items-center max-w-3xl mx-auto w-full gap-6">
        <h2 className="text-2xl font-bold text-teal-800">Visual Decoder</h2>
        
        <div className="relative w-full aspect-video bg-teal-200 rounded-xl overflow-hidden shadow-lg border-4 border-teal-100 flex items-center justify-center">
          {cameraError ? (
            <div className="text-center p-6 bg-white/80 rounded-lg">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 text-red-500 mx-auto mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <p className="text-red-600 font-bold mb-1">Camera Error</p>
              <p className="text-red-500">{cameraError}</p>
            </div>
          ) : !imageSrc ? (
            <Webcam
              audio={false}
              ref={webcamRef}
              screenshotFormat="image/jpeg"
              className="w-full h-full object-cover"
              videoConstraints={{ facingMode: "environment" }}
              onUserMediaError={(err) => {
                console.error("Webcam error:", err);
                setCameraError("Permission denied. Please allow camera access in your browser.");
              }}
            />
          ) : (
            <img src={imageSrc} alt="Captured" className="w-full h-full object-cover" />
          )}

          {loading && (
            <div className="absolute inset-0 bg-white/50 flex items-center justify-center backdrop-blur-sm">
              <div className="animate-spin rounded-full h-16 w-16 border-b-4 border-teal-600"></div>
            </div>
          )}
        </div>

        <div className="w-full flex gap-4 justify-center">
          {!imageSrc && !cameraError ? (
            <button 
              onClick={capture}
              className="bg-teal-600 text-white px-8 py-4 rounded-full text-xl font-bold shadow-lg hover:bg-teal-700 transition-transform active:scale-95 flex items-center gap-2"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              Analyze Scene
            </button>
          ) : (
             <button 
              onClick={reset}
              className="bg-white text-teal-700 border-2 border-teal-200 px-8 py-3 rounded-full text-lg font-bold hover:bg-teal-50 transition-colors"
            >
              {cameraError ? "Try Again" : "Take New Photo"}
            </button>
          )}
        </div>

        {analysis && (
          <div className="w-full bg-white p-6 rounded-xl shadow-md border border-teal-100 animate-fade-in-up">
            <h3 className="text-lg font-bold text-teal-800 mb-3 border-b border-teal-100 pb-2">Analysis Result</h3>
            <div className="prose prose-teal max-w-none text-teal-900 whitespace-pre-wrap leading-relaxed">
              {analysis}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default VisualDecoder;