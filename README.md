# Sandscape

A client-led digital sand tray for supervised sessions. Choose Move and drag bare sand to orbit. Pinch or scroll to zoom. View cycles through angled, overhead and low perspectives. Tap or drag a miniature from the shelf, then select it to rotate, resize, cover or remove it. Dig with Shovel to reveal the blue base. Bucket adds sand. Tap the current tool again to put it away. More offers damp sand, an example, replay and a fresh start.

## Discovery and design decisions

- [Sandplay Therapists of America](https://www.sandplay.org/about-sandplay/what-is-sandplay/) describes a protected setting with sand, water and miniature objects. The bounded tray opens empty. There are no tasks, suggested stories, automated interpretations or scoring. The therapist provides the relational context.
- [GoodTherapy's overview](https://www.goodtherapy.org/learn-about-therapy/types/sand-tray-sand-play-therapy) describes introducing materials and establishing comfort. Offer a brief demonstration on an empty practice tray, clear it, then let the client choose how to use the space. Ask permission before discussing or capturing the scene. Allow silence.
- These are design inferences from introductory sources. Digital play lacks tactile feedback and the 94 miniatures represent a limited set of identities, relationships and symbols. Review with clinicians and intended users before clinical use. No clinical outcomes have been evaluated.

## Privacy and limitations

Scenes live in page memory. New tray removes the scene and undo history. A recoverable WebGL interruption rebuilds graphics in memory. Refreshing or closing the tab loses work. Save image downloads a PNG that survives clearing the tray and may sync to other devices. Follow your organization's consent, storage and retention rules. No analytics, session uploads or external asset requests are built in. Hosting providers may log page requests.

The WebGL 2 engine adapts the supplied Claude sand tray prototype. It uses solid meshes, shadow mapping, a 241 × 161 sand height field, granular settling and temporary session history. Render resolution is capped near 1.45 megapixels. Validate touch scrolling, Pencil input, PNG downloads, memory pressure and sustained drawing on physical iPad 8 Safari before rollout.

## Development

Use Node 22.12+ and run `npm ci`, then `npm run dev`. For production run `npm run build`. Import the repository into Vercel with the Vite preset and output directory `dist`. No environment variables are required.

After building, run `npx playwright install chromium` and `npm test`, or set CHROME_PATH to an installed Chromium executable. The smoke test exercises layout, touch placement, editing, simulated WebGL context loss and recovery, camera controls, digging, undo, download and clearing the scene and search field.

Project-local skills under .agents/skills come from [Matt Pocock's skills](https://github.com/mattpocock/skills), excluding deprecated and in-progress material. License in .agents/LICENSE.

## Inclusion preview

Select a figure under People and choose Customize. The Symbols shelf includes optional Pride flags and abstract shapes. Hide tray temporarily covers the screen. It has no passcode. See [the inclusion audit](INCLUSION.md) for design decisions, limitations and next steps.

## Graphics and iPad testing

Open `/?check=1#example` in Safari on an eighth-generation iPad and tap **Run 10-second graphics check**. Keep the tab in front and leave the tray untouched. This moves the camera and refreshes the shadow map every frame. The result stays in the tab. It reports average animation frames per second and the 95th percentile frame interval in milliseconds. Adaptive means resolution was reduced at least once. The test targets 30 fps or faster with p95 under 50 ms. These are goals pending physical device testing.

Run once cold, then repeat after ten minutes of sculpting, dragging and zooming in landscape and portrait. Check for touch lag, thermal slowdown, missing textures after backgrounding, and exports at full resolution. The camera check alone cannot measure Pencil latency or CPU cost of many stacked objects.

The drawing buffer is capped at about 1.45 megapixels. After sustained slow rendering, the app temporarily uses 74% of each dimension, preserving the physics grid and restoring detail on idle or export. Indexed buffers avoid uploading repeated vertices. Run `node geometry.test.mjs` to compare buffer sizes for all shelf models and verify that indices preserve each triangle. This measures mesh buffer payload only and excludes CPU geometry, textures, render targets and browser memory.
