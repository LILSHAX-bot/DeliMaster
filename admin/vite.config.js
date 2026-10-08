import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// host: true permite abrir el panel desde otro equipo de la misma red (http://<ip>:5173)
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true, host: true },
});
