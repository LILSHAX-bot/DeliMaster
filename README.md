# DeliMaster 2.0

Plataforma de contratación segura de oficios y trabajos de campo verificables para Chillán y la Región de Ñuble.
Proyecto de Título TIHI84 — INACAP Chillán · Mario Quiroga, Vicente Suárez y Nicolás Riffo.

## Estructura del repositorio

```
DeliMaster/
├── backend/        API REST + WebSocket (Node.js, Express, PostgreSQL)   ← en construcción
├── mobile/         DeliMaster Lite y DeliMaster Pro (React Native/Expo)  ← Sprint 2
├── admin-web/      Panel Web de Administración (React.js)                ← Sprint 5
└── docs/           Plan de desarrollo y decisiones técnicas
```

## Requisitos

- Node.js 20 LTS o superior
- PostgreSQL 15 o superior
- Git

## Puesta en marcha del backend

```bash
cd backend
npm install
cp .env.example .env        # completar DATABASE_URL y JWT_SECRET
npm run migrate             # crea las tablas
npm run dev                 # levanta la API en http://localhost:3000
npm test                    # ejecuta las pruebas
```

Verificación rápida: `GET http://localhost:3000/api/salud` debe responder `{"estado":"ok", ...}`.

## Avance por sprint

Ver [docs/plan-desarrollo.md](docs/plan-desarrollo.md).
