import React, { useState, useEffect, useRef } from 'react';
import { Camera, Zap, Leaf, Wind, Share2, RefreshCw, ChevronRight, Check, Upload, Aperture, Sparkles } from 'lucide-react';

const AiTarangBooth = () => {
  const [step, setStep] = useState('intro'); // intro, questions, capture, analyzing, result
  const [answers, setAnswers] = useState({});
  const [loading, setLoading] = useState(false);
  const [resultData, setResultData] = useState(null);
  const [userImage, setUserImage] = useState(null);
  const [generatedImage, setGeneratedImage] = useState(null);
  const [error, setError] = useState('');
  const [stream, setStream] = useState(null);
  
  // Refs
  const canvasRef = useRef(null);
  const videoRef = useRef(null);

  // Questions for the sustainability quiz
  const questions = [
    {
      id: 'commute',
      text: "How do you usually commute?",
      options: [
        { label: "Public Transport", value: "eco-friendly", score: 30 },
        { label: "Personal Car/Bike", value: "carbon-heavy", score: 10 },
        { label: "Cycle / Walk", value: "zero-emission", score: 40 },
        { label: "Carpool / EV", value: "low-emission", score: 25 }
      ]
    },
    {
      id: 'diet',
      text: "What best describes your diet?",
      options: [
        { label: "Plant-based / Vegan", value: "sustainable", score: 30 },
        { label: "Vegetarian", value: "balanced", score: 25 },
        { label: "Meat lover", value: "resource-intensive", score: 10 },
        { label: "Flexitarian (Conscious)", value: "moderate", score: 20 }
      ]
    },
    {
      id: 'energy',
      text: "How conscious are you about home energy?",
      options: [
        { label: "Very (Solar, LED, Off)", value: "energy-saver", score: 30 },
        { label: "Average (Sometimes forget)", value: "neutral", score: 15 },
        { label: "Not really (Comfort first)", value: "consumer", score: 5 },
      ]
    }
  ];

  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);

  // Camera Management
  useEffect(() => {
    if (step === 'capture') {
      startCamera();
    } else {
      stopCamera();
    }
    return () => stopCamera();
  }, [step]);

  const startCamera = async () => {
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({ 
        video: { facingMode: "user" } 
      });
      setStream(mediaStream);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
      setError('');
    } catch (err) {
      console.error("Camera Error:", err);
      setError("Could not access camera. Please allow camera permissions.");
    }
  };

  const stopCamera = () => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
  };

  const capturePhoto = () => {
    if (videoRef.current) {
      const canvas = document.createElement('canvas');
      // Set canvas dimensions to match video stream
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      
      const ctx = canvas.getContext('2d');
      
      // Mirror the context if using front camera (optional, usually feels more natural)
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
      
      ctx.drawImage(videoRef.current, 0, 0);
      
      const dataUrl = canvas.toDataURL('image/png');
      setUserImage(dataUrl);
      stopCamera();
      processResults(dataUrl);
    }
  };

  const handleAnswer = (option) => {
    setAnswers({ ...answers, [questions[currentQuestionIndex].id]: option });
    
    if (currentQuestionIndex < questions.length - 1) {
      setCurrentQuestionIndex(currentQuestionIndex + 1);
    } else {
      setStep('capture');
    }
  };

  const processResults = async (uploadedImgSrc) => {
    setStep('analyzing');
    setLoading(true);
    setError('');

    // Calculate Raw Score
    let totalScore = 0;
    const traits = [];
    Object.values(answers).forEach(ans => {
      totalScore += ans.score;
      traits.push(ans.value);
    });
    
    // Normalize to 100
    const finalScore = Math.min(100, totalScore);

    try {
      const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
      
      // 1. Generate Text Insight with Gemini
      const textPrompt = `
        Analyze this user's sustainability habits: ${traits.join(', ')}.
        Score: ${finalScore}/100.
        
        1. Give them a creative "Eco Archetype" title (e.g., "Solar Guardian", "Carbon Commuter").
        2. Write a 1-sentence personalized insight about their energy future.
        
        Output JSON: { "archetype": "", "insight": "" }
      `;

      const textResponse = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: textPrompt }] }],
            generationConfig: { responseMimeType: "application/json" }
          })
        }
      );

      const textData = await textResponse.json();
      const analysis = JSON.parse(textData.candidates[0].content.parts[0].text);

      // 2. Generate AI Image (Image-to-Image)
      // We send the captured image + prompt to preserve face definition
      const base64Image = uploadedImgSrc.split(',')[1];
      const mimeType = uploadedImgSrc.split(';')[0].split(':')[1];

      const imagePrompt = `
        Transform the person in this image into a classic halftone dot pattern portrait.

        IMPORTANT: Use ONLY the exact person/face from the provided image. Preserve their facial features, structure, and identity.

        Background: Solid white. Use ONLY two dot colors:
        1. Neon Green (#4ade80) dots: ${finalScore}% of facial features
        2. Bright Red (#f87171) dots: ${100-finalScore}% of facial features

        CRITICAL: Dots should ONLY appear where needed to define THIS PERSON'S facial features (eyes, nose, mouth, face contours, shadows).
        The white background should be completely empty/blank where not needed.
        Technique: Strategic dot placement - varying dot sizes and density ONLY where facial definition is required.
        Larger/denser dots for shadows and dark areas, smaller/sparser dots for lighter areas, NO DOTS for bright highlights.

        Reference style: Classic halftone newspaper portrait where dots selectively define the face against blank background.
        High contrast, minimalist pop-art aesthetic, vector illustration, newsprint style.
        No photographic filters, no gradients - only precisely placed solid colored dots of varying sizes.
        Maintain the exact identity and features of the person in the input image.
      `;

      const imageResponse = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image-preview:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{
              parts: [
                { text: imagePrompt },
                { inlineData: { mimeType: mimeType, data: base64Image } }
              ]
            }],
            generationConfig: { responseModalities: ['TEXT', 'IMAGE'] }
          })
        }
      );

      const imageData = await imageResponse.json();
      
      // Extract base64 image from AI response
      const imagePart = imageData.candidates?.[0]?.content?.parts?.find(p => p.inlineData);
      
      if (imagePart) {
        setGeneratedImage(`data:image/jpeg;base64,${imagePart.inlineData.data}`);
        setResultData({
            score: finalScore,
            archetype: analysis.archetype,
            insight: analysis.insight,
            traits: traits
        });
        setStep('result');
      } else {
        throw new Error("AI could not generate the portrait.");
      }

    } catch (err) {
      console.error(err);
      setError("The AI booth is recalibrating... please try again.");
      setStep('intro');
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setStep('intro');
    setAnswers({});
    setCurrentQuestionIndex(0);
    setResultData(null);
    setGeneratedImage(null);
    setUserImage(null);
  };

  // --- Render Functions ---

  const renderIntro = () => (
    <div className="flex flex-col items-center justify-center h-full text-center p-8 animate-fade-in relative z-10">
      <div className="w-24 h-24 bg-gradient-to-tr from-green-400 to-blue-500 rounded-full flex items-center justify-center mb-8 shadow-lg shadow-green-500/30 animate-pulse">
        <Zap className="text-white w-12 h-12" />
      </div>
      <h1 className="text-5xl font-light mb-4 tracking-tight">AI Tarang</h1>
      <p className="text-xl text-gray-400 mb-12 max-w-md">
        A personalized sustainability intelligence booth. Discover your energy future.
      </p>
      <button 
        onClick={() => setStep('questions')}
        className="group relative px-8 py-4 bg-white text-black font-medium rounded-full overflow-hidden hover:scale-105 transition-all duration-300"
      >
        <span className="relative z-10 flex items-center gap-2">
          Step Inside <ChevronRight size={18} />
        </span>
        <div className="absolute inset-0 bg-gradient-to-r from-green-200 to-blue-200 opacity-0 group-hover:opacity-100 transition-opacity" />
      </button>
    </div>
  );

  const renderQuestions = () => {
    const q = questions[currentQuestionIndex];
    return (
      <div className="flex flex-col items-center justify-center h-full max-w-2xl mx-auto p-6 animate-slide-up relative z-10">
        <div className="w-full flex justify-between mb-8 text-sm text-gray-500 font-mono">
          <span>QUERY {currentQuestionIndex + 1}/{questions.length}</span>
          <span>ANALYSIS PENDING...</span>
        </div>
        
        <h2 className="text-3xl font-light mb-12 text-center">{q.text}</h2>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full">
          {q.options.map((opt, idx) => (
            <button
              key={idx}
              onClick={() => handleAnswer(opt)}
              className="p-6 border border-gray-700 rounded-xl hover:bg-gray-800 hover:border-green-500 transition-all text-left group"
            >
              <div className="flex justify-between items-center">
                <span className="text-lg group-hover:text-green-400 transition-colors">{opt.label}</span>
                <div className="w-4 h-4 rounded-full border border-gray-600 group-hover:bg-green-500 group-hover:border-green-500 transition-all" />
              </div>
            </button>
          ))}
        </div>
      </div>
    );
  };

  const renderCapture = () => (
    <div className="flex flex-col items-center justify-center h-full text-center p-8 animate-slide-up relative z-10 w-full max-w-4xl mx-auto">
        <h2 className="text-3xl font-light mb-2">Capture Your Portrait</h2>
        <p className="text-gray-400 mb-6">Look into the camera to visualize your energy aura.</p>
        
        <div className="relative rounded-2xl overflow-hidden border-2 border-gray-700 shadow-2xl bg-gray-900 w-full max-w-lg aspect-[4/3]">
            {/* Live Camera Feed */}
            <video 
                ref={videoRef} 
                autoPlay 
                playsInline 
                muted 
                className="w-full h-full object-cover transform -scale-x-100" // Mirror effect
            />
            
            {/* Camera Overlay Elements */}
            <div className="absolute inset-0 border-[20px] border-black/30 pointer-events-none"></div>
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-50">
               <div className="w-48 h-64 border-2 border-white/30 rounded-full border-dashed"></div>
            </div>
            
            {/* Capture Button */}
            <div className="absolute bottom-6 left-0 right-0 flex justify-center z-20">
                <button 
                    onClick={capturePhoto}
                    className="w-16 h-16 bg-white rounded-full border-4 border-gray-300 flex items-center justify-center hover:scale-105 active:scale-95 transition-all shadow-lg shadow-white/20"
                >
                    <div className="w-12 h-12 bg-transparent border-2 border-black rounded-full"></div>
                </button>
            </div>
        </div>
        
        <div className="mt-4 flex items-center gap-2 text-xs text-gray-500 bg-gray-900/50 px-4 py-2 rounded-full">
            <Aperture size={14} />
            <span>Center your face in the frame</span>
        </div>
    </div>
  );

  const renderAnalyzing = () => (
    <div className="flex flex-col items-center justify-center h-full relative z-10">
      <div className="relative w-32 h-32 mb-8">
        <div className="absolute inset-0 border-4 border-gray-800 rounded-full"></div>
        <div className="absolute inset-0 border-4 border-green-500 border-t-transparent rounded-full animate-spin"></div>
        <Sparkles className="absolute inset-0 m-auto text-green-500 w-10 h-10 animate-pulse" />
      </div>
      <h2 className="text-2xl font-mono animate-pulse">AI PROCESSING...</h2>
      <p className="text-gray-500 mt-4">Generating High-Def Biometric Art</p>
    </div>
  );

  const renderResult = () => (
    <div className="flex flex-col md:flex-row h-full w-full animate-fade-in overflow-hidden relative z-10">
      {/* Left: Data */}
      <div className="w-full md:w-1/3 bg-gray-900/90 backdrop-blur p-8 flex flex-col justify-center border-r border-gray-800 relative z-10">
        <div className="mb-8">
            <span className="text-xs font-mono text-green-400 border border-green-400 px-2 py-1 rounded">AI ANALYSIS COMPLETE</span>
        </div>

        <h2 className="text-4xl font-bold text-white mb-2">{resultData.archetype}</h2>
        
        {/* Score Visualization */}
        <div className="flex items-baseline gap-2 mb-2">
            <div className={`text-6xl font-thin ${resultData.score > 50 ? 'text-green-400' : 'text-red-400'}`}>
                {resultData.score}
            </div>
            <span className="text-2xl text-gray-600">/100</span>
        </div>
        <p className="text-xs text-gray-500 mb-6 font-mono uppercase tracking-wider">Sustainability Score</p>
        
        <p className="text-gray-300 leading-relaxed mb-8 border-l-2 border-green-500 pl-4 italic">
          "{resultData.insight}"
        </p>

        <div className="space-y-4">
            <h3 className="text-sm font-mono text-gray-500 uppercase">Aura Composition</h3>
            <div className="flex flex-col gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-6 h-6 rounded-full bg-green-400"></div>
                    <span className="text-2xl font-semibold text-green-400">{resultData.score}%</span>
                    <span className="text-lg text-gray-300">Green Dots (Eco-Positive)</span>
                </div>
                <div className="flex items-center gap-3">
                    <div className="w-6 h-6 rounded-full bg-red-400"></div>
                    <span className="text-2xl font-semibold text-red-400">{100 - resultData.score}%</span>
                    <span className="text-lg text-gray-300">Red Dots (Improvement Areas)</span>
                </div>
            </div>
        </div>

        <div className="mt-auto pt-8 flex gap-4">
            <button onClick={reset} className="flex items-center gap-2 text-sm text-gray-400 hover:text-white transition-colors">
                <RefreshCw size={16} /> Restart
            </button>
            <button className="flex items-center gap-2 text-sm text-green-400 hover:text-green-300 transition-colors">
                <Share2 size={16} /> Share Collectible
            </button>
        </div>
      </div>

      {/* Right: Art */}
      <div className="w-full md:w-2/3 relative bg-black flex items-center justify-center overflow-hidden">
        {generatedImage ? (
             <div className="relative w-full h-full flex items-center justify-center p-8">
                {/* The Generated AI Image */}
                <img 
                    src={generatedImage} 
                    alt="Generative Green Soul" 
                    className="max-w-full max-h-full object-contain shadow-2xl shadow-green-900/20"
                />
                
                {/* Overlay Elements */}
                <div className="absolute bottom-8 right-8 text-right pointer-events-none">
                    <div className="text-white font-mono text-sm opacity-70">AI TARANG</div>
                    <div className="text-white font-bold text-lg tracking-widest">GAIL</div>
                </div>
             </div>
        ) : (
            <div className="text-gray-600 font-mono">RENDERING VISUALIZATION...</div>
        )}
      </div>
    </div>
  );

  return (
    <div className="w-full h-screen bg-black text-white font-sans selection:bg-green-500 selection:text-black overflow-hidden relative">
      {/* Background decoration */}
      <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-gray-900 to-black z-0 pointer-events-none"></div>
      
      {/* Styles for animations */}
      <style>{`
        @keyframes fade-in { from { opacity: 0; } to { opacity: 1; } }
        @keyframes slide-up { from { transform: translateY(20px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
        .animate-fade-in { animation: fade-in 1s ease-out forwards; }
        .animate-slide-up { animation: slide-up 0.5s ease-out forwards; }
      `}</style>
      
      {step === 'intro' && renderIntro()}
      {step === 'questions' && renderQuestions()}
      {step === 'capture' && renderCapture()}
      {step === 'analyzing' && renderAnalyzing()}
      {step === 'result' && resultData && renderResult()}
      
      {error && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-red-900/80 text-white px-6 py-3 rounded-full border border-red-500 animate-slide-up backdrop-blur-md z-50">
          {error}
          <button onClick={reset} className="ml-4 underline">Retry</button>
        </div>
      )}
    </div>
  );
};

export default AiTarangBooth;