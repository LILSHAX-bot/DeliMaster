# DeliMaster 2.0

Plataforma de contratación segura de oficios y trabajos de campo verificables para Chillán y la Región de Ñuble.
Proyecto de Título TIHI84 — INACAP Chillán · Mario Quiroga, Vicente Suárez y Nicolás Riffo.

## Estructura del repositorio

```
DeliMaster/
├── backend/        API REST (Node.js, Express 5, PostgreSQL)              ← en construcción
├── mobile/         DeliMaster Lite / Pro (React Native, Expo SDK 57)      ← en construcción
├── admin-web/      Panel Web de Administración (React.js)                 ← Sprint 5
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

## Avance por sprint

Ver [docs/plan-desarrollo.md](docs/plan-desarrollo.md).
