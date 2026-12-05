/**
 * Phones: touch screens that are narrow in portrait or short in landscape. Mobile UI cleanup
 * rules in styles/main.css use the same media query.
 */
export const PHONE_QUERY =
  '(pointer: coarse) and (max-width: 700px), (pointer: coarse) and (max-height: 600px) and (orientation: landscape)';

export const isPhone = (): boolean =>
  typeof matchMedia === 'function' && matchMedia(PHONE_QUERY).matches;
