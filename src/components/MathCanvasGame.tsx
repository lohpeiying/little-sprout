import React, { useEffect, useRef, useState } from 'react';
import { AgeTierId, GameLanguage, MathChallenge } from '../types';
import { MATH_CHALLENGES } from '../data/curriculum';
import { playPopSound, playSuccessChime, speakText } from '../utils/audio';
import { toChineseNumber } from '../utils/chineseGame';
import { Calculator, ChevronRight, RotateCcw, Volume2 } from 'lucide-react';

interface MathCanvasGameProps {
  ageTier: AgeTierId;
  lang?: GameLanguage;
  highScore: number;
  onScoreEarned: (points: number, newScore: number) => void;
  onUnlockMathBadge: () => void;
}

const MATH_EMOJIS = ['🍎', '🦆', '⭐', '🍓', '🐢', '🌸', '🎈', '🍪', '🦋', '🍊', '🚆', '🍞', '🦦', '🎡', '🥮'];

function makeUniqueChoices(answer: number, minVal: number, maxVal: number): number[] {
  const set = new Set<number>([answer]);
  let guard = 0;
  while (set.size < 3 && guard < 40) {
    guard += 1;
    const offset = Math.floor(Math.random() * 5) - 2;
    const cand = Math.max(minVal, Math.min(maxVal, answer + (offset === 0 ? 1 : offset)));
    set.add(cand);
  }
  while (set.size < 3) {
    set.add(answer + set.size);
  }
  return Array.from(set).sort((a, b) => a - b);
}

function buildFreshMathDeck(ageTier: AgeTierId): MathChallenge[] {
  const base = [...MATH_CHALLENGES.filter((m) => m.ageTier === ageTier)];
  const generated: MathChallenge[] = [];
  const randEmoji = () => MATH_EMOJIS[Math.floor(Math.random() * MATH_EMOJIS.length)];

  if (ageTier === '1-2') {
    for (let i = 0; i < 6; i++) {
      const n = 1 + Math.floor(Math.random() * 5);
      const emoji = randEmoji();
      generated.push({
        id: `gen-12-${Date.now()}-${i}-${Math.random()}`,
        ageTier,
        kind: 'count',
        title: `Count ${n}`,
        titleZh: `数一数 ${toChineseNumber(n)}`,
        questionEn: `Tap and count! How many ${emoji} do you see?`,
        questionZh: `点一点数一数！图上有几个 ${emoji}？`,
        leftCount: n,
        rightCount: 0,
        answer: n,
        choices: makeUniqueChoices(n, 1, 6),
        emoji,
      });
    }
  } else if (ageTier === '3-4') {
    for (let i = 0; i < 6; i++) {
      const emoji = randEmoji();
      if (i % 2 === 0) {
        const a = 1 + Math.floor(Math.random() * 4);
        const b = 1 + Math.floor(Math.random() * 4);
        const ans = a + b;
        generated.push({
          id: `gen-34-add-${Date.now()}-${i}-${Math.random()}`,
          ageTier,
          kind: 'add',
          title: `Add ${a} + ${b}`,
          titleZh: `加法 ${toChineseNumber(a)} 加 ${toChineseNumber(b)}`,
          questionEn: `${a} ${emoji} + ${b} more ${emoji} = how many?`,
          questionZh: `${toChineseNumber(a)}个 ${emoji} 加上 ${toChineseNumber(b)}个 ${emoji} 一共有几个？`,
          leftCount: a,
          rightCount: b,
          answer: ans,
          choices: makeUniqueChoices(ans, 2, 10),
          emoji,
        });
      } else {
        const total = 3 + Math.floor(Math.random() * 5);
        const take = 1 + Math.floor(Math.random() * Math.min(3, total - 1));
        const ans = total - take;
        generated.push({
          id: `gen-34-sub-${Date.now()}-${i}-${Math.random()}`,
          ageTier,
          kind: 'subtract',
          title: `Take Away ${take}`,
          titleZh: `减法 ${toChineseNumber(total)} 减 ${toChineseNumber(take)}`,
          questionEn: `${total} ${emoji} take away ${take} = how many left?`,
          questionZh: `${toChineseNumber(total)}个 ${emoji} 拿走 ${toChineseNumber(take)}个，还剩几个？`,
          leftCount: total,
          rightCount: take,
          answer: ans,
          choices: makeUniqueChoices(ans, 1, 8),
          emoji,
        });
      }
    }
  } else {
    for (let i = 0; i < 6; i++) {
      const emoji = randEmoji();
      if (i % 3 === 0) {
        const left = 2 + Math.floor(Math.random() * 7);
        const ans = 10 - left;
        generated.push({
          id: `gen-56-bond-${Date.now()}-${i}-${Math.random()}`,
          ageTier,
          kind: 'bond',
          title: 'Make 10 Friends',
          titleZh: '凑十好朋友',
          questionEn: `${left} dots are filled — how many more make 10?`,
          questionZh: `已经有${toChineseNumber(left)}个圆点，再加几个凑成十？`,
          leftCount: left,
          rightCount: ans,
          answer: ans,
          choices: makeUniqueChoices(ans, 1, 9),
          emoji,
        });
      } else if (i % 3 === 1) {
        const a = 3 + Math.floor(Math.random() * 6);
        const b = 2 + Math.floor(Math.random() * 6);
        const ans = a + b;
        generated.push({
          id: `gen-56-add-${Date.now()}-${i}-${Math.random()}`,
          ageTier,
          kind: 'add',
          title: `Add to ${ans}`,
          titleZh: `${toChineseNumber(a)} 加 ${toChineseNumber(b)}`,
          questionEn: `${a} ${emoji} + ${b} ${emoji} = how many altogether?`,
          questionZh: `${toChineseNumber(a)}个 ${emoji} 加上 ${toChineseNumber(b)}个 ${emoji} 一共有多少个？`,
          leftCount: a,
          rightCount: b,
          answer: ans,
          choices: makeUniqueChoices(ans, 4, 16),
          emoji,
        });
      } else {
        const start = (1 + Math.floor(Math.random() * 4)) * 2;
        const seq = [start, start + 2, start + 4];
        const ans = start + 6;
        generated.push({
          id: `gen-56-skip-${Date.now()}-${i}-${Math.random()}`,
          ageTier,
          kind: 'skip',
          title: 'Skip Count by 2s',
          titleZh: '两个两个数',
          questionEn: `Count by 2s: ${seq.join(', ')}, what comes next?`,
          questionZh: `两个两个跳着数：${seq.join('、')}，下一个是几？`,
          leftCount: 4,
          rightCount: 0,
          sequence: seq,
          answer: ans,
          choices: makeUniqueChoices(ans, 6, 18),
          emoji,
        });
      }
    }
  }

  const combined = [...generated, ...base];
  for (let i = combined.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [combined[i], combined[j]] = [combined[j], combined[i]];
  }
  return combined;
}

