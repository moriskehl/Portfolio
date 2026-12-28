/*
 * Draws a 3D terrain model as text characters.
 * Three.js renders the model to an offscreen WebGL canvas. Each frame samples the
 * brightness per grid cell and draws a character of matching density on a 2D canvas.
 */

import { useEffect, useRef, useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import * as THREE from "three";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";

// Served from client/public so the model ships with the site
const MODEL_URL = "/models/mount_hood.stl";

// Characters by visual density, from darkest to brightest
const BANDS = [
  // 0: black / near-black
  [" ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " ", " "],
  // 1: barely visible
  [" ", " ", " ", ".", " ", " ", "·", " ", " ", " ", ".", " ", " ", " ", " ", "`"],
  // 2: faint dots
  [".", "·", ",", "'", "`", ".", "·", ",", ".", "'", "·", ".", ",", "`", ".", "·"],
  // 3: sparse punctuation
  [":", ";", "'", "\"", "~", "-", ".", "·", ",", "`", "^", ":", ";", "-", "~", "'"],
  // 4: light strokes
  ["-", "~", "=", "+", "_", "¬", ":", ";", "^", "\"", "¯", "-", "~", "=", "+", "_"],
  // 5: thin shapes
  ["/", "\\", "|", "(", ")", "[", "]", "{", "}", "<", ">", "!", "¡", "/", "\\", "|"],
  // 6: light letters
  ["i", "l", "1", "!", ";", ":", "r", "c", "v", "t", "j", "f", "i", "l", "1", "r"],
  // 7: small letters
  ["n", "u", "o", "a", "e", "s", "z", "x", "k", "y", "w", "p", "q", "d", "b", "m"],
  // 8: mid letters
  ["T", "L", "J", "7", "F", "I", "C", "Y", "V", "t", "f", "r", "n", "u", "o", "a"],
  // 9: medium density
  ["E", "Z", "S", "2", "3", "5", "G", "P", "A", "e", "s", "z", "g", "p", "a", "4"],
  // 10: heavier letters
  ["X", "U", "O", "K", "R", "6", "9", "0", "q", "d", "b", "h", "k", "w", "m", "X"],
  // 11: bold shapes
  ["D", "H", "N", "V", "W", "Q", "$", "E", "Z", "A", "G", "P", "S", "8", "D", "H"],
  // 12: dense fills
  ["B", "M", "W", "#", "N", "Q", "D", "K", "H", "8", "&", "R", "G", "0", "B", "M"],
  // 13: very dense
  ["@", "#", "W", "M", "N", "B", "%", "&", "$", "8", "0", "Q", "D", "@", "#", "W"],
  // 14: near solid
  ["█", "▓", "@", "#", "W", "M", "B", "N", "%", "&", "$", "8", "█", "▓", "@", "#"],
  // 15: solid / maximum density
  ["█", "█", "▓", "▓", "█", "▓", "█", "█", "▓", "█", "▓", "█", "█", "▓", "█", "█"],
];

const BAND_TOKENS = BANDS.map(b => [...b]);

interface Controls {
  rotX: number;      // Elevation / tilt
  rotY: number;      // Pitch / manual Y rotation
  rotZ: number;      // Roll
  spinSpeed: number;
  scale: number;
  heightScale: number; // Vertical exaggeration of the terrain
  lightRot: number;
  lightH: number;
  camDist: number;
  animateY: boolean;
  posX: number;      // Model X offset
  posY: number;      // Model Y offset
  fontSize: number;
  cellW: number;
  rowH: number;
  tokenLife: number;   // ms
  tokenStagger: number; // ms
  brightness: number;  // gamma boost
  offscreenRes: number; // 0.25 to 1.0
}

const DEFAULTS: Controls = {
  rotX: 0,
  rotY: 45,
  rotZ: 0,
  spinSpeed: 0.9,
  scale: 7.62,
  heightScale: 1,
  lightRot: 87,
  lightH: 1.2,
  camDist: 2,
  animateY: true,
  posX: -0.45,
  posY: -0.6,
  fontSize: 9,
  cellW: 7,
  rowH: 12,
  tokenLife: 4000,
  tokenStagger: 6000,
  brightness: 0.8,
  offscreenRes: 1.0,
};

// Moves the summit to the right of the text, as a share of the canvas width
const SHIFT_X = 0.23;

const MOBILE_BREAKPOINT = 768;
const MOBILE = { scaleMult: 0.62, posX: 0, posY: -0.35 };

function placeMesh(mesh: THREE.Mesh, c: Controls, bbox: THREE.Box3, isMobile: boolean) {
  const s = c.scale * (isMobile ? MOBILE.scaleMult : 1);
  mesh.scale.set(s, s * c.heightScale, s);
  const depth = bbox.max.z - bbox.min.z;
  mesh.position.x = (isMobile ? MOBILE.posX : c.posX) * depth;
  mesh.position.y = (isMobile ? MOBILE.posY : c.posY) * depth;
}

interface Props {
  onPauseChange?: (paused: boolean) => void;
  onLoad?: () => void;
  light?: boolean;
}

// The brightness becomes the opacity, so the characters blend into the page background
function glyphColor(lum: number, gamma: number, light: boolean): string {
  const rgb = light ? "23,33,44" : "238,243,248";
  return `rgba(${rgb},${Math.pow(lum, gamma).toFixed(2)})`;
}

export default function AsciiMountain({ onPauseChange, onLoad, light = false }: Props) {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pausedRef = useRef(false);
  const ctrlRef = useRef<Controls>({ ...DEFAULTS });
  const lightRef2 = useRef(light);
  const pivotRef = useRef<THREE.Group | null>(null);
  const meshRef = useRef<THREE.Mesh | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const lightRef = useRef<THREE.PointLight | null>(null);
  const bboxRef = useRef<THREE.Box3 | null>(null);

  const [ctrl, setCtrl] = useState<Controls>({ ...DEFAULTS });
  const [hasError, setHasError] = useState(false);

  const handlePause = useCallback(
    (p: boolean) => {
      pausedRef.current = p;
      onPauseChange?.(p);
    },
    [onPauseChange]
  );

  // Sync React state to refs
  useEffect(() => {
    ctrlRef.current = ctrl;
    const camera = cameraRef.current;
    const light = lightRef.current;
    const bbox = bboxRef.current;
    const mesh = meshRef.current;
    if (!camera || !light || !bbox || !mesh) return;

    mesh.rotation.x = (ctrl.rotX * Math.PI) / 180;
    mesh.rotation.y = (ctrl.rotY * Math.PI) / 180;
    mesh.rotation.z = (ctrl.rotZ * Math.PI) / 180;
    placeMesh(mesh, ctrl, bbox, window.innerWidth < MOBILE_BREAKPOINT);

    const d = ctrl.camDist;
    camera.position.set(bbox.max.x * 4 * d, bbox.max.y * d, bbox.max.z * 3 * d);
    camera.lookAt(0, 0, 0);

    const angleRad = (ctrl.lightRot * Math.PI) / 180;
    const radius = bbox.max.z * 2;
    light.position.set(
      Math.cos(angleRad) * radius,
      ctrl.lightH * (bbox.max.y - bbox.min.y),
      Math.sin(angleRad) * radius
    );
  }, [ctrl]);

  // Keep lightRef2 in sync so the render loop can read it
  useEffect(() => { lightRef2.current = light; }, [light]);

  // Apply theme-specific overrides
  useEffect(() => {
    setCtrl((prev) => ({
      ...prev,
      brightness: light ? 1.1 : DEFAULTS.brightness,
      lightH: light ? 1.7 : DEFAULTS.lightH,
    }));
  }, [light]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas2d = canvasRef.current;
    if (!container || !canvas2d) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);

    const pointLight = new THREE.PointLight(0xffffff, 1, 0, 0);
    scene.add(pointLight);
    lightRef.current = pointLight;
    scene.add(new THREE.AmbientLight(0xffffff, 0.15));

    const material = new THREE.MeshStandardMaterial({ flatShading: true, side: THREE.DoubleSide });
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 10000);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });

    const ctx = canvas2d.getContext("2d")!;

    type Cell = { token: string; nextRefresh: number };
    let grid: Cell[][] = [];
    let COLS = 0;
    let ROWS = 0;

    const buildGrid = (w: number, h: number) => {
      const cc = ctrlRef.current;
      COLS = Math.floor(w / cc.cellW);
      ROWS = Math.floor(h / cc.rowH);
      const now = performance.now();
      grid = Array.from({ length: ROWS }, () =>
        Array.from({ length: COLS }, () => ({
          token: " ",
          nextRefresh: now + Math.random() * 1500,
        }))
      );
    };

    let pixelBuf: Uint8Array | null = null;
    let offW = 0, offH = 0;

    const sampleLum = (col: number, row: number): number => {
      if (!pixelBuf || offW === 0 || offH === 0) return 0;
      const px = Math.floor(((col + 0.5) / COLS) * offW);
      const py = Math.floor(((row + 0.5) / ROWS) * offH);
      const idx = (py * offW + px) * 4;
      const r = pixelBuf[idx];
      const g = pixelBuf[idx + 1];
      const b = pixelBuf[idx + 2];
      return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    };

    const pickToken = (lum: number): string => {
      const bandIdx = Math.min(BAND_TOKENS.length - 1, Math.floor(lum * BAND_TOKENS.length));
      const band = BAND_TOKENS[bandIdx];
      return band[Math.floor(Math.random() * band.length)];
    };

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let animId: number;
    let loaded = false;
    let lastRenderTime = 0;
    const frameInterval = 1000 / 30;
    const idleInterval = 1000 / 10; // the slow spin does not need more
    let lastScroll = -1;

    const tick = () => {
      animId = requestAnimationFrame(tick);
      if (pausedRef.current || !loaded) return;

      const currentTime = performance.now();
      const delta = currentTime - lastRenderTime;

      const interval = window.scrollY === lastScroll ? idleInterval : frameInterval;
      if (delta < interval) return;

      lastRenderTime = currentTime - (delta % interval);
      lastScroll = window.scrollY;

      const cc = ctrlRef.current;
      // Scroll-driven Y rotation: map scroll progress (0 to 1) to a full 360° turn
      const scrollProgress = window.scrollY / (document.documentElement.scrollHeight - window.innerHeight || 1);
      if (meshRef.current) {
        // Base rotation from scroll + optional continuous spin
        meshRef.current.rotation.y = scrollProgress * Math.PI * 2;
        if (cc.animateY && !reducedMotion.matches) meshRef.current.rotation.y += performance.now() * cc.spinSpeed * 0.0001;
      }

      renderer.render(scene, camera);

      try {
        if (offW > 0 && offH > 0) {
          if (!pixelBuf || pixelBuf.length !== offW * offH * 4) {
            pixelBuf = new Uint8Array(offW * offH * 4);
          }
          const gl = renderer.getContext();
          gl.readPixels(0, 0, offW, offH, gl.RGBA, gl.UNSIGNED_BYTE, pixelBuf);
        }
      } catch (err) {
        console.error("[AsciiMountain] canvas read error (blocked by extension?):", err);
        setHasError(true);
        pausedRef.current = true;
        return;
      }

      const now = performance.now();
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const cell = grid[r]?.[c];
          if (!cell) continue;
          if (now >= cell.nextRefresh) {
            const lum = sampleLum(c, ROWS - 1 - r);
            cell.token = pickToken(lum);
            cell.nextRefresh = reducedMotion.matches
              ? Infinity
              : now + cc.tokenLife + Math.random() * cc.tokenStagger * 0.5;
          }
        }
      }

      const isLight = lightRef2.current;

      ctx.clearRect(0, 0, COLS * cc.cellW + cc.cellW, ROWS * cc.rowH + cc.rowH);
      ctx.font = `${cc.fontSize}px monospace`;
      ctx.textBaseline = "top";

      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const cell = grid[r]?.[c];
          if (!cell) continue;
          const lum = sampleLum(c, ROWS - 1 - r);
          const x = c * cc.cellW;
          if (cell.token === " ") continue;
          // Skip background areas. Since WebGL scene is always black, background lum is ~0 for both themes
          if (lum < 0.02) continue;

          ctx.fillStyle = glyphColor(lum, cc.brightness, isLight);
          ctx.fillText(cell.token, x, r * cc.rowH);
        }
      }
    };

    const resize = () => {
      const wActual = container.clientWidth || window.innerWidth;
      const hActual = container.clientHeight || window.innerHeight;
      
      const isMobile = wActual < MOBILE_BREAKPOINT;
      // On mobile, render virtually larger so the ASCII characters shrink relative to the mountain
      const virtualMult = isMobile ? 1.8 : 1.0; 
      
      const w = Math.round(wActual * virtualMult);
      const h = Math.round(hActual * virtualMult);
      
      const dpr = window.devicePixelRatio || 1;

      canvas2d.width = wActual * dpr;
      canvas2d.height = hActual * dpr;
      canvas2d.style.width = `${wActual}px`;
      canvas2d.style.height = `${hActual}px`;
      
      const ctx = canvas2d.getContext("2d")!;
      ctx.scale(dpr / virtualMult, dpr / virtualMult);

      buildGrid(w, h);

      const cc = ctrlRef.current;
      offW = Math.floor(w * cc.offscreenRes);
      offH = Math.floor(h * cc.offscreenRes);
      renderer.setSize(offW, offH);

      camera.aspect = w / h;
      if (isMobile) camera.clearViewOffset();
      else camera.setViewOffset(w, h, -w * SHIFT_X, 0, w, h);
      camera.updateProjectionMatrix();

      if (meshRef.current && bboxRef.current) {
        placeMesh(meshRef.current, cc, bboxRef.current, isMobile);
      }
    };

    const ro = new ResizeObserver(resize);
    ro.observe(container);
    resize();

    const loader = new STLLoader();

    loader.load(
      MODEL_URL,
      (geometry) => {
        geometry.computeVertexNormals();
        const mesh = new THREE.Mesh(geometry, material);
        meshRef.current = mesh;

        mesh.geometry.center();
        mesh.geometry.computeBoundingBox();
        const bbox = mesh.geometry.boundingBox!;
        bboxRef.current = bbox;

        scene.add(mesh);

        const c = ctrlRef.current;
        
        placeMesh(mesh, c, bbox, window.innerWidth < MOBILE_BREAKPOINT);
        mesh.rotation.x = (c.rotX * Math.PI) / 180;
        mesh.rotation.y = (c.rotY * Math.PI) / 180;
        mesh.rotation.z = (c.rotZ * Math.PI) / 180;

        const d = c.camDist;
        camera.position.set(bbox.max.x * 4 * d, bbox.max.y * d, bbox.max.z * 3 * d);
        camera.lookAt(0, 0, 0);

        const angleRad = (c.lightRot * Math.PI) / 180;
        const radius = bbox.max.z * 2;
        pointLight.position.set(
          Math.cos(angleRad) * radius,
          c.lightH * (bbox.max.y - bbox.min.y),
          Math.sin(angleRad) * radius
        );

        loaded = true;
        onLoad?.();
      },
      undefined,
      (err) => {
        console.error("[AsciiMountain] load error:", err);
        setHasError(true);
        onLoad?.(); // Still call onLoad so the parent Hero loading screen fades out
      }
    );

    animId = requestAnimationFrame(tick);

    const observer = new IntersectionObserver(
      ([entry]) => handlePause(!entry.isIntersecting),
      { threshold: 0.01 }
    );
    observer.observe(container);

    return () => {
      cancelAnimationFrame(animId);
      observer.disconnect();
      ro.disconnect();
      renderer.dispose();
    };
  }, [handlePause]);

  return (
    <div ref={containerRef} className="mountain" aria-hidden="true">
      <canvas ref={canvasRef} />
      {hasError && <p>{t("render.error")}</p>}
    </div>
  );
}
