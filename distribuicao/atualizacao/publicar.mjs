#!/usr/bin/env node
// GERADO por distribuicao/atualizacao/kit/instalar.mjs do Nduta (app «docusafe»). Nao editar aqui: mudar o original e voltar a gerar.
/* =====================================================================
   Nduta — publicar uma atualizacao sem loja (1.6.4)
   =====================================================================
   Gera o bundle Hermes e as imagens (como o build da loja), assina o
   manifesto com a chave da Mayongi, envia tudo a gestao e activa.
   A app descarrega-a ao abrir e usa-a no arranque seguinte.

   SO serve para mudancas em JavaScript (ecras, textos, regras, imagens).
   Se mexeu no nativo (android/, ios/, bibliotecas com codigo nativo,
   permissoes, React Native), suba MAYONGI_NATIVA (build.gradle) e
   MayongiNativa (Info.plist) e publique nas lojas: este script recusa
   nativas diferentes entre Android e iOS, mas nao adivinha o resto.

   Uso (Node 22: PATH=~/.local/opt/node22/bin:$PATH), na pasta mobile/:
     node distribuicao/atualizacao/publicar.mjs --notas "Fretes no menu"   android + ios, e activa
     node distribuicao/atualizacao/publicar.mjs --plataforma android        so uma
     node distribuicao/atualizacao/publicar.mjs --ensaio                    gera e assina, nao envia
     node distribuicao/atualizacao/publicar.mjs --sem-activar               envia, nao activa
     node distribuicao/atualizacao/publicar.mjs --estado                    lista as do servidor
     node distribuicao/atualizacao/publicar.mjs --activar <id>              volta a uma anterior
     node distribuicao/atualizacao/publicar.mjs --desligar [--plataforma x] as apps voltam ao da loja

   Servidor: --servidor <url> (omissao https://nduta.mayongi-ao.com).
   Gestao: NDUTA_LOGIN / NDUTA_SENHA, ou a linha «Gestão ......» da
   producao em ~/projetos/ACESSOS_NDUTA.txt.
   Chave: ~/projetos/<app>-assinatura/atualizacoes-privada.pem (NDUTA_CHAVE), onde <app> e
   MAYONGI_APP do build.gradle: "nduta" neste ramo, "ndutavip" no ramo vip (canal ?app= proprio).
   ===================================================================== */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const MOBILE = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const args = process.argv.slice(2);
const opcao = (nome) => {
  const i = args.indexOf(nome);
  return i >= 0 ? args[i + 1] : undefined;
};
const tem = (nome) => args.includes(nome);
const SERVIDOR = (opcao("--servidor") || "https://nduta.mayongi-ao.com").replace(/\/$/, "");

// Qual app e esta: MAYONGI_APP (build.gradle) e MayongiApp (Info.plist), iguais. Escolhe a chave e o canal do servidor.
function qualApp() {
  const gradle = readFileSync(join(MOBILE, "android", "app", "build.gradle"), "utf8");
  const plist = readFileSync(join(MOBILE, "ios", "DocuSafe", "Info.plist"), "utf8");
  const a = (gradle.match(/"MAYONGI_APP",\s*"\\"([a-z][a-z0-9]+)\\""/) || [])[1];
  const i = (plist.match(/<key>MayongiApp<\/key>\s*<string>([a-z][a-z0-9]+)<\/string>/) || [])[1];
  if (!a || a !== i) {
    console.error(`ERRO: MAYONGI_APP (${a}) e MayongiApp (${i}) têm de ser iguais.`);
    process.exit(1);
  }
  return a;
}
const APP = qualApp();
const OUTRA = APP !== "nduta"; // o Nduta de sempre nao leva «app» (nem no manifesto nem no endereco)
const comApp = (caminho) => (OUTRA ? `${caminho}${caminho.includes("?") ? "&" : "?"}app=${APP}` : caminho);
const CHAVE = process.env.NDUTA_CHAVE || join(homedir(), "projetos", `${APP}-assinatura`, "atualizacoes-privada.pem");
const PLATAFORMAS = opcao("--plataforma") ? [opcao("--plataforma")] : ["android", "ios"];
const REGISTO = join(MOBILE, "distribuicao", "atualizacao", "registo.log");

