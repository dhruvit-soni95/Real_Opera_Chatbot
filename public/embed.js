// public/embed.js
(function () {
  const scriptTag = document.currentScript;
  const provided = scriptTag.getAttribute("siteId");
  const siteId = provided === "auto"
    ? window.location.hostname.replace(/[^a-zA-Z0-9-_]/g, "_")
    : provided;

  const backend = scriptTag.src.split("/embed.js")[0];
  const siteUrl = window.location.href;

  // ─────────────────────────────────────────────
  // Auto-train website content
  (async function autoTrain() {
    try {
      const payload = {
        siteId,
        url: siteUrl,
        html: document.documentElement.innerHTML
      };
      const res = await fetch(`${backend}/train`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      console.log("embed.js: training result", json);
    } catch (err) {
      console.warn("embed.js: training error", err);
    }
  })();

  // ─────────────────────────────────────────────
  // Floating chat button
  const chatBtn = document.createElement("div");
  chatBtn.innerHTML = "💬";
  Object.assign(chatBtn.style, {
    position: "fixed",
    bottom: "40px",
    right: "40px",
    width: "60px",
    height: "60px",
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    background: "#4f46e5",
    color: "#fff",
    cursor: "pointer",
    borderRadius: "50%",
    fontSize: "28px",
    boxShadow: "0 8px 25px rgba(0,0,0,0.25)",
    zIndex: "2147483647",
    transition: "all 0.25s ease"
  });
  document.body.appendChild(chatBtn);

  // ─────────────────────────────────────────────
  // Chat window popup
  const box = document.createElement("div");
  Object.assign(box.style, {
    position: "fixed",
    bottom: "120px",
    right: "40px",
    width: "360px",
    height: "500px",
    maxWidth: "calc(100% - 60px)",
    background: "#ffffff",
    borderRadius: "12px",
    boxShadow: "0 8px 25px rgba(0,0,0,0.3)",
    fontFamily: "Inter, system-ui, sans-serif",
    zIndex: "2147483646",
    display: "none",
    opacity: "0",
    transition: "opacity 0.25s ease"
  });

  box.innerHTML = `
    <div style="display:flex; align-items:center; justify-content:space-between; padding:12px 14px; background:#4f46e5; color:#fff; border-top-left-radius:12px; border-top-right-radius:12px;">
      <div style="font-weight:600;">Website Assistant</div>
      <div style="font-size:12px; opacity:0.9;">${location.hostname}</div>
    </div>
    <div id="chatlog" style="height:360px; overflow-y:auto; padding:12px; font-size:14px; background:#fafafa; color:#111;"></div>
    <div style="display:flex; gap:6px; padding:10px; border-top:1px solid #eee;">
      <input id="chatInput" style="flex:1; padding:8px; border:1px solid #ccc; border-radius:6px; color:#111;" placeholder="Ask about this website...">
      <button id="sendBtn" style="padding:8px 12px; border:none; background:#4f46e5; color:#fff; border-radius:6px; cursor:pointer;">Send</button>
    </div>
  `;
  document.body.appendChild(box);

  const log = box.querySelector("#chatlog");
  const input = box.querySelector("#chatInput");
  const sendBtn = box.querySelector("#sendBtn");

  // ─────────────────────────────────────────────
  // Toggle open/close
  let open = false;
  chatBtn.onclick = () => {
    open = !open;
    chatBtn.innerHTML = open ? "✖" : "💬";
    box.style.display = open ? "block" : "none";
    setTimeout(() => { box.style.opacity = open ? "1" : "0"; }, 10);
  };

  // ─────────────────────────────────────────────
  // Chat logic
  async function sendQuery(msg) {
    try {
      const resp = await fetch(`${backend}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          siteId,
          url: siteUrl,
          message: msg,
          topK: 5
        })
      });
      return resp.json();
    } catch (err) {
      return { reply: "Error contacting server." };
    }
  }

  function appendLine(who, text) {
    const el = document.createElement("div");
    el.style.marginBottom = "8px";

    if (who === "you") {
      el.innerHTML = `
        <div style="background:#e0e7ff; padding:8px 10px; border-radius:8px; max-width:85%; margin-left:auto; color:#000;">
          <b>You:</b> ${escapeHtml(text)}
        </div>`;
    } else {
      const formatted = formatLinks(text);
      el.innerHTML = `
        <div style="background:#f3f4f6; padding:8px 10px; border-radius:8px; max-width:85%; margin-right:auto; color:#000;">
          <b>Bot:</b> ${formatted}
        </div>`;
    }
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
  }

  // ─────────────────────────────────────────────
  // Escape HTML safely
  function escapeHtml(s) {
    if (!s) return "";
    return s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  // Format and style only meaningful links
  function formatLinks(text) {
    if (!text) return "";

    const escaped = escapeHtml(text);

    // Detect URLs
    const linkRegex = /(https?:\/\/[^\s]+)/g;
    let formatted = escaped.replace(linkRegex, (url) => {
      // skip junk tracking links or image/file extensions
      if (url.match(/\.(png|jpg|jpeg|svg|gif|pdf|css|js|ico)$/i)) return "";
      const clean = url.replace(/https?:\/\//, "").split("/")[0];
      return `<a href="${url}" target="_blank" style="
        display:inline-block;
        background:#eef2ff;
        color:#4f46e5;
        font-weight:500;
        text-decoration:none;
        border-radius:6px;
        padding:4px 8px;
        margin-top:4px;
        margin-right:4px;
        border:1px solid #c7d2fe;
      ">${clean}</a>`;
    });

    return formatted;
  }

  // ─────────────────────────────────────────────
  // Send and render messages
  sendBtn.addEventListener("click", async () => {
    const msg = input.value.trim();
    if (!msg) return;
    appendLine("you", msg);
    input.value = "";
    appendLine("bot", "Thinking...");

    const res = await sendQuery(msg);
    if (log.lastChild) log.removeChild(log.lastChild);

    if (!res || !res.reply) {
      appendLine("bot", "I don't know based on this website.");
    } else {
      appendLine("bot", res.reply);

      if (res.sources && res.sources.length) {
        const srcList = res.sources
          .slice(0, 5)
          .map(
            (s) => `
            <a href="${s.url}" target="_blank" style="
              display:block;
              background:#eef2ff;
              border:1px solid #c7d2fe;
              border-radius:8px;
              padding:6px 8px;
              margin-top:6px;
              color:#1e1e1e;
              text-decoration:none;
              font-size:13px;
              font-weight:500;
            ">
              🔗 ${escapeHtml(s.title)}
            </a>`
          )
          .join("");

        const srcEl = document.createElement("div");
        srcEl.style = "font-size:13px;color:#000;margin-top:8px;";
        srcEl.innerHTML = `<div style="font-weight:600;margin-bottom:4px;">Sources:</div>${srcList}`;
        log.appendChild(srcEl);
        log.scrollTop = log.scrollHeight;
      }
    }
  });

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") sendBtn.click();
  });
})();

























