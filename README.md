# Sandscape

A client-led digital sand tray for supervised sessions. Tap a miniature then tap the sand, or drag it from the shelf. Use Move to select and reposition figures. Dig repeatedly to uncover water. Build raises the surface, Rake combs it and Smooth levels it. The expand control hides the shelf and tool rail.

## Discovery and design decisions

- [Sandplay Therapists of America](https://www.sandplay.org/about-sandplay/what-is-sandplay/) describes a protected setting with sand, water and miniature objects. The bounded tray opens empty. There are no tasks, suggested stories, automated interpretations or scoring. The therapist provides the relational context.
- [GoodTherapy's overview](https://www.goodtherapy.org/learn-about-therapy/types/sand-tray-sand-play-therapy) describes introducing materials and establishing comfort. Offer a brief demonstration on an empty practice tray, clear it, then let the client choose how to use the space. Ask permission before discussing or capturing the scene. Allow silence.
- These are design inferences from introductory sources. Digital play lacks tactile feedback and the 25 figures represent a limited set of identities, relationships and symbols. Review with clinicians and intended users before clinical use. No clinical outcomes have been evaluated.

## Privacy and limitations

Scenes live in page memory. Clear tray removes the scene and undo history. Refresh loses work. Save image downloads a PNG that survives clearing the tray and may sync to other devices. Follow your organization's consent, storage and retention rules. No analytics, session uploads or external asset requests are built in. Hosting providers may log page requests.

Canvas uses a 1200 × 900 height field with local shading, a generated miniature atlas and 12 undo steps. Figures are flat cutouts. Changing aspect ratio can stretch the terrain. Validate touch scrolling, Pencil input, PNG downloads, memory pressure and sustained drawing on physical iPad 8 Safari before rollout.

## Development

Use Node 22.12+ and run `npm ci`, then `npm run dev`. For production run `npm run build`. Import the repository into Vercel with the Vite preset and output directory `dist`. No environment variables are required.

After building, run `npx playwright install chromium` and `npm test`, or set CHROME_PATH to an installed Chromium executable. The smoke test exercises layout, touch placement, editing, water, undo, download and clear.

Project-local skills under .agents/skills come from [Matt Pocock's skills](https://github.com/mattpocock/skills), excluding deprecated and in-progress material. License in .agents/LICENSE.
