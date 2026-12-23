# 02 Cloud sea

Goal: fly over an endless, volumetric, back-lit sea of clouds with a winding canyon to ride in.

- [x] Cloud surface: swells to pump, canyon walls to climb, holes to jump, one pure function
- [x] Surface texture: a ring buffer of baked rows, so only new rows are computed as you move
- [x] Tiling 3D noise made on the GPU at start
- [x] Sky: gradient, sun, distant cumulus, sea far below the holes
- [x] Volumetric cloud pass: march the surface texture, light it from the sun

**Why march and not mesh:** a displaced mesh reads as snow. Clouds need soft, see-through edges.
**Cost control:** half-resolution pass, step length taken from the height above the surface.
