import React, { useEffect, useRef, useState } from 'react';
import { ChildProfile, ExerciseRecordingItem, StretchRoutine } from '../types';
import { STRETCH_ROUTINES } from '../data/curriculum';
import {
  playPopSound,
  playSuccessChime,
  playTtsAudio,
  startHyperMoveBeat,
  stopHyperMoveBeat,
  stopTtsAudio,
} from '../utils/audio';
import { mediaDb } from '../utils/mediaDb';
import { Camera, CheckCircle2, Flame, Play, Sparkles, Square, Timer, Video } from 'lucide-react';

interface StretchAndMoveViewProps {
  activeChild: ChildProfile;
  onStretchCompleted: () => void;
}

const AVATAR_TONES: Record<
  ChildProfile['avatar']['character'],
  { main: string; inner: string; nose: string }
> = {
  bunny: { main: '#FFF8F0', inner: '#F9C5BD', nose: '#E07A5F' },
  bear: { main: '#D4A373', inner: '#FAEDCD', nose: '#5C3D2E' },
  fox: { main: '#E07A5F', inner: '#FFF3E6', nose: '#2B241D' },
  panda: { main: '#FFFFFF', inner: '#2B241D', nose: '#2B241D' },
  duck: { main: '#FCD34D', inner: '#FEF3C7', nose: '#EA580C' },
};

