import React, { useEffect, useRef, useState } from 'react';
import { ChildProfile, PhotoDiscoveryItem } from '../types';
import { playPopSound, playSuccessChime, speakText, speakTeacher } from '../utils/audio';
import { mediaDb } from '../utils/mediaDb';
import { Camera, Loader2, Sparkles, Trash2, Upload, Volume2 } from 'lucide-react';

interface PhotoExplorerViewProps {
  activeChild: ChildProfile;
  onDiscoverySaved: () => void;
}

export const PhotoExplorerView: React.FC<PhotoExplorerViewProps> = ({
  activeChild,
  onDiscoverySaved,
}) => {
  const [cameraOpen, setCameraOpen] = useState(false);
  const [capturedDataUrl, setCapturedDataUrl] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [apiKeyNotice, setApiKeyNotice] = useState('');
  const [result, setResult] = useState<PhotoDiscoveryItem | null>(null);
  const [history, setHistory] = useState<PhotoDiscoveryItem[]>([]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    mediaDb.getDiscoveries().then((items) => {
      setHistory(items.filter((i) => i.childId === activeChild.id));
    });
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [activeChild.id]);

  // Attach MediaStream once <video> mounts after setCameraOpen(true)
  useEffect(() => {
    if (!cameraOpen || !streamRef.current || !videoRef.current) return;
    const videoEl = videoRef.current;
    videoEl.srcObject = streamRef.current;
    videoEl.play().catch(() => {});
  }, [cameraOpen]);

  const startCamera = async () => {
    setErrorMsg('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorMsg('Camera is not supported in this browser. Please upload a photo instead!');
      return;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
      } catch {
        // Fallback for desktop webcams that reject facingMode constraints
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      streamRef.current = stream;
      setCameraOpen(true);
    } catch {
      setErrorMsg('Camera access was blocked or unavailable. You can upload a photo from your device instead!');
    }
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOpen(false);
  };

  const snapPhoto = () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      setErrorMsg('Camera is still warming up—wait one second and tap Snap & Discover again!');
      return;
    }
    const canvas = document.createElement('canvas');
    const maxW = 720;
    const scale = Math.min(1, maxW / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    setCapturedDataUrl(dataUrl);
    stopCamera();
    playPopSound();
    analyzePhoto(dataUrl);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setCapturedDataUrl(dataUrl);
      playPopSound();
      analyzePhoto(dataUrl);
    };
    reader.readAsDataURL(file);
  };

  const analyzePhoto = async (dataUrl: string) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [header, base64] = dataUrl.split(',');
      const mimeMatch = header.match(/data:(.*?);/);
      const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';

      const res = await fetch('/api/explore-photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64,
          mimeType,
          childAge: activeChild.age,
          childName: activeChild.name,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not analyze photo');
      }

      const item: PhotoDiscoveryItem = {
        id: `disc-${Date.now()}`,
        childId: activeChild.id,
        imageDataUrl: dataUrl,
        englishWord: data.englishWord,
        phonicsBreakdown: data.phonicsBreakdown,
        chineseWord: data.chineseWord,
        pinyin: data.pinyin,
        kidExplanation: data.kidExplanation,
        funFact: data.funFact,
        teachParentPrompt: data.teachParentPrompt,
        category: data.category,
        createdAt: Date.now(),
      };

      await mediaDb.saveDiscovery(item);
      setResult(item);
      setHistory((prev) => [item, ...prev]);
      if (data.apiKeyNotice) {
        setApiKeyNotice(data.apiKeyNotice);
      } else {
        setApiKeyNotice('');
      }
      onDiscoverySaved();
      playSuccessChime();
      speakTeacher(
        `Wow, look what you found! It is a ${item.englishWord}! ${item.kidExplanation} Here is a fun fact! ${item.funFact} Now it is your turn. Can you say ${item.englishWord}? Great job! Now go and teach Mommy and Daddy!`,
        'en-US'
      );
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      const clean = raw.replace(/\{.*?\}/g, '').trim();
      setErrorMsg(clean || 'Could not analyze photo. Please try uploading or snapping again!');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="space-y-6">
      <div className="bg-white border border-[#E8DFD1] rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-xl font-semibold text-[#2B241D]">
              World Photo Explorer · Ask & Teach Parents
            </h2>
            <p className="text-xs text-[#6E6155] mt-0.5">
              Snap or upload something nearby to learn its English phonics, Chinese name, and a fun fact to teach Mommy & Daddy!
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Camera / Upload Column */}
          <div className="lg:col-span-5 bg-[#FDF9F0] border border-[#E8DFD1] rounded-2xl p-4 space-y-3">
            <div className="w-full h-60 rounded-xl border border-[#E8DFD1] bg-[#EFE8DA] overflow-hidden flex items-center justify-center relative">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${cameraOpen ? 'block' : 'hidden'}`}
              />
              {!cameraOpen && capturedDataUrl ? (
                <img src={capturedDataUrl} alt="Captured discovery" className="w-full h-full object-cover" />
              ) : !cameraOpen ? (
                <div className="text-center px-4">
                  <Camera className="w-10 h-10 text-[#8A7B6B] mx-auto mb-2" />
                  <p className="text-xs text-[#6E6155]">Take a photo of a fruit, toy, book, or plant around you</p>
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap gap-2.5">
              {!cameraOpen ? (
                <button
                  type="button"
                  onClick={startCamera}
                  className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#3D7A5A] hover:bg-[#316348] text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  Open Camera
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={snapPhoto}
                    className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#E07A5F] hover:bg-[#C9654B] text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    Snap & Discover
                  </button>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="px-3 py-2.5 min-h-[44px] rounded-xl border border-[#DDD1BE] bg-white text-xs font-semibold text-[#5C5045] cursor-pointer"
                  >
                    Cancel
                  </button>
                </>
              )}

              <label className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl border border-[#DDD1BE] bg-white hover:bg-[#F7F1E5] text-sm font-medium text-[#2B241D] whitespace-nowrap shrink-0 cursor-pointer">
                <Upload className="w-4 h-4 text-[#E07A5F]" />
                Upload Photo
                <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
              </label>
            </div>

            {errorMsg && <p className="text-xs text-[#B91C1C]">{errorMsg}</p>}
          </div>

          {/* Discovery Card Column */}
          <div className="lg:col-span-7 bg-[#FDF9F0] border border-[#E8DFD1] rounded-2xl p-5 min-h-[300px] flex flex-col justify-center">
            {loading ? (
              <div className="text-center py-10">
                <Loader2 className="w-8 h-8 text-[#3D7A5A] animate-spin mx-auto mb-2" />
                <p className="text-sm font-medium text-[#2B241D]">Looking closely at your discovery...</p>
              </div>
            ) : result ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-[#7A6D61] font-medium">
                      {result.category} · Phonics: {result.phonicsBreakdown}
                    </p>
                    <h3 className="text-2xl font-bold text-[#2B241D] mt-0.5">
                      {result.englishWord} · <span className="text-[#3D7A5A]">{result.chineseWord}</span>{' '}
                      <span className="text-base font-normal text-[#6E6155]">({result.pinyin})</span>
                    </h3>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => speakTeacher(`${result.englishWord}! Can you say ${result.englishWord}?`, 'en-US')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg bg-[#3D7A5A] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      English
                    </button>
                    <button
                      type="button"
                      onClick={() => speakText(result.chineseWord, 'zh-CN')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg bg-[#E07A5F] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      中文
                    </button>
                  </div>
                </div>

                <p className="text-sm text-[#2B241D] leading-relaxed">{result.kidExplanation}</p>

                <div className="bg-white border border-[#E8DFD1] rounded-xl p-3.5">
                  <p className="text-xs font-semibold text-[#3D7A5A]">Fun Fact</p>
                  <p className="text-sm text-[#2B241D] mt-0.5">{result.funFact}</p>
                </div>

                <div className="bg-[#FFF7E6] border border-[#F2D18A] rounded-xl p-3.5 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#92400E]">Teach Mommy & Daddy!</p>
                    <p className="text-sm text-[#2B241D] mt-0.5">{result.teachParentPrompt}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => speakTeacher(result.teachParentPrompt, 'en-US')}
                    className="p-2 rounded-lg bg-white border border-[#F2D18A] text-[#92400E] shrink-0 cursor-pointer"
                    aria-label="Read prompt aloud"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>

                {apiKeyNotice && (
                  <div className="bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] rounded-xl px-3.5 py-2.5 text-xs flex items-center gap-2">
                    <span>💡 {apiKeyNotice}</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-center py-8">
                <p className="text-base font-medium text-[#2B241D]">Ready to Explore Together</p>
                <p className="text-xs text-[#6E6155] mt-1 max-w-md mx-auto">
                  Take a photo of anything in your home or garden. We’ll break down the word for {activeChild.name} and create a fun prompt to teach parents!
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Discovery Shelf */}
        {history.length > 0 && (
          <div className="mt-6 pt-5 border-t border-[#EFE6D7]">
            <div className="flex items-center justify-between gap-3 mb-3">
              <h3 className="text-sm font-semibold text-[#2B241D]">
                {activeChild.name}’s Real-World Discovery Album
              </h3>
              <button
                type="button"
                onClick={async () => {
                  await mediaDb.clearChildDiscoveries(activeChild.id);
                  setHistory([]);
                  setResult(null);
                  setCapturedDataUrl('');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DDD1BE] bg-white hover:bg-[#FAF4E8] text-xs font-medium text-[#5C5045] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5 text-[#B91C1C]" />
                Clear Album
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {history.slice(0, 4).map((item) => (
                <div
                  key={item.id}
                  className="relative bg-[#FDF9F0] border border-[#E8DFD1] rounded-xl p-2.5 hover:border-[#3D7A5A] transition-colors"
                >
                  <button
                    type="button"
                    onClick={async () => {
                      await mediaDb.deleteDiscovery(item.id);
                      setHistory((prev) => prev.filter((x) => x.id !== item.id));
                      if (result?.id === item.id) {
                        setResult(null);
                        setCapturedDataUrl('');
                      }
                    }}
                    aria-label={`Delete ${item.englishWord} discovery`}
                    className="absolute top-3.5 right-3.5 p-1.5 rounded-lg bg-white/90 border border-[#E8DFD1] text-[#7A6D61] hover:text-[#B91C1C] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setResult(item);
                      setCapturedDataUrl(item.imageDataUrl);
                    }}
                    className="w-full text-left cursor-pointer"
                  >
                    <img
                      src={item.imageDataUrl}
                      alt={item.englishWord}
                      className="w-full h-24 object-cover rounded-lg mb-2"
                    />
                    <p className="text-sm font-semibold text-[#2B241D] truncate">
                      {item.englishWord} · {item.chineseWord}
                    </p>
                    <p className="text-[11px] text-[#6E6155] truncate">{item.phonicsBreakdown}</p>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
