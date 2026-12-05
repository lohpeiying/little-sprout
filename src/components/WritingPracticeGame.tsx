import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AgeTierId, ArtworkItem, GameLanguage, WritingPrompt } from '../types';
import { WRITING_PROMPTS } from '../data/curriculum';
import { playPopSound, playSuccessChime, speakText } from '../utils/audio';
import { getChineseStrokeDemos } from '../utils/strokeOrder';
import { mediaDb } from '../utils/mediaDb';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eraser,
  Pencil,
  Play,
  RotateCcw,
  Save,
  Sparkles,
  Square,
  Undo2,
  Volume2,
} from 'lucide-react';

interface WritingPracticeGameProps {
  childId: string;
  childName: string;
  childAge: number;
  ageTier: AgeTierId;
  lang?: GameLanguage;
  highScore: number;
  onScoreEarned: (points: number, newSessionTotal: number) => void;
  onUnlockBadge: (badgeId: string) => void;
  onSavedToPortfolio?: () => void;
}

type StrokePoint = { x: number; y: number };
interface DrawnStroke {
  points: StrokePoint[];
  color: string;
  width: number;
  rainbow?: boolean;
  stamp?: string;
}

const LOGICAL_W = 720;
const LOGICAL_H = 380;
const CHECK_W = 360;
const CHECK_H = 190;

const CRAYON_COLORS = [
  { name: 'Espresso Ink', hex: '#2B241D' },
  { name: 'Sage Green', hex: '#3D7A5A' },
  { name: 'Terracotta', hex: '#E07A5F' },
  { name: 'Berry Blue', hex: '#2563EB' },
  { name: 'Sun Gold', hex: '#D97706' },
  { name: 'Plum', hex: '#7C3AED' },
];

const TODDLER_STAMPS = ['⭐', '🌸', '🦋', '❤️'];

function getPromptFont(prompt: WritingPrompt, w: number): string {
  const len = prompt.glyph.length;
  const isZh = /[\u4e00-\u9fff]/.test(prompt.glyph);
  if (isZh) {
    const size = len === 1 ? Math.round(w * 0.27) : Math.round(w * 0.21);
    return `700 ${size}px "Noto Sans SC", "Plus Jakarta Sans", sans-serif`;
  }
  if (len === 1) {
    return `700 ${Math.round(w * 0.32)}px "Outfit", "Plus Jakarta Sans", sans-serif`;
  }
  if (len <= 4) {
    return `700 ${Math.round(w * 0.19)}px "Outfit", "Plus Jakarta Sans", sans-serif`;
  }
  if (len <= 6) {
    return `700 ${Math.round(w * 0.15)}px "Outfit", "Plus Jakarta Sans", sans-serif`;
  }
  return `700 ${Math.round(w * 0.125)}px "Outfit", "Plus Jakarta Sans", sans-serif`;
}