// // public/embed.js
// (function () {
//   const scriptTag = document.currentScript;
//   const provided = scriptTag.getAttribute("siteId");
//   const siteId = provided === "auto"
//     ? window.location.hostname.replace(/[^a-zA-Z0-9-_]/g, "_")
//     : provided;

//   const backend = scriptTag.src.split("/embed.js")[0];
//   const siteUrl = window.location.href;

//   // ─────────────────────────────────────────────
//   // Auto-train the website (HTML upload)
//   (async function autoTrain() {
//     try {
//       const payload = {
//         siteId,
//         url: siteUrl,
//         html: document.documentElement.innerHTML
//       };
//       const res = await fetch(`${backend}/train`, {
//         method: "POST",
//         headers: { "Content-Type": "application/json" },
//         body: JSON.stringify(payload)
//       });
//       const json = await res.json();
//       console.log("embed.js: training result", json);
//     } catch (err) {
//       console.warn("embed.js: training error", err);
//     }
//   })();

//   // ─────────────────────────────────────────────
//   // Create floating chat button
//   const chatBtn = document.createElement("div");
//   chatBtn.innerHTML = "💬";
//   Object.assign(chatBtn.style, {
//     position: "fixed",
//     bottom: "40px",
//     right: "40px",
//     width: "60px",
//     height: "60px",
//     display: "flex",
//     justifyContent: "center",
//     alignItems: "center",
//     background: "#4f46e5",
//     color: "#fff",
//     cursor: "pointer",
//     borderRadius: "50%",
//     fontSize: "28px",
//     boxShadow: "0 8px 25px rgba(0,0,0,0.25)",
//     zIndex: "2147483647",
//     transition: "all 0.25s ease"
//   });
//   document.body.appendChild(chatBtn);

