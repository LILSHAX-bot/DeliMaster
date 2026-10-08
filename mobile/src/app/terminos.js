import { DocumentoLegal } from '../components/DocumentoLegal';
import { TERMINOS } from '../legal/textos';

export default function Terminos() {
  return <DocumentoLegal titulo="Términos de uso" secciones={TERMINOS} />;
}
