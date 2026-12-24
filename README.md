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

## The prompt

Claude Code (Opus 5.6) wrote the game from two messages. The first set up the project:

> I want us to make a browser game out of nothing but JavaScript and math. But you can use other
> tools too, as you see fit. The game will be called cloud surfer.

It also gave the coding rules that are now in [`CLAUDE.md`](CLAUDE.md). The second asked for the game:

> As you work, I want you to commit atomically. Make a plan for each feature, break it into pieces
> and execute.
>
> This is how I see the game: an endless runner. [video] is an example of the movement, except the
> surfing happens in clouds.
>
> You are free to do whatever you want in the game and to be as creative as possible. You have to make
> sure it works in the browser.
>
> You have 2 hours.
>
> I allow you to do whatever you want in this project and to install whatever dependencies you need.

The messages after that asked for fixes, not features.

<details>
<summary>The original, in Romanian</summary>

> vreau sa cream un joc in browser doar din javascript si matematica. dar poti sa folosesti si alte
> tool-uri, cum consideri tu.
>
> jocul se va numi cloud surfer

> pe masura ce lucrezi, vreau sa comiti atomic. iti faci planuri pentru fiecare feature in parte,
> spargi pe bucati si executi.
>
> jocul il vad astfel
>
> un endless runner [video] - aici e un exemplu de miscare, doar ca se face in nori surfingul
>
> esti liber sa faci ce vrei in joc si sa fii maxim de creativ. trebuie sa te asiguri ca functioneaza
> in browser.
>
> ai la dispozitie 2 ore.
>
> iti dau voie sa faci ce vrei tu in acest proiect, sa instalezi ce dependinte ai nevoie

</details>

## License

[MIT](LICENSE). The two fonts, Shrikhand and Instrument Sans, are under the SIL Open Font License 1.1.
