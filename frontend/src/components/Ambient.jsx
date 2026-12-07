import { memo, useEffect, useState } from "react";

// Where the blurred cards float: left %, top %, size (vmax), drift period (s), tilt (deg).
const SPOTS = [
  [6, 4, 44, 46, -9],
  [58, -4, 48, 58, 11],
  [28, 48, 52, 64, 5],
  [74, 56, 42, 52, -13],
  [-8, 62, 40, 70, 15],
];

// The room behind the open binder is lit by its own cards: the current spread, hugely blurred, drifting slowly.
// Turning the page cross-fades to the new spread's colors; the cover color is the base light.
function Ambient({ urls, color }) {
  const signature = urls.slice(0, SPOTS.length).join("\n");
  const [layers, setLayers] = useState(() => [{ id: 0, signature }]);

  useEffect(() => {
    setLayers((previous) => (previous.at(-1).signature === signature
      ? previous
      : [...previous.slice(-1), { id: previous.at(-1).id + 1, signature }]));
  }, [signature]);

  return (
    <div className="ambient" aria-hidden="true" style={{ "--ambient-color": color }}>
      {layers.map((layer) => (
        <div
          key={layer.id}
          className="ambient-layer"
          onAnimationEnd={(event) => {
            // Once the newest spread has faded in, the ones under it can go.
            if (event.target === event.currentTarget) setLayers((previous) => previous.filter((item) => item.id >= layer.id));
          }}
        >
          {layer.signature && layer.signature.split("\n").map((url, index) => {
            const [x, y, size, period, tilt] = SPOTS[index];
            return (
              <img
                key={url}
                src={url}
                alt=""
                decoding="async"
                style={{ "--x": `${x}%`, "--y": `${y}%`, "--size": `${size}vmax`, "--period": `${period}s`, "--tilt": `${tilt}deg` }}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}

export default memo(Ambient);
