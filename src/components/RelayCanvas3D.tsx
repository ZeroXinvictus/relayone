"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

type RelayCanvas3DProps = {
  className?: string;
  compact?: boolean;
};

export function RelayCanvas3D({ className = "", compact = false }: RelayCanvas3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    } catch {
      return;
    }

    const width = host.clientWidth || 640;
    const height = host.clientHeight || (compact ? 180 : 420);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.z = compact ? 5.6 : 6.4;

    const group = new THREE.Group();
    scene.add(group);

    const icoGeom = new THREE.IcosahedronGeometry(compact ? 1.55 : 1.9, 1);
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x7c93c3,
      wireframe: true,
      transparent: true,
      opacity: 0.24
    });
    const shell = new THREE.Mesh(icoGeom, wireMat);
    group.add(shell);

    const innerGeom = new THREE.OctahedronGeometry(compact ? 0.85 : 1.05, 0);
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0x5ec2a6,
      wireframe: true,
      transparent: true,
      opacity: 0.34
    });
    const core = new THREE.Mesh(innerGeom, innerMat);
    group.add(core);

    const posAttr = icoGeom.attributes.position;
    const dotGeom = new THREE.BufferGeometry();
    dotGeom.setAttribute("position", posAttr.clone());
    const dotMat = new THREE.PointsMaterial({
      color: 0xeceff4,
      size: compact ? 0.065 : 0.075,
      transparent: true,
      opacity: 0.7
    });
    const points = new THREE.Points(dotGeom, dotMat);
    group.add(points);

    let targetX = 0;
    let targetY = 0;
    const onPointerMove = (e: MouseEvent) => {
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = (e.clientY / window.innerHeight) * 2 - 1;
      targetX = nx * 0.25;
      targetY = ny * 0.18;
    };
    window.addEventListener("mousemove", onPointerMove, { passive: true });

    const onResize = () => {
      if (!host || !renderer) return;
      const w = host.clientWidth || 640;
      const h = host.clientHeight || (compact ? 180 : 420);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    let rafId = 0;
    const renderFrame = () => {
      if (!renderer) return;
      if (!prefersReduced) {
        shell.rotation.y += 0.0022;
        shell.rotation.x += 0.0009;
        core.rotation.y -= 0.0035;
        core.rotation.z += 0.0014;
        points.rotation.y = shell.rotation.y;
        points.rotation.x = shell.rotation.x;
        group.rotation.y += (targetX - group.rotation.y) * 0.04;
        group.rotation.x += (targetY - group.rotation.x) * 0.04;
      }
      renderer.render(scene, camera);
      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };
    renderFrame();

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("mousemove", onPointerMove);
      window.removeEventListener("resize", onResize);
      icoGeom.dispose();
      wireMat.dispose();
      innerGeom.dispose();
      innerMat.dispose();
      dotGeom.dispose();
      dotMat.dispose();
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
