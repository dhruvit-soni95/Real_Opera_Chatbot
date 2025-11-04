// utils/vectorStore.js
import fs from "fs";
import path from "path";
import { CohereClient } from "cohere-ai";

const cohere = new CohereClient({
  token: process.env.COHERE_API_KEY || process.env.CO_API_KEY,
});

function cosine(a, b) {
  let dot = 0,
    na = 0,
    nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
}

export async function searchRelevantDocs(siteId, query, topK = 5) {
  const file = path.resolve(`./data/sites/${siteId}.json`);
  if (!fs.existsSync(file)) return [];

  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!data || data.length === 0) return [];

  // ✅ Cohere now requires input_type for query embedding
  const resp = await cohere.embed({
    model: "embed-multilingual-v3.0",
    texts: [query],
    input_type: "search_query",
  });
  const q = resp.embeddings[0];

  const scored = data.map((d) => ({ ...d, score: cosine(q, d.embedding) }));
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}














// // utils/vectorStore.js
// import fs from "fs";
// import path from "path";
// import { CohereClient } from "cohere-ai";

// const cohere = new CohereClient({ token: process.env.COHERE_API_KEY });

// function cosine(a, b) {
//   let dot = 0, na = 0, nb = 0;
//   for (let i = 0; i < a.length; i++) {
//     dot += a[i] * b[i];
//     na += a[i] * a[i];
//     nb += b[i] * b[i];
//   }
//   return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
// }

// export async function searchRelevantDocs(siteId, query, topK = 5) {
//   const file = path.resolve(`./data/sites/${siteId}.json`);
//   if (!fs.existsSync(file)) return [];

//   const data = JSON.parse(fs.readFileSync(file, "utf8"));
//   if (!data || data.length === 0) return [];

//   // embed the query
//   const resp = await cohere.embed({
//     model: "embed-multilingual-v3.0",
//     texts: [query]
//   });
//   const q = resp.embeddings[0];

//   const scored = data.map(d => ({ ...d, score: cosine(q, d.embedding) }));
//   scored.sort((a, b) => b.score - a.score);
//   return scored.slice(0, topK);
// }












// import fs from "fs";
// import path from "path";
// import { CohereClient } from "cohere-ai";

// const cohere = new CohereClient({ token: process.env.COHERE_API_KEY });

// function cosine(a, b) {
//   let dot = 0, na = 0, nb = 0;
//   for (let i = 0; i < a.length; i++) {
//     dot += a[i]*b[i];
//     na += a[i]*a[i];
//     nb += b[i]*b[i];
//   }
//   return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
// }

// export async function searchRelevantDocs(siteId, message, topK) {
//   const file = `./data/sites/${siteId}.json`;
//   if (!fs.existsSync(file)) return [];

//   const data = JSON.parse(fs.readFileSync(file));
//   if (!data.length) return [];

//   const resp = await cohere.embed({
//     model: "embed-english-v3.0",
//     inputs: [message]
//   });

//   const queryVec = resp.embeddings[0];
//   const scored = data.map(d => ({ ...d, score: cosine(queryVec, d.embedding) }));
//   return scored.sort((a,b) => b.score - a.score).slice(0, topK);
// }
