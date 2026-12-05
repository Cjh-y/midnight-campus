import * as THREE from "three";

export type RNG = () => number;

export function mulberry32(seed: number): RNG {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(size: number, h = size): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  return [canvas, ctx];
}

function finish(
  canvas: HTMLCanvasElement,
  opts: { srgb?: boolean; repeat?: boolean } = {}
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = opts.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function speckle(
  ctx: CanvasRenderingContext2D,
  rng: RNG,
  count: number,
  size: number,
  colors: string[],
  alpha = 0.3
) {
  for (let i = 0; i < count; i++) {
    ctx.globalAlpha = alpha * (0.25 + rng() * 0.75);
    ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
    const s = 0.5 + rng() * size;
    ctx.fillRect(rng() * ctx.canvas.width, rng() * ctx.canvas.height, s, s);
  }
  ctx.globalAlpha = 1;
}

function softStain(
  ctx: CanvasRenderingContext2D,
  rng: RNG,
  x: number,
  y: number,
  radius: number,
  color: string,
  alpha: number
) {
  const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
  grad.addColorStop(0, color.replace("ALPHA", String(alpha)));
  grad.addColorStop(0.58, color.replace("ALPHA", String(alpha * 0.6)));
  grad.addColorStop(1, color.replace("ALPHA", "0"));
  ctx.fillStyle = grad;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

/* ------------------------------------------------------------------ */
/* Surfaces                                                            */
/* ------------------------------------------------------------------ */

export function floorTileTextures(seed = 11) {
  const rng = mulberry32(seed);
  const size = 1024;
  const [c, ctx] = makeCanvas(size);
  const [b, bctx] = makeCanvas(size);

  ctx.fillStyle = "#6d6d68";
  ctx.fillRect(0, 0, size, size);

  const cells = 4;
  const cell = size / cells;
  const cols = ["#77766f", "#70716c", "#6a6b66", "#73726c", "#666862"];
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      const shade = cols[Math.floor(rng() * cols.length)];
      ctx.fillStyle = shade;
      ctx.fillRect(x * cell + 3, y * cell + 3, cell - 6, cell - 6);
      ctx.globalAlpha = 0.09;
      for (let k = 0; k < 22; k++) {
        ctx.fillStyle = rng() > 0.5 ? "#ffffff" : "#171918";
        const sw = 6 + rng() * 55;
        ctx.fillRect(x * cell + rng() * cell, y * cell + rng() * cell, sw, 0.5 + rng() * 2);
      }
      ctx.globalAlpha = 1;
    }
  }

  for (let i = 0; i < 36; i++) {
    const x = rng() * size;
    const y = rng() * size;
    softStain(
      ctx,
      rng,
      x,
      y,
      12 + rng() * 85,
      rng() > 0.6 ? "rgba(30,33,30,ALPHA)" : "rgba(104,88,63,ALPHA)",
      0.04 + rng() * 0.13
    );
  }

  for (let i = 0; i < 9; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 25 + rng() * 80;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, "rgba(18,24,24,0.25)");
    g.addColorStop(0.65, "rgba(18,24,24,0.10)");
    g.addColorStop(1, "rgba(18,24,24,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // grout
  ctx.strokeStyle = "rgba(23,25,24,0.78)";
  ctx.lineWidth = 4;
  for (let i = 0; i <= cells; i++) {
    const p = i * cell;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // fine scratches
  for (let i = 0; i < 100; i++) {
    ctx.strokeStyle = `rgba(220,220,210,${0.015 + rng() * 0.035})`;
    ctx.lineWidth = 0.6;
    const x = rng() * size;
    const y = rng() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + rng() * 60 - 30, y + rng() * 10 - 5);
    ctx.stroke();
  }

  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, size, size);
  bctx.strokeStyle = "#242424";
  bctx.lineWidth = 5;
  for (let i = 0; i <= cells; i++) {
    const p = i * cell;
    bctx.beginPath();
    bctx.moveTo(p, 0);
    bctx.lineTo(p, size);
    bctx.stroke();
    bctx.beginPath();
    bctx.moveTo(0, p);
    bctx.lineTo(size, p);
    bctx.stroke();
  }
  speckle(bctx, rng, 1600, 1.4, ["#666666", "#969696", "#b0b0b0"], 0.4);

  return {
    map: finish(c),
    bumpMap: finish(b, { srgb: false }),
  };
}

