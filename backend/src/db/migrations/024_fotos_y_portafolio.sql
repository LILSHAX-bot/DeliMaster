-- =====================================================================
-- DeliMaster · Migración 024 · Revisión de fotos y portafolio del maestro
-- =====================================================================

-- ------------------------------------------------- revisión de las fotos
-- Resultado de revisar los datos de cámara de cada foto: fuente, cámara, fecha, distancia al
-- lugar del trabajo y alertas (sin datos de cámara, antigua, lejos del lugar, editada).
-- La ubicación de la foto no se guarda: solo su distancia al lugar.
ALTER TABLE evidencias ADD COLUMN revision JSONB;

-- ------------------------------------------------- portafolio del maestro
-- Fotos de trabajos que el maestro ya hizo, como un currículum visual en su perfil público.
CREATE TABLE portafolio (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prestador_id UUID NOT NULL REFERENCES prestadores(usuario_id) ON DELETE CASCADE,
  archivo      TEXT NOT NULL,
  descripcion  TEXT CHECK (char_length(descripcion) <= 120),
  creado_en    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX portafolio_prestador ON portafolio (prestador_id, creado_en DESC);
