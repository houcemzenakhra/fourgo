"use client";
import { useMemo, useRef, useState, useEffect } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { RoundedBox, ContactShadows, Html, Float, Line } from "@react-three/drei";
import * as THREE from "three";

const ORANGE = "#ff6b1a";
const NAVY = "#16255c";

/* Loop through three cities: Oran (west) → Algiers → Annaba (east) → back */
const CITY_POS: Record<string, [number, number, number]> = {
  Oran: [-3.1, 0, 0.8],
  Algiers: [0, 0, -1.4],
  Annaba: [3.1, 0, 0.4],
};

function useLoop() {
  return useMemo(
    () =>
      new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(...CITY_POS.Annaba),
          new THREE.Vector3(1.7, 0, -1.3),
          new THREE.Vector3(...CITY_POS.Algiers),
          new THREE.Vector3(-1.7, 0, -0.9),
          new THREE.Vector3(...CITY_POS.Oran),
          new THREE.Vector3(-1.4, 0, 2.0),
          new THREE.Vector3(1.4, 0, 2.1),
        ],
        true,
        "catmullrom",
        0.5,
      ),
    [],
  );
}

function Wheel({ position }: { position: [number, number, number] }) {
  return (
    <group position={position} rotation={[Math.PI / 2, 0, 0]}>
      <mesh castShadow>
        <cylinderGeometry args={[0.16, 0.16, 0.12, 24]} />
        <meshStandardMaterial color="#121a26" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.065, 0]}>
        <cylinderGeometry args={[0.08, 0.08, 0.02, 16]} />
        <meshStandardMaterial color="#c8ced8" metalness={0.6} roughness={0.3} />
      </mesh>
    </group>
  );
}

export function Van({ color = ORANGE, scale = 1 }: { color?: string; scale?: number }) {
  return (
    <group scale={scale}>
      {/* cargo box */}
      <RoundedBox args={[1.25, 0.72, 0.7]} radius={0.08} smoothness={4} position={[-0.18, 0.52, 0]} castShadow>
        <meshStandardMaterial color={color} roughness={0.45} />
      </RoundedBox>
      {/* stripe + logo plate */}
      <mesh position={[-0.18, 0.5, 0.352]}>
        <planeGeometry args={[1.05, 0.06]} />
        <meshStandardMaterial color="white" transparent opacity={0.85} />
      </mesh>
      <mesh position={[-0.18, 0.5, -0.352]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[1.05, 0.06]} />
        <meshStandardMaterial color="white" transparent opacity={0.85} />
      </mesh>
      {/* cabin */}
      <RoundedBox args={[0.46, 0.54, 0.68]} radius={0.1} smoothness={4} position={[0.62, 0.43, 0]} castShadow>
        <meshStandardMaterial color={NAVY} roughness={0.5} />
      </RoundedBox>
      {/* windshield */}
      <mesh position={[0.83, 0.55, 0]} rotation={[0, Math.PI / 2, 0.18]}>
        <planeGeometry args={[0.56, 0.22]} />
        <meshStandardMaterial color="#bcd6ff" metalness={0.3} roughness={0.1} emissive="#4b7bd4" emissiveIntensity={0.15} />
      </mesh>
      {/* headlights */}
      <mesh position={[0.855, 0.3, 0.22]}>
        <sphereGeometry args={[0.04, 12, 12]} />
        <meshStandardMaterial color="#fff6d6" emissive="#ffd27a" emissiveIntensity={1.2} />
      </mesh>
      <mesh position={[0.855, 0.3, -0.22]}>
        <sphereGeometry args={[0.04, 12, 12]} />
        <meshStandardMaterial color="#fff6d6" emissive="#ffd27a" emissiveIntensity={1.2} />
      </mesh>
      <Wheel position={[-0.5, 0.16, 0.34]} />
      <Wheel position={[-0.5, 0.16, -0.34]} />
      <Wheel position={[0.55, 0.16, 0.34]} />
      <Wheel position={[0.55, 0.16, -0.34]} />
    </group>
  );
}

function DrivingVan({ curve, speed = 0.035 }: { curve: THREE.CatmullRomCurve3; speed?: number }) {
  const ref = useRef<THREE.Group>(null);
  const t = useRef(0.02);
  useFrame((_, dt) => {
    t.current = (t.current + dt * speed) % 1;
    const p = curve.getPointAt(t.current);
    const tan = curve.getTangentAt(t.current);
    if (ref.current) {
      ref.current.position.set(p.x, 0.02 + Math.sin(t.current * 220) * 0.006, p.z);
      ref.current.rotation.y = Math.atan2(-tan.z, tan.x);
    }
  });
  return (
    <group ref={ref}>
      <Van scale={0.42} />
    </group>
  );
}

