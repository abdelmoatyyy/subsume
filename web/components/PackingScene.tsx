"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { Relation } from "@/lib/relations";

export type Stage = Relation | "idle";

interface Props {
  stage: Stage;
  /** increments on every new answer, so the same verdict twice still replays */
  playKey: number;
  a: string;
  b: string;
  /** called when the boxes come to rest */
  onLanded?: () => void;
}

const INK_A = "#b8321d";
const INK_B = "#2345b0";
const W = 1, H = 0.8, T = 0.035; // box width/depth, wall height, wall thickness

/* ---------- authored textures ---------- */

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Corrugated kraft board: base colour, paper fibres and faint flute lines. */
function kraftTexture(tone: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = tone;
  g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 9) {
    g.fillStyle = "rgba(90,55,20,0.05)";
    g.fillRect(0, y, 512, 3);
  }
  const r = rng(7);
  for (let i = 0; i < 2600; i++) {
    const x = r() * 512, y = r() * 512, len = 3 + r() * 10, ang = r() * Math.PI;
    g.strokeStyle = r() > 0.5 ? "rgba(70,40,10,0.13)" : "rgba(255,235,200,0.12)";
    g.lineWidth = 0.6 + r() * 0.8;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function wrapLines(g: CanvasRenderingContext2D, text: string, max: number, lines: number) {
  const words = text.split(" ");
  const out: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (g.measureText(next).width <= max) cur = next;
    else {
      if (cur) out.push(cur);
      cur = w;
    }
  }
  if (cur) out.push(cur);
  if (out.length > lines) {
    const kept = out.slice(0, lines);
    let last = kept[lines - 1];
    while (g.measureText(`${last}…`).width > max && last.length) last = last.slice(0, -1);
    kept[lines - 1] = `${last}…`;
    return kept;
  }
  return out;
}

/** The shipping label on the front of a box: letter, term and a barcode drawn from the term. */
function drawLabel(canvas: HTMLCanvasElement, letter: string, term: string, ink: string) {
  const g = canvas.getContext("2d")!;
  const w = canvas.width, h = canvas.height;
  g.fillStyle = "#f7f4ec";
  g.fillRect(0, 0, w, h);
  g.strokeStyle = "#2a1b0f";
  g.lineWidth = 6;
  g.strokeRect(10, 10, w - 20, h - 20);
  g.fillStyle = ink;
  g.font = `800 210px "Big Shoulders Stencil Display", Impact, sans-serif`;
  g.textBaseline = "top";
  g.fillText(letter, 30, 18);
  g.fillStyle = "#2a1b0f";
  g.font = `700 22px "Archivo Variable", Arial, sans-serif`;
  g.fillText("SUBSUME  ·  TERM " + letter, 150, 34);
  g.font = `700 58px "Archivo Variable", Arial, sans-serif`;
  const lines = wrapLines(g, term || "…", w - 190, 3);
  lines.forEach((l, i) => g.fillText(l, 150, 70 + i * 64));
  const r = rng(hash(term + letter));
  let x = 34;
  while (x < w - 40) {
    const bw = 2 + Math.floor(r() * 7);
    if (r() > 0.35) g.fillRect(x, h - 78, bw, 50);
    x += bw + 2;
  }
}

/* ---------- box model ---------- */

interface Box {
  group: THREE.Group;
  labelCanvas: HTMLCanvasElement;
  labelTex: THREE.CanvasTexture;
}

function makeBox(board: THREE.Material, inside: THREE.Material, letter: string, ink: string): Box {
  const group = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    return m;
  };
  add(new THREE.BoxGeometry(W, T, W), inside, 0, T / 2, 0);
  add(new THREE.BoxGeometry(W, H, T), [board, board, board, board, board, inside] as unknown as THREE.Material, 0, H / 2, W / 2 - T / 2);
  add(new THREE.BoxGeometry(W, H, T), board, 0, H / 2, -W / 2 + T / 2);
  add(new THREE.BoxGeometry(T, H, W - 2 * T), board, W / 2 - T / 2, H / 2, 0);
  add(new THREE.BoxGeometry(T, H, W - 2 * T), board, -W / 2 + T / 2, H / 2, 0);

  // four flaps hinged on the top edges
  const flap = (axis: "x" | "z", sign: number, angle: number) => {
    const pivot = new THREE.Group();
    const len = W * 0.46;
    const geo = axis === "x" ? new THREE.BoxGeometry(W, T, len) : new THREE.BoxGeometry(len, T, W);
    const m = new THREE.Mesh(geo, board);
    m.castShadow = m.receiveShadow = true;
    if (axis === "x") {
      pivot.position.set(0, H, (sign * W) / 2);
      m.position.z = (sign * len) / 2;
      pivot.rotation.x = sign * angle;
    } else {
      pivot.position.set((sign * W) / 2, H, 0);
      m.position.x = (sign * len) / 2;
      pivot.rotation.z = -sign * angle;
    }
    pivot.add(m);
    group.add(pivot);
  };
  flap("x", 1, -0.22); // front flap folded open, clear of the label
  flap("x", -1, -1.25); // back flap stands up
  flap("z", 1, 0.3);
  flap("z", -1, 0.3);

  const labelCanvas = document.createElement("canvas");
  labelCanvas.width = 640;
  labelCanvas.height = 400;
  drawLabel(labelCanvas, letter, "", ink);
  const labelTex = new THREE.CanvasTexture(labelCanvas);
  labelTex.colorSpace = THREE.SRGBColorSpace;
  labelTex.anisotropy = 8;
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.4875), new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.55 }));
  label.position.set(0, H * 0.4, W / 2 + 0.002);
  label.receiveShadow = true;
  group.add(label);
  return { group, labelCanvas, labelTex };
}

