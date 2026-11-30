# SOC Phishing Reporter Assistant — Chrome / Edge

## Versión 1.2.0

### Microsoft Defender SmartScreen
- Formulario público de invitado; no requiere iniciar sesión.
- Completa URLs seleccionadas, una por línea (el SOC prepara hasta 20 por lote).
- Selecciona `Specify URLs`, marca `Phishing` y elige `Spanish`.
- CAPTCHA y botón `Submit` siempre manuales.

### Trend Micro Site Safety Center
- Ruta pública de consulta y reclasificación para reportantes no derivados al portal empresarial.
- Abre el sitio con la URL seleccionada como parámetro `url`.
- Completa el campo de consulta si el portal lo presenta y pulsa `Check Now` cuando el botón es identificable.
- El usuario debe pulsar `Reclassify Request` y `Proceed to URL Reclassification Request`.
- En la solicitud debe elegir `Dangerous` y `Internet Security → Phishing`, revisar el correo, resolver CAPTCHA, enviar y confirmar el enlace recibido.
- Si se deriva a Business Support Portal como cliente empresarial, puede requerir login.

### Flujos automáticos anteriores
Google Safe Browsing, Netcraft, URLAbuse, ESET y Cloudflare. VirusTotal y WatchGuard mantienen sus flujos manuales por login.
