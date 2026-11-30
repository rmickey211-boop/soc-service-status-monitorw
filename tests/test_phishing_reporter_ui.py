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
        "phishingStorageStatus", "phishingFollowupRows", "phishingKpiPending",
        "phishingKpiInProcess", "phishingKpiFollowup", "phishingKpiCompleted",
        "phishingManageDialog", "phishingManageForm", "phishingManageNextFollowup"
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
    assert 'Completado · confirmado manualmente' in js
    assert '¿Confirmas que el proveedor completó la gestión o que verificaste su resultado?' in js


def test_report_requires_manual_confirmation_and_opening_portal_is_not_submission():
    _, html, js = _sources()
    assert 'class="phishing-confirm" disabled' in html
    assert 'Abrir el portal o copiar este texto no confirma un reporte.' in js
    assert 'status:["prepared","portal_opened"].includes(record.status) ? "portal_opened" : record.status' in js
    assert 'pending_confirmation' in js
    assert 'record.confirmedAt = now' in js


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
    assert 'if (!record || !vendorStates[key]?.opened' in js
    assert 'confirm.disabled = needsOneByOne ? (!allSelectedUrlsOpened || registered)' in js


def test_v198_watchguard_batch_and_cloudflare_required_fields_are_prepared():
    _, html, js = _sources()
    assert 'urls.map(url => `${url}, Phishing and Other Frauds`).join("\\n")' in js
    assert 'email:$p("phishingEmail").value.trim()' in js
    assert 'email:(key === "cloudflare" || key === "trendmicro") ? preparedPayload.email : ""' in js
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


def test_watchguard_and_virustotal_are_last_and_require_login_manual_load():
    _, html, js = _sources()
    import re
    vendors = re.findall(r'<article class="phishing-vendor-card" data-vendor="([^"]+)"', html)
    assert vendors[-2:] == ["watchguard", "virustotal"]
    for vendor in ("watchguard", "virustotal"):
        card = html[html.index(f'data-vendor="{vendor}"'):]
        card = card[:card.index("</article>")]
        assert "LOGIN · MANUAL" in card
        assert "iniciar sesión" in card.lower()
        assert "CARGA MANUAL" in card
    assert "carga manual tras iniciar sesión" in js.lower()


def test_manual_login_vendors_are_not_auto_filled_by_extension():
    extension = Path(__file__).resolve().parents[1] / "browser-extension" / "autofill.js"
    js = extension.read_text(encoding="utf-8")
    assert 'if (VENDOR === "virustotal") { showManualLoginNotice(report); return; }' in js
    assert 'else if (VENDOR === "watchguard") {\n      showManualLoginNotice(report);\n      return;\n    }' in js
    assert "fillVirusTotal(report)" not in js
    assert "nativeSet(input, url)" not in js


def test_microsoft_and_trendmicro_are_registered_in_extension_bridge():
    bridge = (Path(__file__).resolve().parents[1] / "browser-extension" / "bridge.js").read_text(encoding="utf-8")
    assert '"microsoft","trendmicro"' in bridge
    assert 'detail.vendor === "trendmicro"' in bridge


def test_microsoft_smart_screen_card_and_extension_prepare_guest_phishing_report():
    _, html, js = _sources()
    extension = (Path(__file__).resolve().parents[1] / "browser-extension" / "autofill.js").read_text(encoding="utf-8")
    assert 'data-vendor="microsoft"' in html
    assert "feedback.smartscreen.microsoft.com" in html
    assert "Specify URLs" in extension
    assert 'chooseTextOption("Phishing")' in extension
    assert 'chooseOption(languageControl, "Spanish")' in extension
    assert "CAPTCHA" in html


def test_trendmicro_site_safety_center_uses_lookup_then_manual_reclassification():
    _, html, js = _sources()
    extension = (Path(__file__).resolve().parents[1] / "browser-extension" / "autofill.js").read_text(encoding="utf-8")
    assert 'data-vendor="trendmicro"' in html
    assert "Trend Micro requiere un correo válido" in js
    assert 'target.searchParams.set("url", selectedUrl)' in js
    assert 'findExactAction("Check Now")' in extension
    assert "Proceed to URL Reclassification Request" in extension
    assert 'chooseTrendRadio("Suggest a different category")' not in extension
    assert "Content: categoría actual conservada" in extension
    assert 'formVersion: "1.3.5"' in extension
    assert 'workflow.formVersion !== "1.3.5"' in extension
    assert "no actives Suggest a different category" in js
    assert "confirmación por email" in html or "confirma el enlace recibido por email" in extension


def test_new_vendor_cards_do_not_displace_watchguard_and_virustotal_end_position():
    _, html, _ = _sources()
    import re
    vendors = re.findall(r'<article class="phishing-vendor-card" data-vendor="([^"]+)"', html)
    assert vendors[-2:] == ["watchguard", "virustotal"]
    assert vendors.index("microsoft") < vendors.index("watchguard")
    assert vendors.index("trendmicro") < vendors.index("watchguard")


def test_v1120_followup_center_replaces_ephemeral_activity_with_operational_queue():
    _, html, js = _sources()
    assert 'id="phishingTrackingTitle">Centro de seguimiento' in html
    assert 'id="phishingFollowupRows"' in html
    assert 'id="phishingKpiPending"' in html
    assert 'id="phishingKpiInProcess"' in html
    assert 'id="phishingKpiFollowup"' in html
    assert 'id="phishingKpiCompleted"' in html
    assert 'Actividad reciente de esta sesión' not in html
    assert 'phishingActivityRows' not in js
    assert 'addActivity(' not in js


def test_v1120_has_actionable_states_followup_dates_and_observations():
    _, html, js = _sources()
    for status in ('prepared','portal_opened','submitted','pending_confirmation','followup','confirmed','rejected','cancelled'):
        assert f'{status}:' in js
    assert 'nextFollowUpAt' in js
    assert 'phishingManageNote' in html
    assert 'phishingManageNextFollowup' in html
    assert 'followup-overdue' in js
    assert 'data-followup-edit' in js


def test_v1120_does_not_mark_portal_open_as_submitted_or_submission_as_completed():
    _, _, js = _sources()
    assert 'status:["prepared","portal_opened"].includes(record.status) ? "portal_opened" : record.status' in js
    assert 'const newStatus = key === "trendmicro" ? "pending_confirmation" : "submitted";' in js
    assert 'record.status === "confirmed"' in js
    assert '["prepared","portal_opened"].includes(record.status)' in js


def test_v1120_archive_is_collapsible_and_csv_preserves_followup_metadata():
    _, html, js = _sources()
    assert '<details class="phishing-archive-details">' in html
    assert 'nextFollowUpAt' in js[js.index('function exportCsv()'):js.index('function parseCsv(')]
    assert 'submittedAt:row.submittedAt,nextFollowUpAt:row.nextFollowUpAt' in js
    assert 'schemaVersion:2' in js


def test_v1120_tracking_queue_excludes_closed_rejected_and_cancelled_by_default():
    _, _, js = _sources()
    assert 'record.status === "rejected" || record.status === "cancelled"' in js
    assert 'filter === "rejected" ? historyRecords.filter(record => record.status === "rejected")' in js
    assert 'activeTrackingStatuses.has(record.status)' in js