/* ---------- choreography ---------- */

interface Pose { x: number; y: number; z: number; s: number; ry: number }
type Ease = (t: number) => number;
interface Seg { from: Pose; to: Pose; t0: number; t1: number; ease: Ease }

const outCubic: Ease = (t) => 1 - Math.pow(1 - t, 3);
const outExpo: Ease = (t) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t));
const outBounce: Ease = (t) => {
  const n = 7.5625, d = 2.75;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
  return n * (t -= 2.625 / d) * t + 0.984375;
};

const POSES: Record<Stage, { a: Pose; b: Pose }> = {
  idle: { a: { x: -1.35, y: 0, z: 0, s: 1, ry: 0.28 }, b: { x: 1.35, y: 0, z: 0, s: 1, ry: -0.28 } },
  narrower: { a: { x: 0.15, y: T * 1.55, z: 0.02, s: 0.6, ry: -0.08 }, b: { x: 0.15, y: 0, z: 0, s: 1.55, ry: -0.08 } },
  broader: { a: { x: -0.15, y: 0, z: 0, s: 1.55, ry: 0.08 }, b: { x: -0.15, y: T * 1.55, z: 0.02, s: 0.6, ry: 0.08 } },
  same: { a: { x: -0.51, y: 0, z: 0, s: 1, ry: 0 }, b: { x: 0.51, y: 0, z: 0, s: 1, ry: 0 } },
  unrelated: { a: { x: -2.05, y: 0, z: 0.35, s: 0.95, ry: 0.6 }, b: { x: 2.05, y: 0, z: -0.35, s: 0.95, ry: -0.6 } },
};

const lerp = (p: Pose, q: Pose, k: number): Pose => ({
  x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k, z: p.z + (q.z - p.z) * k,
  s: p.s + (q.s - p.s) * k, ry: p.ry + (q.ry - p.ry) * k,
});

/** Segments that take a box from its current pose to its pose in `stage`; the box that goes inside is lifted, then dropped. */
function plan(from: Pose, to: Pose, drops: boolean): Seg[] {
  if (!drops) return [{ from, to, t0: 0, t1: 0.75, ease: outExpo }];
  const hover: Pose = { ...to, y: 2.3, ry: to.ry + 0.9 };
  return [
    { from, to: hover, t0: 0, t1: 0.5, ease: outCubic },
    { from: hover, to, t0: 0.5, t1: 1.15, ease: outBounce },
  ];
}

