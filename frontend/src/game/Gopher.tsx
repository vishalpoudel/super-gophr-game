import { forwardRef } from 'react';
import type { Group } from 'three';

// The player character: a friendly gopher built from primitives.
// Forwarded ref points at the root group so the Player controller can move it.
export const Gopher = forwardRef<Group>(function Gopher(_props, ref) {
  return (
    <group ref={ref}>
      {/* body */}
      <mesh position={[0, 0, 0]} castShadow>
        <capsuleGeometry args={[0.4, 0.7, 8, 16]} />
        <meshStandardMaterial color="#a9794f" roughness={0.7} />
      </mesh>
      {/* belly */}
      <mesh position={[0, -0.1, 0.32]} castShadow>
        <sphereGeometry args={[0.3, 16, 16]} />
        <meshStandardMaterial color="#e8c9a0" roughness={0.8} />
      </mesh>
      {/* head */}
      <mesh position={[0, 0.7, 0]} castShadow>
        <sphereGeometry args={[0.42, 20, 20]} />
        <meshStandardMaterial color="#b9895f" roughness={0.7} />
      </mesh>
      {/* snout */}
      <mesh position={[0, 0.6, 0.38]}>
        <sphereGeometry args={[0.18, 14, 14]} />
        <meshStandardMaterial color="#e8c9a0" />
      </mesh>
      {/* eyes */}
      <mesh position={[0.16, 0.8, 0.34]}>
        <sphereGeometry args={[0.07, 10, 10]} />
        <meshStandardMaterial color="#1a1a1a" />
      </mesh>
      <mesh position={[-0.16, 0.8, 0.34]}>
        <sphereGeometry args={[0.07, 10, 10]} />
        <meshStandardMaterial color="#1a1a1a" />
      </mesh>
      {/* ears */}
      <mesh position={[0.3, 1.0, 0]}>
        <sphereGeometry args={[0.12, 10, 10]} />
        <meshStandardMaterial color="#8f6a45" />
      </mesh>
      <mesh position={[-0.3, 1.0, 0]}>
        <sphereGeometry args={[0.12, 10, 10]} />
        <meshStandardMaterial color="#8f6a45" />
      </mesh>
      {/* two front teeth */}
      <mesh position={[0.06, 0.48, 0.52]}>
        <boxGeometry args={[0.08, 0.14, 0.04]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      <mesh position={[-0.06, 0.48, 0.52]}>
        <boxGeometry args={[0.08, 0.14, 0.04]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
    </group>
  );
});
