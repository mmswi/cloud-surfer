# Cloud Surfer: the game

An endless runner in a sea of clouds. The camera sits low behind the surfer, the sun hangs ahead, and
every carve throws spray. Movement reference: carve, climb the wall, launch off the lip, spin, land.

**The one rule of the run:** a storm chases you. Riding well (diving down slopes, clean landings,
tricks) outruns it; mistakes let it catch up. Falling through a hole in the clouds also ends the run.

**Decisions**
- Raw WebGL2, no runtime dependency, no asset files: clouds, characters, music are all computed.
- The cloud surface is one TypeScript function. It drives the physics and is baked row by row into a
  height texture the shader reads, so what you see and what you ride cannot drift apart.
- The simulation is pure (state + input + dt), so `bun test` can play the game without a browser.
- World axes: x right, y up, z forward, in metres.

**Features, in build order.** Each has its own plan, checked off as its commits land.

1. [Foundation](01-foundation.md)
2. [Cloud sea](02-cloud-sea.md)
3. [Surfer](03-surfer.md)
4. [Spray and wake](04-spray-and-wake.md)
5. [Run rules](05-run-rules.md)
6. [HUD and menus](06-hud-and-menus.md)
7. [Sound](07-sound.md)
8. [A living sky](08-living-sky.md)
9. [Feel and performance](09-feel-and-performance.md)