export const MathCanvasGame: React.FC<MathCanvasGameProps> = ({
  ageTier,
  lang = 'en',
  highScore,
  onScoreEarned,
  onUnlockMathBadge,
}) => {
  const isZh = lang === 'zh';
  const [replyLang, setReplyLang] = useState<GameLanguage>(lang);
  const replyInZh = replyLang === 'zh';
  const [problems, setProblems] = useState<MathChallenge[]>(() => buildFreshMathDeck(ageTier));
  const [problemIdx, setProblemIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [tappedCount, setTappedCount] = useState(0);
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [isCorrect, setIsCorrect] = useState<boolean | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState({ width: 640, height: 260 });

  const problem = problems[problemIdx % Math.max(1, problems.length)] || MATH_CHALLENGES[0];

  useEffect(() => {
    setReplyLang(lang);
    setProblems(buildFreshMathDeck(ageTier));
    setProblemIdx(0);
    setTappedCount(0);
    setSelectedChoice(null);
    setIsCorrect(null);
    setStatusMsg('');
  }, [ageTier, lang]);

  useEffect(() => {
    setTappedCount(0);
    setSelectedChoice(null);
    setIsCorrect(null);
    setStatusMsg('');
  }, [problem.id]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const obs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(280, Math.floor(entry.contentRect.width));
        setSize({ width: w, height: w < 480 ? 220 : 250 });
      }
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size.width * dpr;
    canvas.height = size.height * dpr;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    const w = size.width;
    const h = size.height;

    ctx.fillStyle = '#FFFDF7';
    ctx.fillRect(0, 0, w, h);

    // Draw visual manipulatives by challenge kind
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (problem.kind === 'count' || problem.kind === 'add') {
      const hasRight = problem.rightCount > 0;
      const drawGroup = (count: number, startX: number, boxW: number, label: string, offsetIdx: number) => {
        ctx.fillStyle = '#F7F1E5';
        ctx.strokeStyle = '#E5D9C5';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(startX, 24, boxW, h - 54, 16);
        ctx.fill();
        ctx.stroke();

        const cols = count <= 4 ? Math.min(2, count) : 4;
        const rows = Math.ceil(count / cols);
        for (let i = 0; i < count; i++) {
          const c = i % cols;
          const r = Math.floor(i / cols);
          const ix = startX + ((c + 1) / (cols + 1)) * boxW;
          const iy = 36 + ((r + 0.6) / (rows + 0.3)) * (h - 82);
          const globalIdx = offsetIdx + i;
          const highlighted = globalIdx < tappedCount;
          if (highlighted) {
            ctx.fillStyle = '#D1FAE5';
            ctx.beginPath();
            ctx.arc(ix, iy, 18, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.font = `${count > 6 ? 24 : 30}px system-ui, sans-serif`;
          ctx.fillText(problem.emoji, ix, iy);
        }

        ctx.font = '700 13px "Noto Sans SC", "JetBrains Mono", monospace';
        ctx.fillStyle = '#5C5045';
        ctx.fillText(label, startX + boxW / 2, h - 14);
      };

      if (hasRight) {
        const boxW = w * 0.38;
        drawGroup(
          problem.leftCount,
          w * 0.05,
          boxW,
          replyInZh ? `${toChineseNumber(problem.leftCount)} (${problem.leftCount})` : `${problem.leftCount}`,
          0
        );
        ctx.font = '700 32px "Outfit", sans-serif';
        ctx.fillStyle = '#3D7A5A';
        ctx.fillText('+', w * 0.5, h * 0.45);
        drawGroup(
          problem.rightCount,
          w * 0.57,
          boxW,
          replyInZh ? `${toChineseNumber(problem.rightCount)} (${problem.rightCount})` : `${problem.rightCount}`,
          problem.leftCount
        );
      } else {
        drawGroup(
          problem.leftCount,
          w * 0.14,
          w * 0.72,
          replyInZh ? '点一点图案来数数！' : 'Tap items to count!',
          0
        );
      }
    } else if (problem.kind === 'subtract') {
      const total = problem.leftCount;
      const take = problem.rightCount;
      const cols = total > 10 ? 5 : 4;
      const rows = Math.ceil(total / cols);

      ctx.fillStyle = '#F7F1E5';
      ctx.strokeStyle = '#E5D9C5';
      ctx.beginPath();
      ctx.roundRect(w * 0.08, 22, w * 0.84, h - 54, 16);
      ctx.fill();
      ctx.stroke();

      for (let i = 0; i < total; i++) {
        const c = i % cols;
        const r = Math.floor(i / cols);
        const ix = w * 0.08 + ((c + 1) / (cols + 1)) * (w * 0.84);
        const iy = 36 + ((r + 0.5) / (rows + 0.2)) * (h - 82);
        const isTakenAway = i >= total - take;

        ctx.font = '24px system-ui, sans-serif';
        ctx.globalAlpha = isTakenAway ? 0.4 : 1;
        ctx.fillText(problem.emoji, ix, iy);
        ctx.globalAlpha = 1;

        if (isTakenAway) {
          ctx.strokeStyle = '#DC2626';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(ix - 12, iy - 12);
          ctx.lineTo(ix + 12, iy + 12);
          ctx.stroke();
        }
      }
      ctx.font = '700 14px "Noto Sans SC", "JetBrains Mono", monospace';
      ctx.fillStyle = '#5C5045';
      ctx.fillText(
        replyInZh ? `${toChineseNumber(total)} 减 ${toChineseNumber(take)} 等于几？` : `${total} - ${take} = ?`,
        w * 0.5,
        h - 14
      );
    } else if (problem.kind === 'bond') {
      // Draw a 10-frame!
      const cellW = Math.min(54, (w - 80) / 5);
      const startX = (w - cellW * 5) / 2;
      const startY = (h - cellW * 2) / 2 - 8;

      for (let i = 0; i < 10; i++) {
        const c = i % 5;
        const r = Math.floor(i / 5);
        const cx = startX + c * cellW;
        const cy = startY + r * cellW;
        ctx.fillStyle = i < problem.leftCount ? '#EAF4EE' : '#FFFFFF';
        ctx.strokeStyle = i < problem.leftCount ? '#3D7A5A' : '#CBBBA3';
        ctx.lineWidth = 2;
        ctx.fillRect(cx + 2, cy + 2, cellW - 4, cellW - 4);
        ctx.strokeRect(cx + 2, cy + 2, cellW - 4, cellW - 4);

        if (i < problem.leftCount) {
          ctx.fillStyle = '#3D7A5A';
          ctx.beginPath();
          ctx.arc(cx + cellW / 2, cy + cellW / 2, cellW * 0.28, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.font = '700 16px "JetBrains Mono", monospace';
          ctx.fillStyle = '#A89884';
          ctx.fillText('?', cx + cellW / 2, cy + cellW / 2);
        }
      }
      ctx.font = '700 14px "Noto Sans SC", "JetBrains Mono", monospace';
      ctx.fillStyle = '#5C5045';
      ctx.fillText(
        replyInZh ? `${toChineseNumber(problem.leftCount)} 加 几 等于 十？` : `${problem.leftCount} + ? = 10`,
        w * 0.5,
        h - 18
      );
    } else if (problem.kind === 'skip' && problem.sequence) {
      const seq = [...problem.sequence, null];
      const stepW = (w - 48) / seq.length;
      seq.forEach((num, idx) => {
        const cx = 24 + stepW * (idx + 0.5);
        const cy = h * 0.48 + (idx % 2 === 0 ? -12 : 12);
        ctx.fillStyle = num === null ? '#FFF7E6' : '#EAF4EE';
        ctx.strokeStyle = num === null ? '#E07A5F' : '#3D7A5A';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.min(28, stepW * 0.36), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.font = '700 18px "JetBrains Mono", monospace';
        ctx.fillStyle = '#2B241D';
        ctx.fillText(num === null ? '?' : `${num}`, cx, cy);
      });
      ctx.font = '600 13px "Noto Sans SC", "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#5C5045';
      ctx.fillText(
        replyInZh ? '两个两个跳着数！下一个数字是几？' : 'Hop by 2s! What number is next?',
        w * 0.5,
        h - 18
      );
    }

    ctx.restore();
  }, [size, problem, tappedCount, replyInZh]);

  const handleCanvasTap = () => {
    const maxItems =
      problem.kind === 'add'
        ? problem.leftCount + problem.rightCount
        : problem.leftCount;
    const next = tappedCount >= maxItems ? 1 : tappedCount + 1;
    setTappedCount(next);
    playPopSound();
    speakText(replyInZh ? toChineseNumber(next) : `${next}`, replyInZh ? 'zh-CN' : 'en-US', { rate: 0.95 });
  };

  const handleSelectChoice = (choice: number) => {
    setSelectedChoice(choice);
    if (choice === problem.answer) {
      playSuccessChime();
      setIsCorrect(true);
      const gained = ageTier === '1-2' ? 10 : ageTier === '3-4' ? 15 : 20;
      const nextScore = score + gained;
      setScore(nextScore);
      onScoreEarned(gained, nextScore);
      onUnlockMathBadge();
      setStatusMsg(
        replyInZh
          ? `答对啦！答案就是 ${toChineseNumber(problem.answer)}（${problem.answer}）！`
          : `Correct! The answer is ${problem.answer}.`
      );
      speakText(
        replyInZh ? `答对啦！${toChineseNumber(problem.answer)}！` : `Yes! ${problem.answer}!`,
        replyInZh ? 'zh-CN' : 'en-US'
      );
    } else {
      setIsCorrect(false);
      setStatusMsg(
        replyInZh
          ? `还差一点点，不是 ${toChineseNumber(choice)}（${choice}）哦，再数一数图上的图案试试看！`
          : `Not quite ${choice} — count the shapes on the board and try again!`
      );
      speakText(
        replyInZh ? `不是 ${toChineseNumber(choice)} 哦，再数一数试试看！` : `Not quite ${choice}. Try counting again!`,
        replyInZh ? 'zh-CN' : 'en-US',
        { rate: 0.9 }
      );
    }
  };

  return (
    <div className="bg-white border border-[#E8DFD1] rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#7A6D61] flex items-center gap-1.5">
            <Calculator className="w-3.5 h-3.5 text-[#3D7A5A]" />
            {isZh
              ? `${ageTier} 岁趣味数学 · ${problem.titleZh || problem.title}`
              : `Age ${ageTier} Math · ${problem.title}`}
          </p>
          {replyInZh ? (
            <>
              <h3 className="text-lg font-semibold text-[#2B241D] mt-0.5">{problem.questionZh}</h3>
              <p className="text-sm text-[#3D7A5A] font-medium">{problem.questionEn}</p>
            </>
          ) : (
            <>
              <h3 className="text-lg font-semibold text-[#2B241D] mt-0.5">{problem.questionEn}</h3>
              <p className="text-sm text-[#3D7A5A] font-medium">{problem.questionZh}</p>
            </>
          )}
        </div>

        <div className="flex items-center gap-3 text-sm tabular-nums">
          <span>
            {replyInZh ? '得分' : 'Score'} <strong className="font-mono">{score}</strong>
          </span>
          <span aria-hidden="true" className="text-[#D4C7B5]">·</span>
          <span>
            {replyInZh ? '最高分' : 'Best'}{' '}
            <strong className="font-mono text-[#3D7A5A]">{Math.max(highScore, score)}</strong>
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setReplyLang('zh');
              speakText(problem.questionZh, 'zh-CN', { rate: 0.85 });
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg text-white text-xs font-semibold cursor-pointer ${
              replyInZh ? 'bg-[#3D7A5A] ring-2 ring-[#3D7A5A]/30' : 'bg-[#E07A5F]'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
            听中文题目
          </button>
          <button
            type="button"
            onClick={() => {
              setReplyLang('en');
              speakText(problem.questionEn, 'en-US', { rate: 0.88 });
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg text-white text-xs font-semibold cursor-pointer ${
              !replyInZh ? 'bg-[#3D7A5A] ring-2 ring-[#3D7A5A]/30' : 'bg-[#E07A5F]'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
            {isZh ? '听英文题目' : 'Hear Question'}
          </button>
        </div>

        <span className="text-[11px] font-semibold text-[#6E6155] bg-[#FDF9F0] border border-[#E8DFD1] px-2.5 py-1 rounded-lg">
          {replyInZh ? '回答与语音：中文模式' : 'Replies: English Mode'}
        </span>
      </div>

      <div ref={containerRef} className="w-full rounded-xl border border-[#E8DFD1] overflow-hidden">
        <canvas
          ref={canvasRef}
          style={{ width: `${size.width}px`, height: `${size.height}px` }}
          onClick={handleCanvasTap}
          className="block w-full cursor-pointer"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2.5">
          {problem.choices.map((ch) => {
            const chosen = selectedChoice === ch;
            return (
              <button
                key={ch}
                type="button"
                onClick={() => handleSelectChoice(ch)}
                className={`min-w-[68px] px-4 py-2.5 min-h-[48px] rounded-xl font-bold border transition-colors cursor-pointer flex flex-col items-center justify-center ${
                  chosen && isCorrect
                    ? 'bg-[#3D7A5A] text-white border-[#3D7A5A]'
                    : chosen && isCorrect === false
                    ? 'bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]'
                    : 'bg-[#FDF9F0] hover:bg-[#EFE4D1] text-[#2B241D] border-[#DDD1BE]'
                }`}
              >
                {replyInZh ? (
                  <>
                    <span className="text-lg leading-tight">{toChineseNumber(ch)}</span>
                    <span className={`text-[10px] font-mono leading-none mt-0.5 ${chosen && isCorrect ? 'text-white/80' : 'text-[#7A6D61]'}`}>
                      {ch}
                    </span>
                  </>
                ) : (
                  <span className="font-mono text-lg">{ch}</span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setTappedCount(0);
              setSelectedChoice(null);
              setIsCorrect(null);
              setStatusMsg('');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border border-[#DDD1BE] text-xs font-medium text-[#5C5045] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {replyInZh ? '清空' : 'Clear'}
          </button>
          <button
            type="button"
            onClick={() => {
              if (problemIdx + 1 >= problems.length) {
                setProblems(buildFreshMathDeck(ageTier));
                setProblemIdx(0);
              } else {
                setProblemIdx((i) => i + 1);
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-[#2B241D] hover:bg-[#1E1914] text-white text-xs font-semibold cursor-pointer"
          >
            {replyInZh ? '下一题' : 'Next Question'}
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {statusMsg && (
        <p className={`text-sm font-medium ${isCorrect ? 'text-[#3D7A5A]' : 'text-[#B91C1C]'}`}>
          {statusMsg}
        </p>
      )}
    </div>
  );
};