function falhar(msg) {
  console.error("ERRO: " + msg);
  process.exit(1);
}

// ------------------------------------------------------------------ versoes
function nativa() {
  const gradle = readFileSync(join(MOBILE, "android", "app", "build.gradle"), "utf8");
  const plist = readFileSync(join(MOBILE, "ios", "DocuSafe", "Info.plist"), "utf8");
  const a = Number((gradle.match(/"MAYONGI_NATIVA",\s*"(\d+)"/) || [])[1]);
  const i = Number((plist.match(/<key>MayongiNativa<\/key>\s*<integer>(\d+)<\/integer>/) || [])[1]);
  if (!a || a !== i) falhar(`MAYONGI_NATIVA (${a}) e MayongiNativa (${i}) têm de ser iguais.`);
  return a;
}
function versaoNome() {
  return (readFileSync(join(MOBILE, "android", "app", "build.gradle"), "utf8").match(/versionName\s+"([^"]+)"/) || [])[1] || "";
}
function git(...a) {
  try {
    return execFileSync("git", a, { cwd: MOBILE, encoding: "utf8" }).trim();
  } catch {
    return "";
  }
}

// ------------------------------------------------------------------ gerar
function hora() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function listar(dir) {
  const fora = [];
  for (const nome of readdirSync(dir)) {
    const f = join(dir, nome);
    if (statSync(f).isDirectory()) fora.push(...listar(f));
    else fora.push(f);
  }
  return fora;
}

function gerar(plataforma, nat, quando) {
  const saida = mkdtempSync(join(tmpdir(), `docusafe-ota-${plataforma}-`));
  const fonte = join(saida, "..", `${relative(tmpdir(), saida)}.js`);
  const principal = plataforma === "android" ? "index.android.bundle" : "main.jsbundle";
  console.log(`· ${plataforma}: a gerar o bundle…`);
  execFileSync(process.execPath, [join(MOBILE, "node_modules", "@expo", "cli", "build", "bin", "cli"), "export:embed",
    "--platform", plataforma, "--dev", "false", "--minify", "false", "--entry-file", "index.js",
    "--bundle-output", fonte, "--assets-dest", saida, "--reset-cache"], { cwd: MOBILE, stdio: ["ignore", "ignore", "inherit"] });
  const hermescIos = join(MOBILE, "ios", "Pods", "hermes-engine", "destroot", "bin", "hermesc");
  const hermesc = plataforma === "ios" && existsSync(hermescIos)
    ? hermescIos
    : join(MOBILE, "node_modules", "react-native", "sdks", "hermesc", "osx-bin", "hermesc");
  // Os avisos do hermesc (HTMLElement, ResizeObserver… das bibliotecas) sao os mesmos do build da loja: so se mostram se falhar.
  try {
    execFileSync(hermesc, ["-emit-binary", "-max-diagnostic-width=80", "-O", "-out", join(saida, principal), fonte], { stdio: ["ignore", "ignore", "pipe"] });
  } catch (e) {
    falhar(`hermesc: ${String(e.stderr || e.message).split("\n").filter((l) => /error/i.test(l)).slice(0, 10).join("\n")}`);
  }
  rmSync(fonte);
  const ficheiros = listar(saida)
    .map((f) => {
      const caminho = relative(saida, f).split("\\").join("/");
      const dados = readFileSync(f);
      return { caminho, sha256: createHash("sha256").update(dados).digest("hex"), tamanho: dados.length };
    })
    .sort((a, b) => (a.caminho < b.caminho ? -1 : 1));
  const id = `${plataforma}-${nat}-${quando}`;
  const manifesto = JSON.stringify({
    id, ...(OUTRA ? { app: APP } : {}), plataforma, nativa: nat, versao: versaoNome(), commit: git("rev-parse", "--short", "HEAD"),
    criada: new Date().toISOString(), principal, ficheiros,
  });
  const fm = join(saida, "..", `${id}.manifesto.json`);
  writeFileSync(fm, manifesto);
  const assinatura = execFileSync("openssl", ["dgst", "-sha256", "-sign", CHAVE, fm]).toString("base64");
  rmSync(fm);
  const bytes = ficheiros.reduce((s, f) => s + f.tamanho, 0);
  console.log(`  ${id}: ${ficheiros.length} ficheiros, ${(bytes / 1048576).toFixed(1)} MB, assinado`);
  return { id, plataforma, saida, manifesto, assinatura, ficheiros };
}

