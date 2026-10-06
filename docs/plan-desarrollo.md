# Plan de desarrollo

Alineado con el cronograma del Informe de FormulaciÃ³n (Tabla 9). Se marca cada entregable al completarlo.

## Sprint 1 Â· DiseÃ±o (semanas 3â€“4) â€” OE2
- [x] Estructura del repositorio
- [x] Base del backend: servidor Express, configuraciÃ³n, manejo de errores, endpoint de salud
- [x] Modelo de datos inicial (migraciÃ³n 001), incluido el ledger de garantÃ­a
- [ ] Prototipos de interfaz (Figma) de DeliMaster Lite y Pro
- [ ] Diagramas: entidad-relaciÃ³n y casos de uso (para el informe tÃ©cnico)

## Sprint 2 Â· Base (semanas 5â€“6) â€” OE3
- [ ] HU-10 Registro e inicio de sesiÃ³n (JWT + Bcrypt)
- [ ] HU-11 VerificaciÃ³n de prestadores (SEC) desde el panel de administraciÃ³n
- [ ] HU-01 / HU-02 CatÃ¡logo filtrable y perfil del prestador
- [ ] Proyecto Expo de DeliMaster Lite y Pro

## Sprint 3 Â· ComunicaciÃ³n (semanas 7â€“8) â€” OE3
- [ ] HU-04 Chat en tiempo real (Socket.io) con filtro anti-fuga
- [ ] HU-08 Solicitud en lenguaje natural
- [ ] HU-12 Cola local sin conexiÃ³n (expo-sqlite + NetInfo)

## Sprint 4 Â· Confianza (semanas 9â€“10) â€” OE4
- [ ] HU-03 IntegraciÃ³n Webpay Plus (ambiente de integraciÃ³n) + ledger
- [ ] HU-05 / HU-06 / HU-07 AsignaciÃ³n, cierre, reseÃ±as y ranking

## Sprint 5 Â· RetenciÃ³n y seguridad (semanas 11â€“12) â€” OE4, OE5
- [ ] HU-09 Panel contable con OCR (Google Cloud Vision) y respaldo manual
- [ ] HU-13 / HU-14 Panel Web de AdministraciÃ³n
- [ ] AnÃ¡lisis OWASP y correcciÃ³n de vulnerabilidades

## Sprint 6 Â· EvaluaciÃ³n (semana 13) â€” OE6
- [ ] Pruebas funcionales de flujos crÃ­ticos y prueba de usabilidad (SUS)

## Decisiones tÃ©cnicas
| DecisiÃ³n | Motivo |
|---|---|
| Montos en pesos enteros (`INTEGER`) | El CLP no usa decimales; evita errores de redondeo en el ledger. |
| `UUID` generado en el cliente para solicitudes | Permite reenviar solicitudes creadas sin conexiÃ³n sin duplicarlas (HU-12). |
| SQL plano con migraciones numeradas | Transparente para el equipo y control total de las transacciones del ledger. |
| Historial de estados en tablas `*_eventos` | Trazabilidad ante disputas (fecha, actor y cambio). |
