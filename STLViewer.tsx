'use client';

import React, { Suspense, useRef, useState, useCallback } from 'react';
import { Canvas, useFrame, useLoader } from '@react-three/fiber';
import {
  OrbitControls,
  Environment,
  ContactShadows,
  Html,
  useProgress,
} from '@react-three/drei';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader';
import * as THREE from 'three';

// ─── Types ───────────────────────────────────────────────────────────────────

interface DiagnosticAnnotation {
  id: string;
  position: [number, number, number];
  label: string;
  severity: 'low' | 'medium' | 'high';
  type: 'caries' | 'bone_resorption' | 'fracture' | 'healthy';
}

interface STLViewerProps {
  url: string;
  annotations?: DiagnosticAnnotation[];
  wireframe?: boolean;
  onMeshLoaded?: (info: { vertices: number; faces: number }) => void;
}

// ─── Severity Colour Map ─────────────────────────────────────────────────────

const severityColor: Record<string, string> = {
  low:    '#FFC933',
  medium: '#CC4400',
  high:   '#8B0000',
};

const typeIcon: Record<string, string> = {
  caries:          '⬤',
  bone_resorption: '▲',
  fracture:        '✦',
  healthy:         '●',
};

// ─── Loading Overlay ─────────────────────────────────────────────────────────

function Loader() {
  const { progress } = useProgress();
  return (
    <Html center>
      <div className="flex flex-col items-center gap-3">
        <div className="w-14 h-14 rounded-full border-2 border-crimson-500/20 border-t-crimson-500 animate-spin" />
        <p className="font-serif text-crimson-500 text-sm tracking-widest uppercase">
          Loading Mesh — {Math.round(progress)}%
        </p>
      </div>
    </Html>
  );
}

// ─── Annotation Pin ──────────────────────────────────────────────────────────

