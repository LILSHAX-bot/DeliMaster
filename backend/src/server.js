import { config } from './config/env.js';
import { crearApp } from './app.js';

const app = crearApp();

app.listen(config.puerto, () => {
  console.log(`DeliMaster API escuchando en http://localhost:${config.puerto} (${config.entorno})`);
});
