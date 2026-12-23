# 05 Run rules

Goal: an endless run that starts easy, gets harder, and always ends because of something you did.

- [x] Course: seeded chunks of holes, rock spires, light trails and halos
- [x] Run state: distance, score, multiplier, storm gap, flow
- [x] Rock spires and halos drawn as computed meshes, lights as glowing particles

**Storm.** Starts just above coasting speed and gets faster with distance. Lights, halos and tricks push it
back, hitting a rock lets it gain. The gap to the storm is the only health bar.
**Flow.** Lights and tricks fill it. When full: seven seconds of speed, magnetism and no collisions.
**Fairness.** Every hole starts right behind a swell crest with a raised lip, and every row of
obstacles leaves a free lane. Both are tested.
