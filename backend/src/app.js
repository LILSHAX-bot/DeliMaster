import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { rutasSalud } from './routes/salud.js';
import { rutasAuth } from './modules/auth/auth.rutas.js';
import { rutaNoEncontrada, manejadorErrores } from './middlewares/errores.js';

// La app se construye por separado del servidor para poder probarla sin abrir un puerto.
export function crearApp() {
  const app = express();

  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  app.use('/api/salud', rutasSalud);
  app.use('/api/auth', rutasAuth);

  app.use(rutaNoEncontrada);
  app.use(manejadorErrores);
  return app;
}