//   // ─────────────────────────────────────────────
//   // Create chat popup box
//   const box = document.createElement("div");
//   Object.assign(box.style, {
//     position: "fixed",
//     bottom: "120px",
//     right: "40px",
//     width: "360px",
//     height: "500px",
//     maxWidth: "calc(100% - 60px)",
//     background: "#fff",
//     borderRadius: "12px",
//     boxShadow: "0 8px 25px rgba(0,0,0,0.3)",
//     fontFamily: "Inter, system-ui, sans-serif",
//     zIndex: "2147483646",
//     display: "none",
//     opacity: "0",
//     transition: "opacity 0.25s ease"
//   });

//   box.innerHTML = `
//     <div style="display:flex; align-items:center; justify-content:space-between; padding:12px 14px; background:#4f46e5; color:#fff; border-top-left-radius:12px; border-top-right-radius:12px;">
//       <div style="font-weight:600;">Website Assistant</div>
//       <div style="font-size:12px; opacity:0.9;">${location.hostname}</div>
//     </div>
//     <div id="chatlog" style="height:360px; overflow-y:auto; padding:12px; font-size:14px; background:#fafafa;"></div>
//     <div style="display:flex; gap:6px; padding:10px; border-top:1px solid #eee;">
//       <input id="chatInput" style="flex:1; padding:8px; border:1px solid #ccc; border-radius:6px;" placeholder="Ask about this website...">
//       <button id="sendBtn" style="padding:8px 12px; border:none; background:#4f46e5; color:#fff; border-radius:6px; cursor:pointer;">Send</button>
//     </div>
//   `;
//   document.body.appendChild(box);

//   const log = box.querySelector("#chatlog");
//   const input = box.querySelector("#chatInput");
//   const sendBtn = box.querySelector("#sendBtn");

//   // ─────────────────────────────────────────────
//   // Toggle open/close popup
//   let open = false;
//   chatBtn.onclick = () => {
//     open = !open;
//     chatBtn.innerHTML = open ? "✖" : "💬";
//     box.style.display = open ? "block" : "none";
//     setTimeout(() => { box.style.opacity = open ? "1" : "0"; }, 10);
//   };

//   // ─────────────────────────────────────────────
//   // Chat logic
//   async function sendQuery(msg) {
//     try {
//       const resp = await fetch(`${backend}/chat`, {
//         method: "POST",
//         headers: { "Content-Type": "application/json" },
//         body: JSON.stringify({
//           siteId,
//           url: siteUrl,
//           message: msg,
//           topK: 5
//         })
//       });
//       return resp.json();
//     } catch (err) {
//       return { reply: "Error contacting server." };
//     }
//   }

//   function appendLine(who, text) {
//     const el = document.createElement("div");
//     el.style.marginBottom = "8px";

//     if (who === "you") {
//       el.innerHTML = `<div style="background:#e0e7ff; padding:8px 10px; border-radius:8px; max-width:85%; margin-left:auto;">
//         <b>You:</b> ${escapeHtml(text)}
//       </div>`;
//     } else {
//       const formatted = formatLinks(text);
//       el.innerHTML = `<div style="background:#f3f4f6; padding:8px 10px; border-radius:8px; max-width:85%; margin-right:auto;">
//         <b>Bot:</b> ${formatted}
//       </div>`;
//     }
//     log.appendChild(el);
//     log.scrollTop = log.scrollHeight;
//   }

//   function escapeHtml(s) {
//     return s
//       .replace(/&/g, "&amp;")
//       .replace(/</g, "&lt;")
//       .replace(/>/g, "&gt;");
//   }

//   // Convert links to clickable styled anchors
//   function formatLinks(text) {
//     if (!text) return "";
//     const escaped = escapeHtml(text);
//     const linkRegex = /(https?:\/\/[^\s]+)/g;
//     return escaped.replace(linkRegex, (url) => {
//       return `<a href="${url}" target="_blank" style="
//         color:#4f46e5;
//         text-decoration:none;
//         font-weight:500;
//       ">${url}</a>`;
//     });
//   }

//   // ─────────────────────────────────────────────
//   // Send handler
//   sendBtn.addEventListener("click", async () => {
//     const msg = input.value.trim();
//     if (!msg) return;
//     appendLine("you", msg);
//     input.value = "";
//     appendLine("bot", "Thinking...");
//     const res = await sendQuery(msg);
//     if (log.lastChild) log.removeChild(log.lastChild);

