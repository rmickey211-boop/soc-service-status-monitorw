# SOC Phishing Reporter Assistant — Chrome / Edge

## Versión 1.3.5

### Trend Micro Site Safety Center
- El SOC abre el portal con la URL seleccionada. La extensión toma el reporte más reciente y no reutiliza un workflow completado anteriormente.
- Completa URL, pulsa `Check Now` cuando se identifica y sigue la ruta pública `Reclassify Request` → `Proceed to URL Reclassification Request`.
- En el formulario selecciona únicamente `Dangerous`; deja intacta la sección `CONTENT` y no activa `Suggest a different category`.
- Completa el correo del reportante y copia exclusivamente el campo `Descripción / evidencia` del SOC en comentarios.
- CAPTCHA y botón `OK` siguen siendo manuales. Las casillas de propietario/cliente no se marcan.

### Otros proveedores
Google Safe Browsing, Netcraft, URLAbuse, ESET, Cloudflare y Microsoft Defender SmartScreen conservan sus flujos de asistencia. VirusTotal y WatchGuard mantienen sus flujos manuales por login.
