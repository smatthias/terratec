# Structured design commands v1

Open Assisted design commands in the Project panel. This is a deterministic local
command interface for furniture, wall and opening edits, intended as a bounded target for future proposal
adapters. No language model, natural-language parser or external service is used.

## Request

```json
{
  "version": 1,
  "units": "m",
  "roomId": "room-1",
  "commands": [
    {
      "op": "add-cabinet",
      "item": {
        "id": "proposed-cabinet",
        "name": "Storage",
        "width": 0.6,
        "depth": 0.4,
        "height": 1.2,
        "x": 0,
        "z": 0
      }
    },
    {"op": "move", "id": "proposed-cabinet", "x": 1, "z": 0},
    {"op": "rotate", "id": "proposed-cabinet", "rotation": 90}
  ]
}
```

Use the active room ID shown in the panel. Existing furniture IDs and wall IDs are listed.
Input is limited to 32 KiB of UTF-8 JSON and 1–20 commands. Unknown operations
and fields are rejected; no command content is evaluated as code.

| Operation | Fields besides `op` | Meaning |
| --- | --- | --- |
| `set-relationship` | `wall`, `other`, `relationship` | Set/replace a wall-pair rule: parallel or perpendicular |
| `remove-relationship` | `wall`, `other` | Remove an existing wall-pair rule |
| `lock-point` | `corner` | Lock an unlocked corner at its current coordinates |
| `unlock-point` | `corner` | Remove an existing point lock |
| `set-length` | `wall`, `length` | Set/replace a fixed wall length in metres and solve free corners |
| `remove-length` | `wall` | Remove an existing fixed length |
| `add-opening` | `opening` | Add a complete door/window record with a unique ID and explicit host wall |
| `update-opening` | `opening` | Replace an existing opening record, keeping its ID |
| `remove-opening` | `id` | Remove an existing opening |
| `add-cabinet` | `item` | Add a cabinet with a unique ID |
| `move` | `id`, `x`, `z` | Absolute position in metres; no grid snapping |
| `rotate` | `id`, `rotation` | Absolute rotation in degrees, 0 ≤ value < 360 |
| `rename` | `id`, `name` | Set a 1–60 character name |
| `remove` | `id` | Remove an existing furniture item |
| `move-wall` | `wall`, `distance` | Move a wall line in signed metres: positive outward, negative inward; no grid snapping |
| `remove-wall` | `wall` | Remove a wall, extend its neighbours to meet and remove its hosted openings |
| `replace-wall` | `wall`, `segments` | Replace a wall with 1–8 clockwise infinite lines through `a`/`b` points `{x,z}` in metres; no grid snapping |

`item` requires `id`, `name`, `width`, `depth`, `height`, `x`, `z`. Optional fields
are `rotation` (default 0), `thickness` (0.018 m), `shelves` (1), `material` (oak).
Existing cabinet validation applies. Placement, names and rotation of placed
furniture designs can be edited, but their definitions cannot be rewritten here.
Wall moves use the existing room constructor and rehost openings. Each move must
produce valid geometry and fit the furniture present at that point in the batch.
Saved constraints and wall locks are enforced, with no automatic rule relaxation.
Files and manufacturing
remain outside this command interface.

## Preview, apply and undo

Preview displays before/after furniture states, wall endpoints, room dimensions
and opening impacts without changing the project.
All commands run on a detached room copy. References are resolved in order, so an
added ID can be used later in the same batch. The final project must satisfy
room fit, non-overlap, height, model schema, locked-shell and constraint checks.
A new cabinet must also be individually valid at its insertion position. Existing
furniture can swap positions atomically without requiring an intermediate gap.
Invalid commands reject the whole batch. No-op batches are rejected.

Apply recomputes and validates the prepared request, checks that neither the
project nor the proposed result changed after preview, then commits through the
editor's normal room history. The batch is one undo step; redo restores the whole
batch. Editing the command text clears its preview. Switching rooms or changing
the project makes the preview stale until it is prepared again.

