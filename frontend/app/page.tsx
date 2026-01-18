"use client";
import React, { useState, useRef } from 'react';
import { Upload, Download, Wand2, Sparkles, X, ZoomIn, AlertCircle, CheckCircle, Settings } from 'lucide-react';

// Tipe untuk metadata response
interface ProcessMetadata {
  original_size: string;
  processed_size: string;
  processing_time_ms: number;
  mode: string;
}

// Tipe untuk error response
interface ApiError {
  error: boolean;
  code: number;
  message: string;
}

export default function PixenoHome() {
  const [image, setImage] = useState<string | null>(null);
  const [originalFile, setOriginalFile] = useState<File | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [metadata, setMetadata] = useState<ProcessMetadata | null>(null);
  const [scale, setScale] = useState<number>(2);
  const [enhanceMode, setEnhanceMode] = useState<'basic' | 'quality' | 'premium'>('basic');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Validasi sebelum upload
  const validateFile = (file: File): string | null => {
    const validExtensions = ['png', 'jpg', 'jpeg', 'bmp', 'tiff'];
    const maxSize = 10 * 1024 * 1024; // 10MB
    
    const extension = file.name.split('.').pop()?.toLowerCase();
    
    if (!extension || !validExtensions.includes(extension)) {
      return `Format file tidak didukung. Gunakan: ${validExtensions.join(', ')}`;
    }
    
    if (file.size > maxSize) {
      return `File terlalu besar. Maksimal: ${(maxSize / 1024 / 1024).toFixed(0)}MB`;
    }
    
    return null;
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    
    const file = e.target.files[0];
    
    // Validasi file
    const validationError = validateFile(file);
    if (validationError) {
      setError(validationError);
      return;
    }
    
    // Reset state
    setError(null);
    setResult(null);
    setMetadata(null);
    setImage(URL.createObjectURL(file));
    setOriginalFile(file);
    
    // Upload dan proses
    await processImage(file);
  };

  const processImage = async (file: File) => {
    setLoading(true);
    setError(null);
    
    const formData = new FormData();
    formData.append('file', file);
    
    // Tambahkan parameter jika diperlukan
    const params = new URLSearchParams();
    params.append('scale', scale.toString());
    // params.append('mode', enhanceMode); // Jika backend mendukung
    
    try {
      const res = await fetch(`http://127.0.0.1:8000/enchant?${params}`, {
        method: 'POST',
        body: formData,
        headers: {
          // Tambahkan header untuk error handling yang lebih baik
          'Accept': 'image/png, application/json',
        },
      });
      
      // Cek status response
      if (!res.ok) {
        // Coba parse error JSON
        try {
          const errorData: ApiError = await res.json();
          throw new Error(errorData.message || `Error ${res.status}: ${res.statusText}`);
        } catch {
          throw new Error(`Error ${res.status}: ${res.statusText}`);
        }
      }
      
      // Cek content type
      const contentType = res.headers.get('content-type');
      
      if (contentType?.includes('application/json')) {
        // Response JSON (error atau metadata)
        const data = await res.json();
        if (data.error) {
          throw new Error(data.message);
        }
        // Handle metadata jika ada
        if (data.metadata) {
          setMetadata(data.metadata);
        }
        // Handle image jika dalam base64
        if (data.image_data) {
          const byteCharacters = atob(data.image_data);
          const byteNumbers = new Array(byteCharacters.length);
          for (let i = 0; i < byteCharacters.length; i++) {
            byteNumbers[i] = byteCharacters.charCodeAt(i);
          }
          const byteArray = new Uint8Array(byteNumbers);
          const blob = new Blob([byteArray], { type: 'image/png' });
          setResult(URL.createObjectURL(blob));
        }
      } else if (contentType?.includes('image/')) {
        // Response langsung image
        const blob = await res.blob();
        const imageUrl = URL.createObjectURL(blob);
        setResult(imageUrl);
        
        // Extract metadata dari headers jika ada
        const headersMetadata: ProcessMetadata = {
          original_size: res.headers.get('X-Original-Size') || 'Unknown',
          processed_size: res.headers.get('X-Processed-Size') || 'Unknown',
          processing_time_ms: parseFloat(res.headers.get('X-Processing-Time') || '0'),
          mode: enhanceMode,
        };
        setMetadata(headersMetadata);
      }
      
    } catch (err: any) {
      console.error('Processing error:', err);
      setError(err.message || 'Terjadi kesalahan saat memproses gambar');
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  const handleRetry = () => {
    if (originalFile) {
      processImage(originalFile);
    }
  };

  const handleReset = () => {
    setImage(null);
    setResult(null);
    setOriginalFile(null);
    setMetadata(null);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDownload = () => {
    if (!result) return;
    
    const link = document.createElement('a');
    link.href = result;
    link.download = `pixeno-enhanced-${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-white p-4 md:p-8 font-sans">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <header className="text-center mb-10 md:mb-16">
          <div className="flex items-center justify-center gap-3 mb-4">
            <div className="relative">
              <Sparkles className="text-blue-400 absolute -top-2 -left-2 animate-pulse" size={20} />
              <Wand2 className="text-blue-500" size={32} />
            </div>
            <h1 className="text-4xl md:text-6xl font-extrabold bg-gradient-to-r from-blue-500 to-cyan-400 bg-clip-text text-transparent tracking-tighter">
              PiXeno
            </h1>
          </div>
          <p className="text-slate-400 text-lg md:text-xl max-w-2xl mx-auto">
            Ubah foto buram menjadi HD dengan teknologi AI canggih
          </p>
        </header>

        {/* Main Content */}
        <div className="bg-slate-900/50 backdrop-blur-sm border border-slate-800 rounded-3xl p-6 md:p-10 shadow-2xl shadow-blue-900/20">
          {/* Settings Panel */}
          <div className="mb-8 p-4 bg-slate-800/50 rounded-2xl border border-slate-700">
            <div className="flex items-center gap-2 mb-4">
              <Settings size={20} className="text-blue-400" />
              <h3 className="font-semibold text-slate-300">Pengaturan Enhancement</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm text-slate-400 mb-2">Skala Peningkatan</label>
                <div className="flex items-center gap-4">
                  <input
                    type="range"
                    min="1"
                    max="4"
                    step="1"
                    value={scale}
                    onChange={(e) => setScale(parseInt(e.target.value))}
                    className="flex-1 accent-blue-500"
                    disabled={loading}
                    aria-label="Skala Peningkatan"
                  />
                  <span className="text-blue-400 font-bold min-w-[3rem]">{scale}x</span>
                </div>
                <div className="flex justify-between text-xs text-slate-500 mt-1">
                  <span>2x</span>
                  <span>3x</span>
                  <span>4x</span>
                </div>
              </div>
              
              <div>
                <label className="block text-sm text-slate-400 mb-2">Mode Enhancement</label>
                <div className="flex gap-2">
                  {(['basic', 'quality', 'premium'] as const).map((mode) => (
                    <button
                      key={mode}
                      onClick={() => setEnhanceMode(mode)}
                      className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-all ${
                        enhanceMode === mode
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                      } ${loading ? 'opacity-50 cursor-not-allowed' : ''}`}
                      disabled={loading}
                    >
                      {mode.charAt(0).toUpperCase() + mode.slice(1)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Error Message */}
          {error && (
            <div className="mb-6 p-4 bg-red-900/30 border border-red-700/50 rounded-xl animate-in fade-in">
              <div className="flex items-center gap-3">
                <AlertCircle className="text-red-400 flex-shrink-0" size={20} />
                <div className="flex-1">
                  <p className="text-red-300 font-medium">{error}</p>
                  {originalFile && (
                    <button
                      onClick={handleRetry}
                      className="mt-2 text-sm text-red-400 hover:text-red-300 underline"
                    >
                      Coba lagi
                    </button>
                  )}
                </div>
                <button
                  onClick={() => setError(null)}
                  className="text-red-400 hover:text-red-300"
                >
                  <X size={18} />
                </button>
              </div>
            </div>
          )}

          {/* Processing Area */}
          <div className="grid lg:grid-cols-2 gap-8">
            {/* Upload Box */}
            <div className="flex flex-col">
              <div className="flex-1 border-2 border-dashed border-slate-700 rounded-2xl p-6 hover:border-blue-500/50 transition-all duration-300 bg-slate-950/30 group">
                {image ? (
                  <div className="relative h-full">
                    <div className="relative h-64 md:h-80 rounded-xl overflow-hidden mb-4">
                      <img 
                        src={image} 
                        className="w-full h-full object-contain"
                        alt="Original"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-900/50 to-transparent" />
                    </div>
                    <div className="text-center">
                      <p className="text-slate-400 text-sm mb-4">
                        {originalFile?.name} • {(originalFile?.size || 0) / 1024 / 1024 < 1 
                          ? `${((originalFile?.size || 0) / 1024).toFixed(0)}KB`
                          : `${((originalFile?.size || 0) / 1024 / 1024).toFixed(1)}MB`}
                      </p>
                      <button
                        onClick={handleReset}
                        className="text-slate-400 hover:text-slate-300 text-sm flex items-center gap-2 mx-auto"
                      >
                        <X size={14} /> Ganti gambar lain
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="h-64 md:h-80 flex flex-col items-center justify-center text-center">
                    <div className="p-4 rounded-full bg-slate-800/50 mb-4 group-hover:bg-blue-900/20 transition">
                      <Upload size={48} className="text-slate-600 group-hover:text-blue-400 transition" />
                    </div>
                    <p className="text-slate-500 mb-2">Drag & drop atau klik untuk upload</p>
                    <p className="text-slate-600 text-sm">PNG, JPG, BMP (max 10MB)</p>
                  </div>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  onChange={handleUpload}
                  accept=".png,.jpg,.jpeg,.bmp,.tiff"
                  className="hidden"
                  id="upload-btn"
                  disabled={loading}
                />
              </div>
              
              <label
                htmlFor="upload-btn"
                className={`mt-4 flex items-center justify-center gap-3 font-bold py-4 px-8 rounded-full cursor-pointer transition-all ${
                  loading
                    ? 'bg-blue-700 cursor-not-allowed'
                    : 'bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-700 hover:to-cyan-600 shadow-lg hover:shadow-blue-500/25'
                }`}
              >
                {loading ? (
                  <>
                    <div className="animate-spin rounded-full h-5 w-5 border-2 border-white border-t-transparent" />
                    <span>Memproses...</span>
                  </>
                ) : (
                  <>
                    <Wand2 size={20} />
                    <span>{image ? 'Proses Ulang' : 'Pilih Foto'}</span>
                  </>
                )}
              </label>
            </div>

            {/* Result Box */}
            <div className="flex flex-col">
              <div className="flex-1 border border-slate-800 rounded-2xl p-6 bg-gradient-to-b from-slate-900/50 to-slate-950/30">
                {result ? (
                  <div className="h-full flex flex-col">
                    <div className="relative h-64 md:h-80 rounded-xl overflow-hidden mb-4 group">
                      <img 
                        src={result} 
                        className="w-full h-full object-contain animate-in fade-in zoom-in duration-500"
                        alt="Enhanced result"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-900/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                      <button
                        onClick={() => window.open(result, '_blank')}
                        className="absolute top-3 right-3 p-2 bg-slate-900/80 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity"
                        title="Preview full size"
                        aria-label="Preview full size"
                      >
                        <ZoomIn size={18} />
                      </button>
                    </div>
                    
                    {/* Metadata */}
                    {metadata && (
                      <div className="mt-4 p-4 bg-slate-800/30 rounded-xl border border-slate-700/50">
                        <div className="grid grid-cols-2 gap-3 text-sm">
                          <div>
                            <p className="text-slate-400">Ukuran Asli</p>
                            <p className="font-medium">{metadata.original_size}</p>
                          </div>
                          <div>
                            <p className="text-slate-400">Hasil HD</p>
                            <p className="font-medium text-green-400">{metadata.processed_size}</p>
                          </div>
                          {metadata.processing_time_ms > 0 && (
                            <div>
                              <p className="text-slate-400">Waktu Proses</p>
                              <p className="font-medium">{metadata.processing_time_ms.toFixed(0)}ms</p>
                            </div>
                          )}
                          <div>
                            <p className="text-slate-400">Skala</p>
                            <p className="font-medium text-blue-400">{scale}x</p>
                          </div>
                        </div>
                      </div>
                    )}
                    
                    <button
                      onClick={handleDownload}
                      className="mt-6 bg-gradient-to-r from-emerald-600 to-green-500 hover:from-emerald-700 hover:to-green-600 text-white font-bold py-4 px-8 rounded-full transition-all flex items-center justify-center gap-3 shadow-lg hover:shadow-emerald-500/25"
                    >
                      <Download size={20} />
                      <span>Download HD</span>
                    </button>
                  </div>
                ) : (
                  <div className="h-64 md:h-80 flex flex-col items-center justify-center text-center">
                    <div className="p-4 rounded-full bg-slate-800/50 mb-4">
                      <Sparkles size={48} className="text-slate-700" />
                    </div>
                    <p className="text-slate-600 mb-1">Hasil enhancement akan muncul di sini</p>
                    <p className="text-slate-700 text-sm">
                      {loading ? 'Sedang memproses...' : 'Upload gambar untuk memulai'}
                    </p>
                  </div>
                )}
              </div>
              
              {/* Status Indicator */}
              <div className="mt-4 flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  {loading && (
                    <div className="flex items-center gap-2 text-blue-400">
                      <div className="animate-pulse">●</div>
                      <span>Sedang memproses...</span>
                    </div>
                  )}
                  {result && !loading && (
                    <div className="flex items-center gap-2 text-green-400">
                      <CheckCircle size={16} />
                      <span>Selesai diproses</span>
                    </div>
                  )}
                </div>
                <div className="text-slate-500">
                  {originalFile && (
                    <span className="text-xs">
                      Mode: <span className="text-blue-400 font-medium">{enhanceMode}</span>
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Info Footer */}
          <div className="mt-10 pt-6 border-t border-slate-800/50">
            <div className="grid md:grid-cols-3 gap-6 text-center text-sm text-slate-500">
              <div>
                <p className="font-medium text-slate-400 mb-1">Keamanan Terjamin</p>
                <p>Gambar diproses secara lokal dan tidak disimpan</p>
              </div>
              <div>
                <p className="font-medium text-slate-400 mb-1">Dukungan Format</p>
                <p>PNG, JPG, BMP, TIFF • Max 10MB</p>
              </div>
              <div>
                <p className="font-medium text-slate-400 mb-1">Teknologi</p>
                <p>AI Super-Resolution dengan OpenCV</p>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <footer className="mt-12 text-center text-slate-600 text-sm">
          <p>© 2026 PiXeno • Dibuat oleh Xeno</p>
        </footer>
      </div>
    </div>
  );
}