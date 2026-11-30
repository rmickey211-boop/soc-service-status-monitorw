# SOC Phishing Reporter Assistant — Chrome / Edge

## Versión 1.0.8
El nombre visible del responsable del reporte en el módulo SOC es **Reportante**.

La extensión utiliza ese valor para:
- Cloudflare: `Your full name`.
- URLAbuse: `Your name or nickname`.

El correo individual asociado se identifica como **Correo del reportante** y solo se utiliza al preparar el formulario de Cloudflare.

Se eliminó la referencia interna / ticket del flujo SOC, el historial y los datos enviados a los portales.

## Proveedores integrados
- Google Safe Browsing
- Netcraft
- URLAbuse
- ESET
- Cloudflare

El envío final permanece manual. El usuario debe revisar el formulario del proveedor y confirmar el envío.