// ------------------------------------------------------------------ servidor
function credenciais() {
  if (process.env.NDUTA_LOGIN && process.env.NDUTA_SENHA) return { login: process.env.NDUTA_LOGIN, senha: process.env.NDUTA_SENHA };
  const txt = readFileSync(join(homedir(), "projetos", "ACESSOS_NDUTA.txt"), "utf8");
  const bloco = txt.split("== PRODU")[1] || "";
  const m = bloco.match(/Gest[ãa]o \.+ ([\d ]+?) \/ (\S+)/);
  if (!m) falhar("sem credenciais da gestão (NDUTA_LOGIN / NDUTA_SENHA).");
  return { login: m[1].replace(/\s/g, ""), senha: m[2] };
}

class Gestao {
  constructor() {
    this.cookies = new Map();
    this.csrf = "";
  }
  cabecalhos(extra = {}) {
    const c = [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
    return { Accept: "application/json", ...(c ? { Cookie: c } : {}), ...extra };
  }
  guardarCookies(r) {
    for (const s of r.headers.getSetCookie()) {
      const [par] = s.split(";");
      const i = par.indexOf("=");
      this.cookies.set(par.slice(0, i).trim(), par.slice(i + 1).trim());
    }
  }
  async pedir(metodo, caminho, corpo, formulario) {
    const escrita = metodo !== "GET";
    const h = this.cabecalhos(escrita ? { "X-CSRF-Token": this.csrf, "Idempotency-Key": createHash("sha1").update(String(Math.random()) + Date.now()).digest("hex").slice(0, 24) } : {});
    let body;
    if (formulario) body = formulario;
    else if (corpo !== undefined) {
      h["Content-Type"] = "application/json";
      body = JSON.stringify(corpo);
    }
    // /csrf e /auth nao sao das atualizacoes: so essas rotas levam a app.
    const destino = caminho.startsWith("/gestao/atualizacoes") ? comApp(caminho) : caminho;
    const r = await fetch(SERVIDOR + "/api" + destino, { method: metodo, headers: h, body });
    this.guardarCookies(r);
    const txt = await r.text();
    let json;
    try {
      json = JSON.parse(txt);
    } catch {
      json = { _bruto: txt.slice(0, 300) };
    }
    if (json && json.csrf) this.csrf = json.csrf;
    if (!r.ok) throw new Error(`${metodo} ${caminho}: HTTP ${r.status} ${JSON.stringify(json).slice(0, 300)}`);
    return json;
  }
  async entrar() {
    const c = await this.pedir("GET", "/csrf");
    this.csrf = c.token;
    await this.pedir("POST", "/auth/gestao", credenciais());
  }
}

async function enviar(g, a) {
  const notas = opcao("--notas") || "";
  let r = await g.pedir("POST", "/gestao/atualizacoes", { manifesto: a.manifesto, assinatura: a.assinatura, notas });
  for (const caminho of r.faltam) {
    const f = new FormData();
    f.append("caminho", caminho);
    f.append("ficheiro", new Blob([readFileSync(join(a.saida, caminho))]), caminho.split("/").pop());
    r = await g.pedir("POST", `/gestao/atualizacoes/${a.id}/ficheiros`, undefined, f);
  }
  if (r.faltam.length) falhar(`${a.id}: ainda faltam ${r.faltam.join(", ")}`);
  console.log(`  ${a.id}: enviada`);
  if (tem("--sem-activar")) return;
  await g.pedir("POST", `/gestao/atualizacoes/${a.id}/activar`, {});
  // Prova: o que a app vai receber e o bundle que se descarrega.
  const p = await (await fetch(comApp(`${SERVIDOR}/api/publico/atualizacao?plataforma=${a.plataforma}&nativa=${JSON.parse(a.manifesto).nativa}`))).json();
  if (!p.activa || p.activa.id !== a.id || p.activa.manifesto !== a.manifesto) falhar(`${a.id}: o servidor não a devolve como activa.`);
  const principal = JSON.parse(a.manifesto).principal;
  const b = Buffer.from(await (await fetch(comApp(`${SERVIDOR}/api/publico/atualizacao/ficheiro?id=${a.id}&f=${encodeURIComponent(principal)}`))).arrayBuffer());
  const esperado = a.ficheiros.find((f) => f.caminho === principal).sha256;
  if (createHash("sha256").update(b).digest("hex") !== esperado) falhar(`${a.id}: o bundle descarregado não confere.`);
  console.log(`  ${a.id}: ACTIVA (confirmada no servidor)`);
  appendFileSync(REGISTO, `${new Date().toISOString()}  ${SERVIDOR}  ${APP}  ${a.id}  activa  ${notas}\n`);
}

// ------------------------------------------------------------------ principal
async function principal() {
  if (tem("--estado") || tem("--activar") || tem("--desligar")) {
    const g = new Gestao();
    await g.entrar();
    if (tem("--activar")) {
      const id = opcao("--activar");
      await g.pedir("POST", `/gestao/atualizacoes/${id}/activar`, {});
      appendFileSync(REGISTO, `${new Date().toISOString()}  ${SERVIDOR}  ${id}  activada de novo\n`);
      console.log(`${id}: activa`);
    }
    if (tem("--desligar")) {
      const nat = nativa();
      for (const p of PLATAFORMAS) {
        await g.pedir("POST", "/gestao/atualizacoes/desligar", { plataforma: p, nativa: nat });
        appendFileSync(REGISTO, `${new Date().toISOString()}  ${SERVIDOR}  ${p}-${nat}  desligada\n`);
        console.log(`${p} (nativa ${nat}): desligada, as apps voltam ao código da loja`);
      }
    }
    const l = await g.pedir("GET", "/gestao/atualizacoes");
    console.log(`\nAtualizações de ${APP} em ${SERVIDOR}:`);
    for (const a of l.dados) {
      console.log(`  ${a.activa ? "ACTIVA " : "       "} ${a.id}  ${a.versao}  ${(a.bytes / 1048576).toFixed(1)} MB${a.faltam.length ? `  (faltam ${a.faltam.length})` : ""}  ${a.notas}`);
    }
    if (!l.dados.length) console.log("  (nenhuma)");
    return;
  }

  if (!existsSync(CHAVE)) falhar(`sem a chave privada em ${CHAVE}`);
  const nat = nativa();
  const sujo = git("status", "--porcelain", "--", ".");
  if (sujo) console.log("AVISO: há alterações por gravar no mobile/; a atualização leva-as tal como estão.");
  console.log(`App ${APP}, nativa ${nat}, versão ${versaoNome()}, commit ${git("rev-parse", "--short", "HEAD")}`);
  const quando = hora();
  const geradas = PLATAFORMAS.map((p) => gerar(p, nat, quando));
  if (tem("--ensaio")) {
    for (const a of geradas) console.log(`  ensaio: ${a.saida}`);
    return;
  }
  const g = new Gestao();
  await g.entrar();
  for (const a of geradas) await enviar(g, a);
  for (const a of geradas) rmSync(a.saida, { recursive: true, force: true });
}

mkdirSync(dirname(REGISTO), { recursive: true });
principal().catch((e) => falhar(e.message));