function Road({ curve }: { curve: THREE.CatmullRomCurve3 }) {
  const geo = useMemo(() => {
    const pts = curve.getSpacedPoints(400);
    const w = 0.16;
    const pos: number[] = [];
    const idx: number[] = [];
    pts.forEach((p, i) => {
      const t = curve.getTangentAt(i / 400);
      const n = new THREE.Vector3(-t.z, 0, t.x).normalize().multiplyScalar(w);
      pos.push(p.x + n.x, 0.005, p.z + n.z, p.x - n.x, 0.005, p.z - n.z);
      if (i < pts.length - 1) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }, [curve]);
  const dashes = useMemo(() => curve.getSpacedPoints(300).map((p) => [p.x, 0.012, p.z] as [number, number, number]), [curve]);
  const lineRef = useRef<{ material: { dashOffset: number } } | null>(null);
  useFrame((_, dt) => {
    if (lineRef.current) lineRef.current.material.dashOffset -= dt * 0.25;
  });
  return (
    <group>
      <mesh geometry={geo} receiveShadow>
        <meshStandardMaterial color="#16255c" roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      <Line ref={lineRef as never} points={dashes} color="#ffd2b5" lineWidth={1.4} dashed dashSize={0.08} gapSize={0.08} />
    </group>
  );
}

function City({ name, position, home }: { name: string; position: [number, number, number]; home?: boolean }) {
  const ring = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!ring.current) return;
    const s = 1 + ((clock.elapsedTime * 0.8) % 1) * 1.6;
    ring.current.scale.set(s, s, s);
    (ring.current.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - ((clock.elapsedTime * 0.8) % 1));
  });
  const blocks = useMemo(() => {
    const r: [number, number, number, number][] = [];
    let seed = name.length * 97;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 9; i++) {
      const a = rnd() * Math.PI * 2;
      const d = 0.35 + rnd() * 0.45;
      r.push([Math.cos(a) * d, 0.08 + rnd() * 0.32, Math.sin(a) * d, 0.1 + rnd() * 0.1]);
    }
    return r;
  }, [name]);
  return (
    <group position={position}>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[0.22, 0.26, 48]} />
        <meshBasicMaterial color={home ? "#0fb5a2" : ORANGE} transparent opacity={0.5} />
      </mesh>
      {blocks.map(([x, h, z, w], i) => (
        <mesh key={i} position={[x, h / 2, z]} castShadow receiveShadow>
          <boxGeometry args={[w, h, w]} />
          <meshStandardMaterial color={i % 3 === 0 ? "#f3e6da" : "#ffffff"} roughness={0.7} />
        </mesh>
      ))}
      <Float speed={2} floatIntensity={0.4} rotationIntensity={0}>
        <mesh position={[0, 0.62, 0]} castShadow>
          <sphereGeometry args={[0.07, 24, 24]} />
          <meshStandardMaterial color={home ? "#0fb5a2" : ORANGE} emissive={home ? "#0fb5a2" : ORANGE} emissiveIntensity={0.4} />
        </mesh>
      </Float>
      <Html position={[0, 0.9, 0]} center distanceFactor={12} zIndexRange={[10, 0]}>
        <div style={{ font: "600 13px Inter Variable, system-ui", color: "#16255c", background: "white", padding: "4px 10px", borderRadius: 999, boxShadow: "0 4px 14px rgba(14,27,44,.18)", whiteSpace: "nowrap", pointerEvents: "none" }}>
          {name}
          {home ? " · home" : ""}
        </div>
      </Html>
    </group>
  );
}

function Parcel({ position, delay }: { position: [number, number, number]; delay: number }) {
  return (
    <Float speed={1.6} floatIntensity={0.8} rotationIntensity={0.6} floatingRange={[0.1, 0.4]}>
      <group position={position} rotation={[0.2, delay, 0.1]}>
        <RoundedBox args={[0.32, 0.24, 0.26]} radius={0.025} castShadow>
          <meshStandardMaterial color="#d9a66b" roughness={0.85} />
        </RoundedBox>
        <mesh position={[0, 0.121, 0]}>
          <boxGeometry args={[0.07, 0.002, 0.262]} />
          <meshStandardMaterial color="#b98549" />
        </mesh>
      </group>
    </Float>
  );
}

function Rig() {
  useFrame(({ camera, pointer }) => {
    camera.position.x += (pointer.x * 0.9 - camera.position.x) * 0.03;
    camera.position.y += (9.6 + pointer.y * 0.6 - camera.position.y) * 0.03;
    camera.lookAt(0, 0, 0.3);
  });
  return null;
}

function Ground() {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow position={[0, -0.001, 0]}>
      <circleGeometry args={[4.6, 96]} />
      <meshStandardMaterial color="#fbe9dc" roughness={1} transparent opacity={0.9} />
    </mesh>
  );
}

export default function HeroScene() {
  const curve = useLoop();
  const [visible, setVisible] = useState(true);
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.05 });
    if (host.current) io.observe(host.current);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={host} className="size-full">
      <Canvas shadows dpr={[1, 2]} camera={{ position: [0, 9.6, 11.8], fov: 38 }} frameloop={visible ? "always" : "never"} gl={{ antialias: true, alpha: true }}>
        <ambientLight intensity={0.75} />
        <hemisphereLight args={["#fff4ec", "#c9d6ea", 0.6]} />
        <directionalLight position={[4, 8, 5]} intensity={1.6} castShadow shadow-mapSize={[1024, 1024]} shadow-camera-left={-7} shadow-camera-right={7} shadow-camera-top={7} shadow-camera-bottom={-7} />
        <Rig />
        <Ground />
        <Road curve={curve} />
        <City name="Oran" position={CITY_POS.Oran} />
        <City name="Algiers" position={CITY_POS.Algiers} />
        <City name="Annaba" position={CITY_POS.Annaba} home />
        <DrivingVan curve={curve} />
        <Parcel position={[-1.2, 1.1, 1.4]} delay={0.3} />
        <Parcel position={[1.5, 1.35, -0.3]} delay={1.2} />
        <Parcel position={[0.2, 1.6, 1.9]} delay={2.1} />
        <ContactShadows position={[0, 0, 0]} opacity={0.35} scale={14} blur={2.4} far={3} />
      </Canvas>
    </div>
  );
}
