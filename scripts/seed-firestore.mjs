import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { applicationDefault, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

const here = dirname(fileURLToPath(import.meta.url));
const projectId = process.env.FIREBASE_PROJECT_ID || "nexauren-story-e8327";
const sourcePath = resolve(here, "../web/data/discover/categories.json");

if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  console.error(
    "Define GOOGLE_APPLICATION_CREDENTIALS com o caminho local da credencial Firebase Admin. Não copies essa credencial para o Git."
  );
  process.exit(1);
}

const source = JSON.parse(await readFile(sourcePath, "utf8"));
const app = initializeApp({
  credential: applicationDefault(),
  projectId
});
const db = getFirestore(app);

let batch = db.batch();
let pending = 0;
let categoryCount = 0;
let tagCount = 0;

async function commitIfFull(force = false) {
  if (pending >= 400 || (force && pending > 0)) {
    await batch.commit();
    batch = db.batch();
    pending = 0;
  }
}

for (const [index, category] of source.categories.entries()) {
  const reference = db.collection("discoverCategories").doc(category.id);
  const name = category.name || {};
  const description = category.description || {};

  batch.set(reference, {
    slug: category.id,
    name_pt: name.pt || "",
    name_en: name.en || "",
    description_pt: description.pt || "",
    description_en: description.en || "",
    types: Array.isArray(category.types) ? category.types : [],
    suggested_tags: Array.isArray(category.suggestedTags)
      ? category.suggestedTags
      : [],
    is_active: true,
    sort_order: index,
    updated_at: FieldValue.serverTimestamp()
  }, { merge: true });
  pending += 1;
  categoryCount += 1;
  await commitIfFull();

  for (const tagName of category.suggestedTags || []) {
    const slug = String(tagName)
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    if (!slug) continue;

    const tagReference = db.collection("discoverTags").doc(slug);
    batch.set(tagReference, {
      slug,
      name_en: tagName,
      name_pt: tagName,
      is_active: true,
      updated_at: FieldValue.serverTimestamp()
    }, { merge: true });
    pending += 1;
    tagCount += 1;
    await commitIfFull();
  }
}

await commitIfFull(true);
await app.delete();

console.log(
  `Seed concluído em ${projectId}: ${categoryCount} categorias e ${tagCount} etiquetas. Nenhum conteúdo de utilizador foi alterado.`
);
