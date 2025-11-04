// server.js
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { CohereClient } from "cohere-ai";

import { fetchSiteContent } from "./utils/fetchContent.js";
import { embedChunk, embedChunks } from "./utils/embed.js";
import { searchRelevantDocs } from "./utils/vectorStore.js";

dotenv.config();
const app = express();

// ─────────────────────────────────────────────
// Middleware setup
app.use(cors({ origin: "*" }));
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));
app.use(express.static("public"));

const PORT = process.env.PORT || 4000;
const DATA_DIR = path.resolve("./data/sites");
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

// ─────────────────────────────────────────────
// Cohere client (supports both env var names)
const cohere = new CohereClient({
    token: process.env.COHERE_API_KEY || process.env.CO_API_KEY,
});

// ─────────────────────────────────────────────
// Helpers
function makeSafeId(siteId) {
    return String(siteId).replace(/[^a-zA-Z0-9-_]/g, "_");
}

function siteFile(siteId) {
    return path.resolve(`./data/sites/${siteId}.json`);
}

// Try to crawl and embed if no existing data
async function ensureTrained(siteId, url) {
    const safe = makeSafeId(siteId);
    const file = siteFile(safe);

    if (fs.existsSync(file) && JSON.parse(fs.readFileSync(file, "utf8")).length > 0) {
        return { trained: true, reason: "already exists" };
    }

    try {
        console.log(`🔁 Server crawl to train site ${safe} from ${url}`);
        const docs = await fetchSiteContent(url);
        if (!docs || docs.length === 0) {
            console.log("⚠️ crawl returned 0 docs");
            return { trained: false, reason: "no docs from crawl" };
        }

        const chunks = docs.map((d) => ({
            title: d.title,
            content_chunk: d.content,
            url: d.link,
        }));

        await embedChunks(safe, chunks);
        console.log(`✅ Training (crawl) completed for ${safe}`);
        return { trained: true, reason: "crawled" };
    } catch (err) {
        console.log("⚠️ ensureTrained crawl failed:", err.message || err);
        return { trained: false, reason: "crawl failed" };
    }
}

// ─────────────────────────────────────────────
// TRAIN endpoint — trains from HTML sent by embed.js
app.post("/train", async (req, res) => {
    try {
        let { siteId, url, html } = req.body;
        if (!url) return res.status(400).json({ error: "url required" });

        // derive siteId automatically
        if (!siteId || siteId === "auto") {
            try {
                siteId = new URL(url).hostname.replace(/\./g, "_");
            } catch {
                siteId = "unknown_site";
            }
        }
        const safe = makeSafeId(siteId);
        const file = siteFile(safe);

        // extract text from HTML
        const text = (html || "")
            .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, " ")
            .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, " ")
            .replace(/<\/?[^>]+(>|$)/g, " ")
            .replace(/\s+/g, " ")
            .trim();

        if (text.length < 80) {
            const ensure = await ensureTrained(safe, url);
            if (ensure.trained) return res.json({ status: "trained_via_crawl", siteId: safe });
            return res.status(400).json({ status: "no_text", reason: "page text too short and crawl failed" });
        }

        // Split into manageable chunks
        function chunkText(t, size = 1500, overlap = 250) {
            const out = [];
            let i = 0;
            while (i < t.length) {
                const chunk = t.slice(i, i + size);
                out.push(chunk.trim());
                i += size - overlap;
            }
            return out;
        }

        const chunks = chunkText(text, 1500, 250).map((c, idx) => ({
            title: `${new URL(url).hostname} - chunk-${idx + 1}`,
            content_chunk: c,
            url,
        }));

        // Merge with existing file (append)
        let existing = [];
        if (fs.existsSync(file)) existing = JSON.parse(fs.readFileSync(file, "utf8"));
        const combined = existing.concat(chunks);

        // Bulk embed and save
        await embedChunks(safe, combined);
        return res.json({ status: "trained", siteId: safe, chunksAdded: chunks.length });
    } catch (err) {
        console.error("❌ /train error:", err);
        return res.status(500).json({ error: err.message || String(err) });
    }
});

