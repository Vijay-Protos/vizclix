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
6. **Film media.** `assets/films/` (reel, six world films, posters, comparison pictures,
   about 34 MB) is ignored by git because this repository is public. Before going live it
   needs a home the build can download from, the same way as `assets/cms/`.
7. **Footage permission.** The films use past project shoots. Confirm each one may be shown
   publicly before release. No developer is named in the captions.
8. **Typical pack.** The "1 film, 5 cuts, 20 stills" figures need the owner's confirmation.

## The deeper layer

- **Showreel** and **raw to final slider** in the Work section (`js/films.js`).
- **Film pages.** Each world tile opens its own page inside a dialog, linkable as
  `#film-logistics`, `#film-industry`, `#film-corporate`, `#film-estate`, `#film-ad`,
  `#film-future`. These are not separate pages for search engines yet; that comes with the
  build update.
- **Fly it yourself** (`js/flight.js`): any world at drone height, eight gates, a clock.
  Loaded only when opened. With no steering the drone finds the gates by itself.
- **What is real.** Logistics and industry use real flights over Mumbai roads, rail and
  industrial areas, not a client's yard or plant. Corporate and future include CGI, and
  the captions say so. Replace with real yard and plant shoots when they exist.

## Animated logo

`js/logo.js`: the X flies in as a drone, lights the letters and lands as the last one, then
the logo moves into the header (about 4.5 s; about 3 s on a repeat visit in the same tab; any
click, key, scroll or touch skips ahead). It replays in the footer, and the header X spins on
hover. Off when motion is off. The 3D scene now builds after the logo, so first paint of the
3D city is later than on the live site: measure mobile speed again before launch. The build
bundles `js/`, so it must also drop or rewrite the `modulepreload` links (in `index.html`
and `boot3D`).

## Client preview

https://vizclix-preview.vercel.app/ shows this branch with its film media. It is
unlisted (noindex header and meta tag) but has no password, so anyone with the link can
open it. The enquiry form and analytics are off. It is a separate upload: a push here
does not update it, and nothing on it reaches www.vizclix.com.

After approval: clear the list at the top, open a pull request to `main`, and take the
preview down once the new site is live.
