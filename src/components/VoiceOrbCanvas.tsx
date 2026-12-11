import { useEffect, useRef } from 'react';

export type OrbState = 'idle' | 'listening' | 'thinking' | 'speaking';

interface VoiceOrbCanvasProps {
  state: OrbState;
  audioLevel: number; // 0..100
  onClick: () => void;
  ariaLabel: string;
}

export function VoiceOrbCanvas({
  state,
  audioLevel,
  onClick,
  ariaLabel,
}: VoiceOrbCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<OrbState>(state);
  const levelRef = useRef<number>(audioLevel);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    levelRef.current = audioLevel;
  }, [audioLevel]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let t = 0;
    let smoothLevel = 0;

    const size = 340;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    const cx = size / 2;
    const cy = size / 2;

    const render = () => {
      const currentState = stateRef.current;
      const targetLevel = levelRef.current / 100;
      smoothLevel += (targetLevel - smoothLevel) * 0.16;

      t += currentState === 'thinking' ? 0.042 : currentState === 'idle' ? 0.018 : 0.032;

      ctx.clearRect(0, 0, size, size);

      // Base radius responds organically to voice energy
      const breath = Math.sin(t * 1.4) * 3;
      const energyExpand =
        currentState === 'listening' || currentState === 'speaking'
          ? smoothLevel * 22
          : currentState === 'thinking'
            ? Math.sin(t * 2.4) * 5
            : 0;
      const baseR = 88 + breath + energyExpand;

      // Ambient outer radial aura
      const auraGrad = ctx.createRadialGradient(cx, cy, baseR * 0.4, cx, cy, baseR * 1.75);
      if (currentState === 'listening') {
        auraGrad.addColorStop(0, 'rgba(56, 189, 248, 0.36)');
        auraGrad.addColorStop(0.5, 'rgba(16, 185, 129, 0.16)');
        auraGrad.addColorStop(1, 'rgba(5, 7, 11, 0)');
      } else if (currentState === 'thinking') {
        auraGrad.addColorStop(0, 'rgba(167, 139, 250, 0.36)');
        auraGrad.addColorStop(0.5, 'rgba(245, 158, 11, 0.18)');
        auraGrad.addColorStop(1, 'rgba(5, 7, 11, 0)');
      } else if (currentState === 'speaking') {
        auraGrad.addColorStop(0, 'rgba(245, 158, 11, 0.42)');
        auraGrad.addColorStop(0.45, 'rgba(56, 189, 248, 0.20)');
        auraGrad.addColorStop(1, 'rgba(5, 7, 11, 0)');
      } else {
        auraGrad.addColorStop(0, 'rgba(245, 158, 11, 0.22)');
        auraGrad.addColorStop(0.55, 'rgba(56, 189, 248, 0.10)');
        auraGrad.addColorStop(1, 'rgba(5, 7, 11, 0)');
      }

      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, size / 2, 0, Math.PI * 2);
      ctx.fill();

      // Subtle outer echo ring when active
      if (currentState !== 'idle') {
        ctx.save();
        ctx.strokeStyle =
          currentState === 'listening'
            ? 'rgba(56, 189, 248, 0.28)'
            : currentState === 'thinking'
              ? 'rgba(167, 139, 250, 0.28)'
              : 'rgba(245, 158, 11, 0.32)';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(cx, cy, baseR + 20 + smoothLevel * 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Draw 3 layered harmonic color membranes
      const layers = [
        {
          amp: currentState === 'idle' ? 3 : 6 + smoothLevel * 11,
          freqA: 3,
          freqB: 5,
          speed: 1.0,
          phase: 0,
          c1: currentState === 'listening' ? '#38BDF8' : '#F59E0B',
          c2: currentState === 'listening' ? '#10B981' : '#FB7185',
          alpha: 0.72,
        },
        {
          amp: currentState === 'idle' ? 2.5 : 5 + smoothLevel * 9,
          freqA: 4,
          freqB: 2,
          speed: -1.3,
          phase: 2.1,
          c1: currentState === 'thinking' ? '#A78BFA' : '#38BDF8',
          c2: '#F59E0B',
          alpha: 0.56,
        },
        {
          amp: currentState === 'idle' ? 2 : 4 + smoothLevel * 7,
          freqA: 5,
          freqB: 3,
          speed: 1.6,
          phase: 4.2,
          c1: '#10B981',
          c2: '#A78BFA',
          alpha: 0.45,
        },
      ];

      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      for (const layer of layers) {
        const steps = 96;
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const theta = (i / steps) * Math.PI * 2;
          const wave =
            Math.sin(theta * layer.freqA + t * layer.speed + layer.phase) *
              layer.amp +
            Math.cos(theta * layer.freqB - t * layer.speed * 0.8) *
              (layer.amp * 0.55);
          const r = baseR + wave;
          const x = cx + Math.cos(theta) * r;
          const y = cy + Math.sin(theta) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();

        const ox = Math.cos(t * layer.speed) * 28;
        const oy = Math.sin(t * layer.speed) * 28;
        const grad = ctx.createLinearGradient(
          cx - baseR + ox,
          cy - baseR + oy,
          cx + baseR - ox,
          cy + baseR - oy
        );
        grad.addColorStop(0, layer.c1);
        grad.addColorStop(1, layer.c2);

        ctx.globalAlpha = layer.alpha;
        ctx.fillStyle = grad;
        ctx.fill();
      }

      ctx.restore();

      // Inner luminous core highlight
      const coreGrad = ctx.createRadialGradient(
        cx - baseR * 0.22,
        cy - baseR * 0.24,
        4,
        cx,
        cy,
        baseR * 0.85
      );
      coreGrad.addColorStop(0, 'rgba(255, 255, 255, 0.42)');
      coreGrad.addColorStop(0.4, 'rgba(255, 255, 255, 0.08)');
      coreGrad.addColorStop(1, 'rgba(5, 7, 11, 0)');

      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 0.85, 0, Math.PI * 2);
      ctx.fill();

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className="relative group focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/70 rounded-full cursor-pointer transition-transform duration-200 active:scale-95"
    >
      <canvas
        ref={canvasRef}
        className="w-[290px] h-[290px] sm:w-[340px] sm:h-[340px] block"
      />
    </button>
  );
}
