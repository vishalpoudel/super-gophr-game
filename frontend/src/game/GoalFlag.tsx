import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Mesh } from 'three';
import type { Vec3 } from '../levels/types';

interface Props {
  position: Vec3;
}

// A goal flag: a pole with a waving banner on top.
export function GoalFlag({ position }: Props) {
  const flag = useRef<Mesh>(null);

  useFrame((state) => {
    if (!flag.current) return;
    flag.current.scale.x = 1 + Math.sin(state.clock.elapsedTime * 4) * 0.15;
  });

  return (
    <group position={position}>
      <mesh position={[0, 1.5, 0]} castShadow>
        <cylinderGeometry args={[0.08, 0.08, 3, 8]} />
        <meshStandardMaterial color="#cccccc" metalness={0.5} />
      </mesh>
      <mesh ref={flag} position={[0.7, 2.6, 0]} castShadow>
        <boxGeometry args={[1.3, 0.8, 0.05]} />
        <meshStandardMaterial color="#22cc66" emissive="#0a6b32" emissiveIntensity={0.4} />
      </mesh>
      <mesh position={[0, 0, 0]}>
        <sphereGeometry args={[0.18, 12, 12]} />
        <meshStandardMaterial color="#ffd700" />
      </mesh>
    </group>
  );
}
