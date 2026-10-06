# Plan de desarrollo

Alineado con el cronograma del Informe de Formulación (Tabla 9). Se marca cada entregable al completarlo.

## Sprint 1 · Diseño (semanas 3–4) — OE2
- [x] Estructura del repositorio
- [x] Base del backend: servidor Express, configuración, manejo de errores, endpoint de salud
- [x] Modelo de datos inicial (migración 001), incluido el ledger de garantía
- [ ] Prototipos de interfaz (Figma) de DeliMaster Lite y Pro
- [ ] Diagramas: entidad-relación y casos de uso (para el informe técnico)

## Sprint 2 · Base (semanas 5–6) — OE3
- [ ] HU-10 Registro e inicio de sesión (JWT + Bcrypt)
- [ ] HU-11 Verificación de prestadores (SEC) desde el panel de administración
- [ ] HU-01 / HU-02 Catálogo filtrable y perfil del prestador
- [ ] Proyecto Expo de DeliMaster Lite y Pro

## Sprint 3 · Comunicación (semanas 7–8) — OE3
- [ ] HU-04 Chat en tiempo real (Socket.io) con filtro anti-fuga
- [ ] HU-08 Solicitud en lenguaje natural
- [ ] HU-12 Cola local sin conexión (expo-sqlite + NetInfo)

## Sprint 4 · Confianza (semanas 9–10) — OE4
- [ ] HU-03 Integración Webpay Plus (ambiente de integración) + ledger
- [ ] HU-05 / HU-06 / HU-07 Asignación, cierre, reseñas y ranking

## Sprint 5 · Retención y seguridad (semanas 11–12) — OE4, OE5
- [ ] HU-09 Panel contable con OCR (Google Cloud Vision) y respaldo manual
- [ ] HU-13 / HU-14 Panel Web de Administración
- [ ] Análisis OWASP y corrección de vulnerabilidades

## Sprint 6 · Evaluación (semana 13) — OE6
- [ ] Pruebas funcionales de flujos críticos y prueba de usabilidad (SUS)

## Decisiones técnicas
| Decisión | Motivo |
|---|---|
| Montos en pesos enteros (`INTEGER`) | El CLP no usa decimales; evita errores de redondeo en el ledger. |
| `UUID` generado en el cliente para solicitudes | Permite reenviar solicitudes creadas sin conexión sin duplicarlas (HU-12). |
| SQL plano con migraciones numeradas | Transparente para el equipo y control total de las transacciones del ledger. |
| Historial de estados en tablas `*_eventos` | Trazabilidad ante disputas (fecha, actor y cambio). |
