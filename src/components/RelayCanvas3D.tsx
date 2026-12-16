"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

type RelayCanvas3DProps = {
  className?: string;
  compact?: boolean;
  pulseSignal?: number;
};

export function RelayCanvas3D({
  className = "",
  compact = false,
  pulseSignal = 0
}: RelayCanvas3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const burstRef = useRef(0);

  useEffect(() => {
    if (pulseSignal > 0) {
      burstRef.current = 1;
    }
  }, [pulseSignal]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "low-power"
      });
    } catch {
      return;
    }

    const getSize = () => ({
      w: Math.max(host.clientWidth || 640, 120),
      h: Math.max(host.clientHeight || (compact ? 280 : 480), 120)
    });

    const initial = getSize();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initial.w, initial.h);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, initial.w / initial.h, 0.1, 100);
    camera.position.z = compact ? 6.0 : 6.8;

    const group = new THREE.Group();
    scene.add(group);

    const icoGeom = new THREE.IcosahedronGeometry(compact ? 1.45 : 1.95, 1);
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x9db0ff,
      wireframe: true,
      transparent: true,
      opacity: compact ? 0.22 : 0.28
    });
    const shell = new THREE.Mesh(icoGeom, wireMat);
    group.add(shell);

    const innerGeom = new THREE.OctahedronGeometry(compact ? 0.78 : 1.05, 0);
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0x9fd3ae,
      wireframe: true,
      transparent: true,
      opacity: compact ? 0.34 : 0.42
    });
    const core = new THREE.Mesh(innerGeom, innerMat);
    group.add(core);

    const ringGeomA = new THREE.TorusGeometry(compact ? 2.05 : 2.65, 0.014, 12, 96);
    const ringMatA = new THREE.MeshBasicMaterial({
      color: 0x9db0ff,
      transparent: true,
      opacity: compact ? 0.24 : 0.32
    });
    const ringA = new THREE.Mesh(ringGeomA, ringMatA);
    ringA.rotation.x = Math.PI * 0.38;
    ringA.rotation.y = Math.PI * 0.14;
    group.add(ringA);

    const ringGeomB = new THREE.TorusGeometry(compact ? 2.38 : 3.05, 0.011, 12, 96);
    const ringMatB = new THREE.MeshBasicMaterial({
      color: 0x9fd3ae,
      transparent: true,
      opacity: compact ? 0.18 : 0.25
    });
    const ringB = new THREE.Mesh(ringGeomB, ringMatB);
    ringB.rotation.x = -Math.PI * 0.32;
    ringB.rotation.z = Math.PI * 0.22;
    group.add(ringB);

    const posAttr = icoGeom.attributes.position;
    const dotGeom = new THREE.BufferGeometry();
    dotGeom.setAttribute("position", posAttr.clone());
    const dotMat = new THREE.PointsMaterial({
      color: 0xebe7dd,
      size: compact ? 0.06 : 0.075,
      transparent: true,
      opacity: 0.72
    });
    const points = new THREE.Points(dotGeom, dotMat);
    group.add(points);

    const particleCount = compact ? 64 : 96;
    const particlePositions = new Float32Array(particleCount * 3);
    const particleMeta: Array<{ radius: number; theta: number; phi: number; speed: number }> = [];
    for (let i = 0; i < particleCount; i++) {
      const radius = (compact ? 1.85 : 2.4) + Math.random() * (compact ? 1.55 : 2.1);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 0.12 + Math.random() * 0.26;
      particleMeta.push({ radius, theta, phi, speed });
      particlePositions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      particlePositions[i * 3 + 1] = radius * Math.cos(phi);
      particlePositions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    }
    const ambientGeom = new THREE.BufferGeometry();
    ambientGeom.setAttribute("position", new THREE.BufferAttribute(particlePositions, 3));
    const ambientMat = new THREE.PointsMaterial({
      color: 0x9db0ff,
      size: compact ? 0.045 : 0.058,
      transparent: true,
      opacity: 0.52
    });
    const ambientParticles = new THREE.Points(ambientGeom, ambientMat);
    scene.add(ambientParticles);

    let targetX = 0;
    let targetY = 0;
    const setPointer = (clientX: number, clientY: number) => {
      const nx = (clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      const ny = (clientY / Math.max(window.innerHeight, 1)) * 2 - 1;
      targetX = nx * 0.34;
      targetY = ny * 0.24;
    };
    const onMouseMove = (e: MouseEvent) => setPointer(e.clientX, e.clientY);
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        setPointer(e.touches[0].clientX, e.touches[0].clientY);
      }
    };
    window.addEventListener("mousemove", onMouseMove, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });

    const onResize = () => {
      if (!host || !renderer) return;
      const { w, h } = getSize();
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(onResize) : null;
    if (ro) ro.observe(host);

    let rafId = 0;
    const clock = new THREE.Clock();

    const renderFrame = () => {
      if (!renderer) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      if (!prefersReduced) {
        burstRef.current = Math.max(0, burstRef.current - dt * 1.4);
        const boost = 1 + burstRef.current * 3.2;

        shell.rotation.y += dt * 0.24 * boost;
        shell.rotation.x += dt * 0.09 * boost;
        core.rotation.y -= dt * 0.42 * boost;
        core.rotation.z += dt * 0.22 * boost;
        points.rotation.copy(shell.rotation);

        ringA.rotation.z += dt * 0.28 * boost;
        ringA.rotation.x = Math.PI * 0.38 + Math.sin(elapsed * 0.55) * 0.14;
        ringB.rotation.y -= dt * 0.22 * boost;
        ringB.rotation.z = Math.PI * 0.22 + Math.cos(elapsed * 0.45) * 0.12;

        const breath = 1 + Math.sin(elapsed * 1.15) * 0.038 + burstRef.current * 0.08;
        shell.scale.setScalar(breath);
        points.scale.setScalar(breath);
        core.scale.setScalar(1 + Math.cos(elapsed * 1.55) * 0.06 + burstRef.current * 0.12);

        wireMat.opacity = (compact ? 0.2 : 0.26) + Math.sin(elapsed * 1.15) * 0.05 + burstRef.current * 0.22;
        innerMat.opacity = (compact ? 0.32 : 0.4) + Math.cos(elapsed * 1.55) * 0.07 + burstRef.current * 0.25;
        ringMatA.opacity = (compact ? 0.22 : 0.3) + burstRef.current * 0.24;

        group.position.y = Math.sin(elapsed * 0.85) * (compact ? 0.11 : 0.16);
        group.rotation.y += (targetX - group.rotation.y) * 0.045;
        group.rotation.x += (targetY - group.rotation.x) * 0.045;

        const attr = ambientGeom.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < particleCount; i++) {
          const meta = particleMeta[i];
          meta.theta += dt * meta.speed * (1 + burstRef.current * 1.8);
          const bob = Math.sin(elapsed * 0.9 + i) * 0.08;
          const r = meta.radius + bob;
          attr.setXYZ(
            i,
            r * Math.sin(meta.phi) * Math.cos(meta.theta),
            r * Math.cos(meta.phi),
            r * Math.sin(meta.phi) * Math.sin(meta.theta)
          );
        }
        attr.needsUpdate = true;
      }

      renderer.render(scene, camera);
      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };
    renderFrame();

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("resize", onResize);
      if (ro) ro.disconnect();
      icoGeom.dispose();
      wireMat.dispose();
      innerGeom.dispose();
      innerMat.dispose();
      ringGeomA.dispose();
      ringMatA.dispose();
      ringGeomB.dispose();
      ringMatB.dispose();
      dotGeom.dispose();
      dotMat.dispose();
      ambientGeom.dispose();
      ambientMat.dispose();
      if (renderer) {
        renderer.dispose();
        if (renderer.domElement.parentNode === host) {
          host.removeChild(renderer.domElement);
        }
      }
    };
  }, [compact]);

  return <div ref={hostRef} className={`pointer-events-none select-none ${className}`} aria-hidden="true" />;
}
