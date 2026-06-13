import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Mesh } from 'three';
import type { Vec3 } from '../levels/types';

interface Props {
  position: Vec3;
  collected: boolean;
}

// A spinning, bobbing gold coin (a thin cylinder turned on its side).
export function Coin({ position, collected }: Props) {
  const ref = useRef<Mesh>(null);

  useFrame((state, delta) => {
    if (!ref.current) return;
    ref.current.rotation.y += delta * 3;
    ref.current.position.y =
      position[1] + Math.sin(state.clock.elapsedTime * 2 + position[0]) * 0.2;
  });

  if (collected) return null;

  return (
    <mesh ref={ref} position={position} rotation={[Math.PI / 2, 0, 0]} castShadow>
      <cylinderGeometry args={[0.45, 0.45, 0.12, 20]} />
      <meshStandardMaterial color="#ffcf33" metalness={0.6} roughness={0.25} emissive="#7a5a00" />
    </mesh>
  );
}
