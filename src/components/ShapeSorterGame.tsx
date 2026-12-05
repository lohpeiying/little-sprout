import React, { useEffect, useMemo, useState } from 'react';
import { GameLanguage } from '../types';
import { playPopSound, playSuccessChime, speakText } from '../utils/audio';
import { RotateCcw, Shapes, Sparkles } from 'lucide-react';

interface ShapeSorterGameProps {
  lang?: GameLanguage;
  highScore: number;
  onScoreEarned: (points: number, newScore: number) => void;
  onCompleteBadge: () => void;
}

interface ShapeTarget {
  id: string;
  labelEn: string;
  labelZh: string;
  colorName: string;
  colorNameZh: string;
  fill: string;
  kind: 'circle' | 'square' | 'triangle' | 'star';
}

const SHAPE_SETS: ShapeTarget[][] = [
  [
    { id: 'circle', labelEn: 'Circle', labelZh: '圆形', colorName: 'Red', colorNameZh: '红色', fill: '#E07A5F', kind: 'circle' },
    { id: 'square', labelEn: 'Square', labelZh: '正方形', colorName: 'Green', colorNameZh: '绿色', fill: '#3D7A5A', kind: 'square' },
    { id: 'triangle', labelEn: 'Triangle', labelZh: '三角形', colorName: 'Yellow', colorNameZh: '黄色', fill: '#D97706', kind: 'triangle' },
    { id: 'star', labelEn: 'Star', labelZh: '星星', colorName: 'Blue', colorNameZh: '蓝色', fill: '#0284C7', kind: 'star' },
  ],
];

const ShapeGraphic: React.FC<{ kind: ShapeTarget['kind']; fill: string; outlineOnly?: boolean }> = ({
  kind,
  fill,
  outlineOnly = false,
}) => {
  const stroke = outlineOnly ? '#B5A692' : '#2B241D';
  const fillVal = outlineOnly ? 'transparent' : fill;
  const dash = outlineOnly ? '5 4' : undefined;

  return (
    <svg width="64" height="64" viewBox="0 0 80 80" aria-hidden="true">
      {kind === 'circle' && (
        <circle cx="40" cy="40" r="26" fill={fillVal} stroke={stroke} strokeWidth="3" strokeDasharray={dash} />
      )}
      {kind === 'square' && (
        <rect x="16" y="16" width="48" height="48" rx="8" fill={fillVal} stroke={stroke} strokeWidth="3" strokeDasharray={dash} />
      )}
      {kind === 'triangle' && (
        <polygon
          points="40,12 68,64 12,64"
          fill={fillVal}
          stroke={stroke}
          strokeWidth="3"
          strokeLinejoin="round"
          strokeDasharray={dash}
        />
      )}
      {kind === 'star' && (
        <polygon
          points="40,10 48,30 70,31 53,45 59,66 40,54 21,66 27,45 10,31 32,30"
          fill={fillVal}
          stroke={stroke}
          strokeWidth="3"
          strokeLinejoin="round"
          strokeDasharray={dash}
        />
      )}
    </svg>
  );
};

