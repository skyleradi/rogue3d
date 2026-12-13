// three ships as a classic script (a UMD build), so every module reaches it
// through this one bridge file: one import to change if the vendored build moves.
export const THREE = window.THREE;

// Colour management on. Without it every hex in the game is treated as if it were
// already linear and then encoded to sRGB on the way out, so an ember orange
// arrives on screen as pale beige. With it, a colour picked in a hex picker is the
// colour you see, and textures tagged sRGB are decoded properly.
if (THREE.ColorManagement) THREE.ColorManagement.legacyMode = false;

export default THREE;
