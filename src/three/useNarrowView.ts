import { useThree } from '@react-three/fiber'

/** True on phone-width viewports, where compositions need to sit further back. */
export function useNarrowView() {
  return useThree((state) => state.size.width < 760)
}