export function PackingScene({ stage, playKey, a, b, onLanded }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ go: (s: Stage) => void; labels: (a: string, b: string) => void } | null>(null);
  const landed = useRef(onLanded);
  landed.current = onLanded;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = host.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setFailed(true);
      return;
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    el.appendChild(renderer.domElement);
    renderer.domElement.setAttribute("aria-hidden", "true");

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    scene.add(new THREE.HemisphereLight(0xfff4e2, 0x8a5a2b, 1.6));
    const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
    sun.position.set(-3, 7, 4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = sun.shadow.camera.bottom = -5;
    sun.shadow.camera.right = sun.shadow.camera.top = 5;
    sun.shadow.radius = 6;
    sun.shadow.bias = -0.0005;
    scene.add(sun);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.28, color: 0x3a2410 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const board = new THREE.MeshStandardMaterial({ map: kraftTexture("#c89257"), roughness: 0.92 });
    const inside = new THREE.MeshStandardMaterial({ map: kraftTexture("#a8723d"), roughness: 0.95 });
    const boxA = makeBox(board, inside, "A", INK_A);
    const boxB = makeBox(board, inside, "B", INK_B);
    const world = new THREE.Group();
    world.add(boxA.group, boxB.group);
    scene.add(world);

    // packing tape that binds two identical boxes
    const tape = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.006, 1.08),
      new THREE.MeshStandardMaterial({ color: 0xd9a74f, transparent: true, opacity: 0.6, roughness: 0.25, metalness: 0.05 }),
    );
    tape.position.set(0, H + 0.004, 0);
    tape.scale.set(1, 1, 0.0001);
    world.add(tape);

    const pose = { a: { ...POSES.idle.a }, b: { ...POSES.idle.b } };
    let tracks: { a: Seg[]; b: Seg[]; start: number; end: number; done: boolean; stage: Stage } = {
      a: [], b: [], start: 0, end: 0, done: true, stage: "idle",
    };
    const apply = (g: THREE.Group, p: Pose) => {
      g.position.set(p.x, p.y, p.z);
      g.scale.setScalar(p.s);
      g.rotation.y = p.ry;
    };
    const sample = (segs: Seg[], t: number, fallback: Pose): Pose => {
      if (!segs.length) return fallback;
      for (const s of segs) if (t <= s.t1) return lerp(s.from, s.to, s.ease(Math.max(0, (t - s.t0) / (s.t1 - s.t0))));
      return segs[segs.length - 1].to;
    };

    const go = (s: Stage) => {
      const to = POSES[s];
      const aIn = s === "narrower", bIn = s === "broader";
      const segA = plan({ ...pose.a }, to.a, aIn);
      const segB = plan({ ...pose.b }, to.b, bIn);
      const end = Math.max(...segA.map((x) => x.t1), ...segB.map((x) => x.t1));
      tracks = { a: segA, b: segB, start: performance.now() / 1000, end, done: false, stage: s };
      liftTarget = aIn || bIn ? 1 : 0;
      if (reduce) {
        lift = liftTarget;
        placeCamera();
        pose.a = { ...to.a };
        pose.b = { ...to.b };
        tracks.done = true;
        landed.current?.();
      }
    };
    const labels = (ta: string, tb: string) => {
      drawLabel(boxA.labelCanvas, "A", ta, INK_A);
      drawLabel(boxB.labelCanvas, "B", tb, INK_B);
      boxA.labelTex.needsUpdate = boxB.labelTex.needsUpdate = true;
    };
    api.current = { go, labels };

    let far = 5.4, lift = 0, liftTarget = 0;
    const placeCamera = () => {
      // lift 0: eye level with the labels; lift 1: looking down into the open box
      const y = far * (0.56 + 0.5 * lift), z = far * (1 - 0.32 * lift);
      camera.position.set(0, y, z);
      camera.lookAt(0, 0.62 - 0.2 * lift, 0);
    };
    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      camera.aspect = w / h;
      far = w / h < 1.2 ? 10.5 : 5.4; // narrow screens step back
      placeCamera();
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    let yaw = 0, yawTarget = 0;
    const onMove = (e: PointerEvent) => {
      if (reduce) return;
      const r = el.getBoundingClientRect();
      yawTarget = ((e.clientX - r.left) / r.width - 0.5) * 0.5;
    };
    const onLeave = () => (yawTarget = 0);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);

    let visible = true, raf = 0, last = performance.now() / 1000;
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) loop();
    });
    io.observe(el);

    const loop = () => {
      cancelAnimationFrame(raf);
      if (!visible || document.hidden) return;
      raf = requestAnimationFrame(loop);
      const now = performance.now() / 1000;
      const dt = Math.min(0.05, now - last);
      last = now;
      if (!tracks.done) {
        const t = now - tracks.start;
        pose.a = sample(tracks.a, t, pose.a);
        pose.b = sample(tracks.b, t, pose.b);
        if (t >= tracks.end) {
          tracks.done = true;
          pose.a = { ...tracks.a[tracks.a.length - 1].to };
          pose.b = { ...tracks.b[tracks.b.length - 1].to };
          landed.current?.();
        }
      }
      const tapeOn = tracks.stage === "same" && (tracks.done || now - tracks.start > 0.6);
      tape.visible = tapeOn || tape.scale.z > 0.01;
      tape.scale.z = reduce ? (tapeOn ? 1 : 0.0001) : Math.max(0.0001, tape.scale.z + ((tapeOn ? 1 : 0) - tape.scale.z) * Math.min(1, dt * 9));
      apply(boxA.group, pose.a);
      apply(boxB.group, pose.b);
      if (tracks.stage === "idle" && tracks.done && !reduce) {
        boxA.group.position.y = Math.sin(now * 1.4) * 0.03 + 0.03;
        boxB.group.position.y = Math.sin(now * 1.4 + 1.6) * 0.03 + 0.03;
      }
      if (Math.abs(liftTarget - lift) > 0.001) {
        lift += (liftTarget - lift) * Math.min(1, dt * 3);
        placeCamera();
      }
      yaw += (yawTarget - yaw) * Math.min(1, dt * 4);
      world.rotation.y = yaw;
      renderer.render(scene, camera);
    };
    const onVis = () => loop();
    document.addEventListener("visibilitychange", onVis);
    loop();

    // labels use the page's fonts: draw again once they are loaded
    document.fonts?.ready.then(() => api.current?.labels(curA.current, curB.current));

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      renderer.dispose();
      renderer.domElement.remove();
      api.current = null;
    };
  }, []);

  const curA = useRef(a), curB = useRef(b);
  curA.current = a;
  curB.current = b;
  useEffect(() => {
    const t = setTimeout(() => api.current?.labels(a, b), 120);
    return () => clearTimeout(t);
  }, [a, b]);
  useEffect(() => {
    api.current?.go(stage);
  }, [stage, playKey]);

  if (failed) {
    return <div className="scene-fallback">The 3D table needs WebGL. The answer is still written below.</div>;
  }
  return <div ref={host} className="scene" />;
}
