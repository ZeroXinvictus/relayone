"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { CooldownItem, GatewayLiveEvent, ProviderItem } from "./types";

type Topology3DProps = {
  providers: ProviderItem[];
  cooldowns: CooldownItem[];
  activeKeys: number;
  tunnelRunning: boolean;
  totalRequests: number;
  sseConnected: boolean;
  liveEvent: GatewayLiveEvent | null;
};

type UpstreamNode = {
  id: string;
  name: string;
  state: "online" | "cooldown" | "standby";
  keyCount: number;
};

type ActivePulse = {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  curve: THREE.QuadraticBezierCurve3;
  nextCurve: THREE.QuadraticBezierCurve3 | null;
  nextColor: number;
  t: number;
  speed: number;
};

export function Topology3D({
  providers,
  cooldowns,
  activeKeys,
  tunnelRunning,
  totalRequests,
  sseConnected,
  liveEvent
}: Topology3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const firePulseRef = useRef<((evt: GatewayLiveEvent) => void) | null>(null);

  const upstreams = useMemo<UpstreamNode[]>(() => {
    const cooldownSet = new Set(cooldowns.map((c) => c.providerId));
    const sorted = [...providers].sort((a, b) => Number(b.key_count > 0) - Number(a.key_count > 0));
    return sorted.slice(0, 6).map((p) => {
      const isCooling = cooldownSet.has(p.id);
      const isOnline = !isCooling && p.enabled && p.key_count > 0;
      return {
        id: p.id,
        name: p.name,
        state: isCooling ? "cooldown" : isOnline ? "online" : "standby",
        keyCount: p.key_count
      };
    });
  }, [providers, cooldowns]);

  const clientNodes = useMemo(
    () => [
      { id: "openai", label: "OpenAI /v1", active: true },
      { id: "anthropic", label: "Anthropic /v1/messages", active: true },
      { id: "keys", label: `${activeKeys} Active Keys`, active: activeKeys > 0 },
      { id: "tunnel", label: tunnelRunning ? "Cloudflared Tunnel" : "Localhost :20128", active: true }
    ],
    [activeKeys, tunnelRunning]
  );

  useEffect(() => {
    if (liveEvent && firePulseRef.current) {
      firePulseRef.current(liveEvent);
    }
  }, [liveEvent]);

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

    const width = host.clientWidth || 720;
    const height = host.clientHeight || 260;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
    camera.position.set(0, 0.35, 9.2);
    camera.lookAt(0, 0, 0);

    const root = new THREE.Group();
    scene.add(root);

    const ambientLight = new THREE.AmbientLight(0xdbe2ef, 1.1);
    scene.add(ambientLight);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.4);
    keyLight.position.set(4, 6, 7);
    scene.add(keyLight);

    const gridHelper = new THREE.GridHelper(14, 18, 0x323744, 0x232732);
    gridHelper.position.y = -2.2;
    const gridMat = gridHelper.material as THREE.Material;
    gridMat.transparent = true;
    gridMat.opacity = 0.38;
    root.add(gridHelper);

    const disposables: Array<{ dispose: () => void }> = [];

    const hubGeom = new THREE.OctahedronGeometry(0.66, 0);
    const hubMat = new THREE.MeshStandardMaterial({
      color: 0x252932,
      metalness: 0.35,
      roughness: 0.45
    });
    const hubMesh = new THREE.Mesh(hubGeom, hubMat);
    root.add(hubMesh);
    disposables.push(hubGeom, hubMat);

    const hubEdgesGeom = new THREE.EdgesGeometry(hubGeom);
    const hubEdgesMat = new THREE.LineBasicMaterial({ color: 0xf1f3f6, transparent: true, opacity: 0.72 });
    const hubEdges = new THREE.LineSegments(hubEdgesGeom, hubEdgesMat);
    hubMesh.add(hubEdges);
    disposables.push(hubEdgesGeom, hubEdgesMat);

    const ringGeom = new THREE.TorusGeometry(0.95, 0.018, 12, 64);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x8e9db5, transparent: true, opacity: 0.45 });
    const ringMesh = new THREE.Mesh(ringGeom, ringMat);
    ringMesh.rotation.x = Math.PI / 2.2;
    root.add(ringMesh);
    disposables.push(ringGeom, ringMat);

    const nodeGeom = new THREE.BoxGeometry(0.32, 0.32, 0.32);
    const packetGeom = new THREE.SphereGeometry(0.08, 12, 12);
    disposables.push(nodeGeom, packetGeom);

    const hubPos = new THREE.Vector3(0, 0, 0);
    const leftCurves = new Map<string, THREE.QuadraticBezierCurve3>();
    const rightCurves = new Map<string, THREE.QuadraticBezierCurve3>();

    const leftCount = clientNodes.length;
    clientNodes.forEach((cn, idx) => {
      const spread = 2.6;
      const y = leftCount > 1 ? ((leftCount - 1) / 2 - idx) * (spread / (leftCount - 1)) : 0;
      const z = (idx % 2 === 0 ? 1 : -1) * 0.45;
      const pos = new THREE.Vector3(-4.1, y, z);

      const mat = new THREE.MeshStandardMaterial({
        color: cn.active ? 0x8e9db5 : 0x3b4150,
        metalness: 0.2,
        roughness: 0.5
      });
      const mesh = new THREE.Mesh(nodeGeom, mat);
      mesh.position.copy(pos);
      root.add(mesh);
      disposables.push(mat);

      const mid = new THREE.Vector3(-2.05, y * 0.55, z + 0.55);
      const curve = new THREE.QuadraticBezierCurve3(pos, mid, hubPos);
      leftCurves.set(cn.id, curve);

      const tubeGeom = new THREE.TubeGeometry(curve, 28, 0.016, 6, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: cn.active ? 0x64748b : 0x2e333e,
        transparent: true,
        opacity: cn.active ? 0.55 : 0.25
      });
      const tube = new THREE.Mesh(tubeGeom, tubeMat);
      root.add(tube);
      disposables.push(tubeGeom, tubeMat);
    });

    const rightItems = upstreams.length > 0 ? upstreams : [{ id: "empty", name: "Upstream", state: "standby" as const, keyCount: 0 }];
    const rightCount = rightItems.length;
    rightItems.forEach((up, idx) => {
      const spread = rightCount > 3 ? 3.0 : 2.2;
      const y = rightCount > 1 ? ((rightCount - 1) / 2 - idx) * (spread / (rightCount - 1)) : 0;
      const z = (idx % 2 === 0 ? -1 : 1) * 0.55;
      const pos = new THREE.Vector3(4.1, y, z);

      const colorHex =
        up.state === "online" ? 0x34d399 : up.state === "cooldown" ? 0xfbbf24 : 0x4b5263;
      const mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        metalness: 0.25,
        roughness: 0.45
      });
      const mesh = new THREE.Mesh(nodeGeom, mat);
      mesh.position.copy(pos);
      root.add(mesh);
      disposables.push(mat);

      const mid = new THREE.Vector3(2.05, y * 0.55, z + 0.55);
      const curve = new THREE.QuadraticBezierCurve3(hubPos, mid, pos);
      rightCurves.set(up.id, curve);

      const tubeGeom = new THREE.TubeGeometry(curve, 28, 0.018, 6, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: up.state === "standby" ? 0.25 : 0.62
      });
      const tube = new THREE.Mesh(tubeGeom, tubeMat);
      root.add(tube);
      disposables.push(tubeGeom, tubeMat);
    });

    const activePulses: ActivePulse[] = [];

    firePulseRef.current = (evt: GatewayLiveEvent) => {
      const inCurve = leftCurves.get(evt.format) || leftCurves.get("openai");
      if (!inCurve) return;
      const outCurve = evt.providerId ? rightCurves.get(evt.providerId) || null : null;
      const outColor = evt.statusCode >= 400 ? 0xf87171 : evt.cached ? 0x8e9db5 : 0x34d399;

      const mat = new THREE.MeshBasicMaterial({ color: 0xf1f3f6 });
      const mesh = new THREE.Mesh(packetGeom, mat);
      inCurve.getPointAt(0, mesh.position);
      root.add(mesh);

      activePulses.push({
        mesh,
        mat,
        curve: inCurve,
        nextCurve: outCurve,
        nextColor: outColor,
        t: 0,
        speed: 0.032
      });
    };

    let targetRotY = 0;
    let targetRotX = 0;
    const onPointerMove = (e: MouseEvent) => {
      const rect = host.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      if (Math.abs(nx) <= 1.2 && Math.abs(ny) <= 1.2) {
        targetRotY = nx * 0.16;
        targetRotX = ny * 0.1;
      }
    };
    window.addEventListener("mousemove", onPointerMove, { passive: true });

    const onResize = () => {
      if (!host || !renderer) return;
      const w = host.clientWidth || 720;
      const h = host.clientHeight || 260;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    let rafId = 0;
    const animate = () => {
      if (!renderer) return;
      if (!prefersReduced) {
        hubMesh.rotation.y += 0.004;
        ringMesh.rotation.z -= 0.003;
        root.rotation.y += (targetRotY - root.rotation.y) * 0.05;
        root.rotation.x += (targetRotX - root.rotation.x) * 0.05;

        for (let i = activePulses.length - 1; i >= 0; i--) {
          const p = activePulses[i];
          p.t += p.speed;
          if (p.t >= 1) {
            if (p.nextCurve) {
              p.curve = p.nextCurve;
              p.nextCurve = null;
              p.t = 0;
              p.mat.color.setHex(p.nextColor);
              p.curve.getPointAt(0, p.mesh.position);
            } else {
              root.remove(p.mesh);
              p.mat.dispose();
              activePulses.splice(i, 1);
            }
          } else {
            p.curve.getPointAt(p.t, p.mesh.position);
          }
        }
      }
      renderer.render(scene, camera);
      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(animate);
      }
    };
    animate();

    return () => {
      firePulseRef.current = null;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("mousemove", onPointerMove);
      window.removeEventListener("resize", onResize);
      for (const p of activePulses) {
        root.remove(p.mesh);
        p.mat.dispose();
      }
      for (const d of disposables) {
        d.dispose();
      }
      if (renderer) {
        renderer.dispose();
        if (renderer.domElement.parentNode === host) {
          host.removeChild(renderer.domElement);
        }
      }
    };
  }, [clientNodes, upstreams]);

  const onlineCount = upstreams.filter((u) => u.state === "online").length;

  return (
    <div className="relay-surface rounded-xl overflow-hidden">
      <div className="px-5 py-3.5 border-b border-edge flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          <span className={`h-2 w-2 rounded-full ${sseConnected ? "bg-mint animate-pulse" : "bg-ambermute"}`} />
          <h3 className="text-sm font-semibold text-ink">3D Live Routing Topology</h3>
          <span className="text-[11px] font-mono text-ash tabular-nums">
            {sseConnected ? "SSE Live" : "Reconnecting"} · {onlineCount}/{upstreams.length} online
          </span>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-ash">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-mint" />
            Online
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-ambermute" />
            Cooldown
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-slateaccent/60" />
            Standby
          </span>
        </div>
      </div>

      <div className="relative bg-canvas/60 h-[250px] sm:h-[270px] w-full">
        <div ref={hostRef} className="absolute inset-0 w-full h-full" />

        <div className="pointer-events-none absolute inset-y-0 left-3 sm:left-4 flex flex-col justify-center gap-2 z-10">
          {clientNodes.map((cn) => (
            <div
              key={cn.id}
              className="rounded-md bg-surface/90 border border-edge px-2.5 py-1 text-[11px] font-mono text-ink backdrop-blur-sm flex items-center gap-1.5"
            >
              <span className={`h-1.5 w-1.5 rounded-full ${cn.active ? "bg-slateaccent" : "bg-edge"}`} />
              <span className="truncate max-w-[130px] sm:max-w-[165px]">{cn.label}</span>
            </div>
          ))}
        </div>

        <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-10">
          <div className="rounded-md bg-surface/90 border border-edge px-3 py-1 text-[11px] font-mono text-ink backdrop-blur-sm tabular-nums">
            {liveEvent
              ? `${liveEvent.model} → ${liveEvent.providerName} (${liveEvent.statusCode} · ${liveEvent.latencyMs}ms)`
              : `RelayOne Core · ${totalRequests.toLocaleString()} req`}
          </div>
        </div>

        <div className="pointer-events-none absolute inset-y-0 right-3 sm:right-4 flex flex-col justify-center gap-1.5 z-10">
          {upstreams.map((up) => (
            <div
              key={up.id}
              className="rounded-md bg-surface/90 border border-edge px-2.5 py-1 text-[11px] font-mono text-ink backdrop-blur-sm flex items-center justify-between gap-2 min-w-[118px] sm:min-w-[140px]"
            >
              <span className="truncate max-w-[96px]">{up.name}</span>
              <span
                className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                  up.state === "online"
                    ? "bg-mint"
                    : up.state === "cooldown"
                    ? "bg-ambermute"
                    : "bg-ash/40"
                }`}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
