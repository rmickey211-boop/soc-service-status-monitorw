// Puente aislado: recibe un evento de la aplicación SOC y guarda el paquete localmente.
(() => {
  const ALLOWED = new Set(["virustotal","fortiguard","google","netcraft","eset","cloudflare","urlabuse","microsoft","trendmicro","watchguard"]);
  window.addEventListener("soc-phishing-extension-dispatch", (event) => {
    const detail = event.detail;
    if (!detail || !ALLOWED.has(detail.vendor) || !detail.payload) return;
    const urls = Array.isArray(detail.payload.urls) ? detail.payload.urls : [];
    if (!urls.length || urls.length > 20) return;
    const safe = {
      vendor: detail.vendor,
      payload: {
        brand: String(detail.payload.brand || "").slice(0,120),
        reporter: String(detail.payload.reporter || "").slice(0,80),
        email: (detail.vendor === "cloudflare" || detail.vendor === "trendmicro") ? String(detail.payload.email || "").slice(0,254) : "",
        category: String(detail.payload.category || "Phishing").slice(0,80),
        description: String(detail.payload.description || "").slice(0,1200),
        urls: urls.map(x => String(typeof x === "string" ? x : x.url || "")).filter(x => /^https?:\/\//i.test(x)).slice(0,20)
      },
      createdAt: Date.now()
    };
    if (!safe.payload.urls.length) return;
    // A new Trend Micro click starts a new request. Clear the previous
    // workflow so its completed/stale state cannot suppress this launch.
    const update = { socPendingReport: safe };
    if (detail.vendor === "trendmicro") update.socTrendWorkflow = null;
    chrome.storage.local.set(update);
  });
})();