// ─────────────────────────────────────────────
// CHAT endpoint — RAG retrieval
app.post("/chat", async (req, res) => {
    try {
        let { siteId, message, url, topK } = req.body;
        if (!message) return res.status(400).json({ error: "Missing message" });

        if (!siteId || siteId === "auto") {
            if (url) {
                try {
                    siteId = new URL(url).hostname.replace(/\./g, "_");
                } catch {
                    siteId = "unknown_site";
                }
            } else {
                return res.status(400).json({ error: "siteId or url required" });
            }
        }

        const safe = makeSafeId(siteId);
        const file = siteFile(safe);

        // Auto-train if missing
        if (!fs.existsSync(file) || JSON.parse(fs.readFileSync(file, "utf8")).length === 0) {
            console.log(`⚠️ No vectors for ${safe}. Trying to crawl & train automatically...`);
            const ensured = await ensureTrained(safe, url || `https://${safe.replace(/_/g, ".")}`);
            if (!ensured.trained) return res.json({ reply: "I don't know based on this website." });
        }

        // Vector search
        topK = Number(topK) || 5;
        const results = await searchRelevantDocs(safe, message, topK);
        if (!results || results.length === 0) return res.json({ reply: "I don't know based on this website." });

        const context = results
            .map((d, i) => `SOURCE ${i + 1}: ${d.title}\n${d.content_chunk}\nURL: ${d.url}`)
            .join("\n\n---\n\n");

        //     const systemPrompt = `You are a helpful assistant for a website. Use ONLY the content below (do not hallucinate). If the user's question cannot be answered using the content, reply: "I don't know based on this website."

        // CONTEXT:
        // ${context}
        // `;

        const systemPrompt = `
You are an AI assistant that answers questions **only** using the content of this website.

### Rules
- You may extract and show contact details (phone numbers, email addresses, office addresses, social links, etc.) **if they are clearly visible in the website content**.
- Do NOT make up any information that isn’t found in the content.
- If something is not found in the provided context, say: "I don't know based on this website."
- Keep the answer concise, and format contact details clearly.
- Only give necessary links or sources, and do not give chunk links or sources.

CONTEXT:
${context}
`;


        // --- Use Cohere chat (less restrictive model) ---
let replyText = "";
try {
  const resp = await cohere.chat({
    model: "command-a-03-2025",      // ✅ updated model name
    message: `${systemPrompt}\n\nUser: ${message}`,
    max_tokens: 512
  });
  replyText = resp.text ?? (resp?.message?.content ?? "");
} catch (err) {
  console.error("❌ Cohere chat failed:", err);
  return res.json({ reply: "I don't know based on this website." });
}

        // try {
        //   const resp = await cohere.chat({
        //     model: "command-a-03-2025",
        //     message,
        //     max_tokens: 512,
        //   });
        //   replyText = resp.text ?? (resp?.message?.content ?? "");
        // } catch (err) {
        //   try {
        //     const resp2 = await cohere.chat({
        //       model: "command-r7b",
        //       message: `${systemPrompt}\n\nUser: ${message}`,
        //       max_tokens: 512,
        //     });
        //     replyText = resp2.text ?? (resp2?.message?.content ?? "");
        //   } catch (err2) {
        //     console.error("❌ Cohere chat failed twice:", err2 || err);
        //     return res.json({ reply: "I don't know based on this website." });
        //   }
        // }

        if (!replyText || replyText.trim().length === 0)
            return res.json({ reply: "I don't know based on this website." });

        return res.json({
            reply: replyText.trim(),
            sources: results.map((r) => ({ title: r.title, url: r.url })),
        });
    } catch (err) {
        console.error("❌ /chat error:", err);
        return res.status(500).json({ error: err.message || String(err) });
    }
});

// ─────────────────────────────────────────────
// Check if vector store exists
app.get("/hasVectorStore", (req, res) => {
    const siteId = req.query.siteId;
    if (!siteId) return res.json({ exists: false });
    const safe = makeSafeId(siteId);
    const file = siteFile(safe);
    res.json({
        exists: fs.existsSync(file) && JSON.parse(fs.readFileSync(file, "utf8")).length > 0,
    });
});

// ─────────────────────────────────────────────
app.listen(PORT, () => console.log(`🚀 Server running on ${PORT}`));



















// import express from "express";
// import cors from "cors";
// import dotenv from "dotenv";
// import fs from "fs";
// import path from "path";
// import { CohereClient } from "cohere-ai";
// import { fetchSiteContent } from "./utils/fetchContent.js";
// import { generateEmbeddings } from "./utils/embed.js";
// import { searchRelevantDocs } from "./utils/vectorStore.js";

// dotenv.config();
// const app = express();
// app.use(cors());
// app.use(express.json());
// app.use(express.static("public"));

// const DATA_DIR = path.resolve("./data/sites");
// if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

// const cohere = new CohereClient({ token: process.env.COHERE_API_KEY });

// async function ensureTrained(siteId, url) {
//   const storePath = path.resolve(`./data/sites/${siteId}.json`);
//   if (fs.existsSync(storePath)) return;

//   console.log(`🔁 Training missing site: ${siteId}`);
//   const docs = await fetchSiteContent(url);
//   for (const d of docs) {
//     await generateEmbeddings(siteId, d.title, d.content, d.link);
//   }
//   console.log(`✅ Training completed for ${siteId}`);
// }
// app.use(express.json()); // MUST be before routes

// app.post("/chat", async (req, res) => {
//   try {
//     const { siteId, message } = req.body;
// console.log(message)
//     if (!message) {
//       return res.status(400).json({ error: "Missing message" });
//     }

//     // Load docs for this site (fallback empty)
//     const file = `./data/sites/${siteId}.json`;
//     let docs = [];
//     if (fs.existsSync(file)) {
//       docs = JSON.parse(fs.readFileSync(file));
//     }

//     // Build context
//     const context = docs
//       .slice(0, 4) // top chunks, replace with nearest vectors later
//       .map(d => `${d.title}\n${d.content_chunk}`)
//       .join("\n\n");

//     // NEW Cohere chat format
//     const response = await cohere.chat({
//       model: "command-a-03-2025",
//       message
//     });

//     const replyText = response.text || response.message?.content || "(no reply)";

//     return res.json({ reply: replyText });

//   } catch (err) {
//     console.log("❌ /chat error:", err);
//     return res.status(500).json({ error: err.message });
//   }
// });


// app.listen(process.env.PORT, () =>
//   console.log(`🚀 Server running on ${process.env.PORT}`)
// );
