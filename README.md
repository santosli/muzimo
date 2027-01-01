# Muzimo

[简体中文](README.zh-CN.md) · [Character guide](SKILL.md) · [Hair](skills/muzimo-hair/SKILL.md) · [Clothing](skills/muzimo-clothing/SKILL.md) · [Inspection](skills/muzimo-inspection/SKILL.md)

Turn a character drawing into a stylized 3D presenter with an offline studio. Your coding assistant builds a character pack. Muzimo bundles that pack, the renderer and the editor into one HTML file. Record a line, move a gesture on the timeline and export the result without running a server.

![The studio with the example character](docs/studio.jpg)

## Try the example

Use Node.js 20 or newer and a desktop Chrome installation. From the root of this checkout, run

```sh
npm ci
npm run doctor
npm run build -- muzi
```

Open **`dist/muzi/studio.html`**. The interface is in Chinese. Select **导入音频** to load audio, **录音** to record, **编排** to edit the performance and **保存项目** to save an editable take. The example is **Muzi (木子)**. Muzi opens in a black rider jacket. Try the studio overshirt and the red café cardigan under **换装**. All three use the same [V15 groom](references/hair.md) with swept strands, directional highlights, baked root shading and moving locks and [tailoring tools](characters/muzi/tailoring.mjs). The [rider jacket](characters/muzi/rider.mjs) shows how to build zips, a stand collar, arm bands and laced boots. The example needs no image service. Use `MUZIMO_CHROME` for a nonstandard browser path.

The studio uses the timing and dynamics of speech for lip motion, gestures and camera cuts. Adding Chinese captions enables phrase-based cues. You can also change outfits, pose limbs, set a background and export PNG, audio, GLB or video. Video encoding requires a supported browser with WebCodecs.

With no character ID, `npm run build`, `npm run sheet` and `npm run check` use Muzi. Pass your own ID to work on another pack.

![Muzi in the rider jacket with the three outfits in the wardrobe panel](docs/wardrobe.jpg)

## Give your agent one task

Open the checkout in a coding assistant and point it at the relevant file. For example, “Read skills/muzimo-hair/SKILL.md. Compare the fringe to my reference and adjust only the hair on my existing character.”

| Skill | Starting point | Result |
| --- | --- | --- |
| [muzimo](SKILL.md) | A drawing or an existing character | Character pack and standalone studio |
| [muzimo-hair](skills/muzimo-hair/SKILL.md) | An existing pack and a hairstyle reference | Fitted locks, fringe and material |
| [muzimo-clothing](skills/muzimo-clothing/SKILL.md) | An existing pack and an outfit brief | A new look or a local garment edit |
| [muzimo-inspection](skills/muzimo-inspection/SKILL.md) | A pack or a reported visual defect | Reproduction steps, comparisons and test results |

To install selected entries in a client that supports linked skill directories, keep the checkout in place. Choose a destination and any subset of the four names. These examples are independent.

```sh
npm run skills
npm run skills -- --link "$HOME/.codex/skills" muzimo muzimo-hair muzimo-clothing muzimo-inspection
npm run skills -- --link "$HOME/.claude/skills" muzimo-hair
```

The linker leaves conflicting entries untouched. If a client does not discover links, open the corresponding file directly. Each entry uses the same engine, references and local dependencies. Copying a single Markdown file omits those resources.

## Make a character

For a new character, ask the agent to read [SKILL.md](SKILL.md) and supply your drawing. The optional portrait step sends the reference to your chosen image generator and may consume credits. To prepare a local brief without calling a generator, use `--brief`. Review the proposed look before fitting the model.

```sh
npm run new -- hero --name Hero --image ./hero.png
npm run portrait -- hero --brief
```

Edit [the character pack](references/pack.md) under `characters/hero/`. Compare the shape, face, hair, outfit and motion against the approved reference. Use `npm run sheet -- hero --view hair` for a focused sheet and `npm run check -- hero` to build and exercise the studio. Review any visual warnings separately.

![Muzi in four views, speaking, blinking and waving](docs/sheet.jpg)

### Automatic review

```sh
npm run review -- hero
```

![One cell per pose, before and after the fixes](docs/review.jpg)

The review plays every gesture of every look frame by frame and measures the model itself, with no screenshots involved. It reports sleeves cutting into whatever sits at the neck, hands sinking into the head and arms sinking into the body. Each fault comes with its time, its size and a picture with the cut drawn in red. Seams that already overlap while the figure stands still are not counted. The page is written to `dist/<id>/review/index.html`.

The three Muzi looks make 7,872 poses, which take about a minute on one Mac. Measured the same way, the version before had 1,913 faulty poses. After reshaping the sleeves and adjusting four gestures there are none. Hair, skirts, legs, one arm against the other and hand-dragged poses are outside its scope, and likeness still needs your eyes. Use `--look` for one look and `--jobs 1` to keep the computer quiet.

Muzimo targets chibi humanoids. A single view leaves the back and depth open to interpretation. Use [custom parts](references/parts.md) for distinctive props. The hairstyle recipes use Muzimo head coordinates. Garments use authored motion and fitting parameters.

## Projects and privacy

- **`.muzimo`** contains the take, original audio and optional background. Open it in the studio built for the same character. Keep the character pack to rebuild that studio.
- Older **`.chibi`** takes open directly. Save a new copy to migrate. Older editors do not read the new format.
- New character directories, editable takes, build outputs and local references inside character folders are ignored by Git. Check a take for private audio and imagery before sharing it. Use artwork you have permission to share.

## Repository layout

| Directory | Responsibility |
| --- | --- |
| `engine/` | Figure construction, motion, stage, media and project codec |
| `studio/` | Browser interface, timeline and editor controls |
| `characters/` | One pack per character. Only the original Muzi example ships here |
| `skills/` · `references/` | Focused agent instructions and shared modelling guides |
| `tools/` · `tests/` | Build, comparison sheets, offline inspection and regression tests |

Run `npm test` for unit tests, `npm run review -- muzi` for clipping and `npm run check -- muzi` for browser checks. The latter rebuilds the example and replaces its previous check outputs under `dist/muzi/check/`.

## License

Muzimo builds on the original talking-chibi work by santosli. See [MIT](LICENSE). The standalone page carries notices for [Three.js](https://github.com/mrdoob/three.js) (MIT) and [Mediabunny](https://github.com/Vanilagy/mediabunny) (MPL-2.0, unmodified).
