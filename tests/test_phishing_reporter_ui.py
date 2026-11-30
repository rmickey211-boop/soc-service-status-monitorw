from pathlib import Path


def _sources():
    base = Path(__file__).resolve().parents[1]
    return base, (base / "app/static/index.html").read_text(encoding="utf-8"), (base / "app/static/app.js").read_text(encoding="utf-8")


def test_phishing_reporter_is_in_sidebar_and_has_all_eight_vendors():
    _, html, js = _sources()
    assert 'data-nav="phishing"' in html
    assert 'id="view-phishing"' in html
    for vendor in ("virustotal", "fortiguard", "google", "netcraft", "eset", "cloudflare", "urlabuse", "watchguard"):
        assert f'data-vendor="{vendor}"' in html
    assert 'phishing:"Phishing URL Reporter"' in js


def test_reporter_is_browser_only_and_does_not_add_backend_routes_or_dependencies():
    base, _, js = _sources()
    main = (base / "app/main.py").read_text(encoding="utf-8")
    requirements = (base / "requirements.txt").read_text(encoding="utf-8")
    marker = "// v1.9.5 — Corrección FortiGuard"
    assert marker in js
    assert "localStorage" in js[js.index(marker):]
    assert "fetch(" not in js[js.index(marker):]
    assert '@app.post("/api/phishing"' not in main
    assert "playwright" not in requirements.lower()
    assert "selenium" not in requirements.lower()


def test_phase2_history_backup_import_and_filters_are_present():
    _, html, js = _sources()
    for element_id in (
        "phishingHistoryRows", "phishingHistorySearch", "phishingHistoryVendor",
        "phishingHistoryStatus", "phishingExportJson", "phishingExportCsv",
        "phishingImportButton", "phishingImportFile", "phishingClearHistory",
        "phishingStorageStatus", "phishingHistoryTotal", "phishingHistoryPending",
        "phishingHistoryConfirmed"
    ):
        assert f'id="{element_id}"' in html
    for feature in ("exportJson", "exportCsv", "importHistory", "parseCsv", "saveHistory", "renderHistory"):
        assert feature in js


def test_phase2_duplicate_detection_can_be_overridden_explicitly():
    _, html, js = _sources()
    assert 'id="phishingAllowDuplicates"' in html
    assert "findPrevious(vendor, item.url)" in js
    assert "if (!allowDuplicates) return" in js
    assert "coincidencia(s) URL/vendor" in js


def test_phase2_has_vendor_specific_templates_and_manual_status_control():
    _, html, js = _sources()
    assert 'id="phishingTemplateDialog"' in html
    assert 'class="phishing-btn secondary vendor-preview"' in html
    for vendor in ("virustotal", "fortiguard", "google", "netcraft", "eset", "cloudflare", "urlabuse", "watchguard"):
        assert f'    {vendor}: {{' in js
    assert 'data-history-status' in js
    assert 'Confirmado manualmente' in js
    assert 'window.confirm("¿Confirmas que completaste el reporte, análisis o solicitud' in js


def test_report_requires_manual_confirmation_and_opening_portal_is_not_submission():
    _, html, js = _sources()
    assert 'class="phishing-confirm" disabled' in html
    assert 'Abrir el portal o copiar este texto no confirma un reporte.' in js
    assert 'status:"portal_opened"' in js
    assert 'status:"confirmed"' in js


def test_google_portal_url_is_prefilled_and_details_are_copied():
    _, html, js = _sources()
    assert 'id="phishingUrlFeedback"' in html
    assert 'class="vendor-url-select"' in html
    assert 'target.searchParams.set("url", selectedUrl)' in js
    assert 'target.searchParams.set("hl", "es")' in js
    assert 'copyPrimaryVendorField(key, selectedUrl)' in js
    assert 'El formulario es de una URL por envío' in html or 'Google admite una URL por envío' in html


def test_google_report_text_is_short_and_vendor_specific():
    _, _, js = _sources()
    assert '.slice(0,800)' in js
    assert 'La URL va en el enlace' in js
    assert 'el botón de envío siguen siendo manuales' not in js  # documented in README


def test_vendor_assistant_copies_fields_separately_and_opens_single_url_vendors_individually():
    _, html, js = _sources()
    assert 'id="phishingTemplateFields"' in html
    assert 'data-template-field-copy' in js
    for vendor in ("virustotal", "fortiguard", "google", "eset", "cloudflare", "urlabuse"):
        assert vendor in js[js.index("const singleUrlVendors"):js.index("function workflowType")]
        assert f'data-vendor="{vendor}"' in html
    assert 'Portal preparado para ${openedUrls.length}/${urls.length} URL(s)' in js