//     if (!res || !res.reply) {
//       appendLine("bot", "I don't know based on this website.");
//     } else {
//       appendLine("bot", res.reply);
//       if (res.sources && res.sources.length) {
//         const srcList = res.sources
//           .slice(0, 5)
//           .map(
//             (s) =>
//               `<div style="margin-top:4px;"><a href="${s.url}" target="_blank" style="color:#4f46e5; font-size:12px; text-decoration:none;">• ${escapeHtml(s.title)}</a></div>`
//           )
//           .join("");
//         const srcEl = document.createElement("div");
//         srcEl.style = "font-size:12px;color:#666;margin-top:6px;";
//         srcEl.innerHTML = `<div style="margin-top:6px;">Sources:</div>${srcList}`;
//         log.appendChild(srcEl);
//         log.scrollTop = log.scrollHeight;
//       }
//     }
//   });

//   input.addEventListener("keydown", (e) => {
//     if (e.key === "Enter") sendBtn.click();
//   });
// })();

















// // public/embed.js
// (function () {
//   const scriptTag = document.currentScript || (function(){ const s = document.querySelectorAll('script'); return s[s.length-1]; })();
//   const siteIdAttr = (scriptTag && scriptTag.getAttribute("siteId")) || "auto";
//   const siteUrl = window.location.href;

//   function deriveSiteId(siteId, url) {
//     if (!siteId || siteId === "auto") {
//       try {
//         return new URL(url).hostname.replace(/\./g, "_");
//       } catch { return "unknown_site"; }
//     }
//     return siteId;
//   }

//   const siteIdToUse = deriveSiteId(siteIdAttr, siteUrl);

//   // send page HTML to server to train (non-blocking)
//   (async function autoTrain() {
//     try {
//       const payload = {
//         siteId: siteIdAttr,
//         url: siteUrl,
//         html: document.documentElement.innerHTML
//       };
//       fetch("http://localhost:4000/train", {
//         method: "POST",
//         headers: { "Content-Type": "application/json" },
//         body: JSON.stringify(payload)
//       }).then(r => r.json()).then(res => {
//         console.log("embed.js.train:", res);
//       }).catch(e => {
//         console.log("embed.js.train error:", e);
//       });
//     } catch (err) {
//       console.log("embed.autoTrain error:", err);
//     }
//   })();

//   // Chat UI
//   function createWidget() {
//     const box = document.createElement("div");
//     box.style = `
//       position: fixed; bottom:20px; right:20px; width:320px; max-width:calc(100% - 40px);
//       background:#fff; border-radius:10px; padding:10px; 
//       box-shadow:0 6px 30px rgba(0,0,0,.25); font-family:Inter, system-ui, sans-serif;
//       z-index:2147483647;
//     `;

//     box.innerHTML = `
//       <div style="display:flex; align-items:center; gap:8px; margin-bottom:8px;">
//         <div style="font-weight:700;">Website Assistant</div>
//         <div style="margin-left:auto; font-size:12px; color:#666;">${location.hostname}</div>
//       </div>
//       <div id="chatlog" style="height:260px; overflow:auto; font-size:13px; margin-bottom:10px; border:1px solid #eee; padding:8px; border-radius:6px; background:#fafafa;"></div>
//       <div style="display:flex; gap:6px;">
//         <input id="chatInput" style="flex:1; padding:8px; border:1px solid #ddd; border-radius:6px;" placeholder="Ask about this website...">
//         <button id="sendBtn" style="padding:8px 10px; border:none; background:#111; color:#fff; border-radius:6px; cursor:pointer;">Send</button>
//       </div>
//     `;
//     document.body.appendChild(box);
//     return box;
//   }

//   const widget = createWidget();
//   const log = widget.querySelector("#chatlog");
//   const input = widget.querySelector("#chatInput");
//   const sendBtn = widget.querySelector("#sendBtn");

//   async function sendQuery(msg) {
//     try {
//       const resp = await fetch("http://localhost:4000/chat", {
//         method: "POST",
//         headers: { "Content-Type": "application/json" },
//         body: JSON.stringify({
//           siteId: siteIdAttr,
//           url: siteUrl,
//           message: msg,
//           topK: 5
//         })
//       });
//       return resp.json();
//     } catch (err) {
//       return { reply: "Error contacting server." };
//     }
//   }

