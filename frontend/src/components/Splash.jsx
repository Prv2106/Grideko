import { useState } from "react";

/**
 * Launch splash: the logo mark settles in, then the splash fades to reveal the app.
 * It unmounts when its own fade-out ends. Skipped when animations are off.
 */
export default function Splash() {
  const [visible, setVisible] = useState(() => localStorage.getItem("grideko.animations") !== "false");
  if (!visible) return null;
  return (
    <div
      className="splash"
      aria-hidden="true"
      // The logo's animation bubbles here too: only the backdrop's own fade-out ends the splash.
      onAnimationEnd={(event) => { if (event.target === event.currentTarget) setVisible(false); }}
    >
      <img className="splash-logo" src="/logo-mark.png" alt="" />
    </div>
  );
}
