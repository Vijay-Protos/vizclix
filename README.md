# VizClix — landing page

Drone films for real estate, brands and industry. A business stream of
[Polycrayons](https://www.polycrayons.com).

Live: https://www.vizclix.com/

## What this is
The live one-page site at https://www.vizclix.com/. A real-time 3D drone (Three.js) opens the page and
flies down it, six live miniature worlds show what we film, and each one opens its own film page
(`#film-logistics`, `#film-industry`, `#film-corporate`, `#film-estate`, `#film-ad`, `#film-future`).

## Running locally
    python3 -m http.server 8765
    open http://localhost:8765/

ES modules need HTTP; opening the file directly will not work.

## Layout
    index.html          the page: words and structure
    tools/cms/build.mjs builds _site/: media, scripts, launch settings
    css/site.css        tokens and layout
    js/main.js          scroll timeline, loader, motion preference
    js/scene.js         3D world, camera rig, section stations
    js/night.js         the night city behind sections 1-5
    js/cubes.js         the cube ground (Perspective, Let's Talk)
    js/backdrops.js     the flight plan (Process) and city network (Fly With Us)
    js/drone.js         procedural drone model
    js/logo.js          animated wordmark: opening, footer replay, header hover
    js/worlds.js        the six miniature film worlds (What We Film)
    js/films.js         showreel, raw-to-final slider, film pages
    js/flight.js        "Fly it yourself", loaded only when opened
    vendor/three/       Three.js r186 runtime (MIT), minified with esbuild 0.28.2
    assets/work/        project imagery
    assets/feed/        drone camera-feed clips (stock placeholders)
    assets/city/        Thane West district from OpenStreetMap
    vendor/lenis/       Lenis 1.3.26 smooth scrolling (MIT)

## Content
Words and structure are edited in `index.html`. The **VizClix Page** fields in the Polycrayons admin
belong to the first version of the site and no longer change what visitors see.

    PAYLOAD_URL=https://polycrayons.com npm run build   # writes _site/

`tools/cms/build.mjs` brings in the two kinds of media that are not in git:

- **Project media** (`assets/cms/`): downloaded by file name from the VizClix media library in the admin.
  Do not delete or rename those files there.
- **Film media** (`assets/films/`): downloaded from this repository's `site-media-1` release and checked
  against the checksum in the build. For new films, upload a new archive to a new release and change
  both lines at the top of the build.

It also connects the enquiry popup, which posts to the Polycrayons admin (**VizClix Enquiries**). If a
file is missing or a download fails the build stops and the last good site stays up.
`.github/workflows/pages.yml` runs it on every push to `main`.

## Analytics
Google Analytics 4 (measurement ID `G-L96FZ07QV4`, public by design) loads after the page has
finished loading and the browser is idle (`js/analytics.js`). Events: `enquiry_open`,
`enquiry_submit` (success only) and `whatsapp_click` (any wa.me / WhatsApp link). No personal
data is sent. To use another property, set the repository variable `GA4_MEASUREMENT_ID`; set it
to an empty value to turn analytics off. The site has no cookie banner.

## Launch switch
Until launch the page is `noindex, nofollow` with github.io canonical URLs. The switch is the
repository variable `VIZCLIX_LAUNCH` (Settings > Secrets and variables > Actions > Variables).

Launch:
1. Add the variable `VIZCLIX_LAUNCH` with the value `1`.
2. Run the "Build and publish" workflow (Actions tab, Run workflow), or publish from the CMS.
3. Check https://www.vizclix.com/ (view source: no robots meta; canonical, og:url, og:image and
   JSON-LD use `https://www.vizclix.com/`), plus `/robots.txt` and `/sitemap.xml`.
4. Then submit the sitemap in Search Console.

Roll back: delete the variable (or set it to anything but `1`) and run the workflow again. The
page goes back to noindex with github.io URLs, and robots.txt and sitemap.xml are no longer
published. Pages already indexed drop out after Google recrawls.

Locally: `VIZCLIX_LAUNCH=1 PAYLOAD_URL=https://polycrayons.com npm run build`.

## Motion
The page respects `prefers-reduced-motion` and falls back to a static layout.
A visitor can override it from the hero prompt or the footer switch.

## Credits

`assets/feed/*.mp4` — stock placeholders from Mixkit (Mixkit Stock Video Free Licence),
shown in the drone's camera feed until VizClix footage replaces them.

Section backgrounds are drawn in code, so they cost almost nothing to download:
`js/night.js` (sections 1-5: the night city the drone flies over, ending on the property's
towers), `js/cubes.js` (the ground under Perspective and the landing pad under Let's Talk) and
`js/backdrops.js` (the flight plan behind Process and the city network behind Fly With Us).
The earlier After Effects film is retired; `tools/film/` still rebuilds it if ever needed.

`assets/city/thane-district.json` — building footprints, roads and lakes of Thane West from
OpenStreetMap (© OpenStreetMap contributors, ODbL), built by `tools/district.py`. Heights are
mapped where OSM has them and estimated from footprint size where it does not.

Three.js r186 — MIT licence (vendored minified: `npx esbuild@0.28.2 <file> --minify --format=esm`, then point
three.module.min.js at three.core.min.js). Lenis 1.3.26 — MIT licence (vendor/lenis/LICENSE).

Project imagery under `assets/work/` is Polycrayons studio work.

Client logos under `assets/clients/` are the trademarks of their owners, taken from the
client list on polycrayons.com/about and recoloured to the site palette. They are shown as
Polycrayons' clients, not as VizClix clients.
