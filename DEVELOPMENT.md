# Development and testing

Experimental English-language Suwatte 7.2.1+ adapters for MangaDot, MangaBall and BaeToon. The file format is `.stt` (not `.sst`).

Run Node.js 24, `npm install`, `npm test`, then `npm run build` and `node tests/verify-build.cjs`. This project's GitHub Actions workflow does the same and stores the generated catalogue and bundles on the development branch. Keep the existing main catalogue unchanged until the build passes and the sources can be tested. To publish after validation, merge the development branch into main; GitHub Pages should then serve the generated root catalogue and `sources/*.stt`.

The fixture tests use synthetic metadata and image URLs, not actual comics. Live search, title details, chapters and image requests still require testing on the iPhone. The websites may change their APIs or deny access. The extensions do not log in, bypass access controls or fetch alternate locked pages. They request public content; use only material you have permission to access. Adult-marked results are excluded where the API exposes that metadata; unknown ratings remain unknown.

API routes and response-field observations: the public Keiyoushi extensions for MangaDot and MangaBall, and the public Otavue BaeToon extension. The app-specific TypeScript adapters and tests here are independently implemented for the Suwatte Toolchain. 