export function wallTextures(seed = 8) {
  const rng = mulberry32(seed);
  const size = 512;
  const [c, ctx] = makeCanvas(size);
  const [r, rctx] = makeCanvas(size);
  const [b, bctx] = makeCanvas(size);

  ctx.fillStyle = "#aaa99f";
  ctx.fillRect(0, 0, size, size);
  const gradient = ctx.createLinearGradient(0, 0, 0, size);
  gradient.addColorStop(0, "rgba(255,255,255,0.08)");
  gradient.addColorStop(1, "rgba(50,52,46,0.14)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 30; i++) {
    softStain(
      ctx,
      rng,
      rng() * size,
      rng() * size,
      18 + rng() * 100,
      rng() > 0.5 ? "rgba(70,68,57,ALPHA)" : "rgba(48,56,52,ALPHA)",
      0.035 + rng() * 0.11
    );
  }

  // lower wall grime
  const grad = ctx.createLinearGradient(0, size * 0.72, 0, size);
  grad.addColorStop(0, "rgba(50,52,45,0)");
  grad.addColorStop(1, "rgba(34,37,32,0.28)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, size * 0.7, size, size * 0.3);

  for (let i = 0; i < 26; i++) {
    const x = rng() * size;
    const y = rng() * size * 0.5;
    ctx.strokeStyle = `rgba(57,55,47,${0.06 + rng() * 0.13})`;
    ctx.lineWidth = 1 + rng() * 1.3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + rng() * 5, y + 15, x - rng() * 6, y + 28, x + rng() * 8, y + 45 + rng() * 40);
    ctx.stroke();
  }

  speckle(ctx, rng, 900, 1.3, ["#8c8b82", "#b8b7ae", "#77786f"], 0.18);

  rctx.fillStyle = "#b8b8b8";
  rctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 38; i++) {
    softStain(rctx, rng, rng() * size, rng() * size, 12 + rng() * 70, "rgba(130,130,130,ALPHA)", 0.2);
  }
  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, size, size);
  speckle(bctx, rng, 2400, 1.2, ["#6b6b6b", "#999999", "#b2b2b2"], 0.25);

  return {
    map: finish(c),
    roughnessMap: finish(r, { srgb: false }),
    bumpMap: finish(b, { srgb: false }),
  };
}

export function concreteTextures(seed = 14) {
  const rng = mulberry32(seed);
  const size = 512;
  const [c, ctx] = makeCanvas(size);
  const [b, bctx] = makeCanvas(size);

  ctx.fillStyle = "#5a5b56";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 1800; i++) {
    ctx.globalAlpha = 0.03 + rng() * 0.08;
    ctx.fillStyle = rng() > 0.5 ? "#9b9b92" : "#30322e";
    ctx.fillRect(rng() * size, rng() * size, 0.5 + rng() * 2.2, 0.5 + rng() * 2.2);
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 24; i++) {
    softStain(
      ctx,
      rng,
      rng() * size,
      rng() * size,
      15 + rng() * 80,
      rng() > 0.5 ? "rgba(33,35,31,ALPHA)" : "rgba(88,80,65,ALPHA)",
      0.05 + rng() * 0.12
    );
  }
  // hairline cracks
  for (let i = 0; i < 8; i++) {
    ctx.strokeStyle = `rgba(25,27,24,${0.12 + rng() * 0.20})`;
    ctx.lineWidth = 0.7;
    let x = rng() * size;
    let y = rng() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 8; k++) {
      x += rng() * 18 - 9;
      y += 6 + rng() * 17;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, size, size);
  speckle(bctx, rng, 3800, 1.3, ["#646464", "#a0a0a0", "#bcbcbc"], 0.24);

  return {
    map: finish(c),
    bumpMap: finish(b, { srgb: false }),
  };
}

