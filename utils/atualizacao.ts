// GERADO por distribuicao/atualizacao/kit/instalar.mjs do Nduta (app «docusafe»). Nao editar aqui: mudar o original e voltar a gerar.
/* =====================================================================
   Atualizacoes sem loja (1.6.4)
   =====================================================================
   Ao abrir (e ao voltar a app, no maximo de 30 em 30 minutos) pergunta
   ao servidor qual e a atualizacao activa para esta plataforma e esta
   versao nativa. Se for nova, o modulo nativo MayongiAtualizacao descarrega-a,
   confere a assinatura e cada ficheiro, e ela entra no proximo arranque.
   Se a gestao desligar as atualizacoes, a app volta ao codigo da loja.

   confirmarArranque() tem de correr logo que a app monta: sem ela, o
   nativo acha que a atualizacao nova nao arrancou e volta atras sozinho.

   A decisao (decidir) e pura e testa-se em Node (tests/api.teste.ts);
   o resto so corre no telemovel. Servidor: AtualizacaoService.php.
   ===================================================================== */

/** O servidor de atualizacoes de todas as apps Mayongi (o do Nduta); vai no JavaScript, por isso muda-se sem loja. */
const SERVIDOR = "https://nduta.mayongi-ao.com/api";

export type EstadoAtualizacao = {
  /** Qual app e esta ("nduta", "ndutavip"…); o nativo da 1.6.4 ainda nao o dizia. */
  app?: string;
  nativa: number;
  build: number;
  actual: string | null;
  pendente: string | null;
  emUso: string | null;
  falhadas: string[];
};

export type AtualizacaoActiva = { id: string; manifesto: string; assinatura: string } | null;

/** O que fazer com a resposta do servidor. */
export function decidir(e: EstadoAtualizacao, activa: AtualizacaoActiva): "nada" | "descarregar" | "voltar" {
  if (!activa) {
    // Desligada na gestao: so ha que fazer se esta (ou vai estar) a correr uma atualizacao.
    const vaiCorrer = e.pendente ? e.pendente !== "embutida" : !!e.actual;
    return vaiCorrer ? "voltar" : "nada";
  }
  if (activa.id === e.pendente) return "nada";
  if (activa.id === e.actual && !e.pendente) return "nada";
  if (e.falhadas.indexOf(activa.id) >= 0) return "nada";
  return "descarregar";
}

/** «android-1-20261114103000» → «14/11 10:30» (a hora a que foi feita no Mac). */
export function rotuloAtualizacao(id: string | null | undefined): string {
  const m = /-(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})\d{2}$/.exec(id || "");
  return m ? `${m[3]}/${m[2]} ${m[4]}:${m[5]}` : "";
}

type Modulo = {
  estado(): Promise<EstadoAtualizacao>;
  confirmar(): Promise<boolean>;
  voltarAoOriginal(): Promise<boolean>;
  descarregar(base: string, manifesto: string, assinatura: string): Promise<string>;
  getConstants?: () => { nativa: number; build: number; app?: string };
  app?: string;
};

/** A app de sempre; o nativo das versoes ate a 1.6.4 nao diz qual e. */
export const APP_OMISSAO = "nduta";

/** O fim do endereco que diz ao servidor qual app pergunta («» para o Nduta: e a que ele assume). */
export function sufixoApp(app: string | null | undefined): string {
  return app && app !== APP_OMISSAO ? `&app=${encodeURIComponent(app)}` : "";
}

function modulo(): Modulo | undefined {
  // require tardio: este ficheiro tambem e lido pelos testes em Node, sem React Native.
  const { NativeModules } = require("react-native") as typeof import("react-native");
  return NativeModules.MayongiAtualizacao as Modulo | undefined;
}

let emUsoNesteArranque: string | null = null;

/** Chamar quando a raiz monta. Tambem guarda o id em uso para o rodape do menu. */
export async function confirmarArranque(): Promise<void> {
  const m = modulo();
  if (!m) return;
  try {
    await m.confirmar();
    emUsoNesteArranque = (await m.estado()).emUso;
  } catch {
    /* sem estado: fica o codigo da loja */
  }
}

/** O id da atualizacao que esta a correr (null = o da loja). */
export function atualizacaoEmUso(): string | null {
  return emUsoNesteArranque;
}

let ultima = 0;
let aVerificar = false;

/** Pergunta ao servidor e age. Nunca lanca: sem rede ou com erro, tenta-se noutra altura. */
export async function verificarAtualizacao(forcar = false): Promise<string> {
  const m = modulo();
  if (!m || aVerificar) return "sem";
  if (!forcar && Date.now() - ultima < 30 * 60 * 1000) return "cedo";
  aVerificar = true;
  try {
    const { Platform } = require("react-native") as typeof import("react-native");
    const e = await m.estado();
    const qual = sufixoApp(e.app ?? m.app ?? m.getConstants?.().app);
    const resposta = await fetch(`${SERVIDOR}/publico/atualizacao?plataforma=${Platform.OS}&nativa=${e.nativa}${qual}`, { headers: { Accept: "application/json" } });
    if (!resposta.ok) return "erro";
    const r = (await resposta.json()) as { activa: AtualizacaoActiva };
    ultima = Date.now();
    const accao = decidir(e, r.activa);
    if (accao === "voltar") {
      await m.voltarAoOriginal();
    } else if (accao === "descarregar" && r.activa) {
      const base = `${SERVIDOR}/publico/atualizacao/ficheiro?id=${encodeURIComponent(r.activa.id)}${qual}&f=`;
      return await m.descarregar(base, r.activa.manifesto, r.activa.assinatura);
    }
    return accao;
  } catch {
    return "erro";
  } finally {
    aVerificar = false;
  }
}