// Draw a soft plush capsule limb between two points
function drawPlushLimb(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  mx: number,
  my: number,
  x2: number,
  y2: number,
  thickness: number,
  fillColor: string,
  endRadius: number,
  endColor: string
) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Dark outline pass
  ctx.strokeStyle = '#2B241D';
  ctx.lineWidth = thickness + 4;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(mx, my, x2, y2);
  ctx.stroke();

  // Soft plush fill pass
  ctx.strokeStyle = fillColor;
  ctx.lineWidth = thickness;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(mx, my, x2, y2);
  ctx.stroke();

  // Cute rounded paw / shoe tip
  ctx.fillStyle = endColor;
  ctx.strokeStyle = '#2B241D';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x2, y2, endRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export const StretchAndMoveView: React.FC<StretchAndMoveViewProps> = ({
  activeChild,
  onStretchCompleted,
}) => {
  const [selectedRoutine, setSelectedRoutine] = useState<StretchRoutine>(
    STRETCH_ROUTINES.find((r) => r.ageTier === activeChild.ageTier) || STRETCH_ROUTINES[0]
  );
  const [timeLeft, setTimeLeft] = useState(selectedRoutine.durationSec);
  const [isExercising, setIsExercising] = useState(false);
  const [jumpCount, setJumpCount] = useState(0);
  const [beatStep, setBeatStep] = useState(0);
  const [burstBoost, setBurstBoost] = useState(0);
  const [voiceError, setVoiceError] = useState('');

  // Camera action recording state
  const [cameraReady, setCameraReady] = useState(false);
  const [isRecordingVideo, setIsRecordingVideo] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const canvasBoxRef = useRef<HTMLDivElement | null>(null);
  const demoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [canvasDim, setCanvasDim] = useState({ width: 420, height: 240 });

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    const el = canvasBoxRef.current;
    if (!el) return;
    const syncSize = () => {
      const w = Math.max(280, Math.floor(el.clientWidth));
      setCanvasDim({ width: w, height: 240 });
    };
    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    setTimeLeft(selectedRoutine.durationSec);
    setIsExercising(false);
    setJumpCount(0);
    stopHyperMoveBeat();
    stopTtsAudio();
  }, [selectedRoutine]);

  // Attach video stream once video element is active
  useEffect(() => {
    if (cameraReady && videoPreviewRef.current && streamRef.current) {
      videoPreviewRef.current.srcObject = streamRef.current;
      videoPreviewRef.current.play().catch(() => {});
    }
  }, [cameraReady]);

  // Countdown timer for stretching
  useEffect(() => {
    if (!isExercising) return;
    if (timeLeft <= 0) {
      setIsExercising(false);
      stopHyperMoveBeat();
      playSuccessChime();
      playTtsAudio(
        `Woohoo! Super amazing job ${activeChild.name}! High five! You did ${jumpCount} awesome energy moves!`,
        {
          voiceName: 'Puck',
          style: 'Super hyper, joyful, cheering children party coach celebrating excitedly',
        }
      );
      onStretchCompleted();
      if (isRecordingVideo) {
        stopVideoRecording();
      }
      return;
    }
    const id = window.setTimeout(() => setTimeLeft((t) => t - 1), 1000);
    return () => clearTimeout(id);
  }, [isExercising, timeLeft]);

  // Crisp, cute Chibi Plush Avatar animated through stretch poses (zero distortion)
  useEffect(() => {
    const canvas = demoCanvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = canvasDim.width * dpr;
    canvas.height = canvasDim.height * dpr;

    let raf = 0;

    const renderAvatarPose = (t: number) => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvasDim.width;
      const h = canvasDim.height;
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      // Soft warm backdrop
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, activeChild.avatar.backdropColor || '#FFF6E8');
      bg.addColorStop(1, '#FDF9F0');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const speed = isExercising ? 0.0075 : 0.0025;
      const wave = Math.sin(t * speed);
      const bounce = isExercising ? Math.abs(Math.sin(t * 0.008)) : Math.abs(Math.sin(t * 0.003)) * 0.25;

      // Floating music stars when exercising
      if (isExercising || burstBoost > 0) {
        const starSpots = [
          [44, 42],
          [w - 46, 44],
          [56, h - 54],
          [w - 54, h - 52],
        ];
        ctx.font = '18px sans-serif';
        ctx.textAlign = 'center';
        starSpots.forEach(([sx, sy], idx) => {
          const bob = Math.sin(t * 0.007 + idx) * 6;
          ctx.fillText(idx % 2 === 0 ? '⭐' : '🎵', sx, sy + bob);
        });
      }

      // Cozy pastel exercise mat
      const matY = h * 0.87;
      ctx.fillStyle = '#DCECD5';
      ctx.beginPath();
      ctx.ellipse(w / 2, matY, 96, 14, 0, 0, Math.PI * 2);
      ctx.fill();

      const jumpOffset =
        (selectedRoutine.pose === 'bunny' ? bounce * -20 : isExercising ? bounce * -8 : 0) -
        burstBoost * 22;

      const cx = w / 2;
      const bodyCenterY = h * 0.62 + jumpOffset;
      const character = activeChild.avatar.character;
      const palette = AVATAR_TONES[character] || AVATAR_TONES.bunny;
      const shirtColor = activeChild.avatar.shirtColor || '#E07A5F';
      const shoeColor = '#FFFFFF';

      // Soft shadow on mat
      ctx.fillStyle = 'rgba(43, 36, 29, 0.12)';
      ctx.beginPath();
      ctx.ellipse(cx, matY - 1, 34 - jumpOffset * 0.15, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      // 1. Plush Legs & Cute Sneakers (behind torso)
      if (selectedRoutine.pose === 'butterfly') {
        const flap = wave * 8;
        drawPlushLimb(ctx, cx - 10, bodyCenterY + 14, cx - 34, bodyCenterY + 24 + flap, cx - 8, bodyCenterY + 34, 11, shirtColor, 6, shoeColor);
        drawPlushLimb(ctx, cx + 10, bodyCenterY + 14, cx + 34, bodyCenterY + 24 + flap, cx + 8, bodyCenterY + 34, 11, shirtColor, 6, shoeColor);
      } else if (selectedRoutine.pose === 'tree') {
        // Standing leg + bent tree leg resting comfortably on calf
        drawPlushLimb(ctx, cx - 9, bodyCenterY + 14, cx - 10, bodyCenterY + 32, cx - 9, bodyCenterY + 48, 11, palette.main, 7, shoeColor);
        drawPlushLimb(ctx, cx + 9, bodyCenterY + 14, cx + 29, bodyCenterY + 25, cx + 4, bodyCenterY + 33, 11, palette.main, 7, shoeColor);
      } else {
        const legSwing = selectedRoutine.pose === 'bunny' ? bounce * 5 : wave * 4;
        drawPlushLimb(ctx, cx - 11, bodyCenterY + 14, cx - 16, bodyCenterY + 32, cx - 14 - legSwing, bodyCenterY + 48, 12, palette.main, 7.5, shoeColor);
        drawPlushLimb(ctx, cx + 11, bodyCenterY + 14, cx + 16, bodyCenterY + 32, cx + 14 + legSwing, bodyCenterY + 48, 12, palette.main, 7.5, shoeColor);
      }

      // 2. Curved Plush Arms with Cute Paws (pose-specific)
      if (selectedRoutine.pose === 'reach') {
        const lift = -46 - wave * 8;
        drawPlushLimb(ctx, cx - 18, bodyCenterY - 12, cx - 32, bodyCenterY - 30, cx - 24, bodyCenterY + lift, 11, shirtColor, 6.5, palette.main);
        drawPlushLimb(ctx, cx + 18, bodyCenterY - 12, cx + 32, bodyCenterY - 30, cx + 24, bodyCenterY + lift, 11, shirtColor, 6.5, palette.main);
      } else if (selectedRoutine.pose === 'bunny') {
        drawPlushLimb(ctx, cx - 18, bodyCenterY - 12, cx - 34, bodyCenterY - 2, cx - 28, bodyCenterY - 18 + wave * 6, 11, shirtColor, 6.5, palette.main);
        drawPlushLimb(ctx, cx + 18, bodyCenterY - 12, cx + 34, bodyCenterY - 2, cx + 28, bodyCenterY - 18 + wave * 6, 11, shirtColor, 6.5, palette.main);
      } else if (selectedRoutine.pose === 'tree') {
        // Gentle swaying branches
        drawPlushLimb(ctx, cx - 18, bodyCenterY - 12, cx - 34, bodyCenterY - 22 + wave * 6, cx - 42, bodyCenterY - 34 + wave * 8, 11, shirtColor, 6.5, palette.main);
        drawPlushLimb(ctx, cx + 18, bodyCenterY - 12, cx + 34, bodyCenterY - 22 - wave * 6, cx + 42, bodyCenterY - 34 - wave * 8, 11, shirtColor, 6.5, palette.main);
      } else {
        // Butterfly sit
        const flap = wave * 10;
        drawPlushLimb(ctx, cx - 18, bodyCenterY - 12, cx - 34, bodyCenterY - 6 + flap, cx - 42, bodyCenterY + 6 + flap, 11, shirtColor, 6.5, palette.main);
        drawPlushLimb(ctx, cx + 18, bodyCenterY - 12, cx + 34, bodyCenterY - 6 + flap, cx + 42, bodyCenterY + 6 + flap, 11, shirtColor, 6.5, palette.main);
      }

      // 3. Cute Rounded Sweater / Shirt Torso (matches AvatarSvg curve!)
      ctx.fillStyle = shirtColor;
      ctx.strokeStyle = '#2B241D';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(cx, bodyCenterY + 2, 24, 21, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Soft cream tummy patch / shirt detail
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.beginPath();
      ctx.ellipse(cx, bodyCenterY + 5, 13, 12, 0, 0, Math.PI * 2);
      ctx.fill();

      // Scarf accessory (smoothly wrapped at collar)
      if (activeChild.avatar.accessory === 'scarf') {
        ctx.fillStyle = '#F4A261';
        ctx.strokeStyle = '#2B241D';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(cx - 17, bodyCenterY - 20, 34, 9, 5);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.roundRect(cx + 5, bodyCenterY - 14, 8, 15, 4);
        ctx.fill();
        ctx.stroke();
      }

      // 4. Head (exact Chibi oval proportions from AvatarSvg.tsx: slightly wider than tall!)
      const hx = cx;
      const hy = bodyCenterY - 36;
      const headTilt = wave * 0.04;

      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(headTilt);

      // Ears behind head
      if (character === 'bunny') {
        [-1, 1].forEach((side) => {
          ctx.save();
          ctx.translate(side * 13, -22);
          ctx.rotate(side * (0.16 + wave * 0.05));
          ctx.fillStyle = palette.main;
          ctx.strokeStyle = '#2B241D';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.ellipse(0, -4, 7.5, 17, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = palette.inner;
          ctx.beginPath();
          ctx.ellipse(0, -3, 3.8, 11, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        });
      } else if (character === 'bear' || character === 'panda') {
        [-1, 1].forEach((side) => {
          ctx.fillStyle = character === 'panda' ? '#2B241D' : palette.main;
          ctx.strokeStyle = '#2B241D';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(side * 20, -18, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = character === 'panda' ? '#4A4036' : palette.inner;
          ctx.beginPath();
          ctx.arc(side * 20, -18, 4.8, 0, Math.PI * 2);
          ctx.fill();
        });
      } else if (character === 'fox') {
        [-1, 1].forEach((side) => {
          ctx.fillStyle = palette.main;
          ctx.strokeStyle = '#2B241D';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(side * 6, -18);
          ctx.lineTo(side * 24, -34);
          ctx.lineTo(side * 24, -8);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        });
      } else if (character === 'duck') {
        ctx.fillStyle = palette.main;
        ctx.strokeStyle = '#2B241D';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(-2, -24, 5, 8, -0.3, 0, Math.PI * 2);
        ctx.ellipse(4, -25, 5, 9, 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Main Chibi Oval Head (rx 26, ry 22)
      ctx.fillStyle = palette.main;
      ctx.strokeStyle = '#2B241D';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 26, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Panda eye patches
      if (character === 'panda') {
        ctx.fillStyle = '#2B241D';
        ctx.beginPath();
        ctx.ellipse(-10, -2, 6, 7, -0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(10, -2, 6, 7, 0.25, 0, Math.PI * 2);
        ctx.fill();
      }

      // Rosy cheeks
      ctx.fillStyle = 'rgba(244, 162, 158, 0.72)';
      ctx.beginPath();
      ctx.arc(-15, 5, 4.2, 0, Math.PI * 2);
      ctx.arc(15, 5, 4.2, 0, Math.PI * 2);
      ctx.fill();

      // Sparkling eyes with white catchlights
      ctx.fillStyle = character === 'panda' ? '#FFFFFF' : '#2B241D';
      ctx.beginPath();
      ctx.arc(-10, -2, 3.2, 0, Math.PI * 2);
      ctx.arc(10, -2, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-11, -3, 1.1, 0, Math.PI * 2);
      ctx.arc(9, -3, 1.1, 0, Math.PI * 2);
      ctx.fill();

      // Cute Nose / Duck Beak & Happy Smile
      if (character === 'duck') {
        ctx.fillStyle = palette.nose;
        ctx.strokeStyle = '#2B241D';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(0, 5, 8, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = palette.nose;
        ctx.beginPath();
        ctx.ellipse(0, 4, 4, 2.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#2B241D';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 6.5, 5, 0.18, Math.PI - 0.18);
        ctx.stroke();
      }

      // Accessories matching AvatarSvg
      if (activeChild.avatar.accessory === 'glasses') {
        ctx.strokeStyle = '#2B241D';
        ctx.lineWidth = 2;
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.beginPath();
        ctx.arc(-10, -2, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(10, -2, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-2.5, -2);
        ctx.lineTo(2.5, -2);
        ctx.stroke();
      } else if (activeChild.avatar.accessory === 'crown') {
        ctx.fillStyle = '#FBBF24';
        ctx.strokeStyle = '#2B241D';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-13, -20);
        ctx.lineTo(-11, -33);
        ctx.lineTo(-4, -26);
        ctx.lineTo(0, -35);
        ctx.lineTo(4, -26);
        ctx.lineTo(11, -33);
        ctx.lineTo(13, -20);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (activeChild.avatar.accessory === 'flower') {
        ctx.font = '16px sans-serif';
        ctx.fillText('🌸', 18, -15);
      }

      ctx.restore();
      ctx.restore();
      raf = requestAnimationFrame(renderAvatarPose);
    };

    raf = requestAnimationFrame(renderAvatarPose);
    return () => cancelAnimationFrame(raf);
  }, [selectedRoutine, isExercising, activeChild.avatar, burstBoost, canvasDim]);

  useEffect(() => {
    return () => {
      stopHyperMoveBeat();
      stopTtsAudio();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const enableCamera = async () => {
    setCameraError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      streamRef.current = stream;
      setCameraReady(true);
    } catch {
      try {
        const videoOnly = await navigator.mediaDevices.getUserMedia({ video: true });
        streamRef.current = videoOnly;
        setCameraReady(true);
      } catch {
        setCameraError('Camera access was declined or unavailable. You can still follow the dancing avatar!');
      }
    }
  };

  const triggerHyperDanceStart = () => {
    setVoiceError('');
    playPopSound();
    startHyperMoveBeat((step) => setBeatStep(step));
    playTtsAudio(
      `Let's go ${activeChild.name}! Ready, set, MOVE! ${selectedRoutine.rhymeCue} Jump, wiggle, and smile!`,
      {
        voiceName: 'Puck',
        style:
          'Super hyper, energetic, enthusiastic preschool dance and fitness coach cheering and singing rhythmically with high excitement',
        onError: setVoiceError,
      }
    );
  };

  const handleInteractiveJump = () => {
    playPopSound();
    setJumpCount((j) => j + 1);
    setBurstBoost(1);
    setTimeout(() => setBurstBoost(0), 260);
    if ((jumpCount + 1) % 5 === 0) {
      playSuccessChime();
    }
  };

  const startExerciseWithOptionalRecord = async (record: boolean) => {
    setSavedNotice('');
    setJumpCount(0);
    setTimeLeft(selectedRoutine.durationSec);
    setIsExercising(true);
    triggerHyperDanceStart();

    if (record && streamRef.current) {
      try {
        const recorder = new MediaRecorder(streamRef.current);
        chunksRef.current = [];
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) chunksRef.current.push(e.data);
        };
        recorder.onstop = async () => {
          const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'video/webm' });
          const item: ExerciseRecordingItem = {
            id: `ex-${Date.now()}`,
            childId: activeChild.id,
            routineTitle: selectedRoutine.title,
            durationSec: selectedRoutine.durationSec,
            createdAt: Date.now(),
            videoBlob: blob,
            note: `${activeChild.name} danced & stretched (${selectedRoutine.title})`,
          };
          await mediaDb.saveExercise(item);
          setSavedNotice('Action clip saved! Parents can watch it in Parent Insights.');
        };
        recorderRef.current = recorder;
        recorder.start();
        setIsRecordingVideo(true);
      } catch {
        setCameraError('Could not start video recorder on this browser.');
      }
    }
  };

  const stopVideoRecording = () => {
    setIsRecordingVideo(false);
    stopHyperMoveBeat();
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const stopExerciseEarly = () => {
    setIsExercising(false);
    stopHyperMoveBeat();
    stopTtsAudio();
    if (isRecordingVideo) stopVideoRecording();
  };

  const saveQuickLogWithoutCamera = async () => {
    const item: ExerciseRecordingItem = {
      id: `ex-${Date.now()}`,
      childId: activeChild.id,
      routineTitle: selectedRoutine.title,
      durationSec: selectedRoutine.durationSec,
      createdAt: Date.now(),
      note: `${activeChild.name} completed ${selectedRoutine.title} (${jumpCount} energy jumps!)`,
    };
    await mediaDb.saveExercise(item);
    onStretchCompleted();
    playSuccessChime();
    setSavedNotice('Stretch session logged for Mommy & Daddy!');
  };

  return (
    <section className="space-y-6">
      <div className="bg-white border border-[#E8DFD1] rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-xl font-semibold text-[#2B241D]">
              Move, Dance & Stretch With {activeChild.name}’s Avatar!
            </h2>
            <p className="text-xs text-[#6E6155] mt-0.5">
              Follow your animal avatar’s poses with high-energy music, cheering voice, and interactive beat jumps.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {STRETCH_ROUTINES.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedRoutine(r)}
                className={`px-3 py-1.5 min-h-[38px] rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedRoutine.id === r.id
                    ? 'bg-[#3D7A5A] text-white border-[#3D7A5A]'
                    : 'bg-[#F7F1E5] text-[#5C5045] border-[#E5D9C5]'
                }`}
              >
                {r.title}
              </button>
            ))}
          </div>
        </div>

        {voiceError && (
          <p className="mb-3 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3 py-2">
            {voiceError}
          </p>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Guided Avatar Pose Canvas */}
          <div className="lg:col-span-6 bg-[#FDF9F0] border border-[#E8DFD1] rounded-2xl p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2">
                <div>
                  <h3 className="text-lg font-semibold text-[#2B241D]">
                    {selectedRoutine.title} · <span className="text-[#3D7A5A]">{selectedRoutine.chineseTitle}</span>
                  </h3>
                  <p className="text-xs text-[#6E6155]">
                    Ages {selectedRoutine.ageTier} · {activeChild.name}’s {activeChild.avatar.character} coach
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[#E07A5F] tabular-nums">
                    <Flame className="w-3.5 h-3.5" />
                    {jumpCount} moves
                  </span>
                  <div className="inline-flex items-center gap-1.5 font-mono text-base font-bold text-[#2B241D] tabular-nums">
                    <Timer className="w-4 h-4 text-[#E07A5F]" />
                    {timeLeft}s
                  </div>
                </div>
              </div>

              <div ref={canvasBoxRef} className="w-full">
                <canvas
                  ref={demoCanvasRef}
                  onClick={handleInteractiveJump}
                  style={{ width: canvasDim.width, height: canvasDim.height }}
                  className="rounded-xl border border-[#E8DFD1] bg-[#FDF9F0] cursor-pointer block mx-auto"
                />
              </div>

              {/* Beat pulse dots */}
              <div className="flex items-center gap-1.5 mt-2">
                {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                  <div
                    key={i}
                    className={`h-1.5 flex-1 rounded-full transition-colors ${
                      isExercising && beatStep % 8 === i ? 'bg-[#E07A5F]' : 'bg-[#EAE1D2]'
                    }`}
                  />
                ))}
              </div>

              <p className="text-sm font-semibold text-[#2B241D] mt-3">
                “{selectedRoutine.rhymeCue}”
              </p>
              <p className="text-xs text-[#6E6155] mt-1">{selectedRoutine.instructions}</p>
            </div>

            <div className="flex flex-wrap gap-2.5 mt-4">
              {!isExercising ? (
                <button
                  type="button"
                  onClick={() => startExerciseWithOptionalRecord(false)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#3D7A5A] hover:bg-[#316348] text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Start Hyper Move Party!
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopExerciseEarly}
                  className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#2B241D] text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  Pause
                </button>
              )}

              <button
                type="button"
                onClick={handleInteractiveJump}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#E07A5F] hover:bg-[#C9654B] text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                Jump With Avatar!
              </button>

              <button
                type="button"
                onClick={saveQuickLogWithoutCamera}
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl border border-[#DDD1BE] bg-white hover:bg-[#F7F1E5] text-sm font-medium text-[#2B241D] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 text-[#3D7A5A]" />
                Log Complete
              </button>
            </div>
          </div>

          {/* Action Recording Camera Stage */}
          <div className="lg:col-span-6 bg-[#FDF9F0] border border-[#E8DFD1] rounded-2xl p-4 flex flex-col justify-between">
            <div>
              <h3 className="text-base font-semibold text-[#2B241D] flex items-center gap-2 mb-1">
                <Video className="w-4 h-4 text-[#E07A5F]" />
                Record Actions for Parents
              </h3>
              <p className="text-xs text-[#6E6155] mb-3">
                Capture your child jumping and stretching along with the upbeat song so Mommy & Daddy can watch later.
              </p>

              <div className="relative w-full h-60 rounded-xl border border-[#E8DFD1] bg-[#EFE8DA] overflow-hidden flex items-center justify-center">
                <video
                  ref={videoPreviewRef}
                  autoPlay
                  muted
                  playsInline
                  className={`w-full h-full object-cover ${cameraReady ? 'block' : 'hidden'}`}
                />
                {!cameraReady && (
                  <div className="text-center px-4">
                    <Camera className="w-8 h-8 text-[#8A7B6B] mx-auto mb-2" />
                    <p className="text-xs text-[#6E6155]">Camera preview off until enabled</p>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-4 space-y-2">
              <div className="flex flex-wrap gap-2.5">
                {!cameraReady ? (
                  <button
                    type="button"
                    onClick={enableCamera}
                    className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#2B241D] hover:bg-[#1E1914] text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    Enable Camera
                  </button>
                ) : !isRecordingVideo ? (
                  <button
                    type="button"
                    onClick={() => startExerciseWithOptionalRecord(true)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#E07A5F] hover:bg-[#C9654B] text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Video className="w-4 h-4" />
                    Record Dance & Stretch Clip
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      stopVideoRecording();
                      setIsExercising(false);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#B91C1C] text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Square className="w-4 h-4 fill-current" />
                    Stop & Save Clip
                  </button>
                )}
              </div>

              {savedNotice && (
                <p className="text-xs font-medium text-[#3D7A5A] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  {savedNotice}
                </p>
              )}
              {cameraError && <p className="text-xs text-[#B91C1C]">{cameraError}</p>}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
