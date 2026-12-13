// three ships as a classic script (a UMD build), so every module reaches it
// through this one bridge file: one import to change if the vendored build moves.
export const THREE = window.THREE;
export default THREE;