export const ShapeSorterGame: React.FC<ShapeSorterGameProps> = ({
  lang = 'en',
  highScore,
  onScoreEarned,
  onCompleteBadge,
}) => {
  const isZh = lang === 'zh';
  const items = SHAPE_SETS[0];
  const [placedIds, setPlacedIds] = useState<string[]>([]);
  const [selectedPieceId, setSelectedPieceId] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [coachMsg, setCoachMsg] = useState(
    isZh
      ? '点一下下面的彩色形状，再点它对应的虚线框！'
      : 'Tap a colorful shape below, then tap its matching outline!'
  );

  useEffect(() => {
    setCoachMsg(
      isZh
        ? '点一下下面的彩色形状，再点它对应的虚线框！'
        : 'Tap a colorful shape below, then tap its matching outline!'
    );
  }, [isZh]);

  const shuffledPieces = useMemo(() => {
    return [...items].sort((a, b) => a.labelEn.localeCompare(b.labelEn));
  }, [items]);

  const handlePlace = (pieceId: string, target: ShapeTarget) => {
    if (placedIds.includes(target.id)) return;
    if (pieceId !== target.id) {
      setCoachMsg(
        isZh
          ? `哎呀！这个虚线框是“${target.labelZh}（${target.labelEn}）”，找找看对应的形状吧！`
          : `Oops! That outline is ${target.labelEn} (${target.labelZh}). Try the matching shape!`
      );
      speakText(
        isZh ? `找找看${target.labelZh}在哪里！` : `Look for ${target.labelEn}!`,
        isZh ? 'zh-CN' : 'en-US',
        { rate: 0.88 }
      );
      return;
    }

    playPopSound();
    const nextPlaced = [...placedIds, target.id];
    setPlacedIds(nextPlaced);
    setSelectedPieceId(null);
    const nextScore = score + 20;
    setScore(nextScore);
    onScoreEarned(20, nextScore);
    setCoachMsg(
      isZh
        ? `太棒啦！${target.colorNameZh}${target.labelZh} · ${target.labelEn}！`
        : `Yay! ${target.colorName} ${target.labelEn} · ${target.labelZh}!`
    );
    speakText(
      isZh ? `${target.colorNameZh}${target.labelZh}！` : `${target.colorName} ${target.labelEn}!`,
      isZh ? 'zh-CN' : 'en-US',
      { rate: 0.88 }
    );

    if (nextPlaced.length === items.length) {
      playSuccessChime();
      onCompleteBadge();
      setTimeout(() => {
        speakText(
          isZh ? '哇！你把所有形状都配对成功啦！' : 'Hooray! You sorted all the shapes!',
          isZh ? 'zh-CN' : 'en-US'
        );
      }, 400);
    }
  };

  const reset = () => {
    setPlacedIds([]);
    setSelectedPieceId(null);
    setCoachMsg(
      isZh
        ? '拖动或点选彩色形状，放进对应的虚线框里！'
        : 'Drag or tap a colorful shape into its matching spot!'
    );
  };

  return (
    <div className="bg-white border border-[#E8DFD1] rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-[#2B241D] flex items-center gap-2">
            <Shapes className="w-5 h-5 text-[#E07A5F]" />
            {isZh ? '宝宝形状与颜色配对（1–2 岁）' : 'Toddler Shape & Color Sorter (Ages 1–2)'}
          </h3>
          <p className="text-xs text-[#6E6155]">
            {isZh
              ? '专为小手设计的大形状——拖动或点选一个形状，再点击对应的虚线框！'
              : 'Big cozy shapes built for little fingers — drag a shape or tap it, then tap its matching spot!'}
          </p>
        </div>

        <div className="flex items-center gap-3 text-sm tabular-nums">
          <span>
            {isZh ? '得分' : 'Score'} <strong className="font-mono">{score}</strong> ·{' '}
            {isZh ? '最高分' : 'Best'}{' '}
            <strong className="font-mono text-[#3D7A5A]">{Math.max(highScore, score)}</strong>
          </span>
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg border border-[#DDD1BE] text-xs font-medium text-[#5C5045] hover:bg-[#F7F1E5] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {isZh ? '再玩一次' : 'Play Again'}
          </button>
        </div>
      </div>

      <div className="bg-[#FDF9F0] border border-[#EFE6D7] rounded-2xl p-5 space-y-6">
        {/* Target Shape Cutouts */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
          {items.map((target) => {
            const isFilled = placedIds.includes(target.id);
            return (
              <div
                key={target.id}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const pid = e.dataTransfer.getData('text/shape-id');
                  if (pid) handlePlace(pid, target);
                }}
                onClick={() => {
                  if (selectedPieceId) {
                    handlePlace(selectedPieceId, target);
                  } else {
                    speakText(isZh ? target.labelZh : target.labelEn, isZh ? 'zh-CN' : 'en-US');
                  }
                }}
                className={`min-h-[130px] rounded-2xl border-2 flex flex-col items-center justify-center p-3 transition-colors cursor-pointer ${
                  isFilled
                    ? 'bg-[#EAF4EE] border-[#3D7A5A] border-solid'
                    : selectedPieceId
                    ? 'bg-white border-dashed border-[#E07A5F] hover:bg-[#FFF8F2]'
                    : 'bg-white border-dashed border-[#CBBBA3]'
                }`}
              >
                <ShapeGraphic kind={target.kind} fill={target.fill} outlineOnly={!isFilled} />
                {isZh ? (
                  <>
                    <p className="text-sm font-bold text-[#2B241D] mt-2">{target.labelZh}</p>
                    <p className="text-xs text-[#3D7A5A]">{target.labelEn}</p>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-bold text-[#2B241D] mt-2">{target.labelEn}</p>
                    <p className="text-xs text-[#3D7A5A]">{target.labelZh}</p>
                  </>
                )}
              </div>
            );
          })}
        </div>

        {/* Draggable / Tappable Shape Pieces */}
        <div className="flex flex-wrap justify-center gap-4">
          {shuffledPieces
            .filter((p) => !placedIds.includes(p.id))
            .map((piece) => {
              const selected = selectedPieceId === piece.id;
              return (
                <button
                  key={piece.id}
                  type="button"
                  draggable
                  onDragStart={(e) => e.dataTransfer.setData('text/shape-id', piece.id)}
                  onClick={() => {
                    playPopSound();
                    setSelectedPieceId(selected ? null : piece.id);
                    speakText(
                      isZh ? `${piece.colorNameZh}${piece.labelZh}` : `${piece.colorName} ${piece.labelEn}`,
                      isZh ? 'zh-CN' : 'en-US'
                    );
                  }}
                  className={`p-3 rounded-2xl bg-white border-2 shadow-sm flex flex-col items-center min-w-[100px] cursor-grab active:cursor-grabbing transition-transform ${
                    selected ? 'border-[#E07A5F] scale-105 ring-2 ring-[#E07A5F]/25' : 'border-[#E5D9C5]'
                  }`}
                >
                  <ShapeGraphic kind={piece.kind} fill={piece.fill} />
                  <span className="text-xs font-semibold text-[#5C5045] mt-1">
                    {isZh ? piece.colorNameZh : piece.colorName}
                  </span>
                </button>
              );
            })}
        </div>

        <p className="text-center text-sm font-medium text-[#3D7A5A] flex items-center justify-center gap-1.5">
          <Sparkles className="w-4 h-4 shrink-0" />
          <span>{coachMsg}</span>
        </p>
      </div>
    </div>
  );
};
