# MEGASHIP

A 3,650 m starship made of 16.9 million voxels, built in Three.js with no external 3D assets, next to the Burj Khalifa, the Eiffel Tower and a Starship on its pad at the same scale.

- **See it:** open `Astronave Voxel.html` (single offline file, desktop with a dedicated GPU recommended). The interface is in Italian.
- **Model / harness:** Claude Sonnet 5.5 in Claude Code (desktop), directed over several rounds of feedback.
- **Prompt:** the original build prompt was not saved, so it is not included.
- **Source:** [app/](./app) (code comments are in Italian).

## Build

```
cd app
npm install
npm run build
```

## Trailer

Rendered frame by frame from the same scene (1080p60), no video model. Needs Microsoft Edge and ffmpeg.

```
node trailer/gira.mjs video <path-to-ffmpeg>
```

The music track is not included and the audio mix uses tools that are not part of this repository. See [THIRD-PARTY.md](./THIRD-PARTY.md).

## License

[MIT](./LICENSE). Third-party components keep their own licenses.