export function woodTextures(seed = 9) {
  const rng = mulberry32(seed);
  const w = 512;
  const h = 512;
  const [c, ctx] = makeCanvas(w, h);
  const [b, bctx] = makeCanvas(w, h);

  ctx.fillStyle = "#674831";
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 130; i++) {
    const y = rng() * h;
    ctx.strokeStyle = `rgba(${rng() > 0.5 ? "38,24,14" : "140,102,71"},${0.05 + rng() * 0.18})`;
    ctx.lineWidth = 0.5 + rng() * 2.4;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= w; x += 32) {
      ctx.lineTo(x, y + Math.sin(x * 0.02 + i) * (2 + rng() * 4) + (rng() - 0.5) * 2);
    }
    ctx.stroke();
  }
  // wear along edges
  for (let i = 0; i < 12; i++) {
    softStain(ctx, rng, rng() * w, rng() * h, 8 + rng() * 32, "rgba(33,26,20,ALPHA)", 0.1);
  }
  for (let i = 0; i < 60; i++) {
    ctx.strokeStyle = `rgba(185,163,132,${0.025 + rng() * 0.07})`;
    ctx.lineWidth = 0.5;
    const x = rng() * w;
    const y = rng() * h;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + rng() * 30, y + (rng() - 0.5) * 3);
    ctx.stroke();
  }

  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) {
    const y = rng() * h;
    bctx.strokeStyle = `rgba(${rng() > 0.5 ? "60,60,60" : "150,150,150"},${0.2 + rng() * 0.3})`;
    bctx.lineWidth = 1;
    bctx.beginPath();
    bctx.moveTo(0, y);
    bctx.lineTo(w, y + (rng() - 0.5) * 5);
    bctx.stroke();
  }

  return { map: finish(c), bumpMap: finish(b, { srgb: false }) };
}

export function ceilingTextures(seed = 21) {
  const rng = mulberry32(seed);
  const size = 512;
  const [c, ctx] = makeCanvas(size);
  ctx.fillStyle = "#a3a29a";
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = "rgba(55,57,53,0.45)";
  ctx.lineWidth = 4;
  for (let i = 0; i <= 2; i++) {
    const p = (i * size) / 2;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }
  for (let i = 0; i < 900; i++) {
    ctx.globalAlpha = 0.03 + rng() * 0.06;
    ctx.fillStyle = "#494b45";
    const x = rng() * size;
    const y = rng() * size;
    ctx.fillRect(x, y, 1 + rng() * 4, 1 + rng() * 4);
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 10; i++) {
    softStain(ctx, rng, rng() * size, rng() * size, 12 + rng() * 55, "rgba(82,66,43,ALPHA)", 0.1);
  }
  return finish(c);
}

export function metalTexture(seed = 6) {
  const rng = mulberry32(seed);
  const size = 256;
  const [c, ctx] = makeCanvas(size);
  ctx.fillStyle = "#727874";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 500; i++) {
    ctx.globalAlpha = 0.03 + rng() * 0.1;
    ctx.fillStyle = rng() > 0.5 ? "#b7bbb5" : "#313431";
    ctx.fillRect(rng() * size, rng() * size, 0.5 + rng() * 2.5, 0.5 + rng() * 1.0);
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 22; i++) {
    ctx.strokeStyle = `rgba(29,33,30,${0.07 + rng() * 0.2})`;
    ctx.lineWidth = 0.5;
    const x = rng() * size;
    const y = rng() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + rng() * 20 - 10, y + rng() * 3);
    ctx.stroke();
  }
  return finish(c);
}

/* ------------------------------------------------------------------ */
/* Signage, paper, boards                                              */
/* ------------------------------------------------------------------ */

export type SignOptions = {
  bg?: string;
  fg?: string;
  sub?: string;
  width?: number;
  height?: number;
  font?: string;
  vertical?: boolean;
  border?: boolean;
  aged?: boolean;
};

