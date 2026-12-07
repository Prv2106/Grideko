// Displacement map for a liquid-glass panel: a rounded rectangle whose rim bends the backdrop inward, like the
// convex lip of a glass slab. Red and green carry the x and y displacement (128 = none), for feDisplacementMap.
export function lensMap(width, height, radius, bezel) {
  if (!(width > 0 && height > 0 && radius >= 0 && bezel > 0)) {
    throw new Error(`Invalid lens map ${width}x${height}, radius ${radius}, bezel ${bezel}`);
  }
  const data = new Uint8ClampedArray(width * height * 4);
  const r = Math.min(radius, width / 2, height / 2);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const px = x + 0.5 - width / 2;
      const py = y + 0.5 - height / 2;
      const qx = Math.abs(px) - (width / 2 - r);
      const qy = Math.abs(py) - (height / 2 - r);
      // Signed distance to the rim (negative inside) and the outward normal there.
      const distance = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
      let nx = 0;
      let ny = 0;
      if (qx > 0 && qy > 0) {
        const length = Math.hypot(qx, qy);
        nx = qx / length;
        ny = qy / length;
      } else if (qx > qy) nx = 1;
      else ny = 1;
      const depth = Math.max(0, 1 + distance / bezel) ** 2; // 1 on the rim, 0 past the bezel
      const i = (y * width + x) * 4;
      data[i] = 128 - Math.sign(px) * nx * depth * 127;
      data[i + 1] = 128 - Math.sign(py) * ny * depth * 127;
      data[i + 2] = 128;
      data[i + 3] = 255;
    }
  }
  return data;
}
