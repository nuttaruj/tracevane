"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

export interface TraceGlobe3DProps {
  mode: "idle" | "scanning" | "result";
  score?: number;
}

function getAccentHex(mode: TraceGlobe3DProps["mode"], score?: number): number {
  if (mode === "scanning") return 0x6366f1;
  if (mode === "result" && typeof score === "number") {
    if (score >= 80) return 0x059669;
    if (score >= 50) return 0xd97706;
    return 0xdc2626;
  }
  return 0x4f46e5;
}

function getStatusText(mode: TraceGlobe3DProps["mode"], score?: number): string {
  if (mode === "scanning") return "SCANNING TARGET";
  if (mode === "result" && typeof score === "number") return `HEALTH: ${score}/100`;
  return "IDLE · READY";
}

function getStatusDotClass(mode: TraceGlobe3DProps["mode"], score?: number): string {
  if (mode === "scanning") return "bg-indigo-500 animate-pulse";
  if (mode === "result" && typeof score === "number") {
    if (score >= 80) return "bg-emerald-500";
    if (score >= 50) return "bg-amber-500";
    return "bg-red-500";
  }
  return "bg-indigo-500";
}

export function TraceGlobe3D({ mode, score }: TraceGlobe3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const modeRef = useRef(mode);
  const scoreRef = useRef(score);
  const [webglFailed, setWebglFailed] = useState(false);

  modeRef.current = mode;
  scoreRef.current = score;

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const gl =
      canvas.getContext("webgl2", { antialias: true, alpha: true }) ||
      canvas.getContext("webgl", { antialias: true, alpha: true });
    if (!gl) {
      setWebglFailed(true);
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    camera.position.z = 3.5;

    const group = new THREE.Group();
    scene.add(group);

    // Core wireframe icosahedron
    const sphereGeo = new THREE.IcosahedronGeometry(1.05, 2);
    const wireMat = new THREE.MeshBasicMaterial({
      color: getAccentHex(modeRef.current, scoreRef.current),
      wireframe: true,
      transparent: true,
      opacity: 0.28,
    });
    const wireMesh = new THREE.Mesh(sphereGeo, wireMat);
    group.add(wireMesh);

    // Signal vertices
    const pointsMat = new THREE.PointsMaterial({
      color: getAccentHex(modeRef.current, scoreRef.current),
      size: 0.045,
      transparent: true,
      opacity: 0.85,
    });
    const pointsMesh = new THREE.Points(sphereGeo, pointsMat);
    group.add(pointsMesh);

    // Orbital telemetry rings
    const ringGeo1 = new THREE.TorusGeometry(1.38, 0.008, 8, 72);
    const ringMat1 = new THREE.MeshBasicMaterial({
      color: 0x6366f1,
      transparent: true,
      opacity: 0.35,
    });
    const ring1 = new THREE.Mesh(ringGeo1, ringMat1);
    ring1.rotation.x = Math.PI / 2.6;
    ring1.rotation.y = Math.PI / 7;
    group.add(ring1);

    const ringGeo2 = new THREE.TorusGeometry(1.56, 0.006, 8, 72);
    const ringMat2 = new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.16,
    });
    const ring2 = new THREE.Mesh(ringGeo2, ringMat2);
    ring2.rotation.x = -Math.PI / 3.2;
    ring2.rotation.y = -Math.PI / 5;
    group.add(ring2);

    const updateSize = () => {
      const w = container.clientWidth || 320;
      const h = container.clientHeight || 280;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    updateSize();

    const resizeObserver = new ResizeObserver(updateSize);
    resizeObserver.observe(container);

    let isDragging = false;
    let prevX = 0;
    let prevY = 0;
    let targetRotX = 0.2;
    let targetRotY = 0;

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      prevX = e.clientX;
      prevY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - prevX;
      const dy = e.clientY - prevY;
      targetRotY += dx * 0.008;
      targetRotX = Math.max(-0.8, Math.min(0.8, targetRotX + dy * 0.008));
      prevX = e.clientX;
      prevY = e.clientY;
    };
    const onPointerUp = () => {
      isDragging = false;
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);

    let rafId = 0;
    const renderFrame = () => {
      const hex = getAccentHex(modeRef.current, scoreRef.current);
      wireMat.color.setHex(hex);
      pointsMat.color.setHex(hex);

      if (!prefersReducedMotion) {
        const speed = modeRef.current === "scanning" ? 0.018 : 0.004;
        if (!isDragging) {
          targetRotY += speed;
        }
        ring1.rotation.z += speed * 0.6;
        ring2.rotation.z -= speed * 0.4;
      }

      group.rotation.y += (targetRotY - group.rotation.y) * 0.12;
      group.rotation.x += (targetRotX - group.rotation.x) * 0.12;
      renderer.render(scene, camera);

      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      sphereGeo.dispose();
      wireMat.dispose();
      pointsMat.dispose();
      ringGeo1.dispose();
      ringMat1.dispose();
      ringGeo2.dispose();
      ringMat2.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      data-testid="trace-globe-3d"
      className="no-print relative flex h-[260px] w-full items-center justify-center overflow-hidden rounded-2xl border border-slate-200/90 bg-slate-950/[0.025] shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
    >
      {/* Top-left telemetry badge */}
      <div className="pointer-events-none absolute left-3.5 top-3.5 z-10 inline-flex items-center gap-2 rounded-full border border-slate-200/90 bg-white/90 px-2.5 py-1 font-mono text-[11px] font-medium text-slate-700 backdrop-blur-sm">
        <span
          className={`h-2 w-2 rounded-full ${getStatusDotClass(mode, score)}`}
        />
        <span>{getStatusText(mode, score)}</span>
      </div>

      {/* Bottom-right interaction hint */}
      <div className="pointer-events-none absolute bottom-3 right-3.5 z-10 font-mono text-[10px] text-slate-400">
        {webglFailed ? "CSS 3D Telemetry" : "Drag to inspect"}
      </div>

      {webglFailed ? (
        <div
          data-testid="trace-globe-fallback"
          className="relative flex h-40 w-40 items-center justify-center [perspective:600px]"
        >
          <div
            className={`absolute inset-0 rounded-full border-2 border-indigo-500/35 ${
              mode === "scanning"
                ? "animate-tv-orbit-fast"
                : "animate-tv-orbit"
            }`}
          />
          <div
            className={`absolute inset-3 rounded-full border border-dashed border-slate-400/50 ${
              mode === "scanning"
                ? "animate-tv-orbit-fast"
                : "animate-tv-orbit"
            }`}
          />
          <div className="h-20 w-20 rounded-full border border-indigo-500/40 bg-indigo-500/10" />
        </div>
      ) : (
        <canvas
          ref={canvasRef}
          aria-label="Interactive 3D Signal Globe"
          className="h-full w-full cursor-grab active:cursor-grabbing"
        />
      )}
    </div>
  );
}
