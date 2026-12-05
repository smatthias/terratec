# Machine setup compatibility fixtures

These JSON fixtures were specified by hand and serialized/hashed with Python's
standard JSON and SHA-256 libraries. No TerraTec CAM exporter generated the
expected low-level geometry vectors. Tests separately pin the manifest hash.

`vectors-v1.json` contains 10 exact cases. A 2 mm tool crosses the rectangle
X=20..30, Y=20..30 at Z=5 (blocked); the same traverse at Z=11 clears its 10 mm
top. A center at X=19 touches with radius 1; X=18.9 clears. Face selection and
absent selectors exercise separate A/B diagnostics. The arc centered at (5,15)
with radius 10 reaches the clamp at Y=24..26 although both endpoints are (5,5).
Additional cases isolate stock limits and the cutter's work-offset envelope.

`design-v1.json` is a manually specified 100×100×18 mm panel with one 5 mm drill
on each face, at u=v=25 and depth 5. Its A-only clamp blocks A and leaves B clear.
The report SHA binds its normalized design. CLI tests create clear, disabled and
empty variants without rewriting these frozen files.