//   function appendLine(who, text) {
//     const el = document.createElement("div");
//     if (who === "you") {
//       el.innerHTML = `<div style="font-size:12px;color:#222;"><b>You:</b> ${escapeHtml(text)}</div>`;
//     } else {
//       el.innerHTML = `<div style="font-size:13px;color:#111;"><b>Bot:</b> ${escapeHtml(text)}</div>`;
//     }
//     log.appendChild(el);
//     log.scrollTop = log.scrollHeight;
//   }

//   function escapeHtml(s) {
//     return s
//       .replaceAll("&", "&amp;")
//       .replaceAll("<", "&lt;")
//       .replaceAll(">", "&gt;");
//   }

//   sendBtn.addEventListener("click", async () => {
//     const msg = input.value.trim();
//     if (!msg) return;
//     appendLine("you", msg);
//     input.value = "";
//     appendLine("bot", "Thinking...");
//     const res = await sendQuery(msg);
//     // remove the "Thinking..." placeholder
//     if (log.lastChild) log.removeChild(log.lastChild);
//     if (!res || !res.reply) {
//       appendLine("bot", "I don't know based on this website.");
//     } else {
//       appendLine("bot", res.reply);
//       if (res.sources && res.sources.length) {
//         const srcEl = document.createElement("div");
//         srcEl.style = "font-size:11px;color:#666;margin-top:6px;";
//         srcEl.innerHTML = "Sources:<br>" + res.sources.slice(0,5).map(s => `• ${escapeHtml(s.title)} — ${escapeHtml(s.url)}`).join("<br>");
//         log.appendChild(srcEl);
//         log.scrollTop = log.scrollHeight;
//       }
//     }
//   });

//   input.addEventListener("keydown", (e) => {
//     if (e.key === "Enter") sendBtn.click();
//   });
// })();



















// (function () {
//   const siteIdAttr = document.currentScript.getAttribute("siteId") || "auto";
//   const siteUrl = window.location.href;

//   async function send(msg) {
//     const response = await fetch("http://localhost:4000/chat", {
//       method: "POST",
//       headers: { "Content-Type": "application/json" },
//       body: JSON.stringify({
//         siteId: siteIdAttr,
//         url: siteUrl,
//         message: msg
//       })
//     });
//     return (await response.json()).reply;
//   }

//   // Create chat widget UI
//   const box = document.createElement("div");
//   box.style = `
//     position: fixed; bottom:20px; right:20px; width:300px;
//     background:#fff; border-radius:8px; padding:10px; 
//     box-shadow:0 0 15px rgba(0,0,0,.25); font-family:sans-serif;
//     z-index: 999999 !important;
//   `;

//   box.innerHTML = `
//     <div style="font-weight:bold; padding-bottom:6px;">Website Assistant</div>
//     <div id="chatlog" style="height:200px; overflow:auto; font-size:14px; margin-bottom:10px; border:1px solid #ddd; padding:8px; border-radius:6px;"></div>
//     <div style="display:flex; gap:6px;">
//       <input id="chatInput" style="flex:1; padding:8px; border:1px solid #ccc; border-radius:6px;" placeholder="Type a message...">
//       <button id="sendBtn" style="padding:8px 10px; border:none; background:#000; color:#fff; border-radius:6px; cursor:pointer;">Send</button>
//     </div>
//   `;

//   document.body.appendChild(box);

//   // Now select elements (AFTER append)
//   const log = document.getElementById("chatlog");
//   const input = document.getElementById("chatInput");
//   const sendBtn = document.getElementById("sendBtn");

//   // Handle send button click
//   sendBtn.addEventListener("click", async () => {
//     const msg = input.value.trim();
//     if (!msg) return;
//     log.innerHTML += `<div><b>You:</b> ${msg}</div>`;
//     input.value = "";
//     const reply = await send(msg);
//     log.innerHTML += `<div><b>Bot:</b> ${reply}</div>`;
//     log.scrollTop = log.scrollHeight;
//   });

//   // Handle Enter key
//   input.addEventListener("keydown", async e => {
//     if (e.key === "Enter" && input.value.trim()) {
//       const msg = input.value.trim();
//       log.innerHTML += `<div><b>You:</b> ${msg}</div>`;
//       input.value = "";
//       const reply = await send(msg);
//       log.innerHTML += `<div><b>Bot:</b> ${reply}</div>`;
//       log.scrollTop = log.scrollHeight;
//     }
//   });
// })();
