import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useDatos, Cargando, Aviso, Insignia } from '../componentes/comunes.jsx';
import { avisarCambio } from '../componentes/Marco.jsx';
import { pesos, fechaHora, ESTADOS, ESTADOS_PAGO, MOTIVOS } from '../formato.js';

// Evidencia completa de una solicitud y resolución de la disputa (HU-16)
export default function Solicitud() {
  const { id } = useParams();
  const { datos, error, recargar } = useDatos(`/admin/solicitudes/${id}`);
  if (!datos) return <Cargando error={error} />;
  const s = datos.solicitud;
  const tono = s.estado === 'en_disputa' ? 'alerta' : s.estado === 'cerrada' ? 'ok' : 'neutro';

  return (
    <>
      <header className="cabecera">
        <Link to="/disputas" className="enlace pequeno">← Disputas</Link>
        <div className="fila-titulo">
          <h1>{s.categoria_nombre} · {s.precio_acordado ? pesos(s.precio_acordado) : 'sin precio'}</h1>
          <Insignia tono={tono}>{ESTADOS[s.estado]}</Insignia>
        </div>
        <p className="cita">«{s.descripcion}»</p>
      </header>

      {s.estado === 'en_disputa' ? <Resolver solicitud={s} alResolver={() => { recargar(); avisarCambio(); }} /> : null}

      <section className="dos-columnas">
        <div className="tarjeta">
          <h2>Partes</h2>
          <Parte titulo="Cliente" p={s.cliente} />
          {s.prestador ? (
            <Parte titulo="Prestador" p={s.prestador}
              extra={s.prestador.total_resenas
                ? `${s.prestador.calificacion_promedio.toLocaleString('es-CL')} ★ (${s.prestador.total_resenas} reseñas)`
                : 'Sin reseñas'} />
          ) : null}
          {s.motivo_disputa ? (
            <>
              <h3>Motivo del reclamo</h3>
              <p className="cita">«{s.motivo_disputa}»</p>
            </>
          ) : null}
        </div>
        <div className="tarjeta">
          <h2>Pago y garantía</h2>
          {s.pago ? (
            <dl className="montos">
              <div><dt>Webpay · orden {s.pago.orden_compra}</dt><dd>{pesos(s.pago.monto)}</dd></div>
              {s.pago.codigo_autorizacion
                ? <div><dt>Código de autorización</dt><dd className="mono">{s.pago.codigo_autorizacion}</dd></div>
                : null}
              {s.ledger ? (
                <>
                  <div><dt>Comisión DeliMaster</dt><dd>{pesos(s.ledger.comision)}</dd></div>
                  <div><dt>Monto para el prestador</dt><dd>{pesos(s.ledger.monto_neto)}</dd></div>
                  <div className="destacado"><dt>Estado del dinero</dt><dd>{ESTADOS_PAGO[s.ledger.estado]}</dd></div>
                </>
              ) : null}
            </dl>
          ) : <p className="suave">{s.visita ? 'El saldo del trabajo aún no se paga.' : 'Sin pago registrado.'}</p>}
          {/* Modalidad con visita: el pago de la visita va aparte (se libera al llegar el prestador) */}
          {s.visita ? (
            <dl className="montos">
              <div><dt>Visita · orden {s.visita.pago.orden_compra}</dt><dd>{pesos(s.visita.pago.monto)}</dd></div>
              {s.visita.ledger ? <div><dt>Estado de la visita</dt><dd>{ESTADOS_PAGO[s.visita.ledger.estado]}</dd></div> : null}
            </dl>
          ) : null}
          {s.ledger?.eventos?.length ? (
            <ol className="linea-tiempo pequeno">
              {s.ledger.eventos.map((e, i) => (
                <li key={i}>
                  {fechaHora(e.creado_en)} · {e.estado_anterior ? `${ESTADOS_PAGO[e.estado_anterior]} → ` : ''}
                  {ESTADOS_PAGO[e.estado_nuevo]} ({pesos(e.monto)}){e.actor ? ` · ${e.actor}` : ''}
                </li>
              ))}
            </ol>
          ) : null}
        </div>
      </section>

      <section className="dos-columnas">
        <div className="tarjeta">
          <h2>Chat ({s.mensajes.length})</h2>
          {s.mensajes.length === 0 ? <p className="suave">Las partes no intercambiaron mensajes.</p> : (
            <div className="chat">
              {s.mensajes.map((m) => (
                <div key={m.id} className={`burbuja ${m.emisor} ${m.bloqueado ? 'bloqueado' : ''}`}>
                  <span className="pequeno suave">{m.emisor === 'cliente' ? 'Cliente' : 'Prestador'} · {fechaHora(m.creado_en)}</span>
                  <p>{m.contenido}</p>
                  {m.bloqueado ? (
                    <Insignia tono="peligro">
                      Bloqueado: {(m.motivo_bloqueo ?? '').split(',').map((x) => MOTIVOS[x] ?? x).join(', ')}
                    </Insignia>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="tarjeta">
          <h2>Historial</h2>
          <ol className="linea-tiempo">
            {s.eventos.map((e, i) => (
              <li key={i}>
                <strong>{ESTADOS[e.estado_nuevo]}</strong> <span className="suave pequeno">{fechaHora(e.creado_en)}</span>
                {e.detalle ? <span className="bloque pequeno">{e.detalle}</span> : null}
              </li>
            ))}
          </ol>
          <h3>Fotos de evidencia</h3>
          {s.fotos?.length ? (
            <div className="fotos">
              {s.fotos.map((f) => (
                <figure key={f.id} className="foto">
                  <a href={f.url} target="_blank" rel="noreferrer">
                    <img src={f.url} alt={`Foto subida por el ${f.rol}`} />
                  </a>
                  <figcaption className="pequeno suave">
                    {f.rol === 'cliente' ? 'Cliente' : 'Prestador'} · {fechaHora(f.creado_en)}
                    {f.descripcion ? <span className="bloque">{f.descripcion}</span> : null}
                  </figcaption>
                </figure>
              ))}
            </div>
          ) : <p className="suave pequeno">Ninguna de las partes subió fotos.</p>}
        </div>
      </section>
    </>
  );
}

function Parte({ titulo, p, extra }) {
  return (
    <div className="parte">
      <h3>{titulo}</h3>
      <p><strong>{p.nombre}</strong> {p.activo ? null : <Insignia tono="peligro">Cuenta desactivada</Insignia>}</p>
      <p className="pequeno">{p.email}{p.telefono ? ` · ${p.telefono}` : ''}</p>
      {extra ? <p className="pequeno suave">{extra}</p> : null}
    </div>
  );
}

function Resolver({ solicitud, alResolver }) {
  const [decision, setDecision] = useState(null);
  const [observacion, setObservacion] = useState('');
  const [confirmar, setConfirmar] = useState(false);
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const monto = solicitud.ledger?.monto_bruto ?? solicitud.precio_acordado;

  function elegir(d) {
    setDecision(d);
    setConfirmar(false);
  }

  async function enviar() {
    setEnviando(true);
    setError(null);
    try {
      await api.post(`/admin/disputas/${solicitud.id}/resolver`, { decision, observacion: observacion.trim() });
      alResolver();
    } catch (e) {
      setError(e.campos?.observacion ?? e.message);
      setConfirmar(false);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="tarjeta resolver">
      <h2>Resolver la disputa</h2>
      <div className="opciones">
        <label className={`opcion ${decision === 'liberar' ? 'elegida' : ''}`}>
          <input type="radio" name="decision" checked={decision === 'liberar'} onChange={() => elegir('liberar')} />
          <span>
            <strong>Liberar el pago al prestador</strong>
            <span className="bloque pequeno suave">
              El trabajo se da por bien hecho: se cierra, el monto queda por transferir y el cliente puede calificar.
            </span>
          </span>
        </label>
        <label className={`opcion ${decision === 'reembolsar' ? 'elegida' : ''}`}>
          <input type="radio" name="decision" checked={decision === 'reembolsar'} onChange={() => elegir('reembolsar')} />
          <span>
            <strong>Reembolsar {pesos(monto)} al cliente</strong>
            <span className="bloque pequeno suave">Webpay devuelve el pago completo a la tarjeta del cliente y la solicitud se cancela.</span>
          </span>
        </label>
      </div>
      <label>
        Fundamento de la decisión (queda en el historial)
        <textarea rows={2} value={observacion} onChange={(e) => setObservacion(e.target.value)}
          placeholder="Ej.: las fotos y el chat muestran que el trabajo quedó incompleto" />
      </label>
      <Aviso mensaje={error} />
      {!confirmar ? (
        <button className="boton" disabled={!decision || observacion.trim().length < 10} onClick={() => setConfirmar(true)}>
          Continuar
        </button>
      ) : (
        <div className="confirmar">
          <p>
            <strong>¿Confirmas?</strong>{' '}
            {decision === 'liberar' ? 'Se liberará el pago al prestador.' : `Se reembolsarán ${pesos(monto)} al cliente.`}{' '}
            Esta acción no se puede deshacer.
          </p>
          <div className="acciones">
            <button className={`boton ${decision === 'reembolsar' ? 'peligro' : ''}`} disabled={enviando} onClick={enviar}>
              {enviando ? 'Procesando…' : decision === 'liberar' ? 'Sí, liberar el pago' : 'Sí, reembolsar'}
            </button>
            <button className="boton secundario" onClick={() => setConfirmar(false)}>Volver</button>
          </div>
        </div>
      )}
    </section>
  );
}
