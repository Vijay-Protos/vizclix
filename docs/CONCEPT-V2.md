# Site concept v2 (prototype, not approved, do not merge yet)

A drone-first rewrite of the one-page site: fewer sections, short lines, and a
six-tile live 3D grid of what we film (`js/worlds.js`).

## Before this can merge

1. **CMS build.** `tools/cms/build.mjs` expects three flight chapters, the case study,
   the Moves list and the old services markup. It stops with an error on this page.
   Update the build and the CMS fields together. If it merges first, the publish fails
   and the last good site stays up.
2. **Motion setting.** `js/main.js` turns motion on for everyone (marked
   `CONCEPT PREVIEW ONLY`). Restore the visitor's reduced-motion preference.
3. **Search settings.** `index.html` keeps the blank enquiry, analytics and noindex
   values that the build fills in.
4. **Media.** The page points at `assets/cms/`, which the build downloads and git does
   not hold. Opened straight from this branch, project images and videos are missing.
5. **Contact details.** Confirm the `info@vizclix.com` mailbox works, and set the same
   email and Instagram address in the CMS.
