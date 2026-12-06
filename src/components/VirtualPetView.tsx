import React, { useEffect, useRef, useState } from 'react';
import {
  ChildProfile,
  PetDecorationItem,
  PetEnvironment,
  PetHat,
  PetOutfit,
  PetState,
} from '../types';
import { PET_CATALOG } from '../data/curriculum';
import {
  playPopSound,
  playPurrSound,
  playSuccessChime,
  speakText,
} from '../utils/audio';
import {
  CalendarCheck2,
  Clock,
  Droplets,
  Heart,
  Palette,
  RotateCcw,
  Shirt,
  Sparkles,
  Trash2,
  Utensils,
} from 'lucide-react';

interface VirtualPetViewProps {
  activeChild: ChildProfile;
  onUpdatePet: (nextPet: PetState) => void;
  onUnlockPetBadge: () => void;
}

const MEAL_SLOTS = [
  { id: 'Morning Breakfast', time: '08:30 AM', label: 'Morning Breakfast' },
  { id: 'Afternoon Snack', time: '02:30 PM', label: 'Afternoon Snack' },
  { id: 'Cozy Dinner', time: '06:30 PM', label: 'Cozy Dinner' },
];

const OUTFIT_OPTIONS: { id: PetOutfit; label: string }[] = [
  { id: 'none', label: 'Natural Fur' },
  { id: 'sweater', label: 'Cozy Sweater' },
  { id: 'raincoat', label: 'Raincoat' },
  { id: 'sailor', label: 'Sailor Collar' },
];

const HAT_OPTIONS: { id: PetHat; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'bow', label: 'Ribbon Bow' },
  { id: 'crown', label: 'Golden Crown' },
  { id: 'sunglasses', label: 'Cool Shades' },
];

const OUTFIT_COLORS = ['#E07A5F', '#3D7A5A', '#D97706', '#0284C7', '#DB2777'];

const ENVIRONMENT_OPTIONS: { id: PetEnvironment; label: string; emoji: string }[] = [
  { id: 'meadow', label: 'Sunny Meadow', emoji: '🌼' },
  { id: 'bedroom', label: 'Cozy Bedroom', emoji: '🛏️' },
  { id: 'garden', label: 'Rainbow Garden', emoji: '🌈' },
  { id: 'beach', label: 'Sandy Cove', emoji: '🏖️' },
];

const DECOR_PALETTE: { emoji: string; label: string }[] = [
  { emoji: '🌷', label: 'Flower' },
  { emoji: '🧶', label: 'Yarn Ball' },
  { emoji: '⛺', label: 'Cozy Tent' },
  { emoji: '🌈', label: 'Rainbow' },
  { emoji: '🦴', label: 'Treat Toy' },
  { emoji: '🎈', label: 'Balloon' },
  { emoji: '🦋', label: 'Butterfly' },
  { emoji: '🛋️', label: 'Cushion' },
];

