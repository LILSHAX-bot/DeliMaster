import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, usarToken } from '../lib/api';
import { guardarToken, leerToken, borrarToken } from '../lib/almacen';

const SesionContext = createContext(null);

export function SesionProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [cargando, setCargando] = useState(true);

  // Al abrir la app: si hay un token guardado, se recupera la sesión.
  useEffect(() => {
    (async () => {
      try {
        const token = await leerToken();
        if (token) {
          usarToken(token);
          const { usuario: u } = await api.get('/auth/yo');
          setUsuario(u);
        }
      } catch {
        // Token vencido o inválido: se descarta y se pide iniciar sesión de nuevo.
        usarToken(null);
        await borrarToken();
      } finally {
        setCargando(false);
      }
    })();
  }, []);

  const abrirSesion = useCallback(async ({ usuario: u, token }) => {
    usarToken(token);
    await guardarToken(token);
    setUsuario(u);
  }, []);

  const iniciarSesion = useCallback(
    async (email, password) => abrirSesion(await api.post('/auth/login', { email, password })),
    [abrirSesion],
  );

  const registrar = useCallback(
    async (datos) => abrirSesion(await api.post('/auth/registro', datos)),
    [abrirSesion],
  );

  const cerrarSesion = useCallback(async () => {
    usarToken(null);
    await borrarToken();
    setUsuario(null);
  }, []);

  const valor = useMemo(
    () => ({ usuario, cargando, iniciarSesion, registrar, cerrarSesion }),
    [usuario, cargando, iniciarSesion, registrar, cerrarSesion],
  );

  return <SesionContext.Provider value={valor}>{children}</SesionContext.Provider>;
}

export function useSesion() {
  const ctx = useContext(SesionContext);
  if (!ctx) throw new Error('useSesion debe usarse dentro de <SesionProvider>');
  return ctx;
}
