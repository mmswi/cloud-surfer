# Cloud Surfer

An endless runner on a sea of clouds, for the browser. Surf a canyon of volumetric cloud, pump the
swells for speed, jump the holes and stay ahead of the storm behind you. The further you ride, the
more the sky changes: golden hour, dusk, a moonlit night with aurora, dawn, noon.

Everything you see and hear is computed: no images, no models, no sound files, no game engine. The
only assets are two fonts.

## Run it

Needs [Bun](https://bun.sh).

```sh
bun install
bun run dev        # http://localhost:3000
bun test
bun run typecheck
bun run build      # static files in dist/, host them anywhere
```

The browser needs WebGL2 and float render targets, which every current desktop and phone browser has.

## Controls

|              | Keyboard           | Touch                     | Gamepad           |
| ------------ | ------------------ | ------------------------- | ----------------- |
| Carve, spin  | ← → or A D         | drag the left thumb       | left stick        |
| Dive         | ↓, S or Shift      | hold the right thumb      | B or right trigger |
| Jump         | Space              | tap the right thumb       | A                 |
| Flip         | ↑ or W, in the air | pull the right thumb up   | Y                 |
| Pause        | P or Esc           | leave the tab             |                   |
| Sound        | M                  | the button in the menus   |                   |

- **Speed** comes from gravity. Dive while going downhill, let go before the climb.
- **Red flags** stand at the edge of a hole. Jump it.
- **Lights, halos and tricks** push the storm back and fill the yellow bar. A full bar starts flow:
  more speed, double points, and rocks shatter instead of stopping you.
- **Balloons** throw you high enough for a flip.

## Map of the code

One rule holds it together: the ride is pure functions of state, input and time, and only the
renderer and the sound know about the browser. That is why `bun test` can ride whole courses.

- `src/world/` is the place: the shape of the clouds, the course and its obstacles, the day cycle.
  `cloud-surface.ts` is the centre of the game. The physics rides its height function, and the
  renderer bakes the same function into a texture, so the board always touches the cloud you see.
- `src/surfer/` is the rider: physics, body pose, scarf, chase camera.
- `src/game/` is the rules: score, flow, storm, the autopilot behind the title screen, and `game.ts`,
  which ties one page together.
- `src/render/` and `src/shaders/` draw a frame. `renderer.ts` lists the passes in order.
- `src/effects/` is spray, sparks and splashes. `src/sound/` is wind, thunder and generated music.
- `src/ui/` is the HUD and menus. `src/math/` and `src/webgl/` are the small tools under all of it.

`docs/plans/` holds one plan per feature, with its status.

## Look at one place

`?seed=5` fixes the course and `?from=3000` starts there, so `?seed=5&from=3000` opens at night.

## License

[MIT](LICENSE). The two fonts, Shrikhand and Instrument Sans, are under the SIL Open Font License 1.1.
