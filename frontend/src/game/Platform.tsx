import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Mesh } from 'three';
import type { PlatformDef } from '../levels/types';

interface Props {
  def: PlatformDef;
  // Called every frame with this platform's live center so physics can track it.
  onUpdate?: (center: [number, number, number]) => void;
}

// A box platform. If def.move is set, it oscillates along an axis. Its live
// position is reported back via onUpdate so the player can ride it.
export function Platform({ def, onUpdate }: Props) {
  const ref = useRef<Mesh>(null);
  const t = useRef(0);

  useFrame((_, delta) => {
    if (!ref.current) return;
    const [x, y, z] = def.position;
    if (def.move) {
      t.current += delta * def.move.speed;
      const offset = Math.sin(t.current) * def.move.range;
      const pos: [number, number, number] = [x, y, z];
      if (def.move.axis === 'x') pos[0] = x + offset;
      else if (def.move.axis === 'y') pos[1] = y + offset;
      else pos[2] = z + offset;
      ref.current.position.set(pos[0], pos[1], pos[2]);
      onUpdate?.(pos);
    } else {
      onUpdate?.([x, y, z]);
    }
  });

  return (
    <mesh ref={ref} position={def.position} castShadow receiveShadow>
      <boxGeometry args={def.size} />
      <meshStandardMaterial color={def.color} />
    </mesh>
  );
}
