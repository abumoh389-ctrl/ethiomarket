/**
 * Aurora3D
 *
 * React Three Fiber scene for the auth page background.
 *
 * Gates (render null when):
 *   1. prefers-reduced-motion media query matches.
 *   2. navigator.hardwareConcurrency <= 2 (low-power device).
 *
 * When rendered, displays three floating icosahedron meshes with
 * meshPhysicalMaterial in an emerald palette, a PointLight, and
 * OrbitControls set to auto-rotate (zoom disabled).
 *
 * Wrapped in React.Suspense with a null fallback.
 * Canvas uses flat tone-mapping and dpr capped at [1, 1.5].
 */

import React, { useRef, useMemo } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, MeshDistortMaterial } from "@react-three/drei";

// ---------------------------------------------------------------------------
// Gate checks (evaluated once at module evaluation time is intentionally
// avoided — do it inside the component so it works with SSR and test envs).
// ---------------------------------------------------------------------------
function checkGates() {
    if (typeof window === "undefined") return false;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
    if (
        typeof navigator !== "undefined" &&
        typeof navigator.hardwareConcurrency === "number" &&
        navigator.hardwareConcurrency <= 2
    ) {
        return false;
    }
    return true;
}

// ---------------------------------------------------------------------------
// Mesh data
// ---------------------------------------------------------------------------
const MESHES = [
    {
        position: [-2.4, 1.2, -1.5],
        scale: 1.1,
        color: "#0a9e72",
        distort: 0.28,
        speed: 1.4,
    },
    {
        position: [2.6, -0.8, -2.0],
        scale: 0.85,
        color: "#2dd4bf",
        distort: 0.22,
        speed: 1.0,
    },
    {
        position: [0.4, 2.2, -3.0],
        scale: 0.65,
        color: "#a7e8c8",
        distort: 0.18,
        speed: 1.8,
    },
];

// ---------------------------------------------------------------------------
// Single animated icosahedron
// ---------------------------------------------------------------------------
function EmeraldMesh({ position, scale, color, distort, speed }) {
    const meshRef = useRef(null);

    useFrame(({ clock }) => {
        if (!meshRef.current) return;
        const t = clock.getElapsedTime();
        meshRef.current.position.y = position[1] + Math.sin(t * speed * 0.6) * 0.4;
        meshRef.current.rotation.x = t * 0.18 * speed;
        meshRef.current.rotation.z = t * 0.12 * speed;
    });

    return (
        <mesh ref={meshRef} position={position} scale={scale}>
            <icosahedronGeometry args={[1, 1]} />
            <MeshDistortMaterial
                color={color}
                transparent
                opacity={0.55}
                roughness={0}
                metalness={0.1}
                distort={distort}
                speed={speed}
                envMapIntensity={0.6}
            />
        </mesh>
    );
}

// ---------------------------------------------------------------------------
// Scene
// ---------------------------------------------------------------------------
function Scene() {
    const meshes = useMemo(() => MESHES, []);

    return (
        <>
            <ambientLight intensity={0.3} />
            <pointLight position={[4, 6, 4]} color="#A7E8C8" intensity={4} />
            <pointLight position={[-5, -4, -2]} color="#087f5b" intensity={2} />

            {meshes.map((props, index) => (
                <EmeraldMesh key={index} {...props} />
            ))}

            <OrbitControls
                autoRotate
                autoRotateSpeed={0.6}
                enableZoom={false}
                enablePan={false}
                enableRotate={false}
            />
        </>
    );
}

// ---------------------------------------------------------------------------
// Exported component
// ---------------------------------------------------------------------------
export default function Aurora3D() {
    const shouldRender = useMemo(() => checkGates(), []);

    if (!shouldRender) return null;

    return (
        <div
            className="aurora-3d"
            aria-hidden="true"
            style={{
                position: "absolute",
                inset: 0,
                zIndex: 0,
                pointerEvents: "none",
                overflow: "hidden",
            }}
        >
            <React.Suspense fallback={null}>
                <Canvas
                    flat
                    dpr={[1, 1.5]}
                    camera={{ position: [0, 0, 7], fov: 55 }}
                    style={{ width: "100%", height: "100%" }}
                    gl={{ antialias: false, alpha: true }}
                >
                    <Scene />
                </Canvas>
            </React.Suspense>
        </div>
    );
}
