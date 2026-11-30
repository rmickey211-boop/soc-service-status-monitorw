// Automatización asistida. Nunca pulsa botones de envío ni resuelve CAPTCHA.
(() => {
  const HOST = location.hostname.toLowerCase();
  const VENDOR = HOST.includes("smartscreen.microsoft.com") ? "microsoft" : HOST.includes("sitesafety.trendmicro.com") ? "trendmicro" : HOST.includes("virustotal") ? "virustotal" : HOST.includes("fortiguard") ? "fortiguard" :
    (HOST.includes("google.com") || HOST.includes("safebrowsing.google.com")) ? "google" :
    HOST.includes("netcraft") ? "netcraft" : HOST.includes("eset.com") ? "eset" :
    HOST.includes("cloudflare.com") ? "cloudflare" : HOST.includes("urlabuse") ? "urlabuse" :
    HOST.includes("watchguard") ? "watchguard" : "";
  if (!VENDOR) return;

  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const norm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/\s+/g, " ").trim();
  const visible = el => {
    if (!el || !el.getClientRects || !el.getClientRects().length) return false;
    try {
      const view = el.ownerDocument?.defaultView || window;
      const style = view.getComputedStyle(el);
      return style.visibility !== "hidden" && style.display !== "none";
    } catch (_) { return false; }
  };
  const controls = () => [...document.querySelectorAll(
    'input:not([type="hidden"]),textarea,[contenteditable="true"],select,[role="combobox"]'
  )].filter(visible);

  const labelText = el => {
    const bits = [el.getAttribute("aria-label"), el.getAttribute("placeholder"),
      el.getAttribute("name"), el.id, el.getAttribute("autocomplete"),
      el.getAttribute("data-placeholder")];
    if (el.id) {
      const lab = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (lab) bits.push(lab.innerText);
    }
    const labelledBy = el.getAttribute("aria-labelledby");
    if (labelledBy) labelledBy.split(/\s+/).forEach(id => {
      const node = document.getElementById(id); if (node) bits.push(node.innerText);
    });
    const parent = el.closest("label");
    if (parent) bits.push(parent.innerText);
    const wrapper = el.closest('[class*="field"],[class*="form"],[role="group"]') || el.parentElement;
    if (wrapper) bits.push(wrapper.innerText?.slice(0, 220));
    return norm(bits.filter(Boolean).join(" "));
  };

  function nativeSet(el, value) {
    if (!el || el.disabled || el.readOnly) return false;
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype :
      el.tagName === "INPUT" ? HTMLInputElement.prototype : null;
    const setter = proto && Object.getOwnPropertyDescriptor(proto, "value")?.set;
    if (setter) setter.call(el, value);
    else if (el.isContentEditable) el.textContent = value;
    else return false;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }

  function findField(patterns) {
    return controls().find(el => patterns.some(p => labelText(el).includes(norm(p))));
  }

  function fillField(patterns, value) {
    if (!value) return false;
    const el = findField(patterns);
    if (!el || el.tagName === "SELECT" || el.getAttribute("role") === "combobox") return false;
    return nativeSet(el, value);
  }

  async function chooseOption(control, wanted) {
    if (!control || !wanted || control.disabled || control.getAttribute("aria-disabled") === "true") return false;
    const target = norm(wanted);

    if (control.tagName === "SELECT") {
      const option = [...control.options].find(o => norm(o.textContent) === target) ||
        [...control.options].find(o => norm(o.textContent).includes(target));
      if (!option) return false;
      control.value = option.value;
      control.dispatchEvent(new Event("input", { bubbles: true }));
      control.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }

    control.click();
    await sleep(250);
    const options = [...document.querySelectorAll(
      '[role="option"],[role="menuitem"],[data-value],li,mat-option'
    )].filter(visible);
    const option = options.find(o => norm(o.innerText || o.textContent) === target) ||
      options.find(o => norm(o.innerText || o.textContent).includes(target));
    if (!option) {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      return false;
    }
    option.click();
    await sleep(350);
    return true;
  }

  async function chooseByLabel(patterns, wanted) {
    const control = controls().find(el =>
      (el.tagName === "SELECT" || el.getAttribute("role") === "combobox") &&
      patterns.some(p => labelText(el).includes(norm(p)))
    );
    return chooseOption(control, wanted);
  }

  async function fillGoogle(report) {
    const p = report.payload;
    const url = (p.urls || [])[0] || "";

    // El primer selector corresponde al tipo de informe.
    const reportType = await chooseByLabel(
      ["tipo de informe", "report type"], "Esta página no es segura"
    );

    // El segundo selector corresponde al tipo de amenaza.
    const threatType = await chooseByLabel(
      ["tipo de amenaza", "threat type"], "Ingeniería social"
    );

    // Google habilita la categoría después de escoger el tipo de amenaza.
    await sleep(500);
    const threatCategory = await chooseByLabel(
      ["categoría de amenaza", "categoria de amenaza", "threat category"],
      p.googleThreatCategory || "Phishing bancario o financiero"
    );

    const urlFilled = fillField(["url que quieres denunciar", "url", "website", "sitio web"], url);
    const descriptionFilled = fillField(
      ["información adicional", "informacion adicional", "additional information", "description"],
      p.description || ""
    );

    showNotice(
      [reportType, threatType, threatCategory, urlFilled, descriptionFilled].filter(Boolean).length,
      [
        reportType && "Tipo de informe",
        threatType && "Tipo de amenaza",
        threatCategory && "Categoría de amenaza",
        urlFilled && "URL",
        descriptionFilled && "Información adicional"
      ].filter(Boolean)
    );
  }



  function exactTextAnchor(text) {
    const wanted = norm(text);
    return [...document.querySelectorAll("label,span,p,div,strong")]
      .filter(visible)
      .filter(el => norm(el.innerText || el.textContent) === wanted)
      .sort((a, b) => {
        const ar = a.getBoundingClientRect(), br = b.getBoundingClientRect();
        return (ar.width * ar.height) - (br.width * br.height);
      })[0] || null;
  }

  function colorState(el) {
    if (!el) return null;
    const candidates = [el, ...el.querySelectorAll("*")].slice(0, 20);
    for (const node of candidates) {
      const style = getComputedStyle(node);
      const colors = [style.backgroundColor, style.borderColor, style.color];
      for (const color of colors) {
        const m = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        if (!m) continue;
        const [r, g, b] = m.slice(1).map(Number);
        // Netcraft's enabled switch is blue; disabled is neutral grey.
        if (b > 105 && b > r * 1.20 && b > g * 1.04) return true;
        if (Math.abs(r-g) < 12 && Math.abs(g-b) < 12 && r > 120) return false;
      }
    }
    return null;
  }

  function switchStateFromElement(el, track) {
    const nodes = [el, track, ...(el ? [...el.querySelectorAll("*")] : [])].filter(Boolean);
    for (const node of nodes) {
      if (node.matches?.('input[type="checkbox"]')) return !!node.checked;
      const aria = node.getAttribute?.("aria-checked");
      if (aria === "true" || aria === "false") return aria === "true";
      const pressed = node.getAttribute?.("aria-pressed");
      if (pressed === "true" || pressed === "false") return pressed === "true";
      const dataState = node.getAttribute?.("data-state");
      if (dataState === "checked" || dataState === "unchecked") return dataState === "checked";
    }

    // If the switch has a visible thumb, its horizontal position reveals the state.
    if (track) {
      const tr = track.getBoundingClientRect();
      const thumbs = [...track.querySelectorAll("*")].filter(node => {
        const r = node.getBoundingClientRect();
        return r.width >= 9 && r.width <= 22 && r.height >= 9 && r.height <= 22 &&
          Math.abs(r.height - r.width) <= 6 &&
          r.left >= tr.left - 1 && r.right <= tr.right + 1 &&
          r.top >= tr.top - 2 && r.bottom <= tr.bottom + 2;
      });
      if (thumbs.length && tr.width >= 25) {
        const thumb = thumbs.sort((a,b) =>
          a.getBoundingClientRect().width - b.getBoundingClientRect().width
        )[0].getBoundingClientRect();
        return (thumb.left + thumb.width/2) > (tr.left + tr.width/2);
      }
    }

    return colorState(track || el);
  }

  function locateNetcraftSwitch(label) {
    const anchor = exactTextAnchor(label);
    if (!anchor) return null;
    const r = anchor.getBoundingClientRect();
    const y = r.top + r.height / 2;

    // In the current Netcraft layout each switch is immediately to the right of its label.
    const x = Math.min(window.innerWidth - 2, r.right + 19);
    const hit = document.elementFromPoint(x, y);

    let track = null;
    if (hit) {
      let node = hit;
      for (let depth = 0; node && depth < 6; depth++, node = node.parentElement) {
        const b = node.getBoundingClientRect();
        if (b.width >= 25 && b.width <= 60 && b.height >= 14 && b.height <= 34 &&
            Math.abs((b.top + b.height/2) - y) <= 9 &&
            b.left >= r.right - 4 && b.left <= r.right + 18) {
          track = node;
          break;
        }
      }
    }

    // Prefer semantic switch controls that sit next to the label.
    const semantic = [...document.querySelectorAll(
      'input[type="checkbox"],[role="switch"],[aria-checked],[aria-pressed],button'
    )].filter(visible).map(el => ({el, r: el.getBoundingClientRect()}))
      .filter(o => o.r.width > 8 && o.r.width < 65 && o.r.height > 8 && o.r.height < 40 &&
        Math.abs((o.r.top + o.r.height/2) - y) < 12 &&
        o.r.left >= r.right - 5 && o.r.left < r.right + 35)
      .sort((a,b) => Math.abs(a.r.left - (r.right + 6)) - Math.abs(b.r.left - (r.right + 6)));

    const control = semantic[0]?.el || hit || track;
    if (!track && control) {
      let node = control;
      for (let depth = 0; node && depth < 5; depth++, node = node.parentElement) {
        const b = node.getBoundingClientRect();
        if (b.width >= 25 && b.width <= 60 && b.height >= 14 && b.height <= 34 &&
            Math.abs((b.top + b.height/2) - y) <= 9) { track = node; break; }
      }
    }
    return {anchor, hit, track, control, x, y};
  }

  async function setNetcraftToggle(label, desired) {
    const found = locateNetcraftSwitch(label);
    if (!found) return {ok:false, status:"no-localizado"};

    let current = switchStateFromElement(found.control, found.track);
    if (current === null) current = colorState(found.track || found.hit);
    if (current === desired) return {ok:true, status:"ya-correcto"};

    // Click the center of the actual switch track. Fallback to the switch control itself.
    const targetRect = (found.track || found.control || found.hit)?.getBoundingClientRect();
    let clickTarget = null;
    if (targetRect) {
      clickTarget = document.elementFromPoint(
        Math.min(window.innerWidth - 2, targetRect.left + targetRect.width/2),
        targetRect.top + targetRect.height/2
      );
    }
    clickTarget = clickTarget || found.control || found.hit;
    if (clickTarget) clickTarget.click();
    await sleep(500);

    // Re-query after any React/Vue redraw.
    const after = locateNetcraftSwitch(label);
    let next = after ? switchStateFromElement(after.control, after.track) : null;
    if (next === null && after) next = colorState(after.track || after.hit);
    if (next === desired) return {ok:true, status:"cambiado"};
    if (next !== null) return {ok:false, status:"no-cambio"};
    return {ok:false, status:"estado-no-verificable"};
  }

  async function fillNetcraft(report) {
    const p = report.payload;
    const url = (p.urls || [])[0] || "";
    let filled = 0;
    const notes = [];

    const email = await setNetcraftToggle("With Email", false);
    const details = await setNetcraftToggle("Add further details", true);
    notes.push(email.ok ? "With Email: desactivado" : "With Email: requiere revisión manual");
    notes.push(details.ok ? "Add further details: activado" : "Add further details: requiere revisión manual");

    await sleep(350);
    if (fillField(["the url of the site", "url of the site", "site url"], url)) {
      filled++;
      notes.push("URL completada");
    }

    await sleep(350);
    if (fillField(["the reason for your submission", "reason for your submission"], p.description || "")) {
      filled++;
      notes.push("Descripción completada");
    }

    // Country control is commonly a custom select and appears after enabling further details.
    await sleep(250);
    const countryControl = controls().find(el => {
      const label = labelText(el);
      return (el.tagName === "SELECT" || el.getAttribute("role") === "combobox") &&
        (label.includes("country") || label.includes("accessed this url from"));
    });
    let countrySet = false;
    if (countryControl) {
      countrySet = await chooseOption(countryControl, "Chile");
    } else {
      const countryAnchor = exactTextAnchor("The country you accessed this URL from:");
      if (countryAnchor) {
        const cr = countryAnchor.getBoundingClientRect();
        const hit = document.elementFromPoint(cr.left + cr.width/2, cr.bottom + 35);
        if (hit) {
          hit.click();
          await sleep(250);
          const option = [...document.querySelectorAll('[role="option"],li,[data-value],button,div,span')]
            .filter(visible)
            .find(el => norm(el.innerText || el.textContent) === "chile");
          if (option) { option.click(); countrySet = true; }
        }
      }
    }
    if (countrySet) { filled++; notes.push("País: Chile"); }
    else notes.push("País: revisar manualmente si el campo está visible");

    showNotice(filled, notes);
  }


  function associatedControlText(el) {
    const bits = [el.getAttribute("aria-label"), el.getAttribute("name"), el.getAttribute("value")];
    if (el.id) {
      const label = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (label) bits.push(label.innerText || label.textContent);
    }
    if (el.labels) [...el.labels].forEach(label => bits.push(label.innerText || label.textContent));
    const wrappingLabel = el.closest("label");
    if (wrappingLabel) bits.push(wrappingLabel.innerText || wrappingLabel.textContent);
    if (el.parentElement) bits.push(el.parentElement.innerText || el.parentElement.textContent);
    return norm(bits.filter(Boolean).join(" "));
  }

  async function selectAbuseType(wanted) {
    const selectedViaDropdown = await chooseByLabel(["type of abuse", "abuse type"], wanted);
    if (selectedViaDropdown) return true;

    const candidates = [...document.querySelectorAll(
      'input[type="radio"],input[type="checkbox"],[role="radio"],[role="checkbox"]'
    )].filter(visible);

    const match = candidates.find(el => {
      const text = associatedControlText(el);
      const val = norm(el.value || "");
      return text === norm(wanted) || text.startsWith(norm(wanted) + " ") ||
        val === norm(wanted);
    });

    if (match) {
      const before = match.matches('input[type="radio"],input[type="checkbox"]')
        ? !!match.checked
        : match.getAttribute("aria-checked") === "true";
      if (!before) match.click();
      await sleep(250);
      if (match.matches('input[type="radio"],input[type="checkbox"]')) return !!match.checked;
      return match.getAttribute("aria-checked") === "true";
    }

    // Last accessible fallback: a label whose visible text is exactly the requested option.
    const label = [...document.querySelectorAll("label")]
      .filter(visible)
      .find(el => norm(el.innerText || el.textContent) === norm(wanted));
    if (label) {
      const linked = label.htmlFor ? document.getElementById(label.htmlFor) :
        label.querySelector('input[type="radio"],input[type="checkbox"]');
      label.click();
      await sleep(250);
      if (linked && linked.matches('input[type="radio"],input[type="checkbox"]')) return !!linked.checked;
      return true;
    }
    return false;
  }

  async function fillURLAbuse(report) {
    const p = report.payload;
    const url = (p.urls || [])[0] || "";
    let filled = 0;
    const notes = [];

    const urlOK = fillField(["malicious url", "reported url", "url"], url);
    if (urlOK) { filled++; notes.push("Malicious URL"); }
    else notes.push("Malicious URL: revisar manualmente");

    const brandOK = fillField(["target / brand", "target brand", "brand", "target"], p.brand || "");
    if (brandOK) { filled++; notes.push("Target / brand"); }
    else notes.push(p.brand ? "Target / brand: revisar manualmente" : "Target / brand: no hay marca indicada en SOC");

    // Este valor procede del campo «Reportante» del módulo SOC. URLAbuse lo muestra públicamente.
    const reporterOK = fillField(
      ["your name or nickname", "reporter name", "nickname", "analyst"],
      p.reporter || ""
    );
    if (reporterOK) { filled++; notes.push("Your name or nickname (Reportante SOC)"); }
    else notes.push(p.reporter ? "Reportante: revisar manualmente" : "Reportante: falta completar en SOC");

    const phishingOK = await selectAbuseType("Phishing");
    if (phishingOK) { filled++; notes.push("Type of abuse: Phishing"); }
    else notes.push("Type of abuse: seleccionar Phishing manualmente");

    showNotice(filled, [
      ...notes,
      "URLAbuse muestra públicamente el nombre del reportante. El envío no se ha realizado."
    ]);
  }


  function fillEset(report) {
    const p = report.payload;
    const url = (p.urls || [])[0] || "";
    let filled = 0;
    const notes = [];

    const urlOK = fillField([
      "url de la página fraudulenta",
      "url objeto de phishing",
      "url de phishing",
      "fraudulent page url",
      "phishing url",
      "url",
      "website"
    ], url);
    if (urlOK) { filled++; notes.push("URL de la página fraudulenta"); }
    else notes.push("URL: revisar manualmente");

    if (p.brand) {
      const brandOK = fillField([
        "organización simulada por la página fraudulenta",
        "organización que es blanco del ataque de phishing",
        "organización simulada",
        "organización suplantada",
        "organización",
        "impersonated organization",
        "target organization",
        "organization",
        "brand",
        "company"
      ], p.brand);
      if (brandOK) { filled++; notes.push("Organización simulada"); }
      else notes.push("Organización: revisar manualmente");
    } else {
      notes.push("Organización: no se indicó una marca en el SOC");
    }

    if (p.description) {
      const commentsOK = fillField([
        "comentarios",
        "nota",
        "comments",
        "additional information",
        "description"
      ], p.description);
      if (commentsOK) { filled++; notes.push("Comentarios"); }
      else notes.push("Comentarios: revisar manualmente");
    } else {
      notes.push("Comentarios: no hay descripción en el SOC");
    }

    showNotice(filled, [
      ...notes,
      "Revisa los datos antes de enviar. La extensión no envía el formulario."
    ]);
  }


  async function chooseCloudflareAbuseType() {
    const target = "Phishing & Malware";
    const candidates = [...document.querySelectorAll(
      'select,[role="combobox"],button,[aria-haspopup="listbox"]'
    )].filter(visible);
    let control = candidates.find(el => {
      const text = norm([
        el.getAttribute("aria-label"), el.getAttribute("placeholder"),
        el.innerText, el.textContent, labelText(el)
      ].filter(Boolean).join(" "));
      return text.includes("choose an abuse type") || text.includes("abuse type");
    });

    if (!control) {
      control = [...document.querySelectorAll("button,div,span")]
        .filter(visible)
        .find(el => norm(el.innerText || el.textContent) === "choose an abuse type");
    }

    if (control) {
      if (control.tagName === "SELECT" || control.getAttribute("role") === "combobox") {
        if (await chooseOption(control, target)) return true;
      } else {
        control.click();
        await sleep(300);
        const option = [...document.querySelectorAll(
          '[role="option"],[role="menuitem"],li,button,div,span'
        )].filter(visible).find(el => norm(el.innerText || el.textContent) === norm(target));
        if (option) {
          option.click();
          await sleep(450);
          return true;
        }
      }
    }

    // Fallback if the portal uses a custom list with a visible option outside the select subtree.
    const option = [...document.querySelectorAll(
      '[role="option"],[role="menuitem"],li,button,div,span'
    )].filter(visible).find(el => norm(el.innerText || el.textContent) === norm(target));
    if (option) {
      option.click();
      await sleep(450);
      return true;
    }
    return false;
  }

  async function fillCloudflare(report) {
    const p = report.payload;
    const urls = (p.urls || []).join("\n");
    const description = p.description || "";
    let filled = 0;
    const notes = [];

    const abuseTypeOK = await chooseCloudflareAbuseType();
    if (abuseTypeOK) notes.push("Abuse type: Phishing & Malware");
    else notes.push("Abuse type: seleccionar Phishing & Malware manualmente");

    // Cloudflare renders the report form after the abuse type is selected.
    for (let i = 0; i < 24; i++) {
      if (findField(["your full name"]) || findField(["evidence urls"])) break;
      await sleep(300);
    }

    const fullNameOK = fillField(["your full name"], p.reporter || "");
    if (fullNameOK) { filled++; notes.push("Your full name"); }
    else notes.push("Your full name: revisar manualmente");

    const emailOK = fillField(["your email address"], p.email || "");
    if (emailOK) { filled++; notes.push("Your email address"); }
    else notes.push("Your email address: revisar manualmente");

    const confirmEmailOK = fillField(["confirm email address"], p.email || "");
    if (confirmEmailOK) { filled++; notes.push("Confirm email address"); }
    else notes.push("Confirm email address: revisar manualmente");

    const evidenceURLsOK = fillField(["evidence urls", "evidence url"], urls);
    if (evidenceURLsOK) { filled++; notes.push("Evidence URLs"); }
    else notes.push("Evidence URLs: revisar manualmente");

    const evidenceOK = fillField([
      "logs or other evidence of abuse",
      "logs or other evidence",
      "evidence of abuse"
    ], description);
    if (evidenceOK) { filled++; notes.push("Logs or other evidence of abuse"); }
    else notes.push("Logs or other evidence of abuse: revisar manualmente");

    showNotice(filled, [
      ...notes,
      "Solo se completan los campos obligatorios. Los opcionales quedan vacíos. Revisa todo antes de enviar; no se ha enviado ningún reporte."
    ]);
  }



  function showManualLoginNotice(report) {
    const urls = report.payload?.urls || [];
    const isVirusTotal = VENDOR === "virustotal";
    const vendorLabel = isVirusTotal ? "VirusTotal" : "WatchGuard";
    const message = isVirusTotal
      ? "VirusTotal requiere iniciar sesión. El SOC preparó y copió la URL; ingrésala manualmente en “Search or scan a URL” y pulsa “Search”."
      : "WatchGuard requiere iniciar sesión. El SOC preparó y copió las URLs con la categoría sugerida; carga el contenido manualmente en URL Categorization.";
    const notes = isVirusTotal
      ? [`${urls.length} URL(s) preparada(s)`, "Búsqueda manual después del login"]
      : [`${urls.length} URL(s) preparada(s)`, "Categoría sugerida: Phishing and Other Frauds", "Carga manual después del login"];
    showNotice(0, notes, {
      message,
      warning: `${vendorLabel}: la extensión no rellena campos, no pulsa botones y no envía solicitudes. Continúa manualmente después de iniciar sesión.`
    });
  }



  function findChoiceLabel(wanted) {
    const target = norm(wanted);
    const candidates = [...document.querySelectorAll("label,span,div,li")]
      .filter(visible)
      .filter(el => {
        const text = norm(el.innerText || el.textContent);
        return text === target || (text.startsWith(target) && !/[\p{L}\p{N}]/u.test(text.charAt(target.length)));
      })
      .sort((a,b) => {
        const ar=a.getBoundingClientRect(), br=b.getBoundingClientRect();
        return (ar.width*ar.height)-(br.width*br.height);
      });
    for (const candidate of candidates) {
      const label = candidate.closest("label") || candidate;
      const control = label.matches("input") ? label :
        label.querySelector('input[type="radio"],input[type="checkbox"],[role="radio"],[role="checkbox"]') ||
        (label.htmlFor ? document.getElementById(label.htmlFor) : null) ||
        (candidate.id ? document.querySelector(`[aria-labelledby~="${CSS.escape(candidate.id)}"]`) : null);
      if (control || candidate.tagName === "LABEL") return {label, control};
    }
    return null;
  }

  async function chooseTextOption(wanted) {
    const found = findChoiceLabel(wanted);
    if (found) {
      const {label, control} = found;
      if (control) {
        const isNative = control.matches('input[type="radio"],input[type="checkbox"]');
        let selected = isNative ? !!control.checked : control.getAttribute("aria-checked") === "true";
        if (!selected) {
          (isNative ? label : control).click();
          await sleep(250);
          selected = isNative ? !!control.checked : control.getAttribute("aria-checked") === "true";
        }
        return selected;
      }
      label.click();
      await sleep(220);
      return true;
    }
    const customOption = [...document.querySelectorAll('[role="option"],[role="radio"],[role="checkbox"],button')]
      .filter(visible)
      .find(el => norm(el.innerText || el.textContent) === norm(wanted));
    if (customOption) { customOption.click(); await sleep(220); return true; }
    return false;
  }

  function findExactAction(text) {
    const target = norm(text);
    const selectors = [
      "button",
      "[role='button']",
      "input[type='button']",
      "input[type='submit']",
      "input[type='reset']",
      "input[type='image']"
    ].join(",");
    return [...document.querySelectorAll(selectors)]
      .filter(visible)
      .find(el => {
        const label = el.value || el.getAttribute("aria-label") ||
          el.getAttribute("title") || el.getAttribute("alt") ||
          el.innerText || el.textContent || "";
        return norm(label) === target;
      }) || null;
  }

  async function fillMicrosoft(report) {
    const urls = (report.payload.urls || []).join("\n");
    let filled = 0;
    const notes = [];

    const urlField = findField([
      "which site do you want to report",
      "specify urls",
      "enter urls"
    ]);
    if (urlField && nativeSet(urlField, urls)) {
      filled++;
      notes.push(`${(report.payload.urls || []).length} URL(s)`);
    } else {
      notes.push("URLs: completar manualmente");
    }

    const specifyURLs = await chooseTextOption("Specify URLs");
    if (specifyURLs) { filled++; notes.push("Specify URLs"); }
    else notes.push("Método Specify URLs: revisar manualmente");

    const phishing = await chooseTextOption("Phishing");
    if (phishing) { filled++; notes.push("Threat: Phishing"); }
    else notes.push("Threat: Phishing, seleccionar manualmente");

    const languageControl = controls().find(el =>
      (el.tagName === "SELECT" || el.getAttribute("role") === "combobox") &&
      (labelText(el).includes("language") || labelText(el).includes("main language"))
    );
    let languageOK = false;
    if (languageControl) {
      languageOK = await chooseOption(languageControl, "Spanish");
    } else {
      languageOK = await chooseByLabel(["specify a language", "main language"], "Spanish");
    }
    if (languageOK) { filled++; notes.push("Language: Spanish"); }
    else notes.push("Language: seleccionar Spanish manualmente");

    showNotice(filled, [
      ...notes,
      "Microsoft usa CAPTCHA y requiere pulsar Submit manualmente. La extensión no resuelve CAPTCHA ni envía el reporte."
    ]);
  }

  function findTrendMicroUrlField() {
    const semanticPatterns = [
      "please type the url that you want to check",
      "url that you want to check",
      "is it safe"
    ];
    let field = findField(semanticPatterns);
    if (field) return field;

    // Some Site Safety Center builds place the instruction beside the field,
    // rather than associating it through a label/placeholder.
    const anchors = [...document.querySelectorAll("label,p,span,div")]
      .filter(visible)
      .filter(el => {
        const txt = norm(el.innerText || el.textContent);
        return txt.includes("please type the url that you want to check") ||
          txt === "is it safe";
      })
      .sort((a,b) => {
        const ar = a.getBoundingClientRect(), br = b.getBoundingClientRect();
        return (ar.width * ar.height) - (br.width * br.height);
      });

    for (const anchor of anchors) {
      let node = anchor;
      for (let depth = 0; node && depth < 6; depth++, node = node.parentElement) {
        const nearby = [...node.querySelectorAll(
          'input[type="url"],input[type="text"],input[type="search"],input:not([type])'
        )].filter(visible).filter(el => !el.disabled && !el.readOnly);
        if (nearby.length === 1) return nearby[0];
        if (nearby.length > 1) {
          const ar = anchor.getBoundingClientRect();
          return nearby.sort((a,b) => {
            const ra=a.getBoundingClientRect(), rb=b.getBoundingClientRect();
            const da=Math.abs((ra.top+ra.height/2)-(ar.top+ar.height/2));
            const db=Math.abs((rb.top+rb.height/2)-(ar.top+ar.height/2));
            return da-db;
          })[0];
        }
      }
    }

    // The public page has a dedicated URL field and an adjacent Check Now input.
    // Prefer URL/text fields wider than a typical search icon/button; never take a button input.
    const candidates = [...document.querySelectorAll(
      'input[type="url"],input[type="text"],input[type="search"],input:not([type])'
    )].filter(visible).filter(el => {
      const type = norm(el.type || "text");
      return ["url","text","search"].includes(type) &&
        !el.disabled && !el.readOnly &&
        el.getBoundingClientRect().width >= 160;
    });
    if (candidates.length === 1) return candidates[0];

    // Last semantic fallback, still scoped to URL-like controls only.
    return candidates.find(el => {
      const clue = norm([
        el.getAttribute("placeholder"), el.getAttribute("aria-label"),
        el.getAttribute("name"), el.id, labelText(el)
      ].join(" "));
      return clue.includes("url") || clue.includes("website") || clue.includes("site");
    }) || null;
  }

  function trendSearchRoots() {
    // Trend Micro ha renderizado el selector público como modal con HTML no semántico.
    // Se inspeccionan también Shadow DOM e iframes del mismo origen.
    const roots = [];
    const seen = new Set();
    const visit = root => {
      if (!root || seen.has(root)) return;
      seen.add(root);
      roots.push(root);
      let nodes = [];
      try { nodes = [...root.querySelectorAll("*")]; } catch (_) { return; }
      for (const el of nodes) {
        if (el.shadowRoot) visit(el.shadowRoot);
        if (el.tagName === "IFRAME" || el.tagName === "FRAME") {
          try { if (el.contentDocument) visit(el.contentDocument); } catch (_) { /* cross-origin */ }
        }
      }
    };
    visit(document);
    return roots;
  }

  function trendElementText(el) {
    return norm([
      el.value,
      el.getAttribute?.("aria-label"),
      el.getAttribute?.("title"),
      el.innerText,
      el.textContent
    ].filter(Boolean).join(" "));
  }

  function trendClickable(el) {
    if (!el || !el.tagName) return false;
    if (/^(A|BUTTON|INPUT)$/.test(el.tagName)) return true;
    if (["button", "link"].includes(norm(el.getAttribute("role")))) return true;
    if (el.hasAttribute("onclick") || typeof el.onclick === "function") return true;
    if (el.hasAttribute("tabindex") && el.getAttribute("tabindex") !== "-1") return true;
    const cls = typeof el.className === "string" ? el.className : "";
    if (/(btn|button|clickable|action|link)/i.test(cls)) return true;
    try { return el.ownerDocument.defaultView.getComputedStyle(el).cursor === "pointer"; }
    catch (_) { return false; }
  }

  function findTrendAction(text) {
    const target = norm(text);
    const candidates = [];
    for (const root of trendSearchRoots()) {
      let nodes = [];
      try { nodes = [...root.querySelectorAll("*")]; } catch (_) { continue; }
      for (const el of nodes) {
        if (!visible(el) || el.disabled || el.getAttribute("aria-disabled") === "true") continue;
        const value = trendElementText(el);
        if (!value || !value.includes(target)) continue;
        const rect = el.getBoundingClientRect();
        candidates.push({
          el,
          exact: value === target,
          textLength: value.length,
          area: Math.max(1, rect.width * rect.height)
        });
      }
    }
    // Prefer the smallest visible text node/container matching the action,
    // so a modal wrapper containing both choices is never clicked by mistake.
    candidates.sort((a, b) => Number(b.exact) - Number(a.exact) ||
      a.textLength - b.textLength || a.area - b.area);

    for (const candidate of candidates) {
      let node = candidate.el;
      for (let depth = 0; node && depth < 9; depth++) {
        if (trendClickable(node)) return node;
        node = node.parentElement || node.getRootNode?.().host || null;
      }
      // A click on the text-bearing node bubbles to delegated handlers on parents.
      return candidate.el;
    }
    return null;
  }

  function findTrendExactButton(text) {
    const target = norm(text);
    const selectors = "button,[role='button'],input[type='button'],input[type='submit']";
    return [...document.querySelectorAll(selectors)]
      .filter(visible)
      .filter(el => !el.disabled && el.getAttribute("aria-disabled") !== "true")
      .find(el => norm(el.value || el.getAttribute("aria-label") || el.innerText || el.textContent) === target) || null;
  }

  async function trendStage(workflow, stage, extra = {}) {
    const next = { ...workflow, ...extra, stage, updatedAt: Date.now() };
    await chrome.storage.local.set({ socTrendWorkflow: next });
    return next;
  }

  function trendHasFormChoices() {
    return !!findChoiceLabel("Dangerous") &&
      (!!findChoiceLabel("Suggest a different category") ||
       !!findChoiceLabel("The current category seems correct"));
  }

  function trendEmailField() {
    const email = controls().find(el => el.matches('input[type="email"]'));
    if (email) return email;
    return findField(["email address", "email", "correo electrónico"]);
  }

  function trendCommentsField() {
    const textarea = controls().find(el => el.tagName === "TEXTAREA" &&
      /comments|comment|comentarios/i.test(labelText(el)));
    if (textarea) return textarea;
    return controls().find(el => el.tagName === "TEXTAREA" && !/url|search/i.test(labelText(el))) || null;
  }

  function trendRadioChoice(wanted) {
    const target = norm(wanted);
    const radios = [...document.querySelectorAll('input[type="radio"],[role="radio"]')].filter(visible);

    const matchesText = value => {
      const txt = norm(value);
      return txt === target || (txt.startsWith(target) && !/[\p{L}\p{N}]/u.test(txt.charAt(target.length)));
    };

    // First preference: explicit native label association.
    for (const control of radios) {
      let labels = [];
      try { labels = [...(control.labels || [])]; } catch (_) {}
      const closest = control.closest("label");
      if (closest && !labels.includes(closest)) labels.push(closest);
      const aria = control.getAttribute("aria-label");
      if (matchesText(aria)) return { control, label: labels[0] || control };
      const match = labels.find(label => matchesText(label.innerText || label.textContent));
      if (match) return { control, label: match };
    }

    // Trend Micro's public form can render the radio and its text as siblings
    // inside a row, with no <label for=...> association. Resolve the radio
    // through the smallest ancestor containing exactly one visible radio.
    const textNodes = [...document.querySelectorAll("label,span,div,p,li,td")]
      .filter(visible)
      .filter(el => matchesText(el.innerText || el.textContent))
      .sort((a, b) => {
        const ar = a.getBoundingClientRect(), br = b.getBoundingClientRect();
        return (ar.width * ar.height) - (br.width * br.height);
      });

    for (const textNode of textNodes) {
      let node = textNode;
      for (let depth = 0; node && depth < 6; depth++, node = node.parentElement) {
        const contained = [...node.querySelectorAll('input[type="radio"],[role="radio"]')].filter(visible);
        if (contained.length === 1) return { control: contained[0], label: textNode };
        if (contained.length > 1) break;
      }
    }

    // Last DOM-layout fallback: find the native radio on the same visual row,
    // immediately to the left of the exact choice text (as in the portal UI).
    for (const textNode of textNodes) {
      const tr = textNode.getBoundingClientRect();
      const nearby = radios.map(control => {
        const r = control.getBoundingClientRect();
        const vertical = Math.abs((r.top + r.bottom) / 2 - (tr.top + tr.bottom) / 2);
        const horizontal = tr.left - r.right;
        return { control, vertical, horizontal };
      }).filter(x => x.vertical <= 18 && x.horizontal >= -12 && x.horizontal <= 110)
        .sort((a, b) => a.vertical - b.vertical || a.horizontal - b.horizontal);
      if (nearby.length) return { control: nearby[0].control, label: textNode };
    }

    // Preserve prior semantic fallback for unusual ARIA-only implementations.
    return findChoiceLabel(wanted);
  }

  async function chooseTrendRadio(wanted) {
    const found = trendRadioChoice(wanted);
    if (!found) return false;
    const { control, label } = found;
    const isNative = control?.matches?.('input[type="radio"],input[type="checkbox"]');
    const isChecked = () => isNative ? !!control.checked : control?.getAttribute?.("aria-checked") === "true";
    if (!isChecked()) {
      // Click the actual radio, not its surrounding row. On the public portal
      // the row is a styled DIV and clicking it does not always change the input.
      control.click();
      await sleep(120);
    }
    if (isNative && !isChecked() && !control.disabled) {
      // Defensive fallback for custom wrappers that suppress the native click.
      control.checked = true;
      control.dispatchEvent(new Event("input", { bubbles: true }));
      control.dispatchEvent(new Event("change", { bubbles: true }));
      await sleep(80);
    }
    if (!isChecked() && label && label !== control) {
      label.click();
      await sleep(120);
    }
    return isChecked();
  }

  function trendBuildComments(payload) {
    // Trend Micro's comments field must receive only the SOC Description/Evidence value.
    // Do not prepend threat type or impersonated brand; those are separate SOC fields.
    return String(payload.description || "").trim();
  }

  async function fillTrendMicroForm(report, workflow) {
    const p = report.payload || {};
    const notes = [];
    let filled = 0;

    // Safety Rating: only select Dangerous. Do not alter the CONTENT category section.
    const ratingOK = await chooseTrendRadio("Dangerous");
    if (ratingOK) { filled++; notes.push("Safety rating: Dangerous (verificado)"); }
    else notes.push("No se pudo seleccionar Dangerous; revisar manualmente");

    // Deliberately leave both CONTENT options untouched: do not activate
    // "Suggest a different category" and do not fill its associated text box.
    notes.push("Content: categoría actual conservada; sin sugerir una nueva categoría");

    const email = String(p.email || "").trim();
    const emailField = trendEmailField();
    if (email && emailField && nativeSet(emailField, email) && String(emailField.value || "").trim() === email) {
      filled++;
      notes.push("Correo del reportante");
    } else {
      notes.push("Completar correo del reportante");
    }

    // The comments field receives exactly the SOC Description/Evidence value.
    const comments = trendBuildComments(p);
    const commentsField = trendCommentsField();
    if (comments && commentsField && nativeSet(commentsField, comments) &&
        String(commentsField.value || "").trim() === comments) {
      filled++;
      notes.push("Comentarios: descripción / evidencia del SOC únicamente");
    } else {
      notes.push(comments ? "Completar comentarios / evidencia" : "Descripción / evidencia vacía en el SOC");
    }

    // This public form does not ask for SOC reporter name. Owner/customer
    // checkboxes and the current CONTENT classification are intentionally untouched.
    await trendStage(workflow, "form-filled", {
      formVersion: "1.3.5",
      filledAt: Date.now(),
      formNotes: notes
    });
    showNotice(filled, notes, {
      message: "Formulario público de Trend Micro preparado con los datos del SOC.",
      warning: "Verifica URL, Dangerous, correo y descripción. La sección CONTENT se conserva sin cambios: no se activa Suggest a different category ni se rellena su campo. Resuelve el CAPTCHA y pulsa OK manualmente después de revisar. No se ha enviado la solicitud."
    });
  }

  async function runTrendMicroWorkflow() {
    let workflow = null;
    // Cada clic desde el SOC crea un socPendingReport nuevo. Si queda un
    // workflow anterior (por ejemplo, form-filled), el reporte nuevo tiene
    // prioridad y no debe quedar bloqueado por el estado previo.
    for (let i = 0; i < 30; i++) {
      const stored = await chrome.storage.local.get(["socPendingReport", "socTrendWorkflow"]);
      const pending = stored.socPendingReport;
      const existing = stored.socTrendWorkflow || null;
      const pendingFresh = pending && pending.vendor === "trendmicro" &&
        Number(pending.createdAt || 0) > 0 && Date.now() - Number(pending.createdAt) < 15 * 60 * 1000;
      const existingTime = Number(existing?.updatedAt || existing?.createdAt || 0);
      const pendingIsNewer = pendingFresh && Number(pending.createdAt) > existingTime;

      if (pendingIsNewer || (pendingFresh && !existing)) {
        const now = Date.now();
        workflow = {
          report: pending,
          stage: "lookup",
          createdAt: now,
          updatedAt: now,
          requestCreatedAt: Number(pending.createdAt)
        };
        // Store new workflow before removing its pending payload.
        await chrome.storage.local.set({ socTrendWorkflow: workflow });
        await chrome.storage.local.remove("socPendingReport");
        break;
      }

      if (existing && existing.report && Date.now() - Number(existing.createdAt || 0) < 30 * 60 * 1000) {
        workflow = existing;
        break;
      }

      if (existing) await chrome.storage.local.remove("socTrendWorkflow");
      if (pending && !pendingFresh) await chrome.storage.local.remove("socPendingReport");
      await sleep(500);
    }

    if (!workflow || !workflow.report || Date.now() - Number(workflow.createdAt || 0) > 30 * 60 * 1000) {
      if (workflow) await chrome.storage.local.remove("socTrendWorkflow");
      return;
    }
    // 1.3.5 always re-applies the current form values. Older versions marked
    // the form complete even when the content category had been changed.
    if (workflow.stage === "form-filled" && workflow.formVersion !== "1.3.5") {
      workflow = await trendStage(workflow, "form-loading", { formNotes: [], retryFromLegacyVersion: true });
    }
    if (workflow.stage === "form-filled" && workflow.formVersion === "1.3.5") return;
    // Reintenta el llenado cuando una versión anterior guardó "form-filled"
    // aunque todavía usara los selectores equivocados del formulario.
    if (workflow.stage === "form-filled" && workflow.formVersion !== "1.3.4") {
      workflow = await trendStage(workflow, "form-loading", { formNotes: [], retryFromLegacyVersion: true });
    }
    if (workflow.stage === "form-filled" && workflow.formVersion === "1.3.4") return;

    const report = workflow.report;
    const url = String((report.payload?.urls || [])[0] || "").trim();
    const deadline = Date.now() + 120000;
    let lastNoticeStage = "";
    // Si el analista recargó la pestaña mientras el modal estaba abierto,
    // el estado persiste en storage pero el modal del portal desaparece.
    // En ese caso se vuelve a abrir una sola vez desde el botón Reclassify Request.
    let resumeRequestMenu = workflow.stage === "request-menu-open";

    while (Date.now() < deadline) {
      const stored = await chrome.storage.local.get("socTrendWorkflow");
      workflow = stored.socTrendWorkflow || workflow;
      if (workflow.stage === "form-filled") return;

      if (workflow.stage === "lookup") {
        const urlField = findTrendMicroUrlField();
        const checkButton = findExactAction("Check Now");
        if (urlField && url && String(urlField.value || "").trim() !== url) {
          nativeSet(urlField, url);
        }
        if (urlField && url && String(urlField.value || "").trim() === url &&
            checkButton && !checkButton.disabled && checkButton.getAttribute("aria-disabled") !== "true") {
          workflow = await trendStage(workflow, "awaiting-result", { checkedUrl: url });
          checkButton.click();
          showNotice(1, ["URL completada", "Check Now pulsado"], {
            message: "Consulta enviada a Trend Micro. La extensión continuará al aparecer el resultado.",
            warning: "Se automatizará la apertura de la solicitud pública y la carga de los datos; CAPTCHA y confirmación final seguirán siendo manuales."
          });
        } else if (lastNoticeStage !== "lookup") {
          lastNoticeStage = "lookup";
          showNotice(urlField ? 1 : 0, [urlField ? "URL lista" : "No se detectó el campo URL", "Esperando el botón Check Now"], {
            message: "Preparando consulta de Trend Micro.",
            warning: "Si el portal no muestra Check Now, completa la consulta manualmente; la extensión seguirá observando la página."
          });
        }
      }

      if (workflow.stage === "awaiting-result") {
        const reclassify = findTrendAction("Reclassify Request");
        if (reclassify) {
          workflow = await trendStage(workflow, "request-menu-open");
          reclassify.click();
          await sleep(300);
        }
      }

      if (workflow.stage === "request-menu-open") {
        const proceed = findTrendAction("Proceed to URL Reclassification Request");
        if (proceed) {
          resumeRequestMenu = false;
          workflow = await trendStage(workflow, "form-loading");
          proceed.click();
          await sleep(500);
        } else if (resumeRequestMenu) {
          const reopen = findTrendAction("Reclassify Request");
          if (reopen) {
            resumeRequestMenu = false;
            reopen.click();
            await sleep(550);
          }
        }
      }

      if (workflow.stage === "form-loading" || workflow.stage === "request-menu-open") {
        if (trendHasFormChoices() && trendEmailField()) {
          await fillTrendMicroForm(report, workflow);
          return;
        }
      }

      await sleep(800);
    }

    const latest = await chrome.storage.local.get("socTrendWorkflow");
    workflow = latest.socTrendWorkflow || workflow;
    if (workflow.stage !== "form-filled") {
      showNotice(0, [
        "La automatización no pudo identificar el siguiente control del portal.",
        "Continúa manualmente con Reclassify Request → Proceed to URL Reclassification Request.",
        "Después selecciona Dangerous; conserva la categoría CONTENT actual y revisa correo / descripción."
      ], {
        message: "Trend Micro necesita una revisión manual para continuar.",
        warning: "No se envió ninguna solicitud. Resuelve el CAPTCHA y confirma solo después de validar todos los datos."
      });
    }
  }

  async function fillOther(report) {
    const p = report.payload, urls = p.urls || [], url = urls[0] || "";
    let filled = 0, notes = [];
    const put = (patterns, value, label) => {
      if (value && fillField(patterns, value)) { filled++; notes.push(label); }
    };
    if (VENDOR === "microsoft") { await fillMicrosoft(report); return; }
    if (VENDOR === "trendmicro") { await fillTrendMicro(report); return; }
    if (VENDOR === "virustotal") { showManualLoginNotice(report); return; }
    else if (VENDOR === "fortiguard") put(["url", "web filter", "lookup", "website"], url, "URL de Web Filter");
    else if (VENDOR === "netcraft") { await fillNetcraft(report); return; }
    else if (VENDOR === "eset") {
      fillEset(report);
      return;
    } else if (VENDOR === "cloudflare") {
      await fillCloudflare(report);
      return;
    } else if (VENDOR === "urlabuse") {
      await fillURLAbuse(report);
      return;
    } else if (VENDOR === "watchguard") {
      showManualLoginNotice(report);
      return;
    }
    showNotice(filled, notes);
  }

  function showNotice(count, notes, options = {}) {
    const old = document.getElementById("soc-extension-autofill-notice");
    if (old) old.remove();
    const box = document.createElement("section");
    box.id = "soc-extension-autofill-notice";
    box.style.cssText = "position:fixed;z-index:2147483647;right:16px;bottom:16px;max-width:370px;background:#101b2c;color:#fff;border:1px solid #4387c8;border-radius:12px;padding:14px 16px;font:13px/1.45 system-ui;box-shadow:0 8px 30px #0006";
    const title = document.createElement("strong"); title.textContent = "SOC · Asistente de formulario";
    const msg = document.createElement("p"); msg.style.margin = "8px 0";
    msg.textContent = options.message || (count ? `Se completaron ${count} campo(s): ${notes.join(", ")}.` :
      "No se detectaron campos compatibles. Puede que el portal haya cambiado su formulario.");
    const warning = document.createElement("p"); warning.style.margin = "8px 0";
    warning.textContent = options.warning || "Revisa la URL, las selecciones y la descripción antes de enviar. No se ha enviado ningún reporte.";
    const close = document.createElement("button"); close.textContent = "Entendido";
    close.style.cssText = "background:#2866a0;color:white;border:0;border-radius:6px;padding:6px 10px;cursor:pointer";
    close.onclick = () => box.remove();
    box.append(title, msg, warning, close);
    document.documentElement.appendChild(box);
  }

  async function run() {
    if (VENDOR === "trendmicro") {
      await runTrendMicroWorkflow();
      return;
    }
    for (let i = 0; i < 30; i++) {
      const { socPendingReport } = await chrome.storage.local.get("socPendingReport");
      if (socPendingReport && socPendingReport.vendor === VENDOR &&
          Date.now() - socPendingReport.createdAt < 120000) {
        await sleep(900);
        if (VENDOR === "google") await fillGoogle(socPendingReport);
        else await fillOther(socPendingReport);
        await chrome.storage.local.remove("socPendingReport");
        return;
      }
      await sleep(500);
    }
  }
  run().catch(() => {});
})();