export const VirtualPetView: React.FC<VirtualPetViewProps> = ({
  activeChild,
  onUpdatePet,
  onUnlockPetBadge,
}) => {
  const { pet } = activeChild;
  const catalogEntry = PET_CATALOG[pet.petId];

  const [studioTab, setStudioTab] = useState<'care' | 'clothes' | 'decorate'>('care');
  const [petMessage, setPetMessage] = useState(
    `Tap or stroke ${pet.name} as they walk around, dress them up, and decorate their room!`
  );
  const [nowMs, setNowMs] = useState(() => Date.now());

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 460, height: 320 });

  // Live animation refs (mutable for smooth 60fps loop)
  const petPosRef = useRef({ xRatio: 0.5, dir: 1, hopBoost: 0 });
  const heartsRef = useRef<{ id: number; x: number; y: number; bornAt: number }[]>([]);
  const draggingDecorIdRef = useRef<string | null>(null);

  // Live clock tick for feeding schedule countdown
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Responsive canvas sizing
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const updateSize = () => {
      const w = Math.max(280, Math.floor(container.clientWidth));
      const h = Math.max(250, Math.min(340, Math.floor(w * 0.68)));
      setCanvasSize({ width: w, height: h });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(container);
    return () => ro.disconnect();
  }, []);

  const clamp = (val: number) => Math.max(0, Math.min(100, val));

  const mealRemainingSec = Math.max(0, Math.ceil((pet.nextMealDueAt - nowMs) / 1000));
  const isMealOverdue = mealRemainingSec <= 0;
  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // 60fps Animated 2D Pet World Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = canvasSize.width * dpr;
    canvas.height = canvasSize.height * dpr;

    let raf = 0;
    let lastTs = performance.now();

    const drawScene = (ts: number) => {
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvasSize.width;
      const h = canvasSize.height;
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      // 1. Environment Background
      if (pet.environment === 'meadow') {
        const sky = ctx.createLinearGradient(0, 0, 0, h * 0.68);
        sky.addColorStop(0, '#D7EEFA');
        sky.addColorStop(1, '#F6FAEE');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);

        // Sun & drifting clouds
        ctx.fillStyle = '#FCD34D';
        ctx.beginPath();
        ctx.arc(w - 52, 46, 22, 0, Math.PI * 2);
        ctx.fill();

        const cloudX = ((ts * 0.015) % (w + 120)) - 60;
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.beginPath();
        ctx.arc(cloudX, 46, 16, 0, Math.PI * 2);
        ctx.arc(cloudX + 18, 42, 20, 0, Math.PI * 2);
        ctx.arc(cloudX + 36, 48, 14, 0, Math.PI * 2);
        ctx.fill();

        // Hills
        ctx.fillStyle = '#B7DEC0';
        ctx.beginPath();
        ctx.ellipse(w * 0.25, h * 0.72, w * 0.45, 50, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#9ED0AA';
        ctx.beginPath();
        ctx.ellipse(w * 0.78, h * 0.74, w * 0.45, 54, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#89C497';
        ctx.fillRect(0, h * 0.7, w, h * 0.3);
      } else if (pet.environment === 'bedroom') {
        ctx.fillStyle = '#FBF2E4';
        ctx.fillRect(0, 0, w, h);
        // Window
        ctx.fillStyle = '#CFE7F5';
        ctx.strokeStyle = '#D5BFA0';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.roundRect(w - 110, 26, 78, 72, 10);
        ctx.fill();
        ctx.stroke();
        // Floor
        ctx.fillStyle = '#EBD7BA';
        ctx.fillRect(0, h * 0.68, w, h * 0.32);
        // Cozy Rug
        ctx.fillStyle = '#F3C7B6';
        ctx.beginPath();
        ctx.ellipse(w * 0.5, h * 0.82, w * 0.36, 26, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (pet.environment === 'garden') {
        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, '#E6F2FA');
        sky.addColorStop(1, '#D7EED8');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);

        // Rainbow arc
        const rbColors = ['#FCA5A5', '#FCD34D', '#86EFAC', '#93C5FD'];
        rbColors.forEach((c, idx) => {
          ctx.strokeStyle = c;
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.arc(w * 0.5, h * 0.68, 125 - idx * 7, Math.PI, 0);
          ctx.stroke();
        });

        ctx.fillStyle = '#9AD1A2';
        ctx.fillRect(0, h * 0.68, w, h * 0.32);
        // Wooden picket fence
        ctx.fillStyle = '#FAF5EC';
        for (let fx = 12; fx < w; fx += 34) {
          ctx.fillRect(fx, h * 0.57, 14, 42);
        }
      } else {
        // Beach cove
        const sky = ctx.createLinearGradient(0, 0, 0, h * 0.6);
        sky.addColorStop(0, '#BAE6FD');
        sky.addColorStop(1, '#E0F2FE');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);
        // Ocean waves
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(0, h * 0.52, w, h * 0.16);
        // Sandy shore
        ctx.fillStyle = '#FDE6B6';
        ctx.fillRect(0, h * 0.66, w, h * 0.34);
      }

      // 2. Render Custom Imagination Decorations
      ctx.font = '32px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      (pet.decorations || []).forEach((dec) => {
        const dx = dec.xRatio * w;
        const dy = dec.yRatio * h;
        const floatY = dec.emoji === '🎈' || dec.emoji === '🦋' ? Math.sin(ts * 0.004 + dx) * 5 : 0;
        ctx.fillText(dec.emoji, dx, dy + floatY);
      });

      // 3. Update Moving Pet Position
      const speed = isMealOverdue || pet.hunger < 35 ? 0.055 : 0.11;
      petPosRef.current.xRatio += petPosRef.current.dir * speed * dt;
      if (petPosRef.current.xRatio > 0.8) {
        petPosRef.current.xRatio = 0.8;
        petPosRef.current.dir = -1;
      } else if (petPosRef.current.xRatio < 0.2) {
        petPosRef.current.xRatio = 0.2;
        petPosRef.current.dir = 1;
      }
      if (petPosRef.current.hopBoost > 0) {
        petPosRef.current.hopBoost = Math.max(0, petPosRef.current.hopBoost - dt * 2.8);
      }

      const px = petPosRef.current.xRatio * w;
      const walkBob = Math.abs(Math.sin(ts * 0.007)) * (isMealOverdue ? 4 : 9);
      const jumpLift = Math.sin(petPosRef.current.hopBoost * Math.PI) * 30;
      const py = h * 0.68 - walkBob - jumpLift;

      // Ground shadow
      ctx.fillStyle = 'rgba(43, 36, 29, 0.14)';
      ctx.beginPath();
      ctx.ellipse(px, h * 0.77, 36, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      // 4. Draw Animated Pet + Clothes + Accessories
      ctx.save();
      ctx.translate(px, py);
      if (petPosRef.current.dir < 0) {
        ctx.scale(-1, 1);
      }

      const coatColor =
        pet.petId === 'mochi' ? '#FFF8F2' : pet.petId === 'pudding' ? '#F2B866' : '#E98D4D';
      const innerCoat =
        pet.petId === 'mochi' ? '#F7B7B5' : pet.petId === 'pudding' ? '#FCE0B2' : '#FCE7CE';

      // Tail wag
      const tailWag = Math.sin(ts * 0.015) * 0.35;
      ctx.save();
      ctx.translate(-30, 8);
      ctx.rotate(tailWag);
      ctx.fillStyle = coatColor;
      ctx.strokeStyle = '#2B241D';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      if (pet.petId === 'mochi') {
        ctx.arc(-4, 0, 9, 0, Math.PI * 2);
      } else {
        ctx.ellipse(-10, -6, 14, 6, -0.5, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Moving Paws / Feet
      const stepOffset = Math.sin(ts * 0.012) * 6;
      ctx.fillStyle = coatColor;
      ctx.strokeStyle = '#2B241D';
      ctx.lineWidth = 2.2;
      [
        { fx: -16 + stepOffset, fy: 24 },
        { fx: 16 - stepOffset, fy: 24 },
      ].forEach(({ fx, fy }) => {
        ctx.beginPath();
        ctx.ellipse(fx, fy, 9, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });

      // Body
      ctx.fillStyle = coatColor;
      ctx.beginPath();
      ctx.ellipse(0, 6, 30, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Pet Clothes / Outfit!
      const oColor = pet.outfitColor || '#E07A5F';
      if (pet.outfit === 'sweater') {
        ctx.fillStyle = oColor;
        ctx.beginPath();
        ctx.ellipse(0, 7, 29, 19, 0, -0.2, Math.PI + 0.2);
        ctx.fill();
        ctx.stroke();
        // Cute knit stripe
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-22, 10);
        ctx.lineTo(22, 10);
        ctx.stroke();
      } else if (pet.outfit === 'raincoat') {
        ctx.fillStyle = oColor;
        ctx.beginPath();
        ctx.roundRect(-27, -10, 54, 31, 14);
        ctx.fill();
        ctx.strokeStyle = '#2B241D';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        // Buttons
        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.arc(8, 2, 3, 0, Math.PI * 2);
        ctx.arc(8, 12, 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (pet.outfit === 'sailor') {
        ctx.fillStyle = oColor;
        ctx.beginPath();
        ctx.moveTo(-24, -10);
        ctx.lineTo(24, -10);
        ctx.lineTo(14, 8);
        ctx.lineTo(-14, 8);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Head
      const headX = 18;
      const headY = -20;

      // Ears
      ctx.fillStyle = coatColor;
      ctx.strokeStyle = '#2B241D';
      ctx.lineWidth = 2.2;
      if (pet.petId === 'mochi') {
        // Lop bunny ears bouncing
        [-1, 1].forEach((side) => {
          ctx.save();
          ctx.translate(headX + side * 12, headY - 14);
          ctx.rotate(side * (0.45 + Math.sin(ts * 0.008) * 0.08));
          ctx.beginPath();
          ctx.ellipse(0, 12, 7, 17, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = innerCoat;
          ctx.beginPath();
          ctx.ellipse(0, 12, 3.5, 11, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          ctx.fillStyle = coatColor;
        });
      } else if (pet.petId === 'pudding') {
        // Floppy puppy ears
        [-1, 1].forEach((side) => {
          ctx.fillStyle = '#C78A3E';
          ctx.beginPath();
          ctx.ellipse(headX + side * 19, headY + 2, 7, 13, side * 0.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        });
      } else {
        // Pointy kitten ears
        [-1, 1].forEach((side) => {
          ctx.fillStyle = coatColor;
          ctx.beginPath();
          ctx.moveTo(headX + side * 6, headY - 16);
          ctx.lineTo(headX + side * 19, headY - 32);
          ctx.lineTo(headX + side * 21, headY - 8);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        });
      }

      // Head Circle
      ctx.fillStyle = coatColor;
      ctx.beginPath();
      ctx.arc(headX, headY, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Blinking Eyes
      const isBlinking = Math.sin(ts * 0.002) > 0.96;
      ctx.fillStyle = '#2B241D';
      if (isBlinking) {
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(headX - 10, headY - 2);
        ctx.lineTo(headX - 4, headY - 2);
        ctx.moveTo(headX + 5, headY - 2);
        ctx.lineTo(headX + 11, headY - 2);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(headX - 7, headY - 2, 2.8, 0, Math.PI * 2);
        ctx.arc(headX + 8, headY - 2, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Rosy cheeks + Nose + Smile
      ctx.fillStyle = 'rgba(244, 114, 182, 0.38)';
      ctx.beginPath();
      ctx.arc(headX - 12, headY + 5, 4, 0, Math.PI * 2);
      ctx.arc(headX + 13, headY + 5, 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pet.petId === 'mochi' ? '#EC4899' : '#2B241D';
      ctx.beginPath();
      ctx.ellipse(headX + 2, headY + 4, 3.8, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#2B241D';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(headX + 2, headY + 6, 4.5, 0.2, Math.PI - 0.2);
      ctx.stroke();

      // Hat / Accessory
      if (pet.hat === 'crown') {
        ctx.fillStyle = '#FBBF24';
        ctx.strokeStyle = '#B45309';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(headX - 11, headY - 20);
        ctx.lineTo(headX - 13, headY - 33);
        ctx.lineTo(headX - 4, headY - 26);
        ctx.lineTo(headX, headY - 35);
        ctx.lineTo(headX + 4, headY - 26);
        ctx.lineTo(headX + 13, headY - 33);
        ctx.lineTo(headX + 11, headY - 20);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (pet.hat === 'bow') {
        ctx.font = '18px sans-serif';
        ctx.fillText('🎀', headX - 8, headY - 22);
      } else if (pet.hat === 'sunglasses') {
        ctx.fillStyle = '#1E293B';
        ctx.strokeStyle = '#FDE047';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(headX - 13, headY - 7, 11, 8, 2);
        ctx.roundRect(headX + 2, headY - 7, 12, 8, 2);
        ctx.fill();
        ctx.stroke();
      }

      ctx.restore(); // end pet transform

      // Hungry bubble above pet if meal overdue or hunger low
      if (isMealOverdue || pet.hunger < 40) {
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.strokeStyle = '#E07A5F';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(px + 26, py - 68, 52, 28, 12);
        ctx.fill();
        ctx.stroke();
        ctx.font = '15px sans-serif';
        ctx.fillText('🥣 Hungry', px + 52, py - 54);
      }

      // Floating hearts from petting
      const activeHearts = heartsRef.current.filter((h) => ts - h.bornAt < 950);
      heartsRef.current = activeHearts;
      activeHearts.forEach((h) => {
        const age = (ts - h.bornAt) / 950;
        ctx.save();
        ctx.globalAlpha = 1 - age;
        ctx.font = '22px sans-serif';
        ctx.fillText('💗', h.x, h.y - age * 40);
        ctx.restore();
      });

      ctx.restore();
      raf = requestAnimationFrame(drawScene);
    };

    raf = requestAnimationFrame(drawScene);
    return () => cancelAnimationFrame(raf);
  }, [
    canvasSize,
    pet.petId,
    pet.outfit,
    pet.outfitColor,
    pet.hat,
    pet.environment,
    pet.decorations,
    pet.hunger,
    isMealOverdue,
  ]);

  const getCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      xRatio: Math.max(0.08, Math.min(0.92, (e.clientX - rect.left) / rect.width)),
      yRatio: Math.max(0.14, Math.min(0.88, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y, xRatio, yRatio } = getCanvasCoords(e);

    // In decorate tab (or near a prop), allow dragging decorations
    const hitDecor = (pet.decorations || []).find((d) => {
      const dx = d.xRatio * canvasSize.width;
      const dy = d.yRatio * canvasSize.height;
      return Math.hypot(dx - x, dy - y) < 28;
    });

    if (hitDecor) {
      draggingDecorIdRef.current = hitDecor.id;
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    // Otherwise pet the moving animal!
    playPurrSound();
    petPosRef.current.hopBoost = 1;
    // Gently walk toward child's tap if far away
    if (Math.abs(xRatio - petPosRef.current.xRatio) > 0.08) {
      petPosRef.current.dir = xRatio > petPosRef.current.xRatio ? 1 : -1;
    }
    heartsRef.current.push({
      id: Date.now() + Math.random(),
      x,
      y,
      bornAt: performance.now(),
    });
    onUpdatePet({
      ...pet,
      happiness: clamp(pet.happiness + 4),
      energy: clamp(pet.energy + 1),
    });
    setPetMessage(catalogEntry.soundCue);
    onUnlockPetBadge();
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const dragId = draggingDecorIdRef.current;
    if (dragId) {
      const { xRatio, yRatio } = getCanvasCoords(e);
      onUpdatePet({
        ...pet,
        decorations: (pet.decorations || []).map((d) =>
          d.id === dragId ? { ...d, xRatio, yRatio } : d
        ),
      });
      return;
    }
    if (e.buttons === 1) {
      const { x, y } = getCanvasCoords(e);
      if (Math.random() < 0.2) {
        heartsRef.current.push({
          id: Date.now() + Math.random(),
          x,
          y,
          bornAt: performance.now(),
        });
      }
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (draggingDecorIdRef.current) {
      draggingDecorIdRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      playPopSound();
    }
  };

  const handleFeedMeal = (mealId?: string) => {
    playSuccessChime();
    const mealName = mealId || catalogEntry.favoriteFood;
    speakText(`Yum! ${pet.name} loves ${mealName}! Timer reset for the next meal!`, 'en-US');
    const updatedSchedule =
      mealId && !pet.scheduleCompleted.includes(mealId)
        ? [...pet.scheduleCompleted, mealId]
        : pet.scheduleCompleted;

    const intervalMs = (pet.feedingIntervalMin || 5) * 60 * 1000;
    onUpdatePet({
      ...pet,
      hunger: clamp(pet.hunger + 24),
      happiness: clamp(pet.happiness + 8),
      energy: clamp(pet.energy + 6),
      lastFedMeal: mealName,
      scheduleCompleted: updatedSchedule,
      nextMealDueAt: Date.now() + intervalMs,
    });
    petPosRef.current.hopBoost = 1;
    setPetMessage(`${pet.name} enjoyed ${mealName} and feels full!`);
    onUnlockPetBadge();
  };

  const handleGiveWater = () => {
    playPopSound();
    speakText(`Refreshing water for ${pet.name}!`, 'en-US');
    onUpdatePet({
      ...pet,
      hydration: clamp(pet.hydration + 22),
      energy: clamp(pet.energy + 5),
    });
    setPetMessage(`${pet.name} drank fresh water!`);
  };

  const handleBrushCoat = () => {
    playPurrSound();
    speakText(`Soft gentle brushing for ${pet.name}!`, 'en-US');
    onUpdatePet({
      ...pet,
      cleanliness: clamp(pet.cleanliness + 20),
      happiness: clamp(pet.happiness + 6),
    });
    setPetMessage(`${pet.name} looks fluffy and clean!`);
  };

  const switchPet = (petId: 'mochi' | 'pudding' | 'biscuit') => {
    const info = PET_CATALOG[petId];
    playPopSound();
    speakText(`Hello! I am ${info.name} the ${info.species}!`, 'en-US');
    onUpdatePet({
      ...pet,
      petId,
      name: info.name,
      species: info.species,
    });
    setPetMessage(`Say hello to ${info.name}!`);
  };

  const addDecoration = (item: { emoji: string; label: string }) => {
    playPopSound();
    const newDec: PetDecorationItem = {
      id: `dec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      emoji: item.emoji,
      label: item.label,
      xRatio: 0.22 + Math.random() * 0.56,
      yRatio: item.emoji === '🌈' || item.emoji === '🎈' ? 0.28 : 0.72 + Math.random() * 0.12,
    };
    onUpdatePet({
      ...pet,
      decorations: [...(pet.decorations || []), newDec],
      happiness: clamp(pet.happiness + 3),
    });
    setPetMessage(`Added ${item.label} to ${pet.name}’s world! Drag it anywhere on the canvas!`);
  };

  const statusLabel = (val: number) => {
    if (val >= 75) return 'THRIVING';
    if (val >= 45) return 'GOOD';
    return 'HUNGRY / LOW';
  };

  const metrics = [
    { label: 'Fullness', value: pet.hunger, color: pet.hunger < 40 ? 'bg-[#DC2626]' : 'bg-[#3D7A5A]' },
    { label: 'Hydration', value: pet.hydration, color: 'bg-[#0284C7]' },
    { label: 'Happiness', value: pet.happiness, color: 'bg-[#E07A5F]' },
    { label: 'Cleanliness', value: pet.cleanliness, color: 'bg-[#D97706]' },
  ];

  return (
    <section className="space-y-6">
      <div className="bg-white border border-[#E8DFD1] rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-xl font-semibold text-[#2B241D]">
              Living Pet World · {pet.name} the {pet.species}
            </h2>
            <p className="text-xs text-[#6E6155] mt-0.5">
              Watch {pet.name} move & play, change outfits, decorate their environment, and feed before the meal timer runs out!
            </p>
          </div>

          <div className="flex items-center gap-1.5 bg-[#F7F1E5] p-1 rounded-xl">
            {(['mochi', 'pudding', 'biscuit'] as const).map((pid) => (
              <button
                key={pid}
                type="button"
                onClick={() => switchPet(pid)}
                className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  pet.petId === pid ? 'bg-white text-[#2B241D] shadow-sm' : 'text-[#6E6155]'
                }`}
              >
                {PET_CATALOG[pid].name}
              </button>
            ))}
          </div>
        </div>

        {/* Urgent Hunger / Feeding Timer Banner */}
        <div
          className={`mb-4 rounded-xl px-4 py-2.5 border flex flex-wrap items-center justify-between gap-3 ${
            isMealOverdue
              ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
              : mealRemainingSec < 60
              ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
              : 'bg-[#F4FAF6] border-[#CFE6D6] text-[#2B5B41]'
          }`}
        >
          <div className="flex items-center gap-2 text-xs font-semibold">
            <Clock className="w-4 h-4 shrink-0" />
            {isMealOverdue ? (
              <span>
                Meal Time Now! {pet.name}’s tummy is rumbling — feed them so they stay healthy!
              </span>
            ) : (
              <span>
                Next scheduled meal for {pet.name} in{' '}
                <strong className="font-mono tabular-nums">{formatTimer(mealRemainingSec)}</strong>
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-medium">Schedule every:</label>
            <select
              value={pet.feedingIntervalMin || 5}
              onChange={(e) => {
                const mins = Number(e.target.value);
                onUpdatePet({
                  ...pet,
                  feedingIntervalMin: mins,
                  nextMealDueAt: Date.now() + mins * 60 * 1000,
                });
              }}
              className="px-2 py-1 rounded-lg bg-white border border-[#DDD1BE] text-xs font-semibold text-[#2B241D]"
            >
              {[1, 2, 5, 15, 30].map((m) => (
                <option key={m} value={m}>
                  {m} min
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Live Moving Pet 2D Canvas */}
          <div className="lg:col-span-7 bg-[#FDF9F0] border border-[#E8DFD1] rounded-2xl p-4 flex flex-col justify-between">
            <div ref={containerRef} className="w-full">
              <canvas
                ref={canvasRef}
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={handleCanvasPointerUp}
                style={{ width: canvasSize.width, height: canvasSize.height }}
                className="rounded-xl border border-[#E8DFD1] bg-white cursor-pointer touch-none block mx-auto"
              />
            </div>

            <div className="w-full mt-3 text-center">
              <p className="text-sm font-medium text-[#2B241D]">{petMessage}</p>
              <p className="text-xs text-[#7A6D61] mt-0.5">
                Tap {pet.name} to make them hop happily · Drag decorations anywhere in their world!
              </p>
            </div>

            <div className="flex flex-wrap justify-center gap-2.5 mt-4 w-full">
              <button
                type="button"
                onClick={() => handleFeedMeal()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#3D7A5A] hover:bg-[#316348] text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Utensils className="w-4 h-4" />
                Feed Meal & Reset Timer
              </button>
              <button
                type="button"
                onClick={handleGiveWater}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Droplets className="w-4 h-4" />
                Give Water
              </button>
              <button
                type="button"
                onClick={handleBrushCoat}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#E07A5F] hover:bg-[#C9654B] text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                Gentle Brush
              </button>
            </div>
          </div>

          {/* Right Panel Tabs: Care Metrics & Timer | Dress-Up Clothes | Decorate World */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            <div className="grid grid-cols-3 gap-1.5 bg-[#F7F1E5] p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setStudioTab('care')}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  studioTab === 'care' ? 'bg-white text-[#2B241D] shadow-sm' : 'text-[#6E6155]'
                }`}
              >
                <Heart className="w-3.5 h-3.5 text-[#E07A5F]" />
                Health & Timer
              </button>
              <button
                type="button"
                onClick={() => setStudioTab('clothes')}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  studioTab === 'clothes' ? 'bg-white text-[#2B241D] shadow-sm' : 'text-[#6E6155]'
                }`}
              >
                <Shirt className="w-3.5 h-3.5 text-[#3D7A5A]" />
                Clothes
              </button>
              <button
                type="button"
                onClick={() => setStudioTab('decorate')}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  studioTab === 'decorate' ? 'bg-white text-[#2B241D] shadow-sm' : 'text-[#6E6155]'
                }`}
              >
                <Palette className="w-3.5 h-3.5 text-[#D97706]" />
                Decorate
              </button>
            </div>

            {studioTab === 'care' && (
              <>
                <div className="bg-[#FDF9F0] border border-[#E8DFD1] rounded-2xl p-4">
                  <h3 className="text-sm font-semibold text-[#2B241D] flex items-center gap-2 mb-3">
                    <Heart className="w-4 h-4 text-[#E07A5F]" />
                    {pet.name}’s Health Metrics
                  </h3>
                  <div className="space-y-3">
                    {metrics.map((m) => (
                      <div key={m.label}>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-medium text-[#2B241D]">{m.label}</span>
                          <span className="font-mono text-[#5C5045] tabular-nums">
                            {m.value}% · {statusLabel(m.value)}
                          </span>
                        </div>
                        <div className="w-full h-2.5 rounded-full bg-[#EAE1D2] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${m.color}`}
                            style={{ width: `${m.value}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-[#EAE1D2] flex items-center justify-between gap-2">
                    <p className="text-xs text-[#6E6155]">
                      Last meal: <strong className="text-[#2B241D]">{pet.lastFedMeal || 'Not fed yet'}</strong>
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdatePet({
                          ...pet,
                          hunger: 85,
                          hydration: 85,
                          happiness: 90,
                          energy: 85,
                          cleanliness: 90,
                          lastFedMeal: 'Not fed yet',
                          scheduleCompleted: [],
                          outfit: 'none',
                          hat: 'none',
                          environment: 'meadow',
                          decorations: [],
                          nextMealDueAt: Date.now() + pet.feedingIntervalMin * 60 * 1000,
                        });
                        setPetMessage(`${pet.name}’s care checklist, outfit, and room were reset!`);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#DDD1BE] bg-white hover:bg-[#FAF4E8] text-[11px] font-semibold text-[#5C5045] cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Reset Pet
                    </button>
                  </div>
                </div>

                <div className="bg-[#FDF9F0] border border-[#E8DFD1] rounded-2xl p-4">
                  <h3 className="text-sm font-semibold text-[#2B241D] flex items-center gap-2 mb-2.5">
                    <CalendarCheck2 className="w-4 h-4 text-[#3D7A5A]" />
                    Daily Feeding Checklist
                  </h3>
                  <div className="space-y-2">
                    {MEAL_SLOTS.map((slot) => {
                      const done = pet.scheduleCompleted.includes(slot.id);
                      return (
                        <div
                          key={slot.id}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white border border-[#E8DFD1]"
                        >
                          <div>
                            <p className="text-xs font-semibold text-[#2B241D]">{slot.label}</p>
                            <p className="text-[11px] text-[#7A6D61] font-mono">{slot.time}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleFeedMeal(slot.id)}
                            className={`px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                              done
                                ? 'bg-[#EAF4EE] text-[#2B5B41] border border-[#B7DBC5]'
                                : 'bg-[#3D7A5A] hover:bg-[#316348] text-white'
                            }`}
                          >
                            {done ? 'Fed ✓' : 'Serve Meal'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {studioTab === 'clothes' && (
              <div className="bg-[#FDF9F0] border border-[#E8DFD1] rounded-2xl p-4 space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-[#2B241D] mb-2">
                    Choose {pet.name}’s Outfit
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    {OUTFIT_OPTIONS.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => {
                          playPopSound();
                          onUpdatePet({ ...pet, outfit: o.id });
                          setPetMessage(`${pet.name} put on the ${o.label}!`);
                        }}
                        className={`px-3 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                          pet.outfit === o.id
                            ? 'bg-[#3D7A5A] text-white border-[#3D7A5A]'
                            : 'bg-white text-[#2B241D] border-[#E8DFD1]'
                        }`}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-[#2B241D] mb-2">Outfit Color</h3>
                  <div className="flex items-center gap-2.5">
                    {OUTFIT_COLORS.map((col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() => {
                          playPopSound();
                          onUpdatePet({ ...pet, outfitColor: col });
                        }}
                        style={{ backgroundColor: col }}
                        aria-label={`Color ${col}`}
                        className={`w-9 h-9 rounded-full border-2 cursor-pointer ${
                          pet.outfitColor === col ? 'border-[#2B241D] scale-110' : 'border-white'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-[#2B241D] mb-2">Hat & Accessories</h3>
                  <div className="grid grid-cols-2 gap-2">
                    {HAT_OPTIONS.map((h) => (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => {
                          playPopSound();
                          onUpdatePet({ ...pet, hat: h.id });
                          setPetMessage(`${pet.name} looks adorable!`);
                        }}
                        className={`px-3 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                          pet.hat === h.id
                            ? 'bg-[#E07A5F] text-white border-[#E07A5F]'
                            : 'bg-white text-[#2B241D] border-[#E8DFD1]'
                        }`}
                      >
                        {h.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {studioTab === 'decorate' && (
              <div className="bg-[#FDF9F0] border border-[#E8DFD1] rounded-2xl p-4 space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-[#2B241D] mb-2">
                    Choose {pet.name}’s Environment
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    {ENVIRONMENT_OPTIONS.map((env) => (
                      <button
                        key={env.id}
                        type="button"
                        onClick={() => {
                          playPopSound();
                          onUpdatePet({ ...pet, environment: env.id });
                          setPetMessage(`${pet.name} hopped to the ${env.label}!`);
                        }}
                        className={`px-3 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                          pet.environment === env.id
                            ? 'bg-[#2B241D] text-white border-[#2B241D]'
                            : 'bg-white text-[#2B241D] border-[#E8DFD1]'
                        }`}
                      >
                        <span>{env.emoji}</span>
                        <span>{env.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-semibold text-[#2B241D]">
                      Add & Drag Imagination Props
                    </h3>
                    {(pet.decorations || []).length > 0 && (
                      <button
                        type="button"
                        onClick={() => onUpdatePet({ ...pet, decorations: [] })}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#B91C1C] cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        Clear Props
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {DECOR_PALETTE.map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => addDecoration(item)}
                        className="flex flex-col items-center justify-center p-2 rounded-xl bg-white border border-[#E8DFD1] hover:border-[#3D7A5A] cursor-pointer"
                      >
                        <span className="text-xl">{item.emoji}</span>
                        <span className="text-[10px] font-medium text-[#5C5045] mt-0.5">
                          {item.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
