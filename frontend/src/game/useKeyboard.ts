import { useEffect, useRef } from 'react';

export interface InputState {
  forward: boolean;
  back: boolean;
  left: boolean;
  right: boolean;
  jump: boolean;
}

// Returns a stable ref whose .current always reflects the live key state.
// Reading from a ref inside useFrame avoids re-renders on every keypress.
export function useKeyboard(): React.MutableRefObject<InputState> {
  const state = useRef<InputState>({
    forward: false,
    back: false,
    left: false,
    right: false,
    jump: false,
  });

  useEffect(() => {
    const set = (code: string, pressed: boolean) => {
      switch (code) {
        case 'KeyW':
        case 'ArrowUp':
          state.current.forward = pressed;
          break;
        case 'KeyS':
        case 'ArrowDown':
          state.current.back = pressed;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          state.current.left = pressed;
          break;
        case 'KeyD':
        case 'ArrowRight':
          state.current.right = pressed;
          break;
        case 'Space':
          state.current.jump = pressed;
          break;
      }
    };

    const down = (e: KeyboardEvent) => {
      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)
      ) {
        e.preventDefault();
      }
      set(e.code, true);
    };
    const up = (e: KeyboardEvent) => set(e.code, false);

    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  return state;
}
