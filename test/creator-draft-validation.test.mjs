import test from "node:test";
import assert from "node:assert/strict";
import {
  getMissingPrimaryDraftFields,
  getIncompleteTranslationVersions,
  isRetryableDraftSaveFailure,
  getDraftAutosaveRetryDelay,
  isValidClientDraftId
} from "../site/js/creator-draft.js";

const complete = {
  title: "Image Tools: Edit & Resize",
  tagline: "Your all-in-one Android image studio.",
  short_description: "Edit, crop, resize, compress and convert images in one Android app.",
  description_markdown: "Image Tools is an Android application for editing and optimizing images. It includes image editing, compression, conversion and creative tools in one convenient workspace."
};

test("accepts a complete primary discovery and identifies missing fields precisely", () => {
  assert.deepEqual(getMissingPrimaryDraftFields(complete), []);
  assert.deepEqual(getMissingPrimaryDraftFields({
    title: "",
    tagline: "Ready",
    short_description: "Too short",
    description_markdown: ""
  }).map(item => item.key), ["title", "short_description", "description_markdown"]);
});

test("checks each independent translation against the same publication requirements", () => {
  const portuguese = {
    title: "Image Tools: Editar e Redimensionar",
    tagline: "O teu estúdio de imagens para Android.",
    short_description: "Edita, recorta, redimensiona, comprime e converte imagens no Android.",
    description_markdown: "O Image Tools é uma aplicação Android para editar e otimizar imagens. Reúne ferramentas de edição, compressão, conversão e criação num só lugar."
  };
  assert.deepEqual(getIncompleteTranslationVersions({ pt: portuguese }), []);
  assert.deepEqual(getIncompleteTranslationVersions({ pt: { title: "Image Tools" } }), [
    { locale: "pt", missing: ["tagline", "short_description", "description_markdown"] }
  ]);
});

test("retries temporary network and server failures, not user validation failures", () => {
  assert.equal(isRetryableDraftSaveFailure({ status: 0 }), true);
  assert.equal(isRetryableDraftSaveFailure({ status: 503 }), true);
  assert.equal(isRetryableDraftSaveFailure({ status: 429 }), true);
  assert.equal(isRetryableDraftSaveFailure({ status: 422 }), false);
  assert.equal(isRetryableDraftSaveFailure({ status: 403 }), false);
});

test("uses bounded increasing autosave retry delays", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(getDraftAutosaveRetryDelay), [
    1500, 3000, 7000, 15000, 30000, 30000
  ]);
});

test("validates stable UUIDs used to make draft creation idempotent", () => {
  assert.equal(isValidClientDraftId("d9428888-122b-4a89-8f4c-22a4a1a5c8b1"), true);
  assert.equal(isValidClientDraftId("../another-user-draft"), false);
  assert.equal(isValidClientDraftId("not-a-uuid"), false);
});
