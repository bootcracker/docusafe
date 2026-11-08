// No iPhone, a pasta da app (o UUID do contentor em .../Data/Application/<UUID>/Documents/) pode mudar
// quando a app é actualizada. Os documentos guardam o caminho completo do ficheiro, por isso, depois de uma
// actualização, apontariam para uma pasta que já não existe (sem pré-visualização, exportar, partilhar nem
// imprimir). Aqui o caminho guardado é reescrito para a pasta Documents actual. No Android a pasta não muda.
const MARCA = "/Documents/";

export const caminhoActual = <T extends string | null | undefined>(
  guardado: T,
  pastaDocumentos: string | null | undefined
): T | string => {
  if (!guardado || !pastaDocumentos) return guardado;
  if (guardado.startsWith(pastaDocumentos)) return guardado;
  const i = guardado.indexOf(MARCA);
  if (!guardado.startsWith("file://") || !pastaDocumentos.endsWith(MARCA) || i < 0) return guardado;
  return pastaDocumentos + guardado.slice(i + MARCA.length);
};
