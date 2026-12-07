import { useLayoutEffect, useRef } from "react";
import { LAMP_AXES, approach, beamPoints, lampAngle, moteLight, spotTarget } from "../utils/spots.js";

const MOTES = 110;

/**
 * Gallery lighting over the shelf wall: a night layer with a hole where each lamp points, a warm pool in each
 * hole, the cones of light and (when `live`) dust drifting through them. The spots close in on whatever matches
 * `aimAt` under the pointer or keyboard focus. Live, they also chase the pointer and sweep when it rests;
 * otherwise they stay still and only jump to the aimed element. Styles write straight to the DOM, so React never
 * re-renders per frame.
 */
export default function Spotlights({ aimAt, live }) {
  const rootRef = useRef(null);
  const nightRef = useRef(null);
  const warmRef = useRef(null);
  const canvasRef = useRef(null);
  const beamRefs = useRef([]);
  const lampRefs = useRef([]);

  // A layout effect, so the first frame is already lit, never fully dark.
  useLayoutEffect(() => {
    const root = rootRef.current;
    const pointer = live ? { x: 0, y: 0, t: -Infinity } : null;
    let aimed = null;
    const spots = LAMP_AXES.map((_, i) => spotTarget(i, { width: root.clientWidth, height: root.clientHeight }));
    const motes = live
      ? Array.from({ length: MOTES }, () => ({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.6, v: 0.0025 + Math.random() * 0.006, p: Math.random() * 6 }))
      : [];
    const canvas = canvasRef.current;
    const ctx = live ? canvas.getContext("2d") : null;

    function frame(now, dt) {
      const box = root.getBoundingClientRect();
      // A binder dragged to another shelf leaves its old button detached: aim at nothing until the next pointerover.
      const rect = aimed?.isConnected && aimed.getBoundingClientRect();
      const scene = {
        width: box.width,
        height: box.height,
        now,
        pointer: pointer && { x: pointer.x - box.left, y: pointer.y - box.top, t: pointer.t },
        focus: rect && { left: rect.left - box.left, top: rect.top - box.top, width: rect.width, height: rect.height },
      };
      spots.forEach((spot, i) => {
        approach(spot, spotTarget(i, scene), dt, i);
        const at = `${spot.x}px ${spot.y}px`;
        nightRef.current.style.setProperty(`--m${i + 1}`, `radial-gradient(ellipse ${spot.rx}px ${spot.ry}px at ${at}, transparent 35%, #000 100%)`);
        warmRef.current.style.setProperty(`--g${i + 1}`, `radial-gradient(ellipse ${spot.rx * 0.9}px ${spot.ry * 0.9}px at ${at}, rgba(255, 214, 160, 0.32), transparent 70%)`);
        beamRefs.current[i].setAttribute("points", beamPoints(i, spot, box.width));
        lampRefs.current[i].style.transform = `rotate(${lampAngle(i, spot, box.width)}deg)`;
      });
      if (!live) return;
      ctx.clearRect(0, 0, box.width, box.height);
      for (const mote of motes) {
        mote.y -= (mote.v * dt) / 1000;
        if (mote.y < 0) mote.y = 1;
        const x = (mote.x + Math.sin(now / 4000 + mote.p) * 0.01) * box.width;
        const y = mote.y * box.height;
        const light = moteLight(x, y, spots, box.width);
        if (light < 0.02) continue;
        ctx.fillStyle = `rgba(255, 236, 200, ${light * 0.6})`;
        ctx.beginPath();
        ctx.arc(x, y, mote.r, 0, 7);
        ctx.fill();
      }
    }

    const still = () => frame(0, Infinity);
    const resize = () => {
      if (!live) return still();
      // Backing store at device resolution, drawing in CSS pixels: sharp dust on high-density screens.
      const scale = window.devicePixelRatio;
      canvas.width = root.clientWidth * scale;
      canvas.height = root.clientHeight * scale;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
    };
    const aim = (event) => {
      aimed = event.target.closest(aimAt);
      if (!live) still();
    };
    const move = (event) => { pointer.x = event.clientX; pointer.y = event.clientY; pointer.t = performance.now(); };

    resize();
    still();
    window.addEventListener("resize", resize);
    window.addEventListener("pointerover", aim);
    window.addEventListener("focusin", aim);
    let raf = 0;
    if (live) {
      window.addEventListener("pointermove", move, { passive: true });
      let last = performance.now();
      raf = requestAnimationFrame(function loop(now) {
        frame(now, Math.min(64, now - last));
        last = now;
        raf = requestAnimationFrame(loop);
      });
    } else {
      // The wall scrolls under still lights: keep them on the aimed binder.
      window.addEventListener("scroll", still, true);
    }
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointerover", aim);
      window.removeEventListener("focusin", aim);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("scroll", still, true);
    };
  }, [aimAt, live]);

  return (
    <div ref={rootRef} className="spotlights" aria-hidden="true">
      {live && <canvas ref={canvasRef} className="spot-motes" data-testid="spot-motes" />}
      <div ref={nightRef} className="spot-night" />
      <div ref={warmRef} className="spot-warm" />
      <svg className="spot-beams">
        <defs>
          <linearGradient id="spot-beam" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffe9c4" stopOpacity="0.2" />
            <stop offset="1" stopColor="#ffe9c4" stopOpacity="0.02" />
          </linearGradient>
          <filter id="spot-soft"><feGaussianBlur stdDeviation="14" /></filter>
        </defs>
        {LAMP_AXES.map((axis, i) => (
          <polygon key={axis} ref={(el) => { beamRefs.current[i] = el; }} fill="url(#spot-beam)" filter="url(#spot-soft)" />
        ))}
      </svg>
      {LAMP_AXES.map((axis, i) => (
        <span key={axis} ref={(el) => { lampRefs.current[i] = el; }} className="spot-lamp" style={{ left: `${axis * 100}%` }} />
      ))}
    </div>
  );
}