function AnnotationPin({ annotation }: { annotation: DiagnosticAnnotation }) {
  const [hovered, setHovered] = useState(false);
  const color = severityColor[annotation.severity];

  return (
    <group position={annotation.position}>
      <mesh
        onPointerOver={() => setHovered(true)}
        onPointerOut={() => setHovered(false)}
      >
        <sphereGeometry args={[0.08, 16, 16]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={hovered ? 0.8 : 0.4}
          roughness={0.2}
          metalness={0.1}
        />
      </mesh>

      {hovered && (
        <Html distanceFactor={8} style={{ pointerEvents: 'none' }}>
          <div
            style={{
              background: 'rgba(253,251,244,0.97)',
              border: `1px solid ${color}`,
              borderRadius: '4px',
              padding: '8px 12px',
              minWidth: '140px',
              boxShadow: '0 4px 20px rgba(44,50,64,0.15)',
              fontFamily: 'DM Sans, sans-serif',
            }}
          >
            <p style={{ color, fontWeight: 600, fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '2px' }}>
              {typeIcon[annotation.type]} {annotation.type.replace('_', ' ')}
            </p>
            <p style={{ color: '#2C3240', fontSize: '12px', fontWeight: 500 }}>
              {annotation.label}
            </p>
            <p style={{ color: '#888', fontSize: '10px', textTransform: 'capitalize', marginTop: '2px' }}>
              Severity: {annotation.severity}
            </p>
          </div>
        </Html>
      )}
    </group>
  );
}

// ─── Dental Mesh ─────────────────────────────────────────────────────────────

function DentalMesh({
  url,
  wireframe,
  onMeshLoaded,
}: {
  url: string;
  wireframe: boolean;
  onMeshLoaded?: STLViewerProps['onMeshLoaded'];
}) {
  const geometry = useLoader(STLLoader, url);
  const meshRef = useRef<THREE.Mesh>(null);
  const [loaded, setLoaded] = useState(false);

  // Center geometry
  React.useEffect(() => {
    if (geometry) {
      geometry.computeBoundingBox();
      geometry.center();
      geometry.computeVertexNormals();

      if (!loaded) {
        setLoaded(true);
        const vCount = geometry.attributes.position.count;
        const fCount = geometry.index ? geometry.index.count / 3 : vCount / 3;
        onMeshLoaded?.({ vertices: vCount, faces: Math.round(fCount) });
      }
    }
  }, [geometry, loaded, onMeshLoaded]);

  // Subtle idle rotation
  useFrame((_, delta) => {
    if (meshRef.current) {
      meshRef.current.rotation.y += delta * 0.12;
    }
  });

  return (
    <mesh ref={meshRef} geometry={geometry} castShadow receiveShadow>
      <meshPhysicalMaterial
        color="#F0E8D0"
        roughness={0.55}
        metalness={0.05}
        clearcoat={0.3}
        clearcoatRoughness={0.2}
        wireframe={wireframe}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

// ─── Main STLViewer ──────────────────────────────────────────────────────────

export default function STLViewer({
  url,
  annotations = [],
  wireframe = false,
  onMeshLoaded,
}: STLViewerProps) {
  const [isWireframe, setIsWireframe] = useState(wireframe);
  const [showAnnotations, setShowAnnotations] = useState(true);
  const [meshInfo, setMeshInfo] = useState<{ vertices: number; faces: number } | null>(null);

  const handleMeshLoaded = useCallback(
    (info: { vertices: number; faces: number }) => {
      setMeshInfo(info);
      onMeshLoaded?.(info);
    },
    [onMeshLoaded]
  );

  return (
    <div className="relative w-full h-full rounded-panel overflow-hidden bg-butter-100 border border-butter-200 shadow-panel">

      {/* ── Toolbar ── */}
      <div className="absolute top-3 left-3 z-10 flex gap-2">
        <button
          onClick={() => setIsWireframe(w => !w)}
          className={`px-3 py-1.5 text-xs font-sans font-medium tracking-wide rounded-academic border transition-all duration-200 ${
            isWireframe
              ? 'bg-crimson-500 text-white border-crimson-500'
              : 'bg-ivory text-slate-dental border-butter-300 hover:border-crimson-400 hover:text-crimson-500'
          }`}
        >
          Wireframe
        </button>
        <button
          onClick={() => setShowAnnotations(a => !a)}
          className={`px-3 py-1.5 text-xs font-sans font-medium tracking-wide rounded-academic border transition-all duration-200 ${
            showAnnotations
              ? 'bg-crimson-500 text-white border-crimson-500'
              : 'bg-ivory text-slate-dental border-butter-300 hover:border-crimson-400 hover:text-crimson-500'
          }`}
        >
          Annotations
        </button>
      </div>

      {/* ── Mesh Info Badge ── */}
      {meshInfo && (
        <div className="absolute top-3 right-3 z-10 bg-ivory/90 border border-butter-200 rounded-academic px-3 py-1.5 text-xs font-mono text-slate-dental/70 backdrop-blur-sm">
          {meshInfo.vertices.toLocaleString()} verts · {meshInfo.faces.toLocaleString()} faces
        </div>
      )}

      {/* ── Legend ── */}
      {showAnnotations && annotations.length > 0 && (
        <div className="absolute bottom-3 left-3 z-10 bg-ivory/90 border border-butter-200 rounded-panel p-3 backdrop-blur-sm space-y-1.5">
          <p className="text-xs font-sans font-semibold text-slate-dental/50 uppercase tracking-widest mb-2">
            Legend
          </p>
          {(['high', 'medium', 'low'] as const).map(sev => (
            <div key={sev} className="flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                style={{ background: severityColor[sev] }}
              />
              <span className="text-xs font-sans text-slate-dental capitalize">{sev} severity</span>
            </div>
          ))}
        </div>
      )}

      {/* ── Navigation hint ── */}
      <div className="absolute bottom-3 right-3 z-10 text-xs font-sans text-slate-dental/40 text-right leading-relaxed">
        Drag to rotate · Scroll to zoom · Right-drag to pan
      </div>

      {/* ── Three.js Canvas ── */}
      <Canvas
        camera={{ position: [0, 0, 4], fov: 45 }}
        shadows
        gl={{ antialias: true, alpha: true }}
        style={{ background: 'transparent' }}
      >
        {/* Lighting */}
        <ambientLight intensity={0.6} />
        <directionalLight
          position={[5, 8, 5]}
          intensity={1.2}
          castShadow
          shadow-mapSize={[2048, 2048]}
        />
        <directionalLight position={[-4, 2, -4]} intensity={0.4} color="#fff3c4" />
        <pointLight position={[0, -4, 2]} intensity={0.3} color="#8B0000" />

        <Suspense fallback={<Loader />}>
          <DentalMesh
            url={url}
            wireframe={isWireframe}
            onMeshLoaded={handleMeshLoaded}
          />

          {/* Annotations */}
          {showAnnotations &&
            annotations.map(ann => (
              <AnnotationPin key={ann.id} annotation={ann} />
            ))}

          <ContactShadows
            position={[0, -1.8, 0]}
            opacity={0.35}
            scale={6}
            blur={2.5}
            color="#2C3240"
          />
          <Environment preset="studio" />
        </Suspense>

        <OrbitControls
          enablePan
          enableZoom
          enableRotate
          minDistance={1.5}
          maxDistance={12}
          dampingFactor={0.06}
          enableDamping
        />
      </Canvas>
    </div>
  );
}