function drawPrewriteGuide(
  ctx: CanvasRenderingContext2D,
  glyph: string,
  w: number,
  h: number,
  options: { strokeStyle: string; lineWidth: number; dashed: boolean }
) {
  ctx.save();
  ctx.strokeStyle = options.strokeStyle;
  ctx.lineWidth = options.lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.setLineDash(options.dashed ? [w * 0.022, w * 0.018] : []);

  if (glyph === 'CIRCLE') {
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.5, h * 0.34, 0, Math.PI * 2);
    ctx.stroke();
  } else if (glyph === 'LINE') {
    [0.28, 0.5, 0.72].forEach((xr) => {
      ctx.beginPath();
      ctx.moveTo(w * xr, h * 0.2);
      ctx.lineTo(w * xr, h * 0.8);
      ctx.stroke();
    });
  } else if (glyph === 'WAVE') {
    ctx.beginPath();
    const startX = w * 0.14;
    const endX = w * 0.86;
    const steps = 40;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = startX + (endX - startX) * t;
      const y = h * 0.5 + Math.sin(t * Math.PI * 4) * (h * 0.18);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

export const WritingPracticeGame: React.FC<WritingPracticeGameProps> = ({
  childId,
  childName,
  childAge,
  ageTier,
  lang = 'en',
  highScore,
  onScoreEarned,
  onUnlockBadge,
  onSavedToPortfolio,
}) => {
  const isZh = lang === 'zh';

  const tierPrompts = useMemo(
    () => WRITING_PROMPTS.filter((p) => p.ageTier === ageTier),
    [ageTier]
  );

  const [subFilter, setSubFilter] = useState<'all' | 'alphabet' | 'number' | 'chinese'>(
    isZh && ageTier === '3-4' ? 'chinese' : 'all'
  );
  const [includeNameCard, setIncludeNameCard] = useState(false);
  const [promptIndex, setPromptIndex] = useState(0);
  const [fiveSixMode, setFiveSixMode] = useState<'trace' | 'freehand'>('trace');

  // Animated Chinese Stroke Order Demo state
  const [isPlayingStrokeDemo, setIsPlayingStrokeDemo] = useState(false);
  const [strokeStepLabel, setStrokeStepLabel] = useState('');

  // Brush & Stamp state
  const [brushColor, setBrushColor] = useState<string>(CRAYON_COLORS[0].hex);
  const [rainbowMode, setRainbowMode] = useState<boolean>(ageTier === '1-2');
  const [activeStamp, setActiveStamp] = useState<string | null>(null);
  const [strokeSize, setStrokeSize] = useState<number>(
    ageTier === '1-2' ? 22 : ageTier === '3-4' ? 18 : 12
  );

  const [strokes, setStrokes] = useState<DrawnStroke[]>([]);
  const [sessionScore, setSessionScore] = useState(0);
  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [tracePct, setTracePct] = useState<number>(0);
  const [feedbackMsg, setFeedbackMsg] = useState<string>('');
  const [feedbackTone, setFeedbackTone] = useState<'neutral' | 'success' | 'coach'>('neutral');
  const [savedNotice, setSavedNotice] = useState<string>('');

  const guideCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const demoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const inkCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const activeStrokeRef = useRef<DrawnStroke | null>(null);
  const rainbowHueRef = useRef(12);

  const namePrompt: WritingPrompt = useMemo(() => {
    const hasHanzi = /[\u4e00-\u9fff]/.test(childName);
    const cleanGlyph = hasHanzi ? childName.trim().slice(0, 4) : childName.trim().toUpperCase().slice(0, 10) || 'ME';
    return {
      id: `wr-name-${childId}`,
      ageTier,
      kind: hasHanzi ? 'chinese' : 'word',
      glyph: cleanGlyph,
      label: `${childName}'s Name`,
      labelZh: `我的名字：${childName}`,
      spokenEn: `Trace your own name: ${childName}!`,
      spokenZh: `描一描你的名字：${childName}！`,
      phonicsHint: `Trace each letter of ${cleanGlyph}`,
      phonicsHintZh: `顺着虚线描一描你的名字 ${cleanGlyph}`,
      emoji: '🏷️',
    };
  }, [childId, childName, ageTier]);

  const filteredPrompts = useMemo(() => {
    const base =
      ageTier === '3-4' && subFilter !== 'all'
        ? tierPrompts.filter((p) => p.kind === subFilter)
        : tierPrompts;
    return includeNameCard ? [namePrompt, ...base] : base;
  }, [tierPrompts, ageTier, subFilter, includeNameCard, namePrompt]);

  const currentPrompt: WritingPrompt =
    filteredPrompts[promptIndex % Math.max(1, filteredPrompts.length)] || tierPrompts[0];

  // Reset defaults cleanly when switching age tiers or language
  useEffect(() => {
    setSubFilter(isZh && ageTier === '3-4' ? 'chinese' : 'all');
    setPromptIndex(0);
    setStrokes([]);
    setTracePct(0);
    setFeedbackMsg('');
    setFeedbackTone('neutral');
    setSavedNotice('');
    setActiveStamp(null);
    setRainbowMode(ageTier === '1-2');
    setStrokeSize(ageTier === '1-2' ? 22 : ageTier === '3-4' ? 18 : 12);
    setFiveSixMode('trace');
    setIsPlayingStrokeDemo(false);
    setStrokeStepLabel('');
  }, [ageTier, childId, isZh]);

  const clearCanvasOnly = useCallback(() => {
    setStrokes([]);
    setTracePct(0);
    setFeedbackMsg('');
    setFeedbackTone('neutral');
    setSavedNotice('');
    const ink = inkCanvasRef.current;
    if (ink) {
      const ctx = ink.getContext('2d');
      ctx?.clearRect(0, 0, ink.width, ink.height);
    }
  }, []);

  // Draw guide paper + dotted glyph on background guide canvas
  const renderGuideLayer = useCallback(() => {
    const canvas = guideCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Warm cream paper surface
    ctx.fillStyle = '#FFFCF5';
    ctx.fillRect(0, 0, w, h);

    // Subtle paper grain / cozy frame border inside canvas
    ctx.strokeStyle = '#EFE6D7';
    ctx.lineWidth = 4;
    ctx.strokeRect(12, 12, w - 24, h - 24);

    // Tian Zi Ge grid for Chinese characters, or ruled lines for letters/numbers
    if (currentPrompt.kind === 'chinese') {
      const boxCount = currentPrompt.glyph.length > 1 ? 2 : 1;
      const boxSize = Math.min(h * 0.72, w * 0.38);
      const gap = boxCount === 2 ? 28 : 0;
      const totalW = boxCount * boxSize + gap;
      const startX = (w - totalW) / 2;
      const startY = (h - boxSize) / 2;

      for (let b = 0; b < boxCount; b++) {
        const bx = startX + b * (boxSize + gap);
        ctx.save();
        ctx.strokeStyle = '#E07A5F';
        ctx.lineWidth = 3;
        ctx.setLineDash([]);
        ctx.strokeRect(bx, startY, boxSize, boxSize);

        // Inner dashed cross lines (田字格)
        ctx.strokeStyle = '#F3C5B6';
        ctx.lineWidth = 2;
        ctx.setLineDash([10, 8]);
        ctx.beginPath();
        ctx.moveTo(bx + boxSize / 2, startY);
        ctx.lineTo(bx + boxSize / 2, startY + boxSize);
        ctx.moveTo(bx, startY + boxSize / 2);
        ctx.lineTo(bx + boxSize, startY + boxSize / 2);
        ctx.stroke();
        ctx.restore();
      }
    } else if (ageTier === '3-4' || ageTier === '5-6') {
      const topY = h * 0.24;
      const midY = h * 0.5;
      const baseY = h * 0.76;

      // Top sky guideline
      ctx.strokeStyle = '#BFDBFE';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(40, topY);
      ctx.lineTo(w - 40, topY);
      ctx.stroke();

      // Dashed midline
      ctx.strokeStyle = '#FCD34D';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.moveTo(40, midY);
      ctx.lineTo(w - 40, midY);
      ctx.stroke();

      // Bottom grass baseline
      ctx.strokeStyle = '#86EFAC';
      ctx.lineWidth = 3;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(40, baseY);
      ctx.lineTo(w - 40, baseY);
      ctx.stroke();
    }

    // Draw guide shapes or glyphs
    if (currentPrompt.kind === 'scribble') {
      ctx.save();
      ctx.fillStyle = '#D6CBB8';
      ctx.font = `600 ${Math.round(w * 0.026)}px "Noto Sans SC", "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(
        isZh ? '用手指或鼠标，在画纸上自由涂鸦、画画、盖印章吧！' : 'Scribble, draw, and stamp anywhere on the page!',
        w / 2,
        h * 0.5
      );
      ctx.restore();
      return;
    }

    if (currentPrompt.kind === 'prewrite') {
      drawPrewriteGuide(ctx, currentPrompt.glyph, w, h, {
        strokeStyle: '#C9B9A1',
        lineWidth: 16,
        dashed: true,
      });
      // Friendly start dot for toddlers
      ctx.save();
      const dotPos =
        currentPrompt.glyph === 'CIRCLE'
          ? { x: w * 0.5, y: h * 0.16 }
          : currentPrompt.glyph === 'LINE'
          ? { x: w * 0.28, y: h * 0.2 }
          : { x: w * 0.14, y: h * 0.5 };
      ctx.fillStyle = '#3D7A5A';
      ctx.beginPath();
      ctx.arc(dotPos.x, dotPos.y, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 16px "Outfit", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('1', dotPos.x, dotPos.y + 1);
      ctx.restore();
      return;
    }

    // Ages 5-6 Freehand Mode: leave lines open, show tiny faint reminder in top-left
    if (ageTier === '5-6' && fiveSixMode === 'freehand') {
      ctx.save();
      ctx.fillStyle = '#B8AA96';
      ctx.font = `600 ${Math.round(w * 0.024)}px "Noto Sans SC", "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillText(
        isZh ? `试着自己写一写“${currentPrompt.glyph}”：` : `Write "${currentPrompt.glyph}" on the lines below:`,
        44,
        h * 0.12
      );
      ctx.restore();
      return;
    }

    // Ages 3-4 & Ages 5-6 Trace Mode: draw crisp faint fill + dotted trace outline
    ctx.save();
    ctx.font = getPromptFont(currentPrompt, w);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (currentPrompt.kind === 'chinese' && currentPrompt.glyph.length === 2) {
      const boxSize = Math.min(h * 0.72, w * 0.38);
      const gap = 28;
      const totalW = 2 * boxSize + gap;
      const startX = (w - totalW) / 2;
      const cy = h * 0.52;
      const chars = Array.from(currentPrompt.glyph);
      ctx.font = `700 ${Math.round(boxSize * 0.72)}px "Noto Sans SC", "Plus Jakarta Sans", sans-serif`;
      chars.forEach((ch, idx) => {
        const cx = startX + idx * (boxSize + gap) + boxSize / 2;
        ctx.fillStyle = 'rgba(218, 204, 184, 0.28)';
        ctx.fillText(ch, cx, cy);
        ctx.strokeStyle = '#9D8E7A';
        ctx.lineWidth = 3.5;
        ctx.setLineDash([10, 9]);
        ctx.strokeText(ch, cx, cy);
      });
    } else {
      ctx.fillStyle = 'rgba(218, 204, 184, 0.26)';
      ctx.fillText(currentPrompt.glyph, w / 2, h * 0.52);
      ctx.strokeStyle = '#9D8E7A';
      ctx.lineWidth = ageTier === '3-4' ? 4.5 : 3.5;
      ctx.setLineDash([10, 9]);
      ctx.strokeText(currentPrompt.glyph, w / 2, h * 0.52);
    }
    ctx.restore();
  }, [ageTier, currentPrompt, fiveSixMode, isZh]);

  // Redraw all strokes onto ink canvas
  const redrawInkLayer = useCallback((list: DrawnStroke[]) => {
    const canvas = inkCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const scaleX = canvas.width / LOGICAL_W;
    const scaleY = canvas.height / LOGICAL_H;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.scale(scaleX, scaleY);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    list.forEach((stroke) => {
      if (stroke.stamp && stroke.points[0]) {
        ctx.font = '48px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(stroke.stamp, stroke.points[0].x, stroke.points[0].y);
        return;
      }

      if (stroke.points.length === 0) return;

      if (stroke.points.length === 1) {
        ctx.fillStyle = stroke.color;
        ctx.beginPath();
        ctx.arc(stroke.points[0].x, stroke.points[0].y, stroke.width / 2, 0, Math.PI * 2);
        ctx.fill();
        return;
      }

      if (stroke.rainbow) {
        for (let i = 1; i < stroke.points.length; i++) {
          const hue = (i * 12) % 360;
          ctx.strokeStyle = `hsl(${hue}, 78%, 55%)`;
          ctx.lineWidth = stroke.width;
          ctx.beginPath();
          ctx.moveTo(stroke.points[i - 1].x, stroke.points[i - 1].y);
          ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
          ctx.stroke();
        }
      } else {
        ctx.strokeStyle = stroke.color;
        ctx.lineWidth = stroke.width;
        ctx.beginPath();
        ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
        for (let i = 1; i < stroke.points.length; i++) {
          ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
        }
        ctx.stroke();
      }
    });

    ctx.restore();
  }, []);

  useEffect(() => {
    renderGuideLayer();
  }, [renderGuideLayer]);

  useEffect(() => {
    redrawInkLayer(strokes);
  }, [strokes, redrawInkLayer]);

  // Animated Chinese Stroke Order Demo playback
  useEffect(() => {
    const canvas = demoCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (!isPlayingStrokeDemo || currentPrompt.kind !== 'chinese') {
      setStrokeStepLabel('');
      return;
    }

    const demos = getChineseStrokeDemos(currentPrompt.glyph);
    const flatStrokes: { boxIdx: number; boxCount: number; strokeIdx: number; totalInBox: number; points: { x: number; y: number }[] }[] = [];
    demos.forEach((d) => {
      d.strokes.forEach((pts, sIdx) => {
        flatStrokes.push({
          boxIdx: d.boxIndex,
          boxCount: demos.length,
          strokeIdx: sIdx,
          totalInBox: d.strokes.length,
          points: pts,
        });
      });
    });

    if (flatStrokes.length === 0) {
      setIsPlayingStrokeDemo(false);
      return;
    }

    const w = canvas.width;
    const h = canvas.height;
    const strokeDurationMs = 950;
    const startTs = performance.now();
    let rafId = 0;

    const toBoxCoords = (pt: { x: number; y: number }, boxIdx: number, boxCount: number) => {
      const boxSize = Math.min(h * 0.72, w * 0.38);
      const gap = boxCount === 2 ? 28 : 0;
      const totalW = boxCount * boxSize + gap;
      const startX = (w - totalW) / 2 + boxIdx * (boxSize + gap);
      const startY = (h - boxSize) / 2;
      return {
        x: startX + pt.x * boxSize,
        y: startY + pt.y * boxSize,
      };
    };

    const drawPartialPolyline = (
      pts: { x: number; y: number }[],
      progress: number,
      color: string,
      lineWidth: number,
      drawTip: boolean
    ) => {
      if (pts.length < 2) return;
      const segLengths: number[] = [];
      let totalLen = 0;
      for (let i = 1; i < pts.length; i++) {
        const len = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
        segLengths.push(len);
        totalLen += len;
      }
      const targetLen = totalLen * Math.min(1, Math.max(0, progress));
      let acc = 0;
      let tip = pts[0];

      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);

      for (let i = 0; i < segLengths.length; i++) {
        const segLen = segLengths[i];
        if (acc + segLen <= targetLen) {
          ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
          tip = pts[i + 1];
          acc += segLen;
        } else {
          const remain = Math.max(0, targetLen - acc);
          const ratio = segLen > 0 ? remain / segLen : 0;
          tip = {
            x: pts[i].x + (pts[i + 1].x - pts[i].x) * ratio,
            y: pts[i].y + (pts[i + 1].y - pts[i].y) * ratio,
          };
          ctx.lineTo(tip.x, tip.y);
          break;
        }
      }
      ctx.stroke();

      if (drawTip) {
        ctx.fillStyle = '#D97706';
        ctx.beginPath();
        ctx.arc(tip.x, tip.y, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      ctx.restore();
    };

    const step = (now: number) => {
      const elapsed = now - startTs;
      const activeIndex = Math.floor(elapsed / strokeDurationMs);
      if (activeIndex >= flatStrokes.length) {
        ctx.clearRect(0, 0, w, h);
        setIsPlayingStrokeDemo(false);
        setStrokeStepLabel('');
        return;
      }

      const tInStroke = (elapsed % strokeDurationMs) / strokeDurationMs;
      const cur = flatStrokes[activeIndex];
      setStrokeStepLabel(
        isZh
          ? `第 ${activeIndex + 1} / ${flatStrokes.length} 笔`
          : `Stroke ${activeIndex + 1} / ${flatStrokes.length}`
      );

      ctx.clearRect(0, 0, w, h);

      // Draw already completed strokes softly
      for (let i = 0; i < activeIndex; i++) {
        const prev = flatStrokes[i];
        const mapped = prev.points.map((p) => toBoxCoords(p, prev.boxIdx, prev.boxCount));
        drawPartialPolyline(mapped, 1, 'rgba(61, 122, 90, 0.45)', 14, false);
      }

      // Draw current animated stroke with brush tip and stroke number
      const mappedCur = cur.points.map((p) => toBoxCoords(p, cur.boxIdx, cur.boxCount));
      drawPartialPolyline(mappedCur, tInStroke, '#E07A5F', 18, true);

      // Stroke order badge at start point
      if (mappedCur[0]) {
        ctx.save();
        ctx.fillStyle = '#2B241D';
        ctx.beginPath();
        ctx.arc(mappedCur[0].x, mappedCur[0].y, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 18px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${cur.strokeIdx + 1}`, mappedCur[0].x, mappedCur[0].y + 1);
        ctx.restore();
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [isPlayingStrokeDemo, currentPrompt.glyph, currentPrompt.kind, isZh]);

  // Evaluate tracing accuracy via offscreen mask pixel overlap
  const evaluateProgress = useCallback(
    (currentStrokes: DrawnStroke[], explicitCheck: boolean) => {
      if (currentStrokes.length === 0) {
        if (explicitCheck) {
          setFeedbackTone('coach');
          setFeedbackMsg(
            isZh
              ? '先用手指或鼠标在画纸上描一描、写一写吧！'
              : 'Use your finger or mouse to trace or write on the paper first!'
          );
        }
        return;
      }

      // 1-2 Free Scribble or 5-6 Freehand: celebrate creative effort warmly
      if (currentPrompt.kind === 'scribble' || (ageTier === '5-6' && fiveSixMode === 'freehand')) {
        const minStrokes = ageTier === '1-2' ? 3 : 2;
        if (currentStrokes.length >= minStrokes || explicitCheck) {
          const alreadyAwarded = completedIds.includes(currentPrompt.id);
          setFeedbackTone('success');
          setFeedbackMsg(
            isZh
              ? ageTier === '1-2'
                ? `太棒啦 ${childName}！彩色涂鸦可以锻炼小手灵活性哦！`
                : `写得真好看！点击“保存作品集”就能留给爸爸妈妈看啦！`
              : ageTier === '1-2'
              ? `Yay ${childName}! Colorful crayon scribbling helps build strong little fingers!`
              : `Awesome writing "${currentPrompt.glyph}" on the lines! Tap Save to Portfolio for Mom & Dad.`
          );
          if (!alreadyAwarded) {
            playSuccessChime();
            const pts = ageTier === '1-2' ? 15 : 25;
            const nextTotal = sessionScore + pts;
            setSessionScore(nextTotal);
            setCompletedIds((prev) => [...prev, currentPrompt.id]);
            onScoreEarned(pts, nextTotal);
            onUnlockBadge('badge-writer');
            speakText(
              isZh
                ? ageTier === '1-2'
                  ? '画得真棒！'
                  : `写得真好看，${currentPrompt.glyph}！`
                : ageTier === '1-2'
                ? 'Great drawing!'
                : `Well done writing ${currentPrompt.label}!`,
              isZh ? 'zh-CN' : 'en-US'
            );
          }
        }
        return;
      }

      // Mask comparison for pre-write, 3-4 tracing, and 5-6 trace-word mode
      const inkCanvas = inkCanvasRef.current;
      if (!inkCanvas) return;

      const maskCanvas = document.createElement('canvas');
      maskCanvas.width = CHECK_W;
      maskCanvas.height = CHECK_H;
      const mCtx = maskCanvas.getContext('2d');

      const haloCanvas = document.createElement('canvas');
      haloCanvas.width = CHECK_W;
      haloCanvas.height = CHECK_H;
      const hCtx = haloCanvas.getContext('2d');

      const userSampleCanvas = document.createElement('canvas');
      userSampleCanvas.width = CHECK_W;
      userSampleCanvas.height = CHECK_H;
      const uCtx = userSampleCanvas.getContext('2d');

      if (!mCtx || !hCtx || !uCtx) return;

      if (currentPrompt.kind === 'prewrite') {
        drawPrewriteGuide(mCtx, currentPrompt.glyph, CHECK_W, CHECK_H, {
          strokeStyle: '#000',
          lineWidth: 22,
          dashed: false,
        });
        drawPrewriteGuide(hCtx, currentPrompt.glyph, CHECK_W, CHECK_H, {
          strokeStyle: '#000',
          lineWidth: 44,
          dashed: false,
        });
      } else if (currentPrompt.kind === 'chinese' && currentPrompt.glyph.length === 2) {
        const boxSize = Math.min(CHECK_H * 0.72, CHECK_W * 0.38);
        const gap = 14;
        const totalW = 2 * boxSize + gap;
        const startX = (CHECK_W - totalW) / 2;
        const cy = CHECK_H * 0.52;
        const chars = Array.from(currentPrompt.glyph);
        const font = `700 ${Math.round(boxSize * 0.72)}px "Noto Sans SC", "Plus Jakarta Sans", sans-serif`;
        [
          { ctx: mCtx, lw: 12 },
          { ctx: hCtx, lw: 24 },
        ].forEach(({ ctx, lw }) => {
          ctx.font = font;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.strokeStyle = '#000';
          ctx.fillStyle = '#000';
          ctx.lineWidth = lw;
          ctx.lineJoin = 'round';
          chars.forEach((ch, idx) => {
            const cx = startX + idx * (boxSize + gap) + boxSize / 2;
            ctx.strokeText(ch, cx, cy);
            ctx.fillText(ch, cx, cy);
          });
        });
      } else {
        const font = getPromptFont(currentPrompt, CHECK_W);
        [
          { ctx: mCtx, lw: ageTier === '3-4' ? 14 : 11 },
          { ctx: hCtx, lw: ageTier === '3-4' ? 28 : 22 },
        ].forEach(({ ctx, lw }) => {
          ctx.font = font;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.strokeStyle = '#000';
          ctx.fillStyle = '#000';
          ctx.lineWidth = lw;
          ctx.lineJoin = 'round';
          ctx.strokeText(currentPrompt.glyph, CHECK_W / 2, CHECK_H * 0.52);
          ctx.fillText(currentPrompt.glyph, CHECK_W / 2, CHECK_H * 0.52);
        });
      }

      uCtx.drawImage(inkCanvas, 0, 0, CHECK_W, CHECK_H);

      const mData = mCtx.getImageData(0, 0, CHECK_W, CHECK_H).data;
      const hData = hCtx.getImageData(0, 0, CHECK_W, CHECK_H).data;
      const uData = uCtx.getImageData(0, 0, CHECK_W, CHECK_H).data;

      let targetPixels = 0;
      let coveredTarget = 0;
      let userPixels = 0;
      let userOutsideHalo = 0;

      for (let i = 3; i < mData.length; i += 4) {
        const inTarget = mData[i] > 40;
        const inHalo = hData[i] > 40;
        const hasInk = uData[i] > 30;
        if (inTarget) {
          targetPixels++;
          if (hasInk) coveredTarget++;
        }
        if (hasInk) {
          userPixels++;
          if (!inHalo) userOutsideHalo++;
        }
      }

      if (targetPixels === 0 || userPixels === 0) return;

      const coverage = coveredTarget / targetPixels;
      const outsideRatio = userOutsideHalo / userPixels;
      const pct = Math.min(100, Math.round(coverage * 100));
      setTracePct(pct);

      const requiredCoverage =
        currentPrompt.kind === 'prewrite' ? 0.36 : ageTier === '3-4' ? 0.48 : 0.45;
      const maxOutside = ageTier === '1-2' ? 0.65 : 0.48;

      if (outsideRatio > maxOutside && coverage < 0.72) {
        setFeedbackTone('coach');
        setFeedbackMsg(
          isZh
            ? '请尽量贴着虚线慢慢描红哦！'
            : 'Stay close to the dotted guide path — try tracing gently right along the dots!'
        );
        return;
      }

      if (coverage >= requiredCoverage) {
        const alreadyAwarded = completedIds.includes(currentPrompt.id);
        setFeedbackTone('success');
        setFeedbackMsg(
          isZh
            ? `太棒啦！“${currentPrompt.labelZh || currentPrompt.label}”描红完成度 ${pct}%！`
            : `Wonderful tracing! ${pct}% covered on "${currentPrompt.label}"!`
        );
        if (!alreadyAwarded) {
          playSuccessChime();
          const pts = ageTier === '1-2' ? 20 : 25;
          const nextTotal = sessionScore + pts;
          setSessionScore(nextTotal);
          setCompletedIds((prev) => [...prev, currentPrompt.id]);
          onScoreEarned(pts, nextTotal);
          onUnlockBadge('badge-writer');
          speakText(
            isZh ? `太棒了！${currentPrompt.glyph}！` : `Awesome tracing ${currentPrompt.label}!`,
            isZh ? 'zh-CN' : 'en-US'
          );
        }
      } else if (explicitCheck) {
        setFeedbackTone('neutral');
        setFeedbackMsg(
          isZh
            ? `不错的开始（已完成 ${pct}%）！继续把剩下的虚线描完吧。`
            : `Nice start (${pct}% traced)! Keep tracing the rest of the dotted lines.`
        );
      }
    },
    [
      ageTier,
      childName,
      completedIds,
      currentPrompt,
      fiveSixMode,
      isZh,
      onScoreEarned,
      onUnlockBadge,
      sessionScore,
    ]
  );

  const getLogicalCoords = (e: React.PointerEvent<HTMLCanvasElement>): StrokePoint => {
    const canvas = inkCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * LOGICAL_W,
      y: ((e.clientY - rect.top) / rect.height) * LOGICAL_H,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getLogicalCoords(e);

    if (activeStamp) {
      playPopSound();
      const stampStroke: DrawnStroke = {
        points: [pt],
        color: brushColor,
        width: strokeSize,
        stamp: activeStamp,
      };
      const next = [...strokes, stampStroke];
      setStrokes(next);
      evaluateProgress(next, false);
      return;
    }

    isDrawingRef.current = true;
    const stroke: DrawnStroke = {
      points: [pt],
      color: rainbowMode ? `hsl(${rainbowHueRef.current}, 78%, 55%)` : brushColor,
      width: strokeSize,
      rainbow: rainbowMode,
    };
    activeStrokeRef.current = stroke;
    redrawInkLayer([...strokes, stroke]);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    const pt = getLogicalCoords(e);
    activeStrokeRef.current.points.push(pt);
    rainbowHueRef.current = (rainbowHueRef.current + 6) % 360;
    redrawInkLayer([...strokes, activeStrokeRef.current]);
  };

  const finishStroke = () => {
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    isDrawingRef.current = false;
    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    const next = [...strokes, finished];
    setStrokes(next);
    if (ageTier === '1-2') {
      playPopSound();
    }
    evaluateProgress(next, false);
  };

  const handleUndo = () => {
    if (strokes.length === 0) return;
    const next = strokes.slice(0, -1);
    setStrokes(next);
    setFeedbackMsg('');
    setTracePct(0);
  };

  const handleSaveSheet = async () => {
    const guide = guideCanvasRef.current;
    const ink = inkCanvasRef.current;
    if (!guide || !ink || strokes.length === 0) return;

    const merged = document.createElement('canvas');
    merged.width = guide.width;
    merged.height = guide.height;
    const mCtx = merged.getContext('2d');
    if (!mCtx) return;
    mCtx.drawImage(guide, 0, 0);
    mCtx.drawImage(ink, 0, 0);

    const titlePrefix = isZh
      ? ageTier === '1-2'
        ? '涂鸦'
        : ageTier === '3-4'
        ? '描红'
        : '写字'
      : ageTier === '1-2'
      ? 'Drawing'
      : ageTier === '3-4'
      ? 'Tracing'
      : 'Writing';
    const art: ArtworkItem = {
      id: `write-${Date.now()}`,
      childId,
      title: `${titlePrefix}: ${isZh ? currentPrompt.labelZh || currentPrompt.label : currentPrompt.label}`,
      childAge,
      createdAt: Date.now(),
      dataUrl: merged.toDataURL('image/png'),
      strokeCount: strokes.length,
    };

    await mediaDb.saveArtwork(art);
    playSuccessChime();
    onUnlockBadge('badge-writer');
    onSavedToPortfolio?.();
    setSavedNotice(
      isZh
        ? `已将“${currentPrompt.labelZh || currentPrompt.label}”保存到 ${childName} 的成长作品集！`
        : `Saved "${currentPrompt.label}" to ${childName}'s Parent Portfolio!`
    );
  };

  const selectPromptAt = (nextIdx: number) => {
    const safeIdx = (nextIdx + filteredPrompts.length) % filteredPrompts.length;
    setIsPlayingStrokeDemo(false);
    setPromptIndex(safeIdx);
    clearCanvasOnly();
    const target = filteredPrompts[safeIdx];
    if (target) {
      speakText(isZh ? target.spokenZh : target.spokenEn, isZh ? 'zh-CN' : 'en-US', { rate: 0.9 });
    }
  };

  const bestScore = Math.max(highScore, sessionScore);

  return (
    <div className="bg-white border border-[#E8DFD1] rounded-2xl p-4 sm:p-5 space-y-4">
      {/* Header & Score Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-[#2B241D] flex items-center gap-2">
            <Pencil className="w-5 h-5 text-[#3D7A5A]" />
            {isZh
              ? ageTier === '1-2'
                ? '宝宝涂鸦与线条启蒙（1–2 岁）'
                : ageTier === '3-4'
                ? '田字格汉字描红与数字练习（3–4 岁）'
                : '中文词语与双语写字工坊（5–6 岁）'
              : ageTier === '1-2'
              ? 'Scribble & Crayon Drawing (Ages 1–2)'
              : ageTier === '3-4'
              ? 'Trace Alphabets & Numbers (Ages 3–4)'
              : 'Write Words Studio (Ages 5–6)'}
          </h3>
          <p className="text-xs text-[#6E6155] mt-0.5">
            {isZh
              ? ageTier === '1-2'
                ? '自由彩色蜡笔涂鸦与大线条描摹，锻炼宝宝小手控制力。'
                : ageTier === '3-4'
                ? '顺着田字格虚线描一描基础汉字、数字 1–9 与字母 A–Z。'
                : '在田字格和练习线上描红或独立书写常用中文词与英文单词！'
              : ageTier === '1-2'
              ? 'Free crayon scribbling & big pre-writing shapes to build hand strength.'
              : ageTier === '3-4'
              ? 'Follow the dotted lines to trace uppercase letters A–Z, numbers 1–9 & simple Chinese strokes.'
              : 'Practice writing full English and Chinese words on primary ruled paper — trace or write on your own!'}
          </p>
        </div>

        <div className="flex items-center gap-4 text-sm tabular-nums">
          <div className="text-[#5C5045]">
            {isZh ? '得分' : 'Score'}{' '}
            <strong className="font-mono text-[#2B241D]">{sessionScore}</strong>
          </div>
          <div className="text-[#5C5045]">
            {isZh ? '最高分' : 'Best'}{' '}
            <strong className="font-mono text-[#3D7A5A]">{bestScore}</strong>
          </div>
        </div>
      </div>

      {/* Age 3-4 Category Filter & Age 5-6 Trace/Freehand Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {ageTier === '3-4' && (
          <div className="flex flex-wrap items-center gap-1 bg-[#F7F1E5] p-1 rounded-xl">
            {(
              isZh
                ? ([
                    { id: 'chinese', label: '汉字描红' },
                    { id: 'number', label: '数字 1–9' },
                    { id: 'alphabet', label: '字母 A–Z' },
                    { id: 'all', label: '全部练习' },
                  ] as const)
                : ([
                    { id: 'all', label: 'All (ABC & 123)' },
                    { id: 'alphabet', label: 'A–Z Letters' },
                    { id: 'number', label: '1–9 Numbers' },
                    { id: 'chinese', label: '中文 Strokes' },
                  ] as const)
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setSubFilter(f.id);
                  setPromptIndex(0);
                  clearCanvasOnly();
                }}
                className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold cursor-pointer ${
                  subFilter === f.id
                    ? 'bg-white text-[#2B241D] shadow-sm'
                    : 'text-[#6E6155] hover:text-[#2B241D]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}

        {ageTier === '5-6' && (
          <div className="flex items-center gap-1 bg-[#F7F1E5] p-1 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setFiveSixMode('trace');
                clearCanvasOnly();
              }}
              className={`px-3.5 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold cursor-pointer ${
                fiveSixMode === 'trace'
                  ? 'bg-white text-[#2B241D] shadow-sm'
                  : 'text-[#6E6155] hover:text-[#2B241D]'
              }`}
            >
              {isZh ? '虚线描红模式' : 'Trace Word Guide'}
            </button>
            <button
              type="button"
              onClick={() => {
                setFiveSixMode('freehand');
                clearCanvasOnly();
              }}
              className={`px-3.5 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold cursor-pointer ${
                fiveSixMode === 'freehand'
                  ? 'bg-white text-[#2B241D] shadow-sm'
                  : 'text-[#6E6155] hover:text-[#2B241D]'
              }`}
            >
              {isZh ? '自己独立写' : 'Write On Your Own'}
            </button>
          </div>
        )}

        {/* Name Tracing Option + Animated Chinese Stroke Order + Voice Guidance */}
        <div className="flex flex-wrap items-center gap-2 ml-auto">
          <button
            type="button"
            onClick={() => {
              setIsPlayingStrokeDemo(false);
              setIncludeNameCard((prev) => {
                const next = !prev;
                if (next) {
                  setPromptIndex(0);
                  clearCanvasOnly();
                }
                return next;
              });
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
              includeNameCard
                ? 'bg-[#3D7A5A] text-white border-[#3D7A5A]'
                : 'border-[#DDD1BE] bg-[#FDF9F0] hover:bg-[#F7F1E5] text-[#2B241D]'
            }`}
          >
            {isZh ? `描红名字 (${childName})` : `Name Card (${childName})`}
          </button>

          {currentPrompt.kind === 'chinese' && (
            <button
              type="button"
              onClick={() => setIsPlayingStrokeDemo((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                isPlayingStrokeDemo
                  ? 'bg-[#2B241D] text-white'
                  : 'bg-[#E07A5F] hover:bg-[#C9654B] text-white'
              }`}
            >
              {isPlayingStrokeDemo ? (
                <Square className="w-3.5 h-3.5 fill-current" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-current" />
              )}
              {isPlayingStrokeDemo
                ? strokeStepLabel || (isZh ? '停止笔顺' : 'Stop Demo')
                : isZh
                ? '笔顺演示'
                : 'Stroke Order'}
            </button>
          )}

          <button
            type="button"
            onClick={() => speakText(currentPrompt.spokenZh, 'zh-CN')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border border-[#DDD1BE] bg-[#FDF9F0] hover:bg-[#F7F1E5] text-xs font-semibold text-[#2B241D] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5 text-[#E07A5F]" />
            中文读音
          </button>
          <button
            type="button"
            onClick={() => speakText(currentPrompt.spokenEn, 'en-US')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border border-[#DDD1BE] bg-[#FDF9F0] hover:bg-[#F7F1E5] text-xs font-semibold text-[#2B241D] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5 text-[#3D7A5A]" />
            {isZh ? '听英文提示' : 'Hear Prompt'}
          </button>
        </div>
      </div>

      {/* Prompt Picker Bar */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => selectPromptAt(promptIndex - 1)}
          aria-label={isZh ? '上一个字' : 'Previous writing prompt'}
          className="p-2 min-h-[40px] min-w-[40px] rounded-xl border border-[#E5D9C5] bg-[#FDF9F0] hover:bg-[#F3EAE0] flex items-center justify-center shrink-0 cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4 text-[#2B241D]" />
        </button>

        <div className="flex items-center gap-1.5 overflow-x-auto py-1 flex-1">
          {filteredPrompts.map((p, idx) => {
            const isSelected = p.id === currentPrompt.id;
            const isDone = completedIds.includes(p.id);
            const chipText = isZh
              ? p.labelZh || p.label
              : ageTier === '3-4' && p.kind !== 'chinese'
              ? p.glyph
              : p.label;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => selectPromptAt(idx)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-[#2B241D] text-white border-[#2B241D]'
                    : isDone
                    ? 'bg-[#EAF4EE] text-[#2B5B41] border-[#B7DBC5]'
                    : 'bg-[#FDF9F0] text-[#5C5045] border-[#E8DFD1] hover:bg-[#F4ECE0]'
                }`}
              >
                <span>{p.emoji}</span>
                <span>{chipText}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => selectPromptAt(promptIndex + 1)}
          aria-label={isZh ? '下一个字' : 'Next writing prompt'}
          className="p-2 min-h-[40px] min-w-[40px] rounded-xl border border-[#E5D9C5] bg-[#FDF9F0] hover:bg-[#F3EAE0] flex items-center justify-center shrink-0 cursor-pointer"
        >
          <ChevronRight className="w-4 h-4 text-[#2B241D]" />
        </button>
      </div>

      {/* Model Card Banner */}
      <div className="bg-[#FDF9F0] border border-[#EFE6D7] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="text-3xl">{currentPrompt.emoji}</span>
          <div>
            <p className="text-base font-bold text-[#2B241D]">
              {isZh ? currentPrompt.labelZh || currentPrompt.label : currentPrompt.label}
              {currentPrompt.pinyin ? (
                <span className="text-sm font-medium text-[#E07A5F] ml-2">
                  ({currentPrompt.pinyin})
                </span>
              ) : null}
            </p>
            <p className="text-xs text-[#6E6155]">
              {isZh
                ? currentPrompt.phonicsHintZh || currentPrompt.spokenZh
                : currentPrompt.phonicsHint || currentPrompt.spokenEn}
            </p>
          </div>
        </div>

        {ageTier === '5-6' && fiveSixMode === 'freehand' && (
          <div className="px-4 py-1.5 rounded-xl bg-white border border-[#E5D9C5] text-xl font-bold tracking-widest text-[#3D7A5A]">
            {currentPrompt.glyph}
          </div>
        )}
      </div>

      {/* Responsive Stacked 2D Writing Canvas (Guide Layer + Stroke Order Demo Layer + Interactive Ink Layer) */}
      <div className="relative w-full aspect-[720/380] rounded-2xl overflow-hidden border-2 border-[#E5D9C5] bg-[#FFFCF5] select-none">
        <canvas
          ref={guideCanvasRef}
          width={LOGICAL_W * 2}
          height={LOGICAL_H * 2}
          className="absolute inset-0 w-full h-full pointer-events-none"
        />
        <canvas
          ref={demoCanvasRef}
          width={LOGICAL_W * 2}
          height={LOGICAL_H * 2}
          className="absolute inset-0 w-full h-full pointer-events-none"
        />
        <canvas
          ref={inkCanvasRef}
          width={LOGICAL_W * 2}
          height={LOGICAL_H * 2}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          className="absolute inset-0 w-full h-full touch-none cursor-crosshair"
        />
      </div>

      {/* Crayon Color, Size, Stamp & Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          {/* Crayon Swatches */}
          <div className="flex items-center gap-1.5 bg-[#F7F1E5] p-1.5 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setRainbowMode(true);
                setActiveStamp(null);
              }}
              className={`px-2.5 py-1 min-h-[34px] rounded-lg text-xs font-semibold cursor-pointer ${
                rainbowMode && !activeStamp
                  ? 'bg-white text-[#2B241D] shadow-sm ring-1 ring-[#E07A5F]'
                  : 'text-[#5C5045]'
              }`}
            >
              {isZh ? '🌈 彩虹笔' : '🌈 Rainbow'}
            </button>
            {CRAYON_COLORS.map((c) => {
              const selected = !rainbowMode && !activeStamp && brushColor === c.hex;
              return (
                <button
                  key={c.hex}
                  type="button"
                  aria-label={c.name}
                  onClick={() => {
                    setBrushColor(c.hex);
                    setRainbowMode(false);
                    setActiveStamp(null);
                  }}
                  className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                    selected ? 'scale-110 border-[#2B241D] ring-2 ring-[#E07A5F]/40' : 'border-white'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              );
            })}
          </div>

          {/* Toddler Stamps for Ages 1-2 */}
          {ageTier === '1-2' && (
            <div className="flex items-center gap-1 bg-[#F7F1E5] p-1 rounded-xl">
              {TODDLER_STAMPS.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setActiveStamp((prev) => (prev === st ? null : st))}
                  className={`w-8 h-8 rounded-lg text-base flex items-center justify-center cursor-pointer ${
                    activeStamp === st ? 'bg-white shadow-sm ring-1 ring-[#3D7A5A]' : 'hover:bg-white/60'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          )}

          {/* Stroke Width Picker */}
          <div className="flex items-center gap-1 bg-[#F7F1E5] p-1 rounded-xl">
            {[
              { label: isZh ? '细' : 'Fine', size: 10 },
              { label: isZh ? '中' : 'Medium', size: 16 },
              { label: isZh ? '粗' : 'Chunky', size: 24 },
            ].map((s) => (
              <button
                key={s.size}
                type="button"
                onClick={() => {
                  setStrokeSize(s.size);
                  setActiveStamp(null);
                }}
                className={`px-2.5 py-1 min-h-[32px] rounded-lg text-xs font-medium cursor-pointer ${
                  strokeSize === s.size && !activeStamp
                    ? 'bg-white text-[#2B241D] shadow-sm'
                    : 'text-[#6E6155]'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Canvas Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleUndo}
            disabled={strokes.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border border-[#DDD1BE] bg-white hover:bg-[#F7F1E5] disabled:opacity-40 text-xs font-medium text-[#2B241D] cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
            {isZh ? '撤销' : 'Undo'}
          </button>
          <button
            type="button"
            onClick={clearCanvasOnly}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border border-[#DDD1BE] bg-white hover:bg-[#F7F1E5] text-xs font-medium text-[#2B241D] cursor-pointer"
          >
            <Eraser className="w-3.5 h-3.5" />
            {isZh ? '清空' : 'Clear'}
          </button>
          <button
            type="button"
            onClick={() => evaluateProgress(strokes, true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[38px] rounded-xl bg-[#3D7A5A] hover:bg-[#316348] text-white text-xs font-semibold cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {isZh
              ? ageTier === '1-2'
                ? '点赞画作'
                : ageTier === '5-6' && fiveSixMode === 'freehand'
                ? '我写好啦！'
                : '检查描红'
              : ageTier === '1-2'
              ? 'Celebrate Drawing'
              : ageTier === '5-6' && fiveSixMode === 'freehand'
              ? 'I Wrote It!'
              : 'Check Tracing'}
          </button>
          <button
            type="button"
            onClick={handleSaveSheet}
            disabled={strokes.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[38px] rounded-xl bg-[#E07A5F] hover:bg-[#CE684E] disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {isZh ? '保存作品集' : 'Save to Portfolio'}
          </button>
        </div>
      </div>

      {/* Gentle Progress & Feedback Strip */}
      {(feedbackMsg || savedNotice || tracePct > 0) && (
        <div className="space-y-2">
          {feedbackMsg && (
            <div
              className={`rounded-xl px-4 py-2.5 text-xs font-medium flex items-center justify-between gap-3 border ${
                feedbackTone === 'success'
                  ? 'bg-[#EAF4EE] border-[#B7DBC5] text-[#2B5B41]'
                  : feedbackTone === 'coach'
                  ? 'bg-[#FFF4E5] border-[#F2D18A] text-[#9A3412]'
                  : 'bg-[#FDF9F0] border-[#E8DFD1] text-[#5C5045]'
              }`}
            >
              <span className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 shrink-0" />
                {feedbackMsg}
              </span>
              {feedbackTone === 'success' && (
                <button
                  type="button"
                  onClick={() => selectPromptAt(promptIndex + 1)}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#3D7A5A] text-white text-xs font-semibold shrink-0 cursor-pointer"
                >
                  {isZh ? '下一个' : 'Next'}
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {savedNotice && (
            <div className="rounded-xl px-4 py-2 bg-[#F4FAF6] border border-[#D4E9DB] text-xs font-medium text-[#2B5B41] flex items-center justify-between">
              <span>{savedNotice}</span>
              <button
                type="button"
                onClick={clearCanvasOnly}
                className="inline-flex items-center gap-1 text-[#3D7A5A] font-semibold hover:underline cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                {isZh ? '换新画纸' : 'Fresh Paper'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
