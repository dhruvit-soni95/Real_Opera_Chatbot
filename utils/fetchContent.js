// utils/fetchContent.js
import axios from "axios";
import * as cheerio from "cheerio";

function cleanText(str = "") {
  return str.replace(/\s+/g, " ").trim();
}

export async function fetchSiteContent(baseUrl) {
  console.log(`🌐 Crawling website: ${baseUrl}`);
  const visited = new Set();
  const toVisit = [baseUrl];
  const docs = [];

  while (toVisit.length > 0 && visited.size < 12) {
    const url = toVisit.shift();
    if (!url) continue;
    if (visited.has(url)) continue;
    visited.add(url);

    try {
      const res = await axios.get(url, { timeout: 10000 });
      const $ = cheerio.load(res.data);

      // remove noise
      $("script, style, nav, footer, header, svg, img, form, noscript, iframe").remove();
      const text = cleanText($("body").text() || "");
      const title = cleanText($("title").text() || url);

      if (text.length >= 100) {
        docs.push({ title, content: text, link: url });
      }

      const base = new URL(baseUrl).origin;
      $("a[href]").each((i, el) => {
        let link = $(el).attr("href");
        if (!link) return;
        if (link.startsWith("/")) link = base + link;
        if (link.startsWith(base) && !visited.has(link)) toVisit.push(link);
      });
    } catch (err) {
      // skip
    }
  }

  console.log(`🎉 Finished crawling ${docs.length} pages.`);
  return docs;
}





















// import axios from "axios";
// import * as cheerio from "cheerio";

// function clean(str = "") {
//   return str.replace(/\s+/g, " ").trim();
// }

// export async function fetchSiteContent(baseUrl) {
//   console.log(`🌐 Crawling: ${baseUrl}`);
//   const visited = new Set();
//   const queue = [baseUrl];
//   const docs = [];

//   while (queue.length && docs.length < 12) {
//     const url = queue.shift();
//     if (visited.has(url)) continue;
//     visited.add(url);

//     try {
//       const res = await axios.get(url);
//       const $ = cheerio.load(res.data);
//       const text = clean($("body").text());
//       const title = clean($("title").text()) || url;

//       docs.push({ title, content: text, link: url });

//       const base = new URL(baseUrl).origin;
//       $("a[href]").each((_, el) => {
//         let link = $(el).attr("href");
//         if (!link) return;
//         if (link.startsWith("/")) link = base + link;
//         if (link.startsWith(base) && !visited.has(link)) queue.push(link);
//       });

//     } catch {}
//   }
//   return docs;
// }