Commands only target the active room. Other rooms, project-level furniture design
libraries, links and saved presets remain intact. The project is not saved to disk
automatically by this panel; normal save/recovery/version-history behaviour applies.

Wall-move example: `{"op":"move-wall","wall":"north","distance":0.5}`.
Mixed wall/furniture batches still apply as one undo step. Connected openings in
other rooms must remain valid; a failed final connection check rejects the batch.

## Wall replacement

```json
{"op":"replace-wall","wall":"north","segments":[{"a":{"x":-3,"z":-2},"b":{"x":0,"z":-2.5}},{"a":{"x":0,"z":-2.5},"b":{"x":3,"z":-2}}]}
```

Lines use clockwise A → B direction. Neighbouring walls extend to intersect them.
One line preserves the wall ID; multiple lines retire it and generate unused IDs
(for example `north-1`, `north-2`). Preview lists retired/new wall and corner IDs
and opening host/position changes. Segment IDs and unknown nested fields are
rejected. Commands later in the batch may use generated IDs; references to the
retired ID fail. Saved rules on retired identities block replacement until the
user explicitly removes them in the editor. No commands relax rules implicitly.
Each replacement must produce valid geometry, openings and furniture.

## Wall removal

`{"op":"remove-wall","wall":"south"}` removes the named wall and its hosted
openings. Neighbouring wall lines extend to meet; parallel neighbours, fewer than
three remaining walls, invalid geometry, furniture fit or retained constraints
reject the batch. Removing a linked opening also fails full-project validation.
Preview lists retired/new walls and corners, removed openings and retained opening
position changes. Later commands may target surviving IDs only. Removal can be
combined with furniture edits or wall replacements in one undoable batch; rules
are never relaxed automatically.

## Opening edits

```json
{"op":"add-opening","opening":{"id":"new-door","type":"door","wall":"north","offset":1,"width":0.9,"height":2.1,"sill":0,"hinge":"A","swing":"in"}}
```

`update-opening` uses the same complete `opening` record and requires an existing
ID. Omitted dimensions/host fields are rejected; door hinge/swing default to A/in
when omitted. `remove-opening` takes only an existing `id`. Opening and furniture
IDs use separate namespaces. Windows reject door-only hinge/swing fields.

Offsets run from the explicit host wall's A endpoint in metres, without snapping.
Each opening command validates all current openings: at most 64, unique IDs, valid
hosts, finite dimensions, 0.05 m end/header clearances and horizontal separation,
floor-level doors, and window sills of at least 0.1 m. Later commands may use
new opening IDs or walls generated earlier in the batch. Invalid intermediate
opening states are rejected, even if a later command would repair them.

The preview lists complete saved/proposed records, including type, host, offset,
size, sill and door hinge/swing, so orientation-only edits remain visible. Wall
locks and final linked-opening checks are enforced. Connected openings are not
automatically propagated or unlinked. Mixed batches keep the same stale-preview,
full-project validation and one-step undo/redo guarantees.

## Point locks and fixed lengths

```json
{"version":1,"units":"m","roomId":"room-1","commands":[{"op":"lock-point","corner":"north-west"},{"op":"set-length","wall":"north","length":7}]}
```

Corner IDs are listed in the panel and follow the current topology. `lock-point`
captures current coordinates and rejects already locked points; `unlock-point`
requires an existing lock. These are explicit actions, never toggles. `set-length`
requires a finite numeric length from 0.1 to sqrt(2) × 1000 metres and an existing
wall. It replaces only that wall's length rule. `remove-length` requires a saved
length rule. Other saved point/length/angular rules remain enforced.

