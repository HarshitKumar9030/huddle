/**
 * Words for the bundled Zenith demo campus. Rooms without an entry fall back to the
 * manifest's activity line, so another campus works without editing this file.
 */
export const ROOM_LINES: Record<string, string> = {
  leighton: 'Lecture hall. Catch the talk up front or work at a team table.',
  bencho: 'Lecture hall. Catch the talk up front or work at a team table.',
  hinton: 'Lecture hall. Catch the talk up front or work at a team table.',
  'focus-pod-1': 'Heads down. Talk only when you both choose to.',
  'focus-pod-2': 'Heads down. Talk only when you both choose to.',
  'focus-pod-3': 'Heads down. Talk only when you both choose to.',
  'focus-pod-4': 'Heads down. Talk only when you both choose to.',
  'main-office': 'Reception, and private time with staff.',
  'innovation-lab': 'Ping-pong, games and couches. Stay a while.',
  'neural-lab': 'Compute demos and study groups. Pull up a bench.',
  'makers-lab': 'Workshops and prototypes. Bring something half built.',
}

export const AUDIO_LABEL: Record<string, string> = {
  room: 'Shared room audio',
  quiet: 'Quiet by default',
  open: 'Open area',
}
