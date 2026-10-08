# DeliMaster

Plataforma de contratación segura de oficios y trabajos de campo verificables para Chillán y la Región de Ñuble.
Proyecto de Título TIHI84 — INACAP Chillán · Mario Quiroga, Vicente Suárez y Nicolás Riffo.

## Estructura del repositorio

```
DeliMaster/
├── backend/        API REST (Node.js, Express 5, PostgreSQL)
├── mobile/         DeliMaster Lite / Pro (React Native, Expo SDK 57)
├── admin/          Panel Web de Administración (React + Vite)
└── docs/           Plan de desarrollo, ejemplos de la API (api.http) y diagramas
```

## Requisitos

- Node.js 22 LTS o superior
- PostgreSQL 16 o superior
- Git
- En Windows PowerShell usar `npm.cmd` en vez de `npm` (o habilitar scripts para el usuario)

## Puesta en marcha del backend

```bash
cd backend
npm.cmd install
copy .env.example .env      # completar DB_PASSWORD (JWT_SECRET: cadena larga y aleatoria)
npm.cmd run db:crear        # crea las bases delimaster y delimaster_test
npm.cmd run migrate         # crea las tablas
npm.cmd run db:demo         # (opcional) datos de demostración
npm.cmd run crear-admin -- --email equipo@delimaster.cl --nombre "Equipo DeliMaster"   # cuenta del panel
npm.cmd run dev             # API en http://localhost:3000
npm.cmd test                # pruebas automáticas
```

## Pagos de prueba (Webpay, ambiente de integración)

No se mueve dinero real. Datos de prueba publicados por Transbank:

| Dato | Valor |
|---|---|
| Tarjeta de crédito Visa | `4051 8856 0044 6623` · CVV `123` · cualquier fecha futura |
| Autenticación del banco de prueba | RUT `11.111.111-1` · clave `123` → elegir "Aceptar" (o "Rechazar" para probar un rechazo) |

Fuente: https://www.transbankdevelopers.cl/documentacion/como_empezar#tarjetas-de-prueba

## Puesta en marcha de la app

Ver [mobile/README.md](mobile/README.md).

## Panel Web de Administración

Ver [admin/README.md](admin/README.md). Con el backend encendido:

```bash
cd admin
npm.cmd install
npm.cmd run dev             # panel en http://localhost:5173
```

## Seguridad

Análisis OWASP y configuración obligatoria para producción: [docs/seguridad-owasp.md](docs/seguridad-owasp.md).

## Avance por sprint

Ver [docs/plan-desarrollo.md](docs/plan-desarrollo.md).
