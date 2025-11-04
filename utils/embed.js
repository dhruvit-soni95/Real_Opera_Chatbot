// utils/embed.js
import fs from "fs";
import path from "path";
import { CohereClient } from "cohere-ai";

const cohere = new CohereClient({
  token: process.env.COHERE_API_KEY || process.env.CO_API_KEY,
});

// ─────────────────────────────────────────────
// Single-chunk embed
export async function embedChunk(siteId, title, text, url) {
  const file = path.resolve(`./data/sites/${siteId}.json`);
  let store = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : [];

  const embed = await cohere.embed({
    model: "embed-multilingual-v3.0",
    texts: [text],
    input_type: "search_document", // ✅ required by Cohere
  });

  const vector = embed.embeddings[0];
  store.push({ title, content_chunk: text, url, embedding: vector });
  fs.writeFileSync(file, JSON.stringify(store, null, 2));
  return vector;
}

// ─────────────────────────────────────────────
// Bulk embed (multi-chunk)
export async function embedChunks(siteId, docs) {
  const file = path.resolve(`./data/sites/${siteId}.json`);
  if (!docs || docs.length === 0) {
    fs.writeFileSync(file, JSON.stringify([], null, 2));
    return;
  }

  const BATCH = 8;
  const out = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : [];
  const results = [];

  for (let i = 0; i < docs.length; i += BATCH) {
    const batch = docs.slice(i, i + BATCH);
    const texts = batch.map((d) => d.content_chunk);

    const embed = await cohere.embed({
      model: "embed-multilingual-v3.0",
      texts,
      input_type: "search_document", // ✅ required
    });

    const vectors = embed.embeddings;
    for (let j = 0; j < batch.length; j++) {
      results.push({
        title: batch[j].title,
        content_chunk: batch[j].content_chunk,
        url: batch[j].url,
        embedding: vectors[j],
      });
    }
  }

  // Merge and deduplicate
  const merged = out.concat(results);
  const seen = new Map();
  const final = [];
  for (const d of merged) {
    const key = `${d.title}::${d.url}`;
    if (!seen.has(key)) {
      final.push(d);
      seen.set(key, true);
    }
  }

  fs.writeFileSync(file, JSON.stringify(final, null, 2));
  return final;
}



















// // utils/embed.js
// import fs from "fs";
// import path from "path";
// import { CohereClient } from "cohere-ai";

// const cohere = new CohereClient({ token: process.env.COHERE_API_KEY });

// // Single chunk embed (keeps backward compatibility)
// export async function embedChunk(siteId, title, text, url) {
//   const file = path.resolve(`./data/sites/${siteId}.json`);
//   let store = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : [];

//   const embed = await cohere.embed({
//     model: "embed-multilingual-v3.0",
//     texts: [text]
//   });

//   const vector = embed.embeddings[0];
//   store.push({ title, content_chunk: text, url, embedding: vector });
//   fs.writeFileSync(file, JSON.stringify(store, null, 2));
//   return vector;
// }

// // Bulk embed: accepts an array of docs { title, content_chunk, url }
// // This replaces the file contents with the provided docs (so use responsibly)
// export async function embedChunks(siteId, docs) {
//   const file = path.resolve(`./data/sites/${siteId}.json`);
//   if (!docs || docs.length === 0) {
//     fs.writeFileSync(file, JSON.stringify([], null, 2));
//     return;
//   }

//   // chunk embedding in batches to avoid size limits (batch size 8)
//   const BATCH = 8;
//   const out = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : [];
//   const results = []; // will hold docs with embeddings

//   for (let i = 0; i < docs.length; i += BATCH) {
//     const batch = docs.slice(i, i + BATCH);
//     const texts = batch.map(d => d.content_chunk);

//     const embed = await cohere.embed({
//       model: "embed-multilingual-v3.0",
//       texts: [text],
//   input_type: "search_document"
//     });

//     const vectors = embed.embeddings;
//     for (let j = 0; j < batch.length; j++) {
//       results.push({
//         title: batch[j].title,
//         content_chunk: batch[j].content_chunk,
//         url: batch[j].url,
//         embedding: vectors[j]
//       });
//     }
//   }

//   // Merge existing (keep previous entries) and deduplicate by url+title
//   const merged = out.concat(results);
//   // optional: simple dedupe by title+url
//   const seen = new Map();
//   const final = [];
//   for (const d of merged) {
//     const key = `${d.title}::${d.url}`;
//     if (!seen.has(key)) {
//       final.push(d);
//       seen.set(key, true);
//     }
//   }

//   fs.writeFileSync(file, JSON.stringify(final, null, 2));
//   return final;
// }


















// import fs from "fs";
// import path from "path";
// import { CohereClient } from "cohere-ai";

// const cohere = new CohereClient({ token: process.env.COHERE_API_KEY });

// export async function generateEmbeddings(siteId, title, text, url) {
//   try {
//     const file = path.resolve(`./data/sites/${siteId}.json`);
//     let store = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : [];

//     // The new Cohere API uses `texts` instead of `inputs`
//     const embed = await cohere.embed({
//       model: "embed-multilingual-v3.0",
//       texts: [text] // always an array
//     });

//     const vector = embed.embeddings[0]; // get the first (and only) embedding

//     store.push({
//       title,
//       content_chunk: text,
//       url,
//       embedding: vector
//     });

//     fs.writeFileSync(file, JSON.stringify(store, null, 2));

//     console.log(`✅ Embedded chunk for siteId=${siteId}`);
//   } catch (err) {
//     console.log("❌ Embedding failed:", err.message);
//   }
// }