Length edits reuse the bounded solver (256 iterations, residual tolerance 1e-6).
Free corners may move. Each constraint command validates the resulting full
project before processing the next command, including convexity, opening/furniture
fit and connected openings. An invalid intermediate state rejects the batch.
Removing rules preserves the current geometry; only explicit removal commands
relax rules. Room locks, the 64-rule limit and generated corner/wall identities
remain enforced.

Preview lists added/removed/updated rules, saved/proposed values, accepted rule
residuals and affected wall endpoints. Constraint-only edits still produce a
preview and one undo step. Apply recomputes the request against the exact source;
undo/redo restores geometry and rules together.

## Wall relationships

```json
{"op":"set-relationship","wall":"north","other":"south","relationship":"parallel"}
```

`relationship` must be `parallel` or `perpendicular`; both IDs must identify
different existing walls. The pair is unordered and has at most one relationship.
Setting a new relationship replaces only that pair's prior rule, provided solving
and full-project validation succeed. Repeating the same rule never toggles it or
duplicates it; a batch with no net change is rejected.

`{"op":"remove-relationship","wall":"south","other":"north"}` requires a
saved relationship, removes only that pair's rule and retains current geometry.
Point locks, fixed lengths, other relationships and wall locks remain enforced.
Constraints cannot be silently removed to make a requested relationship fit.

Each relationship command uses the same 256-iteration solver and full-project
checks as length commands. Failed or non-converging edits reject the whole batch;
not every requested relationship has a valid solution from the current shape.
Residuals use normalized cross/dot products with 1e-6 tolerance. Rule-only edits
and geometry changes share the existing impact preview and atomic undo/redo.

## Guided examples and error details

Choose a **Command example** and **Load command example** to replace the JSON
draft with one furniture, wall, window, point-lock, fixed-length or relationship
proposal. Examples use the active room and existing topology IDs, skip already
locked corners/fixed walls, and choose the closest available angle-rule pair.
Loading never changes project geometry or applies commands. Examples are editable
starting points, not guaranteed solutions: occupied spans, furniture, constraints
and room locks may still block preview. No example removes saved data or rules.

**Command error details** distinguishes malformed requests, an indexed command
failure, final batch validation and blocked application. Command errors show the
1-based index, operation and target where available. Solver failures retain
iterations, tolerance and attempted rule residuals; these describe a failed
candidate, not saved geometry or a proven minimal conflict set. Final validation
errors do not falsely blame a particular command. Correct the JSON and preview
again; errors never commit partial edits. Editing the draft or changing the
project clears stale diagnostic details.

## Portable proposal files

After a valid preview, **Export design proposal** downloads a v1
`terratec-design-proposal` JSON file with the command request, source project
SHA-256, active room ID, expected validated result SHA-256 and whole-payload
checksum. The 128 KiB limit is separate from the existing 32 KiB/20-command
request limits. Files contain no project snapshot and cannot restore a project.

**Import design proposal** verifies format, strict fields, checksum, the current
normalized complete project (including inactive rooms and active room selection),
then recomputes the commands and expected result. Changed source data, invalid
commands, altered payloads and result mismatches are rejected. Property ordering
does not affect hashes. Source matching uses normalized project content, not
authenticated identity or an external repository revision. Checksums establish
consistency and do not establish authorship.

Import clears the existing preview and opens a read-only review. Inspect ordered
commands and any adapter-supplied reasons, then choose **Load reviewed commands**
to replace the draft only, or discard the review. Choose **Preview design commands**,
inspect impacts and then explicitly apply. Failed import retains the existing draft and project
while clearing prior preview eligibility. Project/draft changes during asynchronous
work reject stale results. Export/import are local browser actions; no external
service receives a proposal. The normal one-step undo/redo flow handles application.

Adapter envelopes can add bounded titles, unverified producer labels and one
reason per command. The envelope and inner proposal are both verified before
review; plain proposal v1 files remain supported. See
[Proposal adapter v1](PROPOSAL_ADAPTER.md) for fields, canonical hashes, limits
and the local producer/verifier API.