export function signTexture(text: string, opts: SignOptions = {}) {
  const w = opts.width ?? 512;
  const h = opts.height ?? 192;
  const [c, ctx] = makeCanvas(w, h);
  const rng = mulberry32(text.length * 91 + 43);
  ctx.fillStyle = opts.bg ?? "#d5d4cc";
  ctx.fillRect(0, 0, w, h);
  if (opts.border !== false) {
    ctx.strokeStyle = opts.fg ?? "#2e3331";
    ctx.globalAlpha = 0.3;
    ctx.lineWidth = 5;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = opts.fg ?? "#303432";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = opts.font ?? `600 ${Math.floor(h * 0.36)}px "PingFang SC", "Microsoft YaHei", sans-serif`;
  ctx.fillText(text, w / 2, opts.sub ? h * 0.45 : h * 0.53);
  if (opts.sub) {
    ctx.globalAlpha = 0.55;
    ctx.font = `400 ${Math.floor(h * 0.12)}px "Arial Narrow", sans-serif`;
    ctx.letterSpacing = "4px";
    ctx.fillText(opts.sub, w / 2, h * 0.76);
  }
  if (opts.aged !== false) {
    for (let i = 0; i < 18; i++) {
      softStain(ctx, rng, rng() * w, rng() * h, 8 + rng() * 32, "rgba(48,50,43,ALPHA)", 0.05);
    }
  }
  return finish(c);
}

export function exitSignTexture() {
  const [c, ctx] = makeCanvas(512, 160);
  ctx.fillStyle = "#154f35";
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = "rgba(190,240,200,0.16)";
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 8, 496, 144);
  ctx.fillStyle = "#d8f3d9";
  ctx.font = '600 72px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("安全出口", 272, 80);
  // running man
  ctx.strokeStyle = "#d8f3d9";
  ctx.lineWidth = 6;
  ctx.fillStyle = "#d8f3d9";
  ctx.beginPath();
  ctx.arc(61, 43, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(57, 59);
  ctx.lineTo(70, 92);
  ctx.lineTo(94, 113);
  ctx.moveTo(67, 78);
  ctx.lineTo(98, 77);
  ctx.moveTo(69, 92);
  ctx.lineTo(48, 124);
  ctx.stroke();
  return finish(c);
}

export function chalkboardTexture(chalkLines: string[], dirty = true) {
  const w = 1536;
  const h = 768;
  const [c, ctx] = makeCanvas(w, h);
  const rng = mulberry32(983 + chalkLines.length);
  ctx.fillStyle = "#1b2924";
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 60; i++) {
    softStain(
      ctx,
      rng,
      rng() * w,
      rng() * h,
      30 + rng() * 230,
      rng() > 0.5 ? "rgba(169,186,171,ALPHA)" : "rgba(5,10,8,ALPHA)",
      0.012 + rng() * 0.04
    );
  }
  // erased streaks
  if (dirty) {
    for (let i = 0; i < 28; i++) {
      ctx.save();
      ctx.globalAlpha = 0.018 + rng() * 0.05;
      ctx.strokeStyle = "#c1cfc5";
      ctx.lineWidth = 10 + rng() * 45;
      ctx.lineCap = "round";
      const x = rng() * w;
      const y = rng() * h;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + 120, y - 25, x + 200, y + 35, x + 340, y + 2);
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.fillStyle = "rgba(223,231,220,0.8)";
  ctx.font = '400 52px "Kaiti SC", "STKaiti", "Songti SC", serif';
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  const positions = [
    [110, 118],
    [780, 135],
    [135, 333],
    [767, 560],
  ];
  chalkLines.forEach((line, i) => {
    const p = positions[i % positions.length];
    ctx.save();
    ctx.translate(p[0] + (i >= 4 ? 80 : 0), p[1]);
    ctx.rotate((rng() - 0.5) * 0.025);
    ctx.fillText(line, 0, 0);
    ctx.restore();
  });
  return finish(c);
}

export function posterTexture(
  kind: "safety" | "missing" | "exam" | "club" | "notice",
  seed = 4
) {
  const w = 512;
  const h = 720;
  const [c, ctx] = makeCanvas(w, h);
  const rng = mulberry32(seed + kind.length * 13);
  const palettes = {
    safety: ["#d8d2c2", "#6c201c", "#26362d"],
    missing: ["#ded8c8", "#8e241d", "#292622"],
    exam: ["#c9c3b5", "#283231", "#7d2f24"],
    club: ["#aeb1a4", "#263a34", "#9d7032"],
    notice: ["#cbc2ad", "#30322d", "#73352a"],
  } as const;
  const [bg, accent, ink] = palettes[kind];
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = accent;

  if (kind === "missing") {
    ctx.fillRect(0, 0, w, 17);
    ctx.fillRect(0, h - 17, w, 17);
    ctx.fillStyle = ink;
    ctx.font = '700 43px "Songti SC", serif';
    ctx.textAlign = "center";
    ctx.fillText("寻 人 启 事", w / 2, 83);
    ctx.font = '400 14px "Arial Narrow", sans-serif';
    ctx.letterSpacing = "4px";
    ctx.fillText("MISSING PERSON", w / 2, 110);
    // photo placeholder
    const gx = 120;
    const gy = 158;
    ctx.fillStyle = "#8f938b";
    ctx.fillRect(gx, gy, 272, 326);
    ctx.fillStyle = "#737771";
    ctx.fillRect(gx + 20, gy + 20, 232, 286);
    ctx.fillStyle = "rgba(31,34,31,0.36)";
    ctx.beginPath();
    ctx.arc(w / 2, gy + 138, 67, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(w / 2, gy + 286, 98, 88, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.font = '500 40px "Songti SC", serif';
    ctx.letterSpacing = "10px";
    ctx.fillText("林 夏", w / 2, 552);
    ctx.font = '400 18px "Songti SC", serif';
    ctx.letterSpacing = "2px";
    ctx.fillText("女 · 17 岁 · 高二（3）班", w / 2, 589);
    ctx.font = '400 15px "Songti SC", serif';
    ctx.fillText("最后见于 2016 年 11 月 3 日 凌晨", w / 2, 622);
    ctx.fillText("如有线索，请联系校保卫处", w / 2, 647);
    ctx.strokeStyle = "rgba(96,32,27,0.5)";
    ctx.lineWidth = 3;
    ctx.strokeRect(15, 15, w - 30, h - 30);
  } else if (kind === "safety") {
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, w, 116);
    ctx.fillStyle = "#e3ded1";
    ctx.font = '600 42px "PingFang SC", sans-serif';
    ctx.textAlign = "center";
    ctx.fillText("校园安全 人人有责", w / 2, 72);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(w / 2, 276, 102, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.font = '700 106px "Arial", sans-serif';
    ctx.fillText("119", w / 2, 312);
    ctx.font = '500 28px "Songti SC", serif';
    ctx.fillStyle = ink;
    ctx.fillText("发现火情  请立即报告", w / 2, 438);
    ctx.font = '400 19px "Songti SC", serif';
    ctx.fillText("保持冷静 · 有序疏散 · 切勿乘坐电梯", w / 2, 491);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = `rgba(38,54,45,${0.1 + rng() * 0.12})`;
      ctx.fillRect(55, 540 + i * 18, 170 + rng() * 230, 2);
    }
    ctx.strokeStyle = "rgba(53,57,50,0.2)";
    ctx.strokeRect(20, 20, w - 40, h - 40);
  } else if (kind === "exam") {
    ctx.fillStyle = ink;
    ctx.font = '600 35px "Songti SC", serif';
    ctx.textAlign = "center";
    ctx.fillText("高二年级 期中考试安排", w / 2, 78);
    ctx.strokeStyle = "rgba(48,50,45,0.25)";
    ctx.beginPath();
    ctx.moveTo(45, 106);
    ctx.lineTo(w - 45, 106);
    ctx.stroke();
    ctx.textAlign = "left";
    ctx.font = '400 17px "Songti SC", serif';
    const rows = [
      ["11月07日", "上午 08:00", "语文", "教学楼 2F"],
      ["11月07日", "下午 14:30", "数学", "教学楼 2F"],
      ["11月08日", "上午 08:00", "英语", "教学楼 3F"],
      ["11月08日", "下午 14:30", "理综", "实验楼"],
    ];
    rows.forEach((row, i) => {
      const y = 158 + i * 94;
      ctx.fillStyle = "rgba(255,255,255,0.15)";
      ctx.fillRect(42, y, w - 84, 68);
      ctx.fillStyle = ink;
      ctx.font = '400 15px "Songti SC", serif';
      ctx.fillText(row[0], 58, y + 29);
      ctx.fillText(row[1], 166, y + 29);
      ctx.fillText(row[2], 322, y + 29);
      ctx.fillText(row[3], 58, y + 55);
    });
    ctx.fillStyle = accent;
    ctx.font = '600 17px "Songti SC", serif';
    ctx.fillText("诚信考试 · 拒绝舞弊", w / 2, 608);
    ctx.textAlign = "center";
    ctx.font = '400 12px "Songti SC", serif';
    ctx.fillStyle = "rgba(48,50,45,0.6)";
    ctx.fillText("教务处 · 2016", w / 2, 650);
  } else if (kind === "club") {
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, w, 205);
    ctx.fillStyle = "#ddd8ca";
    ctx.textAlign = "center";
    ctx.font = '600 49px "Songti SC", serif';
    ctx.fillText("文学社", w / 2, 93);
    ctx.font = '400 16px "Arial Narrow", sans-serif';
    ctx.letterSpacing = "7px";
    ctx.fillText("LITERATURE CLUB", w / 2, 133);
    ctx.font = '400 20px "Songti SC", serif';
    ctx.fillText("每周三 · 18:30 · 图书馆三层", w / 2, 175);
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(48,50,45,0.8)";
    ctx.font = '400 21px "Kaiti SC", serif';
    ctx.fillText("“我们写下的话，", 55, 290);
    ctx.fillText("会不会有人记得？”", 55, 329);
    ctx.font = '400 13px "Songti SC", serif';
    ctx.fillStyle = "rgba(48,50,45,0.5)";
    ctx.fillText("——《夜航》创刊号", 235, 366);
    ctx.strokeStyle = "rgba(48,50,45,0.2)";
    ctx.beginPath();
    ctx.moveTo(55, 407);
    ctx.lineTo(w - 55, 407);
    ctx.stroke();
    ctx.fillStyle = "rgba(48,50,45,0.7)";
    ctx.font = '400 15px "Songti SC", serif';
    ctx.fillText("本期主题：雨夜、钟楼与未寄出的信", 55, 452);
    ctx.fillText("欢迎所有喜欢文字的同学参加。", 55, 485);
    ctx.fillStyle = "rgba(255,255,255,0.15)";
    ctx.fillRect(55, 532, w - 110, 88);
    ctx.fillStyle = "rgba(48,50,45,0.55)";
    ctx.font = '400 12px "Songti SC", serif';
    ctx.fillText("—— 文学社 宣传部", 290, 660);
  } else {
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, w, 115);
    ctx.fillStyle = "#ded8c8";
    ctx.textAlign = "center";
    ctx.font = '600 40px "Songti SC", serif';
    ctx.fillText("通 知", w / 2, 73);
    ctx.textAlign = "left";
    ctx.fillStyle = ink;
    ctx.font = '400 19px "Songti SC", serif';
    const lines = [
      "因线路检修，教学楼一层东侧走廊",
      "将于本周五 22:00 后断电。",
      "请各班级提前关闭多媒体设备。",
      "",
      "夜间请勿在楼内逗留。",
      "",
      "特此通知。",
    ];
    lines.forEach((line, i) => {
      ctx.fillText(line, 62, 170 + i * 43);
    });
    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(48,50,45,0.6)";
    ctx.font = '400 15px "Songti SC", serif';
    ctx.fillText("总务处", w - 70, 525);
    ctx.fillText("2016年10月28日", w - 70, 552);
    ctx.strokeStyle = "rgba(118,43,33,0.6)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(390, 610, 43, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "rgba(118,43,33,0.6)";
    ctx.font = '400 14px "Songti SC", serif';
    ctx.textAlign = "center";
    ctx.fillText("已张贴", 390, 615);
  }

  // aging
  for (let i = 0; i < 28; i++) {
    softStain(
      ctx,
      rng,
      rng() * w,
      rng() * h,
      8 + rng() * 38,
      rng() > 0.6 ? "rgba(74,55,37,ALPHA)" : "rgba(35,38,32,ALPHA)",
      0.03 + rng() * 0.08
    );
  }
  ctx.globalAlpha = 0.06;
  ctx.fillStyle = "#fff";
  for (let i = 0; i < 100; i++) {
    ctx.fillRect(rng() * w, rng() * h, 1, 1);
  }
  ctx.globalAlpha = 1;
  return finish(c);
}

