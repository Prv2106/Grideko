import { useState } from "react";
import { useStoredFlag } from "../hooks/useStoredFlag.js";

// Smoke puffs: horizontal offset (px), rise (px), size (px), start delay (s).
const PUFFS = [
  [-120, -180, 320, 1.25], [90, -220, 360, 1.3], [-30, -260, 420, 1.35], [160, -120, 280, 1.4],
  [-180, -80, 260, 1.45], [40, -320, 380, 1.5], [-90, -300, 300, 1.55], [120, -280, 340, 1.6],
];

/**
 * Launch splash: the logo mark pulses, then dissolves into smoke and reveals the app.
 * An SVG turbulence filter frays the logo while soft puffs rise; it unmounts when its
 * own fade-out ends. Skipped when animations are off or the system asks for reduced motion.
 */
export default function Splash() {
  const [animations] = useStoredFlag("grideko.animations", true);
  const [visible, setVisible] = useState(() => animations && !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  if (!visible) return null;
  return (
    <div
      className="splash"
      aria-hidden="true"
      // Child animations bubble here too: only the backdrop's own fade-out ends the splash.
      onAnimationEnd={(event) => { if (event.target === event.currentTarget) setVisible(false); }}
    >
      <svg width="0" height="0" style={{ position: "absolute" }}>
        <filter id="splash-smoke" x="-50%" y="-50%" width="200%" height="200%">
          <feTurbulence type="fractalNoise" baseFrequency="0.012 0.02" numOctaves="3" seed="7">
            <animate attributeName="baseFrequency" values="0.012 0.02;0.02 0.035" begin="1.2s" dur="1.3s" fill="freeze" />
          </feTurbulence>
          <feDisplacementMap in="SourceGraphic" scale="0" xChannelSelector="R" yChannelSelector="G">
            <animate attributeName="scale" values="0;180" begin="1.2s" dur="1.3s" fill="freeze" keySplines="0.4 0 0.2 1" calcMode="spline" />
          </feDisplacementMap>
        </filter>
      </svg>
      {PUFFS.map(([x, y, size, delay], index) => (
        <div
          key={index}
          className="splash-puff"
          style={{ "--puff-x": `${x}px`, "--puff-y": `${y}px`, width: size, height: size, animationDelay: `${delay}s` }}
        />
      ))}
      <img className="splash-logo" src="/logo-mark.png" alt="" />
    </div>
  );
}
