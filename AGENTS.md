# Working in Muzimo

Choose the smallest workflow that fits the request. These files share the same engine and work from this repository root.

| Task | Entry |
|---|---|
| Create a character or build its studio | [SKILL.md](SKILL.md) |
| Fit hair or adjust strand shading | [Muzimo Hair](skills/muzimo-hair/SKILL.md) |
| Edit a garment or add a look | [Muzimo Clothing](skills/muzimo-clothing/SKILL.md) |
| Inspect an existing project, character or exported studio | [Muzimo Inspection](skills/muzimo-inspection/SKILL.md) |

For character work, keep changes in the selected pack under `characters/<id>/`. Preserve existing look IDs and part names when revising a pack. Use the supplied Muzi example for smoke tests. Keep private audio, client artwork and unpublished packs local.

For development, reusable code lives in `engine/`, browser controls in `studio/` and command line tools in `tools/`. Run `npm test` and, for runtime changes, `npm run check -- muzi` with desktop Chrome. After changing garments, arms or gestures, also run `npm run review -- muzi`. It must report no faults. Use the targeted sheet commands for visual changes. Report any checks that could not run. Keep the legacy project reader covered when changing the `.muzimo` codec.