export function paperTexture(seed = 17) {
  const rng = mulberry32(seed);
  const size = 256;
  const [c, ctx] = makeCanvas(size);
  ctx.fillStyle = "#cbc4b0";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 22; i++) {
    softStain(ctx, rng, rng() * size, rng() * size, 5 + rng() * 28, "rgba(95,78,53,ALPHA)", 0.05);
  }
  ctx.strokeStyle = "rgba(79,86,88,0.17)";
  ctx.lineWidth = 0.8;
  for (let i = 0; i < 7; i++) {
    const y = 42 + i * 28;
    ctx.beginPath();
    ctx.moveTo(20, y);
    ctx.lineTo(size - 20, y);
    ctx.stroke();
  }
  return finish(c);
}

export function windowGrimeTexture() {
  const rng = mulberry32(33);
  const size = 512;
  const [c, ctx] = makeCanvas(size);
  ctx.clearRect(0, 0, size, size);
  for (let i = 0; i < 160; i++) {
    ctx.globalAlpha = 0.02 + rng() * 0.08;
    ctx.fillStyle = rng() > 0.5 ? "#c4c4b6" : "#3d413d";
    const x = rng() * size;
    const y = rng() * size;
    ctx.beginPath();
    ctx.ellipse(x, y, 1 + rng() * 7, 1 + rng() * 2, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  // rain streaks
  ctx.globalAlpha = 0.15;
  for (let i = 0; i < 24; i++) {
    const x = rng() * size;
    ctx.strokeStyle = "rgba(210,220,216,0.6)";
    ctx.lineWidth = 0.6 + rng() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, 10);
    ctx.bezierCurveTo(x + 4, 150, x - 3, 300, x + 5, 500);
    ctx.stroke();
  }
  return finish(c);
}

export function radialGlowTexture(inner = "#e8e2c9", outer = "rgba(232,226,201,0)") {
  const [c, ctx] = makeCanvas(128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, inner);
  g.addColorStop(0.18, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return finish(c);
}

export function lightConeTexture() {
  const [c, ctx] = makeCanvas(256, 512);
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, "rgba(255,255,255,0.0)");
  g.addColorStop(0.12, "rgba(255,255,255,0.16)");
  g.addColorStop(0.6, "rgba(255,255,255,0.055)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 512);
  // horizontal dissolve
  const gx = ctx.createLinearGradient(0, 0, 256, 0);
  gx.addColorStop(0, "rgba(0,0,0,1)");
  gx.addColorStop(0.25, "rgba(0,0,0,0)");
  gx.addColorStop(0.75, "rgba(0,0,0,0)");
  gx.addColorStop(1, "rgba(0,0,0,1)");
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = gx;
  ctx.fillRect(0, 0, 256, 512);
  return finish(c);
}

export function photoTexture() {
  const [c, ctx] = makeCanvas(512, 640);
  const rng = mulberry32(86);
  ctx.fillStyle = "#d3ccb8";
  ctx.fillRect(0, 0, 512, 640);
  ctx.fillStyle = "#82867b";
  ctx.fillRect(32, 32, 448, 470);
  const g = ctx.createLinearGradient(0, 32, 0, 502);
  g.addColorStop(0, "#9a9d91");
  g.addColorStop(0.5, "#707670");
  g.addColorStop(1, "#4d5450");
  ctx.fillStyle = g;
  ctx.fillRect(32, 32, 448, 470);
  // building silhouette
  ctx.fillStyle = "rgba(46,51,48,0.7)";
  ctx.fillRect(70, 196, 372, 265);
  ctx.fillStyle = "rgba(132,143,138,0.26)";
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 5; col++) {
      ctx.fillRect(95 + col * 68, 220 + row * 72, 40, 42);
    }
  }
  // two girls
  ctx.fillStyle = "rgba(31,34,32,0.8)";
  ctx.beginPath();
  ctx.arc(200, 315, 25, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(170, 340, 60, 118);
  ctx.beginPath();
  ctx.arc(294, 305, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(267, 329, 55, 134);
  // photo border
  ctx.strokeStyle = "rgba(244,239,224,0.45)";
  ctx.lineWidth = 3;
  ctx.strokeRect(45, 45, 422, 444);
  // date stamp
  ctx.fillStyle = "rgba(227,162,70,0.75)";
  ctx.font = '400 24px monospace';
  ctx.textAlign = "right";
  ctx.fillText("2016 11 02", 447, 478);
  ctx.fillStyle = "rgba(48,48,42,0.7)";
  ctx.font = '400 22px "Kaiti SC", "Songti SC", serif';
  ctx.textAlign = "left";
  ctx.fillText("高三（3）班 秋游合影 · 后排右一：林夏", 36, 560);
  for (let i = 0; i < 30; i++) {
    softStain(ctx, rng, rng() * 512, rng() * 640, 5 + rng() * 35, "rgba(68,54,38,ALPHA)", 0.05);
  }
  return finish(c);
}

export function chalkDustTexture() {
  const [c, ctx] = makeCanvas(256);
  const rng = mulberry32(5);
  ctx.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 380; i++) {
    ctx.globalAlpha = 0.05 + rng() * 0.2;
    ctx.fillStyle = "#d9ded4";
    ctx.beginPath();
    ctx.arc(rng() * 256, rng() * 256, 0.3 + rng() * 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  return finish(c);
}

export function wallTileTextures(seed = 72) {
  const rng = mulberry32(seed);
  const size = 512;
  const [c, ctx] = makeCanvas(size);
  const [b, bctx] = makeCanvas(size);
  ctx.fillStyle = "#b9b9ab";
  ctx.fillRect(0, 0, size, size);
  const cells = 4;
  const cell = size / cells;
  const colors = ["#c0c0b3", "#b7b8ab", "#bab9ad", "#b2b4a7"];
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
      ctx.fillRect(x * cell + 2, y * cell + 2, cell - 4, cell - 4);
      const shine = ctx.createLinearGradient(x * cell, y * cell, x * cell + cell, y * cell + cell);
      shine.addColorStop(0, "rgba(255,255,255,0.08)");
      shine.addColorStop(0.5, "rgba(255,255,255,0)");
      shine.addColorStop(1, "rgba(28,33,29,0.06)");
      ctx.fillStyle = shine;
      ctx.fillRect(x * cell + 4, y * cell + 4, cell - 8, cell - 8);
    }
  }
  ctx.strokeStyle = "rgba(86,88,81,0.5)";
  ctx.lineWidth = 3;
  for (let i = 0; i <= cells; i++) {
    const p = i * cell;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }
  for (let i = 0; i < 16; i++) {
    softStain(ctx, rng, rng() * size, rng() * size, 10 + rng() * 45, "rgba(65,73,59,ALPHA)", 0.06);
  }
  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, size, size);
  bctx.strokeStyle = "#343434";
  bctx.lineWidth = 4;
  for (let i = 0; i <= cells; i++) {
    const p = i * cell;
    bctx.beginPath();
    bctx.moveTo(p, 0);
    bctx.lineTo(p, size);
    bctx.stroke();
    bctx.beginPath();
    bctx.moveTo(0, p);
    bctx.lineTo(size, p);
    bctx.stroke();
  }
  return { map: finish(c), bumpMap: finish(b, { srgb: false }) };
}

