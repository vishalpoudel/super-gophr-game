import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group } from 'three';
import type { EnemyDef } from '../levels/types';

interface Props {
  def: EnemyDef;
  defeated: boolean;
  onUpdate: (center: [number, number, number]) => void;
}

// A patrolling enemy (a red spiky-looking blob). Oscillates along its axis and
// reports its live center for collision checks against the player.
export function Enemy({ def, defeated, onUpdate }: Props) {
  const ref = useRef<Group>(null);
  const t = useRef(0);

  useFrame((_, delta) => {
    if (!ref.current || defeated) return;
    t.current += delta * def.speed;
    const offset = Math.sin(t.current) * def.range;
    const [x, y, z] = def.position;
    const pos: [number, number, number] = [x, y, z];
    if (def.axis === 'x') pos[0] = x + offset;
    else pos[2] = z + offset;
    ref.current.position.set(pos[0], pos[1], pos[2]);
    ref.current.rotation.y += delta * 2;
    onUpdate(pos);
  });

  if (defeated) return null;

  return (
    <group ref={ref} position={def.position}>
      <mesh castShadow>
        <dodecahedronGeometry args={[0.6, 0]} />
        <meshStandardMaterial color="#d63b3b" roughness={0.5} />
      </mesh>
      {/* eyes */}
      <mesh position={[0.25, 0.2, 0.45]}>
        <sphereGeometry args={[0.12, 12, 12]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      <mesh position={[-0.25, 0.2, 0.45]}>
        <sphereGeometry args={[0.12, 12, 12]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
    </group>
  );
}
