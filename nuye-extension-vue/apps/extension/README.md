# NUYE AI extension

Chrome / WXT / Vue 3 / JavaScript. Mock mode is enabled by default.

```sh
npm install
npm run dev
npm run check
npm run zip
```

Select text, right-click NUYE AI, and open the side panel. Mock explanations and up to 500 distinct terms are stored locally. Clear history from the panel. No data is sent to a server. Do not use mock history as real learning data.

TODO(NUYE): Configure actual API and web URLs in .env and wxt.config.js. Implement Supabase PKCE/session refresh and authenticated lookup API in lib/lookup.js. Replace local history with server history. Add request concurrency handling and tab-switch handling before production. Add icons and privacy disclosures. Generate and commit package-lock.json, then use npm ci. Configure protected Chrome Web Store release job after registration. The included workflow only builds a ZIP artifact, not a store release.

Build and browser testing are required before release.
