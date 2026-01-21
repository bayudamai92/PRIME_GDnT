import React, { useState } from 'react';
import { Upload, Image, FileText, Download, Loader, CheckCircle, AlertCircle, Settings } from 'lucide-react';

export default function GDTAnalyzer() {
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [results, setResults] = useState(null);
  const [backendUrl, setBackendUrl] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [error, setError] = useState(null);

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      setImageFile(file);
      setError(null);
      setResults(null);
      
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) {
      setImageFile(file);
      setError(null);
      setResults(null);
      
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const analyzeDrawing = async () => {
    if (!imageFile) {
      setError('Please upload an image first');
      return;
    }

    if (!backendUrl) {
      setError('Please configure backend URL in settings (click gear icon)');
      return;
    }

    setAnalyzing(true);
    setError(null);

    try {
      // Convert image to base64
      const reader = new FileReader();
      reader.readAsDataURL(imageFile);
      
      reader.onload = async () => {
        try {
          const base64Data = reader.result.split(',')[1];
          
          // Gradio API format
            const payload = {
                data: [
                    {
                        name: imageFile.name,
                        data: reader.result   // FULL base64 dengan prefix data:image/...
                    }
                ]
            };

          // Clean URL - remove trailing slash if exists
          const cleanUrl = backendUrl.replace(/\/$/, '');
          const apiUrl = `${cleanUrl}/api/analyze`;

          console.log('Calling API:', apiUrl);

          const response = await fetch(apiUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(payload)
          });

          if (!response.ok) {
            throw new Error(`Backend error: ${response.status} - ${response.statusText}`);
          }

          const data = await response.json();
          console.log('Response:', data);

          // Gradio returns data in array format
          if (data.data && data.data.length >= 3) {
            setResults({
              detection_summary: data.data[0],
              analysis: data.data[1],
              detected_image: data.data[2]?.data || null
            });
          } else {
            throw new Error('Unexpected response format from backend');
          }
        } catch (err) {
          setError(`Analysis failed: ${err.message}. Make sure backend is running!`);
        } finally {
          setAnalyzing(false);
        }
      };

      reader.onerror = () => {
        setError('Failed to read image file');
        setAnalyzing(false);
      };

    } catch (err) {
      setError(`Analysis failed: ${err.message}`);
      setAnalyzing(false);
    }
  };

  const downloadReport = () => {
    if (!results) return;

    const report = `
GD&T ENGINEERING DRAWING ANALYSIS REPORT
==========================================

Detection Summary:
${results.detection_summary}

Technical Analysis:
${results.analysis}

Generated: ${new Date().toLocaleString()}
    `.trim();

    const blob = new Blob([report], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'gdt-analysis-report.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="bg-white/10 backdrop-blur-md rounded-2xl p-6 mb-6 border border-white/20">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-4xl font-bold text-white mb-2">
                GD&T Engineering Drawing Analyzer
              </h1>
              <p className="text-blue-200">
                AI-Powered Analysis with YOLO + Qwen2-VL
              </p>
            </div>
            <button
              onClick={() => setShowSettings(!showSettings)}
              className="p-3 bg-white/10 hover:bg-white/20 rounded-lg transition-colors"
            >
              <Settings className="w-6 h-6 text-white" />
            </button>
          </div>

          {/* Settings Panel */}
          {showSettings && (
            <div className="mt-4 p-4 bg-black/30 rounded-lg border border-white/10">
              <h3 className="text-white font-semibold mb-2">Backend Configuration</h3>
              <input
                type="text"
                placeholder="https://xxxxx.gradio.live"
                value={backendUrl}
                onChange={(e) => setBackendUrl(e.target.value)}
                className="w-full px-4 py-2 bg-white/10 border border-white/20 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-400"
              />
              <p className="text-xs text-gray-300 mt-2">
                💡 Paste your Gradio URL here (copy exactly from Colab output)
              </p>
              <p className="text-xs text-yellow-300 mt-1">
                ⚠️ Format: https://xxxxx.gradio.live (NO trailing slash)
              </p>
              {backendUrl && (
                <div className="mt-2 flex items-center gap-2 text-green-400 text-sm">
                  <CheckCircle className="w-4 h-4" />
                  Backend configured: {backendUrl}/api/analyze
                </div>
              )}
            </div>
          )}
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Upload Section */}
          <div className="bg-white/10 backdrop-blur-md rounded-2xl p-6 border border-white/20">
            <h2 className="text-2xl font-bold text-white mb-4 flex items-center gap-2">
              <Upload className="w-6 h-6" />
              Upload Drawing
            </h2>

            <div
              onDrop={handleDrop}
              onDragOver={(e) => e.preventDefault()}
              className="border-2 border-dashed border-white/30 rounded-xl p-8 text-center hover:border-blue-400 transition-colors cursor-pointer bg-white/5"
            >
              <input
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
                id="file-upload"
              />
              <label htmlFor="file-upload" className="cursor-pointer">
                <Image className="w-16 h-16 mx-auto mb-4 text-blue-300" />
                <p className="text-white font-semibold mb-2">
                  Drop your engineering drawing here
                </p>
                <p className="text-blue-200 text-sm">
                  or click to browse (PNG, JPG)
                </p>
              </label>
            </div>

            {imagePreview && (
              <div className="mt-4">
                <img
                  src={imagePreview}
                  alt="Preview"
                  className="w-full rounded-lg border-2 border-white/20"
                />
              </div>
            )}

            <button
              onClick={analyzeDrawing}
              disabled={!imageFile || analyzing || !backendUrl}
              className="w-full mt-4 px-6 py-3 bg-gradient-to-r from-blue-500 to-purple-600 text-white font-semibold rounded-lg hover:from-blue-600 hover:to-purple-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2"
            >
              {analyzing ? (
                <>
                  <Loader className="w-5 h-5 animate-spin" />
                  Analyzing... (may take 30-60 seconds)
                </>
              ) : (
                <>
                  <FileText className="w-5 h-5" />
                  Analyze Drawing
                </>
              )}
            </button>

            {!backendUrl && imageFile && (
              <div className="mt-3 p-3 bg-yellow-500/20 border border-yellow-500/30 rounded-lg">
                <p className="text-yellow-200 text-sm flex items-center gap-2">
                  <AlertCircle className="w-4 h-4" />
                  Configure backend URL first (click gear icon ⚙️)
                </p>
              </div>
            )}
          </div>

          {/* Results Section */}
          <div className="bg-white/10 backdrop-blur-md rounded-2xl p-6 border border-white/20">
            <h2 className="text-2xl font-bold text-white mb-4 flex items-center gap-2">
              <FileText className="w-6 h-6" />
              Analysis Results
            </h2>

            {error && (
              <div className="p-4 bg-red-500/20 border border-red-500/30 rounded-lg mb-4">
                <p className="text-red-200 flex items-start gap-2">
                  <AlertCircle className="w-5 h-5 mt-0.5 flex-shrink-0" />
                  <span className="text-sm">{error}</span>
                </p>
              </div>
            )}

            {!results && !error && (
              <div className="text-center py-12 text-blue-200">
                <FileText className="w-16 h-16 mx-auto mb-4 opacity-50" />
                <p>Upload a drawing and click analyze to see results</p>
              </div>
            )}

            {results && (
              <div className="space-y-4">
                {/* Detection Summary */}
                <div className="p-4 bg-white/5 rounded-lg border border-white/10">
                  <h3 className="text-lg font-semibold text-white mb-2 flex items-center gap-2">
                    <CheckCircle className="w-5 h-5 text-green-400" />
                    Detection Summary
                  </h3>
                  <p className="text-blue-100 whitespace-pre-wrap">
                    {results.detection_summary}
                  </p>
                </div>

                {/* Detected Image */}
                {results.detected_image && (
                  <div className="p-4 bg-white/5 rounded-lg border border-white/10">
                    <h3 className="text-lg font-semibold text-white mb-2">
                      Annotated Drawing
                    </h3>
                    <img
                      src={results.detected_image}
                      alt="Detected"
                      className="w-full rounded-lg border border-white/20"
                    />
                  </div>
                )}

                {/* Technical Analysis */}
                <div className="p-4 bg-white/5 rounded-lg border border-white/10">
                  <h3 className="text-lg font-semibold text-white mb-2">
                    Technical Analysis
                  </h3>
                  <p className="text-blue-100 whitespace-pre-wrap">
                    {results.analysis}
                  </p>
                </div>

                {/* Download Button */}
                <button
                  onClick={downloadReport}
                  className="w-full px-6 py-3 bg-green-600 hover:bg-green-700 text-white font-semibold rounded-lg transition-colors flex items-center justify-center gap-2"
                >
                  <Download className="w-5 h-5" />
                  Download Report
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Instructions */}
        <div className="mt-6 bg-white/10 backdrop-blur-md rounded-2xl p-6 border border-white/20">
          <h3 className="text-xl font-bold text-white mb-3">📚 Quick Setup Guide</h3>
          <div className="space-y-2 text-blue-100 text-sm">
            <p><strong>Step 1:</strong> Run the fixed backend code in Google Colab</p>
            <p><strong>Step 2:</strong> Wait for "Running on public URL:" message</p>
            <p><strong>Step 3:</strong> Copy the URL (format: https://xxxxx.gradio.live)</p>
            <p><strong>Step 4:</strong> Click gear icon ⚙️ and paste URL (NO trailing slash!)</p>
            <p><strong>Step 5:</strong> Upload engineering drawing and click Analyze!</p>
            <p className="text-yellow-300 pt-2"><strong>⏱️ Note:</strong> First analysis may take 30-60 seconds (model loading)</p>
          </div>
        </div>
      </div>
    </div>
  );
}
