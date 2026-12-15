"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import * as THREE from "three";
import {
  CREDENTIAL_HEIGHT,
  CREDENTIAL_RADIUS,
  CREDENTIAL_WIDTH,
  createCredentialArtwork,
  type CredentialArtworkData,
} from "@/lib/credentialArtwork";

const CARD_ASPECT = CREDENTIAL_WIDTH / CREDENTIAL_HEIGHT;

function createCard(front: HTMLCanvasElement, back: HTMLCanvasElement) {
  const height = 2.4;
  const width = height * CARD_ASPECT;
  const depth = 0.04;
  const x = width / 2;
  const y = height / 2;
  const r = height * CREDENTIAL_RADIUS / CREDENTIAL_HEIGHT;
  const outline = new THREE.Shape();
  outline.moveTo(-x + r, -y);
  outline.lineTo(x - r, -y);
  outline.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  outline.lineTo(x, y - r);
  outline.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  outline.lineTo(-x + r, y);
  outline.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  outline.lineTo(-x, -y + r);
  outline.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  outline.closePath();

  const group = new THREE.Group();
  const edgeGeometry = new THREE.ExtrudeGeometry(outline, { depth, bevelEnabled: false });
  const edgeMaterial = new THREE.MeshBasicMaterial({ color: 0xc3d2dd });
  const edge = new THREE.Mesh(edgeGeometry, edgeMaterial);
  edge.position.z = -depth / 2;
  group.add(edge);

  const faceGeometry = new THREE.PlaneGeometry(width, height);
  const faces = [front, back].map((canvas, index) => {
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.MeshBasicMaterial({ map: texture, alphaTest: 0.5, toneMapped: false });
    const face = new THREE.Mesh(faceGeometry, material);
    face.position.z = (index === 0 ? 1 : -1) * (depth / 2 + 0.001);
    face.rotation.y = index * Math.PI;
    group.add(face);
    return { texture, material };
  });

  return {
    group,
    dispose() {
      edgeGeometry.dispose();
      edgeMaterial.dispose();
      faceGeometry.dispose();
      for (const { texture, material } of faces) {
        texture.dispose();
        material.dispose();
      }
    },
  };
}

export default function CredentialCard3D({ data }: { data: CredentialArtworkData }) {
  const mountRef = useRef<HTMLDivElement>(null);
  const target = useRef({ x: 0, y: 0 });
  const pointer = useRef<{ id: number; x: number; y: number } | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [frontFallback, setFrontFallback] = useState<string>();

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let cancelled = false;
    let frame = 0;
    let dispose: (() => void) | undefined;

    async function start(container: HTMLDivElement) {
      try {
        const { front, back } = await createCredentialArtwork(data);
        if (cancelled) return;

        let renderer: THREE.WebGLRenderer;
        try {
          renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        } catch {
          setFrontFallback(front.toDataURL("image/png"));
          setStatus("ready");
          return;
        }
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        container.appendChild(renderer.domElement);
        renderer.domElement.className = "block";

        const scene = new THREE.Scene();
        const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
        camera.position.z = 6;
        const card = createCard(front, back);
        scene.add(card.group);

        function resize() {
          const { clientWidth, clientHeight } = container;
          if (!clientWidth || !clientHeight) return;
          const aspect = clientWidth / clientHeight;
          const halfHeight = 1.32 * Math.max(1, CARD_ASPECT / aspect);
          camera.left = -halfHeight * aspect;
          camera.right = halfHeight * aspect;
          camera.top = halfHeight;
          camera.bottom = -halfHeight;
          camera.updateProjectionMatrix();
          renderer.setSize(clientWidth, clientHeight);
        }
        const observer = new ResizeObserver(resize);
        observer.observe(container);
        dispose = () => {
          observer.disconnect();
          card.dispose();
          renderer.dispose();
          renderer.domElement.remove();
        };

        function draw() {
          card.group.rotation.x += (target.current.x - card.group.rotation.x) * 0.14;
          card.group.rotation.y += (target.current.y - card.group.rotation.y) * 0.14;
          renderer.render(scene, camera);
          frame = requestAnimationFrame(draw);
        }
        resize();
        draw();
        setStatus("ready");
      } catch (error) {
        if (cancelled) return;
        console.error("Error al renderizar la credencial:", error);
        setStatus("error");
      }
    }

    void start(mount);
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      dispose?.();
    };
  }, [data]);

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (status !== "ready" || frontFallback) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const last = pointer.current;
    if (!last || last.id !== event.pointerId) return;
    target.current.y += (event.clientX - last.x) * 0.012;
    target.current.x = Math.max(-0.6, Math.min(0.6, target.current.x + (event.clientY - last.y) * 0.008));
    pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }

  return (
    <div className="w-full">
      <div className="relative max-h-[55dvh] w-full" style={{ aspectRatio: CARD_ASPECT }}>
        <div
          ref={mountRef}
          className="absolute inset-0 touch-none cursor-grab active:cursor-grabbing"
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onLostPointerCapture={() => { pointer.current = null; }}
        />
        {frontFallback && (
          // eslint-disable-next-line @next/next/no-img-element -- generated canvas data URL
          <img src={frontFallback} alt="Anverso de la credencial" className="mx-auto h-full max-w-full object-contain" />
        )}
        {status !== "ready" && (
          <div role="status" className="absolute inset-0 grid place-items-center text-center text-sm text-white/75">
            {status === "loading" ? "Generando vista 3D…" : "No se pudo cargar la vista previa de la credencial."}
          </div>
        )}
      </div>
      {status === "ready" && !frontFallback && (
        <p className="mt-2 text-center text-xs text-white/60">Arrastra para girar la tarjeta</p>
      )}
    </div>
  );
}
