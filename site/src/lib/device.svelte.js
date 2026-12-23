// One place that decides how much motion and 3D a device gets.
//   light     phone or touch-first screen: cartoon by default, and if 3D is
//             chosen, residue beads at 1x without shadows
//   lowPower  set for the session when 3D frames keep running slowly
//   rich()    morph, beam-in, lollipop intro and count-ups
const mq = (q) => typeof matchMedia !== 'undefined' && matchMedia(q).matches;
export const reduceMotion = mq('(prefers-reduced-motion: reduce)');
export const device = $state({
  light: mq('(pointer: coarse)') || mq('(max-width: 640px)'),
  lowPower: typeof navigator !== 'undefined' && !!navigator.connection?.saveData,
});
export const rich = () => !reduceMotion && !device.light && !device.lowPower;
