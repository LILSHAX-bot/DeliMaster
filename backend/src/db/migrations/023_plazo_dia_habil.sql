-- =====================================================================
-- DeliMaster · Migración 023 · Plazo de respuesta de un día hábil
-- =====================================================================

-- El maestro tiene hasta un día hábil para responder: la misma hora del siguiente día de
-- lunes a viernes, en hora de Chile (viernes → lunes; sábado y domingo → lunes).
-- Los feriados no se descuentan. El cliente igual puede elegir a otro maestro cuando quiera.
CREATE FUNCTION plazo_respuesta(asignada TIMESTAMPTZ) RETURNS TIMESTAMPTZ
LANGUAGE sql STABLE AS $$
  SELECT ((asignada AT TIME ZONE 'America/Santiago')
          + make_interval(days => CASE extract(isodow FROM asignada AT TIME ZONE 'America/Santiago')::int
                                    WHEN 5 THEN 3 WHEN 6 THEN 2 ELSE 1 END))
         AT TIME ZONE 'America/Santiago'
$$;
