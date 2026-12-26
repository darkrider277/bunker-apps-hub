# Bunker Technology web hubs

Eight static pages for [bunker-apps-hub](https://darkrider277.github.io/bunker-apps-hub/). The site needs no build step, package installation, remote script, cookie or backend. The tools use JavaScript. App facts, FAQs, sources and comparison tables are in the HTML.

## Preview and audit

From the directory containing `web-hubs`, run the following commands.

```sh
python3 -I web-hubs/verify_and_indexnow.py --verify
find web-hubs -name '*.js' -type f -exec node --check {} \;
python3 -I -m http.server 8080 --bind 127.0.0.1 --directory web-hubs
```

Open [the local directory](http://127.0.0.1:8080/). Navigation and assets are relative. Canonicals and crawler files point at production. Verification uses only the Python standard library and runs syntax checks when Node is available. It makes no requests.

- PaperGlow accepts JPEG, PNG and WebP. The browser resizes images to at most 1,600 pixels on the longest side and composites transparency on white. The saved PNG includes the grid when enabled. The web filters are a preview. Camera and light box modes belong to the mobile app. Keep all five language pages, visible FAQs and JSON-LD in sync.
- GPLX uses the 2025 bank from `app-gplx/src/features/main/questions.json`, with one-based correct answers and explanations from `explanations_1_300.ts`. The 15 class descriptions and future test parameters come from `classes.ts`. Recheck the linked official texts before updating the transition date. Keep the independent-app disclaimer visible.
- CairnGIS uses the 1.0.1 project picker and billing rules from `src/core/crs/crsCatalog.ts` and `src/core/billing/index.ts`. The browser converter handles WGS 84 from 80° S to 84° N. DD and DMS inputs use automatic UTM zones with Norway and Svalbard exceptions. UTM input uses the specified hemisphere and zone. Display precision cannot guarantee field positioning accuracy.

## Deployment by the coordinator

Use a dedicated checkout of `darkrider277/bunker-apps-hub` with Pages configured to serve the root of `main`. Keep the site at the checkout root so that the path contains `bunker-apps-hub/` only once. From this workspace, set `SITE_REPO` to that checkout and review the staged files before publishing.

```sh
cp -R web-hubs/assets web-hubs/paperglow web-hubs/gplx-2027 web-hubs/cairngis "${SITE_REPO:?}/"
cp web-hubs/.nojekyll web-hubs/index.html web-hubs/*.txt web-hubs/sitemap.xml web-hubs/README.md web-hubs/verify_and_indexnow.py "$SITE_REPO/"
cd "$SITE_REPO"
python3 -I verify_and_indexnow.py --verify
git add .nojekyll index.html assets paperglow gplx-2027 cairngis *.txt sitemap.xml README.md verify_and_indexnow.py
git diff --cached --stat
git commit -m "Publish Bunker Technology app hubs"
git push origin main
```

After deployment, check all eight sitemap URLs and the public key file. Run the following only when the coordinator is ready to submit.

```sh
base=https://darkrider277.github.io/bunker-apps-hub/
key=948d855b5d3cc40367c902bfb58f7788
curl -fsS "${base}sitemap.xml"
curl -fsS "${base}${key}.txt" | cmp - "${key}.txt" && python3 -I verify_and_indexnow.py --submit
```

Submission verifies the checkout again, then posts the eight canonical URLs and an explicit project-scoped keyLocation to IndexNow. Acceptance does not guarantee indexing. The project robots file sits below the host root. Use the [direct sitemap URL](https://darkrider277.github.io/bunker-apps-hub/sitemap.xml) for search consoles and check host-level crawler directives separately.
