import { DocumentoLegal } from '../components/DocumentoLegal';
import { PRIVACIDAD } from '../legal/textos';

export default function Privacidad() {
  return <DocumentoLegal titulo="Política de privacidad" secciones={PRIVACIDAD} />;
}
