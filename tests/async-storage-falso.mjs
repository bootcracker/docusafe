// AsyncStorage em memoria: a unica coisa substituida nos testes; o database.ts e o verdadeiro.
const dados = new Map();

export default {
  dados,
  getItem: async (chave) => (dados.has(chave) ? dados.get(chave) : null),
  setItem: async (chave, valor) => void dados.set(chave, String(valor)),
  removeItem: async (chave) => void dados.delete(chave),
  clear: async () => dados.clear(),
};
