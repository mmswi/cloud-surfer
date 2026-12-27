# Cloud Surfer

An endless runner on a sea of clouds, for the browser. Surf a canyon of volumetric cloud, pump the
swells for speed, jump the holes and stay ahead of the storm behind you. The further you ride, the
more the sky changes: golden hour, dusk, a moonlit night with aurora, dawn, noon.

Everything you see and hear is computed: no images, no models, no sound files, no game engine. The
only assets are two fonts and the sponsor's logo.

Cloud Surfer is a game demo, made only to promote [teamabled](https://teamabled.com). The teamabled
name and logo are not under the MIT license: see [License](#license).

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

## The prompts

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

The first playable version came out of those two. The messages after it, in order:

1. > the game is really cool. how do you escape the storm?
2. > I want to post this game, made by you in 50 minutes, on x and linkedin.
   >
   > also, how do I deploy it on vercel?
3. > [screenshot] how do I select the project?
4. > [screenshot]

   Both screenshots were of the Vercel setup.
5. > ok, now can you make me a short 30-second video of you playing the game, so I can put it on social media?
6. > how long does it take?
7. > yes, fix it, commit and push

   Making the video had turned up a bug: a rock broken in flow stayed standing.
8. > are there only fonts in package.json?
9. > fix what needs fixing and push

   This one led to the last four fixes: restarting after an ending, the lightning, the sound in a
   hidden tab, and a missing WebGL2.
10. > it's ok, it's already posted, you fix it and push

Two messages about the author's own Claude Code setup are left out.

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

The later ones:

1. > foarte tare jocul. cum scapi de furtuna?
2. > vreau sa postez pe x si linkedin acest joc facut de tine in 50 de minute.
   >
   > de asemenea, cum fac deploy-ul pe vercel?
3. > [screenshot] cum selectez proiectul?
4. > [screenshot]
5. > ok, acum poti sa imi faci un video scurt de 30 de secunde in care te joci jocul, ca sa-l pun pe social media?
6. > cat dureaza?
7. > da, repara, comit si push
8. > in package.json sunt doar fonturi?
9. > repara ce e de reparat si fa push
10. > e ok, e postat deja, tu repara si fa push

</details>

## License

The game's code is under [MIT](LICENSE). The two fonts, Shrikhand and Instrument Sans, are under the
SIL Open Font License 1.1.

**The MIT license does not cover anything that belongs to teamabled.** That means the teamabled name,
the logo (including `src/ui/teamabled-logo.svg`), [teamabled.com](https://teamabled.com) with
everything on it, and any other teamabled brand or product material. All rights to them stay with
their owner, and this repository gives you no permission to use them. If you publish your own version
of the game, take out the logo and the "Sponsored by" link in `index.html`.

### No obligations for teamabled

The game exists only as a demo and as promotion for teamabled. Nothing in the game or in this
repository is an offer, a contract, a warranty or a promise from teamabled, and none of it is legally
binding on teamabled. teamabled does not provide support for the game and is not liable for its use.
