import React, { useEffect, useRef } from "react";

// Animated koi pond: a low-res scene (one pixel per glyph cell) is upscaled
// and multiplied by a static glyph mask, so every character takes the colour
// of the scene underneath it.

const TAU = Math.PI * 2;
const CELL = 6;
const GLYPHS = "o0e@a8";
const FRAME_MS = 33;
const SPINE_POINTS = 12;

const seeded = (seed) => () =>
  (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;

const WAVES = (() => {
  const random = seeded(7);
  return Array.from({ length: 10 }, (_, index) => {
    const big = index < 3;
    const wavelength = big ? [31, 23, 17][index] : 3 + random() * 6;
    const direction = big ? [0.6, 1.9, 2.8][index] : random() * TAU;
    const frequency = TAU / wavelength;
    return {
      kx: Math.cos(direction) * frequency,
      ky: Math.sin(direction) * frequency,
      speed: big ? 0.5 + index * 0.2 : 1 + random(),
      amp: big ? 1 - index * 0.2 : 0.25,
      phase: random() * TAU,
    };
  });
})();

// [x fraction, y fraction, radius, has flower]
const PADS = [
  [0.9, 0.16, 9, true],
  [0.8, 0.36, 8, false],
  [0.95, 0.47, 7, true],
  [0.72, 0.13, 5, false],
  [0.97, 0.78, 8, false],
  [0.84, 0.88, 5, false],
  [0.06, 0.8, 8, false],
  [0.17, 0.93, 5, true],
  [0.03, 0.5, 5, false],
  [0.3, 0.06, 4, false],
];

const KOI = [
  { body: "#f6efe2", patch: "#e8612a", fin: "rgba(246,200,170,0.55)", length: 26 },
  { body: "#8f9c9e", patch: "#dfe7e6", fin: "rgba(200,215,215,0.45)", length: 21 },
  { body: "#f0b030", patch: "#f7e3b0", fin: "rgba(250,220,150,0.5)", length: 17 },
];

const KOI_LANES = [0.05, 0.95, 0.06];

const makeKoi = (colors, index, width, height) => {
  const random = seeded(31 + index * 17);
  // Each koi patrols a vertical lane near a screen edge, clear of the centre content
  const lane = KOI_LANES[index] * width;
  const direction = index % 2 ? 1 : -1;
  const heading = (direction * Math.PI) / 2;
  const x = lane;
  const y = random() * height;
  const gap = colors.length / (SPINE_POINTS - 1);
  return {
    ...colors,
    heading,
    lane,
    direction,
    phase: random() * TAU,
    speed: 3 + random() * 2,
    gap,
    patches: Array.from({ length: SPINE_POINTS }, () => random() < 0.45),
    spine: Array.from({ length: SPINE_POINTS }, (_, point) => ({
      x: x - Math.cos(heading) * gap * point,
      y: y - Math.sin(heading) * gap * point,
    })),
  };
};

const stepKoi = (koi, delta, time, width, height) => {
  const head = koi.spine[0];
  const alongLane = Math.atan2(koi.direction * 25, koi.lane - head.x);
  koi.heading +=
    (Math.sin(alongLane - koi.heading) * 0.8 +
      Math.sin(time * 0.17 + koi.phase) * 0.35 +
      Math.sin(time * 0.41 + koi.phase * 1.7) * 0.25) *
    delta;
  head.x += Math.cos(koi.heading) * koi.speed * delta;
  head.y += Math.sin(koi.heading) * koi.speed * delta;

  const margin = koi.length * 1.3;
  const shiftX =
    head.x < -margin ? width + margin * 2 : head.x > width + margin ? -(width + margin * 2) : 0;
  const shiftY =
    head.y < -margin ? height + margin * 2 : head.y > height + margin ? -(height + margin * 2) : 0;

  for (let index = 0; index < koi.spine.length; index++) {
    const point = koi.spine[index];
    point.x += shiftX;
    point.y += shiftY;
    if (index === 0) continue;
    const leader = koi.spine[index - 1];
    const distance = Math.hypot(leader.x - point.x, leader.y - point.y) || 1;
    point.x = leader.x - ((leader.x - point.x) / distance) * koi.gap;
    point.y = leader.y - ((leader.y - point.y) / distance) * koi.gap;
  }
};

const disc = (context, x, y, radius) => {
  context.beginPath();
  context.arc(x, y, radius, 0, TAU);
  context.fill();
};

const drawKoi = (context, koi, time) => {
  const last = koi.spine.length - 1;
  const beat = (index) => Math.sin(time * 5 - index * 0.55 + koi.phase);
  const points = koi.spine.map((point, index) => {
    const ahead = koi.spine[Math.max(index - 1, 0)];
    const behind = koi.spine[Math.min(index + 1, last)];
    const angle = Math.atan2(ahead.y - behind.y, ahead.x - behind.x);
    const along = index / last;
    const sway = beat(index) * koi.length * 0.04 * along * along;
    return {
      x: point.x - Math.sin(angle) * sway,
      y: point.y + Math.cos(angle) * sway,
      angle,
      radius:
        koi.length * 0.1 * Math.max(0.2, Math.sin(Math.PI * Math.pow(0.12 + 0.88 * along, 0.6))),
    };
  });

  context.fillStyle = koi.fin;
  const shoulder = points[3];
  for (const side of [-1, 1]) {
    context.beginPath();
    context.ellipse(
      shoulder.x - Math.sin(shoulder.angle) * side * shoulder.radius * 1.2,
      shoulder.y + Math.cos(shoulder.angle) * side * shoulder.radius * 1.2,
      shoulder.radius * 1.3,
      shoulder.radius * 0.55,
      shoulder.angle + Math.PI - side * 0.8,
      0,
      TAU
    );
    context.fill();
  }

  const tail = points[last];
  const fan = koi.length * 0.24;
  const back = tail.angle + Math.PI + beat(last) * 0.5;
  context.beginPath();
  context.moveTo(tail.x, tail.y);
  context.lineTo(tail.x + Math.cos(back - 0.55) * fan, tail.y + Math.sin(back - 0.55) * fan);
  context.lineTo(tail.x + Math.cos(back) * fan * 0.55, tail.y + Math.sin(back) * fan * 0.55);
  context.lineTo(tail.x + Math.cos(back + 0.55) * fan, tail.y + Math.sin(back + 0.55) * fan);
  context.closePath();
  context.fill();

  context.fillStyle = "rgba(0,18,20,0.3)";
  points.forEach((point) => disc(context, point.x + 1, point.y + 1.4, point.radius));
  context.fillStyle = koi.body;
  points.forEach((point) => disc(context, point.x, point.y, point.radius));
  context.fillStyle = koi.patch;
  points.forEach(
    (point, index) => koi.patches[index] && disc(context, point.x, point.y, point.radius * 0.8)
  );
};

const drawPad = (context, [fractionX, fractionY, radius, flower], index, time, width, height) => {
  context.save();
  context.translate(
    fractionX * width + Math.sin(time * 0.4 + index) * 0.5,
    fractionY * height + Math.cos(time * 0.33 + index * 2) * 0.5
  );
  context.rotate(index * 1.9 + Math.sin(time * 0.2 + index) * 0.06);

  const leaf = () => {
    context.beginPath();
    context.moveTo(0, 0);
    context.arc(0, 0, radius, 0.22, TAU - 0.22);
    context.closePath();
  };
  context.save();
  context.translate(1, 1.5);
  context.fillStyle = "rgba(0,18,20,0.4)";
  leaf();
  context.fill();
  context.restore();

  const gradient = context.createRadialGradient(0, 0, 0, 0, 0, radius);
  gradient.addColorStop(0, "#7cc65a");
  gradient.addColorStop(1, "#2c7a36");
  context.fillStyle = gradient;
  leaf();
  context.fill();

  context.strokeStyle = "rgba(200,240,160,0.4)";
  context.lineWidth = 0.35;
  context.beginPath();
  for (let vein = 1; vein < 10; vein++) {
    const angle = 0.22 + ((TAU - 0.44) * vein) / 10;
    context.moveTo(0, 0);
    context.lineTo(Math.cos(angle) * radius * 0.92, Math.sin(angle) * radius * 0.92);
  }
  context.stroke();

  if (flower) {
    context.translate(-radius * 0.35, -radius * 0.3);
    [
      [9, radius * 0.5, "#b02f5c"],
      [7, radius * 0.33, "#e2668f"],
      [5, radius * 0.18, "#f6a9c0"],
    ].forEach(([count, reach, color], ring) => {
      context.fillStyle = color;
      for (let petal = 0; petal < count; petal++) {
        const angle = (petal / count) * TAU + ring * 0.4;
        context.beginPath();
        context.ellipse(
          Math.cos(angle) * reach * 0.55,
          Math.sin(angle) * reach * 0.55,
          reach * 0.55,
          reach * 0.26,
          angle,
          0,
          TAU
        );
        context.fill();
      }
    });
    context.fillStyle = "#f5c542";
    disc(context, 0, 0, radius * 0.09);
  }
  context.restore();
};

const WILLOW = (() => {
  const random = seeded(99);
  return Array.from({ length: 16 }, () => ({
    x: random() * 0.26,
    length: 14 + random() * 30,
    phase: random() * TAU,
  }));
})();

const drawWillow = (context, time, width) => {
  for (const strand of WILLOW) {
    for (let drop = 0, leaf = 0; drop < strand.length; drop += 1.3, leaf++) {
      const sway = Math.sin(time * 0.8 + strand.phase + drop * 0.08) * drop * 0.06;
      context.fillStyle = leaf % 3 ? "#86b33e" : "#d2c84c";
      context.fillRect(strand.x * width + sway + (leaf % 2 ? 0.5 : -0.5), drop, 0.7, 1.5);
    }
  }
};

const RIPPLE_PERIODS = [5.3, 7.1, 8.9, 11.7];

const drawRipples = (context, time, width, height) => {
  context.lineWidth = 0.5;
  RIPPLE_PERIODS.forEach((period, slot) => {
    const cycle = Math.floor(time / period);
    const age = (time % period) / period;
    const random = seeded(cycle * 131 + slot * 977 + 1);
    random();
    const x = random() * width;
    const y = random() * height;
    for (const lag of [0, 0.12]) {
      if (age < lag) continue;
      context.strokeStyle = `rgba(190,240,230,${0.4 * (1 - age)})`;
      context.beginPath();
      context.arc(x, y, (age - lag) * 16, 0, TAU);
      context.stroke();
    }
  });
};

const paintWater = (image, cols, rows, unit, time) => {
  const data = image.data;
  let offset = 0;
  for (let row = 0; row < rows; row++) {
    const y = row / unit;
    const lightY = (row / rows - 0.35) / 0.7;
    for (let col = 0; col < cols; col++, offset += 4) {
      const x = col / unit;
      const warpedX = x + 2.5 * Math.sin(y * 0.09 + time * 0.35);
      const warpedY = y + 2.5 * Math.sin(x * 0.11 - time * 0.3);
      let surface = 0;
      for (const wave of WAVES) {
        surface +=
          wave.amp *
          Math.sin(wave.kx * warpedX + wave.ky * warpedY - wave.speed * time + wave.phase);
      }
      const level = Math.max(0, Math.min(1, 0.5 + surface * 0.23));
      const lightX = (col / cols - 0.35) / 0.6;
      const light = level * (0.4 + 0.6 * Math.exp(-(lightX * lightX + lightY * lightY)));
      const glint = Math.max(0, level - 0.9) * 1400;
      data[offset] = 5 + 55 * light + glint;
      data[offset + 1] = 38 + 132 * light + glint;
      data[offset + 2] = 42 + 118 * light + glint;
      data[offset + 3] = 255;
    }
  }
};

// Ordered (Bayer) dither down to a few levels per channel for the halftone look
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const DITHER_STEP = 255 / 4;

const dither = (image, cols) => {
  const data = image.data;
  for (let offset = 0, cell = 0; offset < data.length; offset += 4, cell++) {
    const column = cell % cols;
    const row = (cell - column) / cols;
    const threshold = (BAYER[(row & 3) * 4 + (column & 3)] / 16 - 0.5) * DITHER_STEP;
    for (let channel = 0; channel < 3; channel++) {
      data[offset + channel] =
        Math.round((data[offset + channel] + threshold) / DITHER_STEP) * DITHER_STEP;
    }
  }
};

const PondBackground = () => {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas.getContext("2d");
    const scene = document.createElement("canvas");
    const sceneContext = scene.getContext("2d", { willReadFrequently: true });
    const mask = document.createElement("canvas");
    let cols, rows, unit, width, height, water, kois, frame;
    let previous = 0;

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const size = CELL * ratio;
      cols = Math.ceil(window.innerWidth / CELL);
      rows = Math.ceil(window.innerHeight / CELL);
      unit = Math.sqrt(cols * rows) / 100;
      width = cols / unit;
      height = rows / unit;
      scene.width = cols;
      scene.height = rows;
      water = sceneContext.createImageData(cols, rows);
      canvas.width = mask.width = cols * size;
      canvas.height = mask.height = rows * size;
      kois = KOI.map((colors, index) => makeKoi(colors, index, width, height));

      const maskContext = mask.getContext("2d");
      const random = seeded(3);
      maskContext.fillStyle = "#3c3c3c";
      maskContext.fillRect(0, 0, mask.width, mask.height);
      maskContext.fillStyle = "#fff";
      maskContext.font = `bold ${size * 1.2}px monospace`;
      maskContext.textAlign = "center";
      maskContext.textBaseline = "middle";
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          maskContext.fillText(
            GLYPHS[Math.floor(random() * GLYPHS.length)],
            (col + 0.5) * size,
            (row + 0.55) * size
          );
        }
      }
    };

    const render = (now) => {
      const time = now / 1000;
      const delta = Math.min(0.1, (now - previous) / 1000);
      previous = now;

      paintWater(water, cols, rows, unit, time);
      sceneContext.setTransform(1, 0, 0, 1, 0, 0);
      sceneContext.putImageData(water, 0, 0);
      sceneContext.setTransform(unit, 0, 0, unit, 0, 0);
      drawRipples(sceneContext, time, width, height);
      kois.forEach((koi) => {
        stepKoi(koi, delta, time, width, height);
        drawKoi(sceneContext, koi, time);
      });
      PADS.forEach((pad, index) => drawPad(sceneContext, pad, index, time, width, height));
      drawWillow(sceneContext, time, width);
      const pixels = sceneContext.getImageData(0, 0, cols, rows);
      dither(pixels, cols);
      sceneContext.setTransform(1, 0, 0, 1, 0, 0);
      sceneContext.putImageData(pixels, 0, 0);

      context.globalCompositeOperation = "source-over";
      context.imageSmoothingEnabled = false;
      context.drawImage(scene, 0, 0, canvas.width, canvas.height);
      context.globalCompositeOperation = "multiply";
      context.drawImage(mask, 0, 0);
    };

    const loop = (now) => {
      frame = requestAnimationFrame(loop);
      if (now - previous >= FRAME_MS) render(now);
    };

    resize();
    window.addEventListener("resize", resize);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      render(performance.now());
    } else {
      frame = requestAnimationFrame(loop);
    }
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return <canvas ref={canvasRef} className="pond-background" aria-hidden="true" />;
};

export default PondBackground;