def test_fortiguard_and_watchguard_use_documented_manual_and_batch_workflows():
    _, html, js = _sources()
    assert 'add("URL para consultar", urlText, {autoCopy:true' in js
    assert 'target.searchParams.set("q", selectedUrl)' not in js
    assert 'Security Risk → Phishing' in js
    assert 'https://www.fortiguard.com/faq/wfratingsubmit' in html
    assert 'Abrir Web Filter + copiar URL' in html
    assert 'Phishing and Other Frauds' in js
    assert 'class="phishing-vendor-url-picker"' in html


def test_cloudflare_eset_netcraft_and_urlabuse_fields_follow_their_official_forms():
    _, html, js = _sources()
    assert 'Phishing & Malware' in js
    assert 'Your full name' in js and 'Confirm email address' in js
    assert 'Evidence URLs' in js and 'Logs or other evidence of abuse' in js
    assert 'id="phishingEmail"' in html
    assert 'Organización simulada por la página fraudulenta' in js
    assert 'Report in bulk' in js
    assert 'Your name or nickname' in js
    assert 'se muestra públicamente' in js


def test_v195_fortiguard_does_not_fake_url_prefill_and_google_choices_remain_manual():
    _, _, js = _sources()
    assert 'target.searchParams.set("q", selectedUrl)' not in js
    assert 'target.searchParams.set("url", selectedUrl)' in js
    assert 'La URL se copia al portapapeles' in js
    assert 'Ingeniería social' in js
    assert 'Phishing bancario o financiero' in js
    assert 'Seleccionar manualmente en el formulario de Google' in js


def test_v195_confirmation_requires_the_vendor_portal_to_have_been_opened():
    _, _, js = _sources()
    assert 'if (!vendorStates[key]?.opened || vendorStates[key]?.confirmed) return;' in js
    assert 'confirm.disabled = needsOneByOne ? (!allSelectedUrlsOpened || !!state.confirmed)' in js


def test_v198_watchguard_batch_and_cloudflare_required_fields_are_prepared():
    _, html, js = _sources()
    assert 'urls.map(url => `${url}, Phishing and Other Frauds`).join("\\n")' in js
    assert 'email:$p("phishingEmail").value.trim()' in js
    assert 'email:key === "cloudflare" ? preparedPayload.email : ""' in js
    assert 'Correo del reportante' in html


def test_fortiguard_primary_copy_is_url_and_portal_does_not_claim_prefill():
    _, html, js = _sources()
    forti = html[html.index('data-vendor="fortiguard"'):html.index('data-vendor="google"')]
    assert 'Abrir Web Filter + copiar URL' in forti
    assert 'FortiGuard no documenta una precarga' in forti
    assert 'add("URL para consultar", urlText, {autoCopy:true' in js
    assert 'add("Categoría sugerida", "Security Risk → Phishing", {hint:' in js
    assert 'target.searchParams.set("q", selectedUrl)' not in js


def test_phishing_form_uses_reporter_and_removes_internal_ticket_reference():
    _, html, js = _sources()
    assert 'id="phishingReporter"' in html
    assert '<span>Reportante</span>' in html
    assert 'Correo del reportante' in html
    assert 'phishingAnalyst' not in html + js
    assert 'phishingReference' not in html + js
    assert 'Referencia interna' not in html
    assert 'Ticket / caso SOC' not in html
    assert 'o ticket' not in html.lower()
    assert 'reference:preparedPayload.reference' not in js
    assert 'record.reference' not in js
    assert 'const headers = ["id","batchId","createdAt","updatedAt","vendor","vendorName","portalUrl","workflowType","status","url","host","brand","reporter","category","description"' in js


def test_cloudflare_email_validation_accepts_normal_email_and_explains_rejections():
    _, _, js = _sources()
    assert r"/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i.test(email)" in js
    assert "El Correo del reportante no tiene un formato válido" in js
    assert 'emailField.focus()' in js
    assert 'emailField.scrollIntoView' in js


def test_duplicate_only_batches_explain_why_vendor_buttons_are_disabled():
    _, _, js = _sources()
    assert "allSelectedVendorsBlockedByDuplicates" in js
    assert "No se habilitaron los portales porque las" in js
    assert "activa “Permitir repetir URLs ya registradas” y vuelve a validar" in js
    assert "Bloqueado por historial" in js
