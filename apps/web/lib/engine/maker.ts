/**
 * The person who made Huddle, standing by the fountain. A fixed character, not an account:
 * nothing about it reaches the world server or anyone's identity.
 */
export const MAKER = {
  name: 'Harshit',
  url: 'https://harshit.page',
  sheet: '/maker/harshit.png',
  /** the landmark he stands by, and where he'd like to stand from it (the nearest open spot wins) */
  landmark: 'fountain',
  offset: [-64, 8] as const,
  /** how close you need to be for the hello card */
  reach: 84,
}
