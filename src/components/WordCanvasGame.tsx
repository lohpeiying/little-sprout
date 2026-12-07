import React, { useEffect, useRef, useState } from 'react';
import { AgeTierId, GameLanguage, WordEntry } from '../types';
import { playPopSound, playSuccessChime, speakText } from '../utils/audio';
import { getChineseParts, toChineseNumber } from '../utils/chineseGame';
import { RotateCcw, Sparkles, Volume2 } from 'lucide-react';

interface WordCanvasGameProps {
  word: WordEntry;
  ageTier: AgeTierId;
  lang?: GameLanguage;
  highScore: number;
  wordProgress?: { current: number; total: number };
  onNextWord?: () => void;
  onScoreEarned: (points: number, newScore: number) => void;
  onWordMastered: (wordId: string) => void;
}

interface FloatingBubble {
  id: number;
  label: string;
  subLabel?: string;
  sound: string;
  xRatio: number;
  yRatio: number;
  radius: number;
  popped: boolean;
  phase: number;
}

export const WordCanvasGame: React.FC<WordCanvasGameProps> = ({
  word,
  ageTier,
  lang = 'en',
  highScore,
  wordProgress,
  onNextWord,
  onScoreEarned,
  onWordMastered,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState({ width: 640, height: 340 });
  const [score, setScore] = useState(0);
  const [poppedCount, setPoppedCount] = useState(0);
  const [tracePoints, setTracePoints] = useState<{ x: number; y: number }[][]>([]);
  const isDrawingRef = useRef(false);
  const bubblesRef = useRef<FloatingBubble[]>([]);
  const bounceRef = useRef(0);
  const confettiRef = useRef<{ x: number; y: number; vx: number; vy: number; color: string; life: number }[]>([]);

  const isZh = lang === 'zh';
  const zhParts = getChineseParts(word);

  const targetCount = word.category === 'number' && word.numberValue
    ? Math.min(word.numberValue, ageTier === '1-2' ? 3 : ageTier === '3-4' ? 8 : 15)
    : isZh
    ? zhParts.length
    : word.phonicsParts.length;

  const initBubbles = () => {
    const items: FloatingBubble[] = [];
    if (word.category === 'number' && word.numberValue) {
      const count = targetCount;
      for (let i = 0; i < count; i++) {
        const cols = count <= 3 ? count : count <= 8 ? 4 : 5;
        const rows = Math.ceil(count / cols);
        const col = i % cols;
        const row = Math.floor(i / cols);
        const num = i + 1;
        const zhNum = toChineseNumber(num);
        items.push({
          id: i,
          label: isZh ? `${zhNum} (${num})` : `${num}`,
          sound: isZh ? zhNum : `${num}`,
          xRatio: (col + 0.7) / (cols + 0.4),
          yRatio: 0.24 + (row + 0.35) * (0.58 / Math.max(1, rows)),
          radius: ageTier === '1-2' ? 34 : count > 10 ? 23 : 28,
          popped: false,
          phase: i * 0.7,
        });
      }
    } else if (isZh) {
      zhParts.forEach((part, idx) => {
        const total = zhParts.length;
        items.push({
          id: idx,
          label: part.label,
          subLabel: part.sub,
          sound: part.sound,
          xRatio: (idx + 1) / (total + 1),
          yRatio: 0.68,
          radius: ageTier === '1-2' ? 40 : 36,
          popped: false,
          phase: idx * 1.1,
        });
      });
    } else {
      word.phonicsParts.forEach((part, idx) => {
        const total = word.phonicsParts.length;
        items.push({
          id: idx,
          label: part,
          sound: word.phonicsSounds[idx] || part,
          xRatio: (idx + 1) / (total + 1),
          yRatio: 0.68,
          radius: ageTier === '1-2' ? 38 : 34,
          popped: false,
          phase: idx * 1.1,
        });
      });
    }
    bubblesRef.current = items;
    setPoppedCount(0);
    setTracePoints([]);
  };

  useEffect(() => {
    initBubbles();
    setScore(0);
  }, [word.id, ageTier, lang]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(280, Math.floor(entry.contentRect.width));
        const h = w < 480 ? 290 : 360;
        setSize({ width: w, height: h });
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size.width * dpr;
    canvas.height = size.height * dpr;

    let frameId = 0;
    const render = (time: number) => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);
      const w = size.width;
      const h = size.height;

      // Cozy cream-tinted canvas sky/scene backdrop
      const skyColors: Record<WordEntry['sceneTheme'], [string, string]> = {
        meadow: ['#FFFDF7', '#EEF5EC'],
        sky: ['#FFFDF7', '#EBF3FA'],
        kitchen: ['#FFFDF7', '#FDF1E6'],
        forest: ['#FFFDF7', '#E7F1EA'],
        ocean: ['#FFFDF7', '#E6F4F9'],
      };
      const [topC, botC] = skyColors[word.sceneTheme];
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, topC);
      grad.addColorStop(1, botC);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Gentle rolling hills
      ctx.fillStyle = word.sceneTheme === 'ocean' ? '#D6EEF6' : '#E3EEDB';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.78);
      ctx.quadraticCurveTo(w * 0.3, h * 0.68, w * 0.65, h * 0.78);
      ctx.quadraticCurveTo(w * 0.85, h * 0.84, w, h * 0.75);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      // Subtle guide trace character in background for finger tracing
      ctx.save();
      ctx.font = `700 ${Math.min(115, w * 0.22)}px "Outfit", "Noto Sans SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(43, 36, 29, 0.05)';
      ctx.fillText(isZh || word.category === 'chinese' ? word.chinese[0] : word.english[0], w * 0.22, h * 0.4);
      ctx.restore();

      // Center animated word hero emoji
      if (word.category !== 'number') {
        const bounce = Math.sin(time * 0.003) * 5 + bounceRef.current;
        bounceRef.current *= 0.88;
        ctx.save();
        ctx.font = `${ageTier === '1-2' ? 74 : 62}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(word.emoji, w * 0.5, h * 0.28 + bounce);

        ctx.font = `700 ${w < 440 ? 22 : 28}px "Outfit", "Noto Sans SC", sans-serif`;
        ctx.fillStyle = '#2B241D';
        ctx.fillText(
          isZh ? `${word.chinese} (${word.pinyin})  ·  ${word.english}` : `${word.english}  ·  ${word.chinese}`,
          w * 0.5,
          h * 0.46
        );
        ctx.restore();
      } else {
        ctx.save();
        ctx.font = `600 15px "Noto Sans SC", "Plus Jakarta Sans", sans-serif`;
        ctx.fillStyle = '#5C5045';
        ctx.textAlign = 'center';
        ctx.fillText(
          isZh
            ? `点一点，数出 ${targetCount} 个 ${word.emoji}（${word.chinese} · ${word.pinyin}）`
            : `Tap & count ${targetCount} ${word.emoji} (${word.english} · ${word.chinese})`,
          w * 0.5,
          28
        );
        ctx.restore();
      }

      // Draw finger trace strokes
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = word.color;
      ctx.lineWidth = ageTier === '1-2' ? 10 : 7;
      tracePoints.forEach((stroke) => {
        if (stroke.length < 2) return;
        ctx.beginPath();
        ctx.moveTo(stroke[0].x, stroke[0].y);
        for (let i = 1; i < stroke.length; i++) {
          ctx.lineTo(stroke[i].x, stroke[i].y);
        }
        ctx.stroke();
      });

      // Draw interactive bubbles
      bubblesRef.current.forEach((b) => {
        const bobY = Math.sin(time * 0.0025 + b.phase) * 4;
        const cx = b.xRatio * w;
        const cy = b.yRatio * h + bobY;

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, b.radius, 0, Math.PI * 2);
        if (b.popped) {
          ctx.fillStyle = '#3D7A5A';
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#2B5B41';
          ctx.stroke();
        } else {
          ctx.fillStyle = '#FFFFFF';
          ctx.fill();
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = word.color;
          ctx.stroke();
        }

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (word.category === 'number') {
          ctx.font = `${b.radius > 28 ? 22 : 17}px system-ui, sans-serif`;
          ctx.fillText(b.popped ? '✓' : word.emoji, cx, cy - 5);
          ctx.font = `700 ${isZh ? 11 : 12}px "Noto Sans SC", "JetBrains Mono", monospace`;
          ctx.fillStyle = b.popped ? '#FFFFFF' : '#2B241D';
          ctx.fillText(b.label, cx, cy + b.radius * 0.52);
        } else if (b.subLabel) {
          ctx.font = `700 ${b.label.length > 2 ? 15 : 20}px "Noto Sans SC", "Outfit", sans-serif`;
          ctx.fillStyle = b.popped ? '#FFFFFF' : '#2B241D';
          ctx.fillText(b.label, cx, cy - 6);
          ctx.font = `500 11px "Plus Jakarta Sans", "Noto Sans SC", sans-serif`;
          ctx.fillStyle = b.popped ? '#D1FAE5' : '#6E6155';
          ctx.fillText(b.subLabel, cx, cy + 13);
        } else {
          ctx.font = `700 ${b.label.length > 3 ? 14 : 18}px "Outfit", sans-serif`;
          ctx.fillStyle = b.popped ? '#FFFFFF' : '#2B241D';
          ctx.fillText(b.label, cx, cy);
        }
        ctx.restore();
      });

      // Confetti particles
      confettiRef.current = confettiRef.current.filter((p) => p.life > 0);
      confettiRef.current.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.14;
        p.life -= 1;
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.max(0, p.life / 40);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      });

      ctx.restore();
      frameId = requestAnimationFrame(render);
    };

    frameId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(frameId);
  }, [size, word, ageTier, lang, isZh, tracePoints, targetCount]);

  const spawnConfetti = (x: number, y: number) => {
    const colors = ['#E07A5F', '#3D7A5A', '#F59E0B', '#0284C7', '#EC4899'];
    for (let i = 0; i < 14; i++) {
      const angle = (Math.PI * 2 * i) / 14;
      confettiRef.current.push({
        x,
        y,
        vx: Math.cos(angle) * (2 + Math.random() * 2.5),
        vy: Math.sin(angle) * (2 + Math.random() * 2.5) - 1.5,
        color: colors[i % colors.length],
        life: 38,
      });
    }
  };

  const getPointerCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getPointerCoords(e);
    let hitBubble = false;
    const speechLang = isZh ? 'zh-CN' : 'en-US';

    for (const b of bubblesRef.current) {
      const cx = b.xRatio * size.width;
      const cy = b.yRatio * size.height;
      const dist = Math.hypot(pt.x - cx, pt.y - cy);
      if (dist <= b.radius + 10) {
        hitBubble = true;
        playPopSound();
        bounceRef.current = -14;
        speakText(b.sound, speechLang, { rate: 0.85 });

        if (!b.popped) {
          b.popped = true;
          spawnConfetti(cx, cy);
          const nextPopped = bubblesRef.current.filter((x) => x.popped).length;
          setPoppedCount(nextPopped);
          const earned = ageTier === '1-2' ? 10 : ageTier === '3-4' ? 15 : 20;
          const nextScore = score + earned;
          setScore(nextScore);
          onScoreEarned(earned, nextScore);

          if (nextPopped === bubblesRef.current.length) {
            playSuccessChime();
            setTimeout(() => {
              speakText(isZh ? `${word.chinese}！` : `${word.english}!`, speechLang);
            }, 320);
            onWordMastered(word.id);
          }
        }
        break;
      }
    }

    if (!hitBubble) {
      // Check if user tapped center emoji
      if (word.category !== 'number' && Math.hypot(pt.x - size.width * 0.5, pt.y - size.height * 0.3) < 55) {
        bounceRef.current = -16;
        playPopSound();
        speakText(isZh ? word.chinese : word.english, speechLang);
        return;
      }
      isDrawingRef.current = true;
      setTracePoints((prev) => [...prev, [pt]]);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const pt = getPointerCoords(e);
    setTracePoints((prev) => {
      if (prev.length === 0) return [[pt]];
      const copy = [...prev];
      copy[copy.length - 1] = [...copy[copy.length - 1], pt];
      return copy;
    });
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
  };

  return (
    <div className="bg-white border border-[#E8DFD1] rounded-2xl p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div>
          <p className="text-xs font-medium text-[#7A6D61]">
            {isZh
              ? '2D 互动识字画布 · 点一点泡泡，或者用手指跟着描一描'
              : 'Interactive 2D Canvas · Tap bubbles or trace with your finger'}
          </p>
          <div className="flex items-baseline gap-3 mt-0.5">
            {isZh ? (
              <>
                <h3 className="text-xl font-semibold text-[#2B241D]">
                  {word.chinese} ({word.pinyin})
                </h3>
                <span className="text-base font-medium text-[#3D7A5A]">
                  {word.english}
                </span>
              </>
            ) : (
              <>
                <h3 className="text-xl font-semibold text-[#2B241D]">
                  {word.phonicsParts.join('-')}
                </h3>
                <span className="text-lg font-semibold text-[#3D7A5A]">
                  {word.chinese} ({word.pinyin})
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 text-sm tabular-nums">
          <span className="text-[#6E6155]">
            {isZh ? '得分' : 'Score'}{' '}
            <strong className="text-[#2B241D] font-mono">{score}</strong>
          </span>
          <span aria-hidden="true" className="text-[#D4C7B5]">·</span>
          <span className="text-[#6E6155]">
            {isZh ? '最高分' : 'Best'}{' '}
            <strong className="text-[#3D7A5A] font-mono">{Math.max(highScore, score)}</strong>
          </span>
        </div>
      </div>

      {/* Phonics or Chinese Pinyin/Hanzi Breakdown Interactive Bar */}
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <span className="text-xs font-medium text-[#7A6D61] mr-1">
          {isZh ? '汉字与拼音拆解：' : 'Phonics breakdown:'}
        </span>

        {isZh
          ? zhParts.map((part, idx) => (
              <button
                key={`${part.label}-${idx}`}
                type="button"
                onClick={() => speakText(part.sound, 'zh-CN', { rate: 0.78 })}
                className="px-3 py-1.5 min-h-[38px] rounded-lg bg-[#F7F1E5] hover:bg-[#EFE4D1] text-[#2B241D] font-semibold text-sm border border-[#E5D9C5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {part.label}{' '}
                {part.sub ? (
                  <span className="text-xs font-normal text-[#7A6D61]">({part.sub})</span>
                ) : null}
              </button>
            ))
          : word.phonicsParts.map((part, idx) => (
              <button
                key={`${part}-${idx}`}
                type="button"
                onClick={() => speakText(word.phonicsSounds[idx] || part, 'en-US', { rate: 0.78 })}
                className="px-3 py-1.5 min-h-[38px] rounded-lg bg-[#F7F1E5] hover:bg-[#EFE4D1] text-[#2B241D] font-semibold text-sm border border-[#E5D9C5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {part} <span className="text-xs font-normal text-[#7A6D61]">({word.phonicsSounds[idx]})</span>
              </button>
            ))}

        <button
          type="button"
          onClick={() => speakText(word.chinese, 'zh-CN')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            isZh ? 'bg-[#3D7A5A] hover:bg-[#316348]' : 'bg-[#E07A5F] hover:bg-[#C9654B]'
          }`}
        >
          <Volume2 className="w-4 h-4" />
          听中文
        </button>
        <button
          type="button"
          onClick={() => speakText(word.english.toLowerCase(), 'en-US')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            isZh ? 'bg-[#E07A5F] hover:bg-[#C9654B]' : 'bg-[#3D7A5A] hover:bg-[#316348]'
          }`}
        >
          <Volume2 className="w-4 h-4" />
          {isZh ? '听英文' : 'Hear English'}
        </button>
      </div>

      {/* Responsive 2D Canvas */}
      <div ref={containerRef} className="w-full overflow-hidden rounded-xl border border-[#E8DFD1] touch-none">
        <canvas
          ref={canvasRef}
          style={{ width: `${size.width}px`, height: `${size.height}px` }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          className="block w-full cursor-pointer"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 mt-3">
        <p className="text-sm text-[#5C5045] flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#D97706] shrink-0" />
          <span>
            {isZh
              ? `已点亮 ${poppedCount}/${bubblesRef.current.length} · ${word.promptZh}`
              : `${poppedCount}/${bubblesRef.current.length} popped · ${word.promptEn}`}
          </span>
        </p>

        <div className="flex items-center gap-2">
          {wordProgress && (
            <span className="text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-[#F7F1E5] text-[#2B241D] border border-[#E8DFD1]">
              {isZh ? `词语 ${wordProgress.current}/${wordProgress.total}` : `Word ${wordProgress.current} of ${wordProgress.total}`}
            </span>
          )}

          <button
            type="button"
            onClick={initBubbles}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg border border-[#DDD1BE] text-xs font-medium text-[#5C5045] hover:bg-[#F7F1E5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {isZh ? '重置画布' : 'Reset'}
          </button>

          {onNextWord && (
            <button
              type="button"
              onClick={onNextWord}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[38px] rounded-lg bg-[#3D7A5A] hover:bg-[#316348] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isZh ? '下一个词' : 'Next Word'} ➔
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
