# REPLAY

**Your year in motion.** Turn running exports into an annual or custom-date recap. REPLAY is a standalone, bilingual web app. It processes files in the browser without accounts, analytics or a backend.

## Run locally

Use Node.js 22.13 or later and pnpm 11.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Choose **Play the demo** to open a synthetic season, or select FIT, TCX and ZIP exports together under **Activity import**. You can add more files to the same session. Select an annual or custom date range, then choose **Play my recap**. Use Previous and Next, swipe, or press the left and right arrow keys. Home and End jump to the first and final stories, and Escape closes the studio or exits the recap. Automatic playback is opt-in.

## Build, test and deploy

```sh
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:browser
```

The browser suite can use an installed Chrome executable via the optional `REPLAY_CHROME_PATH` environment variable. It runs against the production build at a loopback address.

Publish the contents of `dist/` to any HTTPS static host. Build command is `pnpm build`, and the output directory is `dist`. Relative asset paths support both a domain root and a subdirectory such as GitHub Pages at `/replay/`. Serve `sw.js` and `index.html` with caching that allows revalidation. The service worker precaches the app, including Share Studio, on the first online visit. Browser install UI varies by device. On iOS, installation is available through Safari’s Add to Home Screen action. Service workers also run on localhost for production preview.

## Architecture and data handling

- `src/fit.ts` and `src/tcx.ts` normalize running sessions into start time, distance, duration, optional ascent, and optional GPS segments. FIT uses timer duration when available and otherwise elapsed time. TCX uses the reported lap durations. REPLAY relies on the source sport labels, so an export incorrectly labeled as running may be included.
- `src/import.ts` handles mixed uploads and ZIP entries, reports per-file failures and limits expanded size. FIT and TCX entries can be in archive folders. Nested archives are unsupported. Limits are 24 MiB per activity file, 128 MiB per ZIP, and 256 MiB of declared expanded data across up to 2,500 accepted entries per ZIP.
- `src/activity.ts` merges likely duplicates when start times are within 90 seconds and distance and duration are similar. Distance tolerance is 50 m or 2.5%, whichever is greater. Duration tolerance is 30 s or 8%, whichever is greater. These heuristics can miss substantially different exports of the same activity or merge unusually similar overlapping sessions.
- `src/story.ts` selects stories using the available data. Dates and hours use the current device time zone for personal imports, while the demo uses UTC. Pace is a run-wide recorded average. Elevation falls back to a 3 m threshold estimate from track altitudes. The atlas groups nearby GPS traces into independently scaled panels, with up to six panels per story. Large atlases continue on additional stories. GPS traces are sampled for rendering. The constellation uses one mark per run.
- `src/art.tsx` renders reusable SVG scenes. The Share Studio draws story copy and the same artwork onto Canvas, exports PNGs at 1080 × 1920, 1080 × 1350 or 1080 × 1080, and bundles all slides into a numbered ZIP. It can export a transparent white design. GPS shapes are opt-in for each studio session. Animated video is a future milestone.
- Imported activities exist only in the tab’s memory. Clearing the session or reloading removes them. The language preference is stored locally. The service worker caches application assets only. Downloaded artwork remains on disk wherever the browser saves it. Keep personal files and generated recaps out of the public repository.

## Runner identities

An identity is an editorial description based on visible criteria. With at least four runs, the engine chooses the first applicable identity in this order. If none qualifies, it omits the identity.

| Identity | Criteria |
| --- | --- |
| The Gravity Defier | At least three runs and at least half of all runs had positive gain, with at least 1,000 m of ascent total. |
| The Explorer | At least half of all runs have GPS, with starts in four or more 0.01° geographic cells. |
| The Ritualist | Active in at least four calendar weeks and at least half the calendar weeks overlapping the selected period. |
| The Speed Seeker | At least four runs of 1 km or more. The best average over at least 3 km is 15% lower in seconds per km than the upper-middle recorded pace. |
| The Endurance Builder | At least one run of 10 km or more. |

## COROS

File import is available today. COROS offers a [self-service OAuth 2.0 MCP connection](https://support.coros.com/hc/en-us/articles/53181619102996-Build-on-COROS-MCP) for user-authorized training data. It does not offer GPX route import/export. A future direct integration should verify activity history depth, available workout fields, GPS coverage and browser OAuth compatibility before depending on it for annual recaps.

The [COROS Partner API](https://support.coros.com/hc/en-us/articles/53181766856724-Partner-API-Access) documents FIT detail downloads, webhooks, a limited workout-list lookback and an application process. Partner credentials should live in a server-side integration, with separate opt-in authorization. Direct COROS authorization hasn’t been implemented.

## Interface verification

REPLAY adapts the [Apple Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines) to the web with native controls, focus indicators, touch targets, keyboard alternatives, status announcements and reduced-motion support. The editorial landing page uses an intentionally dark appearance. Recap slides retain their authored palettes for legibility and matching exports. The automated Chromium suite covers desktop and mobile emulation. Physical-device Safari, assistive technology and PWA installation still need manual verification.
