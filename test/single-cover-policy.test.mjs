import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [app, api, uploads] = await Promise.all([
  readFile(new URL("../site/js/app.js", import.meta.url), "utf8"),
  readFile(new URL("../worker/discover/api.js", import.meta.url), "utf8"),
  readFile(new URL("../worker/discover/uploads.js", import.meta.url), "utf8")
]);

test("Creator Studio exposes one cover picker and no discovery gallery upload", () => {
  assert.match(app, /Uma única imagem por descoberta/);
  assert.match(app, /draft-cover-file/);
  assert.doesNotMatch(app, /draft-gallery-files/);
  assert.doesNotMatch(app, /Capturas e galeria/);
  assert.doesNotMatch(app, /editor-gallery-previews/);
});

test("Discovery API accepts only one cover in media payloads", () => {
  assert.match(api, /const MEDIA_ROLES = new Set\(\["cover"\]\)/);
  assert.match(api, /if \(input\.length > 1\) fail\(422, "one_cover_only"\)/);
  assert.match(api, /if \(role !== "cover" \|\| !MEDIA_ROLES\.has\(role\)\) fail\(422, "invalid_media_role"\)/);
  assert.doesNotMatch(api, /too_many_gallery_images/);
});

test("ImageKit authorization and completion reject non-cover discovery images", () => {
  assert.equal((uploads.match(/if\(role!==\"cover\"\)fail\(422,\"invalid_media_role\"\)/g) || []).length, 2);
  assert.match(uploads, /purpose==="avatar"\?"avatar":"cover"/);
});