export function asphaltTextures(seed = 44) {
  const rng = mulberry32(seed);
  const size = 512;
  const [c, ctx] = makeCanvas(size);
  const [b, bctx] = makeCanvas(size);
  ctx.fillStyle = "#3d403e";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 6000; i++) {
    ctx.globalAlpha = 0.04 + rng() * 0.13;
    ctx.fillStyle = rng() > 0.5 ? "#85877f" : "#191d1b";
    ctx.fillRect(rng() * size, rng() * size, 0.5 + rng() * 2.0, 0.5 + rng() * 2.0);
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 13; i++) {
    softStain(ctx, rng, rng() * size, rng() * size, 18 + rng() * 90, "rgba(10,15,14,ALPHA)", 0.15);
  }
  for (let i = 0; i < 7; i++) {
    ctx.strokeStyle = `rgba(24,28,25,${0.15 + rng() * 0.2})`;
    ctx.lineWidth = 1;
    let x = rng() * size;
    let y = rng() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 6; k++) {
      x += rng() * 22 - 11;
      y += rng() * 18;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, size, size);
  speckle(bctx, rng, 12000, 1.4, ["#4d4d4d", "#a5a5a5", "#c0c0c0"], 0.3);
  return { map: finish(c), bumpMap: finish(b, { srgb: false }) };
}

export function grassTextures(seed = 52) {
  const rng = mulberry32(seed);
  const size = 512;
  const [c, ctx] = makeCanvas(size);
  ctx.fillStyle = "#26352a";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 3600; i++) {
    ctx.strokeStyle = `rgba(${28 + rng() * 32},${45 + rng() * 45},${31 + rng() * 30},${0.15 + rng() * 0.3})`;
    ctx.lineWidth = 0.6;
    const x = rng() * size;
    const y = rng() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + rng() * 3 - 1.5, y - 2 - rng() * 6);
    ctx.stroke();
  }
  for (let i = 0; i < 20; i++) {
    softStain(ctx, rng, rng() * size, rng() * size, 15 + rng() * 75, "rgba(10,18,12,ALPHA)", 0.08);
  }
  return finish(c);
}
