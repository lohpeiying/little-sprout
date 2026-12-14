import React, { useEffect, useRef, useState } from 'react';
import { ChildProfile, PhotoDiscoveryItem } from '../types';
import { playPopSound, playSuccessChime, speakText } from '../utils/audio';
import { createItemCardDataUrl, detectPhotoLocally, explainItemForChild } from '../utils/localVision';
import { mediaDb } from '../utils/mediaDb';
import { Camera, Loader2, Search, Sparkles, Trash2, Upload, Volume2 } from 'lucide-react';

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
  const [loadingHint, setLoadingHint] = useState('Looking closely at your discovery...');
  const [errorMsg, setErrorMsg] = useState('');
  const [apiKeyNotice, setApiKeyNotice] = useState('');
  const [detectedHint, setDetectedHint] = useState('');
  const [customItemInput, setCustomItemInput] = useState('');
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

  const applyPresetCorrection = async (preset: {
    englishWord: string;
    phonicsBreakdown: string;
    chineseWord: string;
    pinyin: string;
    kidExplanation: string;
    funFact: string;
    teachParentPrompt: string;
    category: string;
  }) => {
    if (!result) return;
    const updated: PhotoDiscoveryItem = {
      ...result,
      ...preset,
    };
    await mediaDb.saveDiscovery(updated);
    setResult(updated);
    setHistory((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    playSuccessChime();
    speakText(`Now saved as ${preset.englishWord}!`, 'en-US');
  };

  const handleAskTeacherCustomItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customItemInput.trim();
    if (!cleaned) return;
    const explained = explainItemForChild(cleaned, activeChild.name, activeChild.age);
    const cardImg =
      capturedDataUrl || createItemCardDataUrl('🔎', explained.englishWord);
    const item: PhotoDiscoveryItem = {
      id: result?.id || `disc-${Date.now()}`,
      childId: activeChild.id,
      imageDataUrl: cardImg,
      englishWord: explained.englishWord,
      phonicsBreakdown: explained.phonicsBreakdown,
      chineseWord: explained.chineseWord,
      pinyin: explained.pinyin,
      kidExplanation: explained.kidExplanation,
      funFact: explained.funFact,
      teachParentPrompt: explained.teachParentPrompt,
      category: explained.category,
      createdAt: result?.createdAt || Date.now(),
    };
    await mediaDb.saveDiscovery(item);
    setResult(item);
    setHistory((prev) => {
      const exists = prev.some((x) => x.id === item.id);
      return exists ? prev.map((x) => (x.id === item.id ? item : x)) : [item, ...prev];
    });
    setCustomItemInput('');
    setDetectedHint('');
    playSuccessChime();
    speakText(`Aha! Look! It is ${item.englishWord}! ${item.kidExplanation}`, 'en-US');
  };

  const analyzePhoto = async (dataUrl: string) => {
    setLoading(true);
    setLoadingHint('Looking closely at your discovery...');
    setErrorMsg('');
    setDetectedHint('');
    try {
      const [header, base64] = dataUrl.split(',');
      const mimeMatch = header.match(/data:(.*?);/);
      const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';

      let data: Record<string, any> | null = null;
      try {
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
        if (res.ok) {
          data = await res.json();
        }
      } catch {
        data = { fallback: true };
      }

      if (!data || data.fallback) {
        setLoadingHint('Using smart on-device object recognition to spot what is in your photo...');
        const local = await detectPhotoLocally(dataUrl, activeChild.name, activeChild.age);
        data = {
          englishWord: local.englishWord,
          phonicsBreakdown: local.phonicsBreakdown,
          chineseWord: local.chineseWord,
          pinyin: local.pinyin,
          kidExplanation: local.kidExplanation,
          funFact: local.funFact,
          teachParentPrompt: local.teachParentPrompt,
          category: local.category,
        };
        if (local.detectedLabels && local.detectedLabels.length > 0) {
          setDetectedHint(`Smart Detector spotted: ${local.detectedLabels.slice(0, 3).join(', ')}`);
        }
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
      setApiKeyNotice(data.apiKeyNotice || '');
      onDiscoverySaved();
      playSuccessChime();
      speakText(`Ooh, look! It is ${item.englishWord}! ${item.kidExplanation}`, 'en-US');
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      const clean = raw.replace(/\{.*?\}/g, '').trim();
      setErrorMsg(clean || 'Could not clearly detect that item. Try moving closer or type what it is below!');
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

            {/* Instant Item Quick Selector */}
            <div className="bg-white border border-[#E8DFD1] rounded-xl p-3 space-y-1.5">
              <p className="text-[11px] font-semibold text-[#7A6D61]">Instant Item Quick-Select (Singapore & Home):</p>
              <div className="flex flex-wrap gap-1">
                {[
                  {
                    englishWord: "CUTE BEAR",
                    phonicsBreakdown: "C-U-T-E  B-E-A-R",
                    chineseWord: "可爱小熊",
                    pinyin: "kě ài xiǎo xióng",
                    kidExplanation: "A friendly brown bear friend with soft fur and big warm eyes!",
                    funFact: "Bears love eating sweet honey and berries in the forest, and love giving big cozy hugs!",
                    teachParentPrompt: `Tell Mommy & Daddy: "In Chinese, a cute bear is called xiǎo xióng (小熊)!"`,
                    category: "Animal & Toy",
                  },
                  {
                    englishWord: "BABY WIPES",
                    phonicsBreakdown: "B-A-B-Y  W-I-P-E-S",
                    chineseWord: "婴儿湿巾",
                    pinyin: "yīng ér shī jīn",
                    kidExplanation: "Gentle wet wipes that keep our hands and face clean and fresh!",
                    funFact: "Clean hands keep germs away so we stay healthy and strong every single day!",
                    teachParentPrompt: `Tell Mommy & Daddy: "In Chinese, wet wipes are called shī jīn (湿巾)!"`,
                    category: "Everyday Object",
                  },
                  {
                    englishWord: "MERLION",
                    phonicsBreakdown: "M-E-R-L-I-O-N",
                    chineseWord: "鱼尾狮",
                    pinyin: "yú wěi shī",
                    kidExplanation: "Singapore's famous Merlion symbol with a lion head and fish body guarding the bay!",
                    funFact: "The Merlion spouts fresh water and represents Singapore's history as a fishing village!",
                    teachParentPrompt: `Tell Mommy & Daddy: "In Chinese, the Merlion is called yú wěi shī (鱼尾狮)!"`,
                    category: "Singapore Icon",
                  },
                  {
                    englishWord: "MRT TRAIN",
                    phonicsBreakdown: "M-R-T  T-R-A-I-N",
                    chineseWord: "新加坡地铁",
                    pinyin: "xīn jiā pō dì tiě",
                    kidExplanation: "Fast and smooth MRT trains zooming across Singapore underground and above ground!",
                    funFact: "MRT trains carry thousands of happy families to school, parks, and adventures every day!",
                    teachParentPrompt: `Tell Mommy & Daddy: "In Chinese, the MRT is called dì tiě (地铁)!"`,
                    category: "Singapore Transport",
                  },
                  {
                    englishWord: "KAYA TOAST",
                    phonicsBreakdown: "K-A-Y-A  T-O-A-S-T",
                    chineseWord: "咖椰吐司",
                    pinyin: "kā yē tǔ sī",
                    kidExplanation: "Crispy toast slathered with sweet coconut jam and cold butter—a delicious Singapore breakfast!",
                    funFact: "Kaya jam is made from fresh coconut milk, eggs, and fragrant pandan leaves!",
                    teachParentPrompt: `Tell Mommy & Daddy: "In Chinese, Kaya toast is called kā yē tǔ sī (咖椰吐司)!"`,
                    category: "Singapore Food",
                  },
                  {
                    englishWord: "RIVER OTTER",
                    phonicsBreakdown: "R-I-V-E-R  O-T-T-E-R",
                    chineseWord: "新加坡水獭",
                    pinyin: "xīn jiā pō shuǐ tǎ",
                    kidExplanation: "Playful smooth-coated otters swimming happily in Singapore's rivers and reservoirs!",
                    funFact: "Otters live together in friendly family groups and love playing tag in the water!",
                    teachParentPrompt: `Tell Mommy & Daddy: "In Chinese, otters are called shuǐ tǎ (水獭)!"`,
                    category: "Singapore Wildlife",
                  },
                ].map((preset) => (
                  <button
                    key={preset.englishWord}
                    type="button"
                    onClick={() => {
                      const emoji = preset.englishWord.includes('BEAR') ? '🐻' : preset.englishWord.includes('WIPES') ? '🧻' : preset.englishWord.includes('MERLION') ? '🦁' : preset.englishWord.includes('MRT') ? '🚆' : preset.englishWord.includes('KAYA') ? '🍞' : '🦦';
                      const item: PhotoDiscoveryItem = {
                        id: `disc-${Date.now()}`,
                        childId: activeChild.id,
                        imageDataUrl: capturedDataUrl || createItemCardDataUrl(emoji, preset.englishWord),
                        ...preset,
                        createdAt: Date.now(),
                      };
                      mediaDb.saveDiscovery(item);
                      setResult(item);
                      setHistory((prev) => [item, ...prev]);
                      playSuccessChime();
                      speakText(`Ooh! Look at ${preset.englishWord}! ${preset.kidExplanation}`, 'en-US');
                    }}
                    className="px-2 py-1 bg-[#FDF9F0] hover:bg-[#F2EBD9] border border-[#E8DFD1] rounded text-[11px] font-semibold text-[#2B241D] cursor-pointer"
                  >
                    {preset.englishWord.includes('BEAR') ? '🐻 ' : preset.englishWord.includes('WIPES') ? '🧻 ' : preset.englishWord.includes('MERLION') ? '🦁 ' : preset.englishWord.includes('MRT') ? '🚆 ' : preset.englishWord.includes('KAYA') ? '🍞 ' : '🦦 '}
                    {preset.englishWord}
                  </button>
                ))}
              </div>
            </div>

            {errorMsg && <p className="text-xs text-[#B91C1C]">{errorMsg}</p>}
          </div>

          {/* Discovery Card Column */}
          <div className="lg:col-span-7 bg-[#FDF9F0] border border-[#E8DFD1] rounded-2xl p-5 min-h-[300px] flex flex-col justify-center">
            {loading ? (
              <div className="text-center py-10">
                <Loader2 className="w-8 h-8 text-[#3D7A5A] animate-spin mx-auto mb-2" />
                <p className="text-sm font-medium text-[#2B241D]">{loadingHint}</p>
              </div>
            ) : result ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-[#7A6D61] font-medium">
                      {result.category} · Phonics: {result.phonicsBreakdown}
                    </p>
                    {detectedHint && (
                      <p className="text-[11px] text-[#3D7A5A] mt-0.5">{detectedHint}</p>
                    )}
                    <h3 className="text-2xl font-bold text-[#2B241D] mt-0.5">
                      {result.englishWord} · <span className="text-[#3D7A5A]">{result.chineseWord}</span>{' '}
                      <span className="text-base font-normal text-[#6E6155]">({result.pinyin})</span>
                    </h3>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => speakText(result.englishWord, 'en-US')}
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

                {/* Quick Correction & Ask Teacher Bar */}
                <div className="bg-[#FFF8F0] border border-[#F2D18A] rounded-xl p-3 space-y-2.5">
                  <p className="text-xs font-semibold text-[#92400E]">Not quite right? Tap or tell Teacher what it is:</p>
                  <form onSubmit={handleAskTeacherCustomItem} className="flex flex-wrap gap-2">
                    <div className="relative flex-1 min-w-[180px]">
                      <Search className="w-3.5 h-3.5 text-[#8A7B6B] absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={customItemInput}
                        onChange={(e) => setCustomItemInput(e.target.value)}
                        placeholder="e.g., bear, baby wipes, water bottle, durian..."
                        className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#DDD1BE] bg-white text-xs text-[#2B241D]"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg bg-[#3D7A5A] hover:bg-[#316348] text-white text-xs font-semibold cursor-pointer"
                    >
                      Explain It!
                    </button>
                  </form>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      {
                        englishWord: "CUTE BEAR",
                        phonicsBreakdown: "C-U-T-E  B-E-A-R",
                        chineseWord: "可爱小熊",
                        pinyin: "kě ài xiǎo xióng",
                        kidExplanation: "Ooh, look! A friendly brown bear friend with soft fur and big warm eyes! Would you give this bear a big hug?",
                        funFact: "Bears love eating sweet honey and berries in the forest, and love giving big cozy hugs!",
                        teachParentPrompt: `Tell Mommy & Daddy: "In Chinese, a cute bear is called xiǎo xióng (小熊)!"`,
                        category: "Animal & Toy",
                      },
                      {
                        englishWord: "BABY WIPES",
                        phonicsBreakdown: "B-A-B-Y  W-I-P-E-S",
                        chineseWord: "婴儿湿巾",
                        pinyin: "yīng ér shī jīn",
                        kidExplanation: "Aha! Gentle wet wipes that keep our hands and faces clean and fresh! Can you show me how you wipe your hands?",
                        funFact: "Clean hands keep germs away so we stay healthy and strong every single day!",
                        teachParentPrompt: `Tell Mommy & Daddy: "In Chinese, wet wipes are called shī jīn (湿巾)!"`,
                        category: "Everyday Care",
                      },
                      {
                        englishWord: "STORY BOOK",
                        phonicsBreakdown: "S-T-O-R-Y  B-O-O-K",
                        chineseWord: "故事书",
                        pinyin: "gù shì shū",
                        kidExplanation: "Hooray, a wonderful book full of magical adventures and colorful pictures! Which page is your favorite?",
                        funFact: "Reading books every day helps our brains grow super smart and sparks our imagination!",
                        teachParentPrompt: `Tell Mommy & Daddy: "In Chinese, a story book is called gù shì shū (故事书)!"`,
                        category: "Books & Learning",
                      },
                      {
                        englishWord: "WATER BOTTLE",
                        phonicsBreakdown: "WA-TER  BOT-TLE",
                        chineseWord: "水瓶",
                        pinyin: "shuǐ píng",
                        kidExplanation: "Look! A handy water bottle to keep us hydrated and full of energy!",
                        funFact: "Drinking fresh water helps every part of our body jump, run, and play!",
                        teachParentPrompt: `Tell Mommy & Daddy: "In Chinese, a water bottle is called shuǐ píng (水瓶)!"`,
                        category: "Daily Habit",
                      },
                    ].map((preset) => (
                      <button
                        key={preset.englishWord}
                        type="button"
                        onClick={() => applyPresetCorrection(preset)}
                        className="px-2.5 py-1 bg-white border border-[#E8DFD1] hover:border-[#3D7A5A] rounded-lg text-xs font-medium text-[#2B241D] cursor-pointer"
                      >
                        {preset.englishWord.includes('BEAR') ? '🐻 ' : preset.englishWord.includes('WIPES') ? '🧻 ' : preset.englishWord.includes('BOOK') ? '📚 ' : '🍼 '}
                        {preset.englishWord}
                      </button>
                    ))}
                  </div>
                </div>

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
                    onClick={() => speakText(result.teachParentPrompt, 'en-US')}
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
