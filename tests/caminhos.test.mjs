import assert from "node:assert/strict";
import {beforeEach, test} from "node:test";
import armazenamento from "./async-storage-falso.mjs";

const {caminhoActual} = await import("../utils/caminhos.ts");
const bd = await import("../database/database.ts");

// No iPhone, o UUID do contentor da app muda nas actualizacoes; o caminho guardado fica a apontar para a pasta antiga.
const ANTIGA = "file:///var/mobile/Containers/Data/Application/AAAA-1111/Documents/";
const ACTUAL = "file:///var/mobile/Containers/Data/Application/BBBB-2222/Documents/";
const FICHEIRO = "documents/user_u1/doc_1.png";

beforeEach(() => {
  armazenamento.dados.clear();
  bd.definirPastaDocumentos(ACTUAL);
});

test("caminho da pasta antiga do iPhone passa para a pasta actual", () => {
  assert.equal(caminhoActual(ANTIGA + FICHEIRO, ACTUAL), ACTUAL + FICHEIRO);
});

test("caminho ja na pasta actual fica igual", () => {
  assert.equal(caminhoActual(ACTUAL + FICHEIRO, ACTUAL), ACTUAL + FICHEIRO);
});

test("caminho do Android fica igual (a pasta nao muda)", () => {
  const android = "file:///data/user/0/ao.mayongi.docusafe/files/" + FICHEIRO;
  assert.equal(caminhoActual(android, "file:///data/user/0/ao.mayongi.docusafe/files/"), android);
});

test("sem caminho ou sem pasta conhecida nao mexe", () => {
  assert.equal(caminhoActual(undefined, ACTUAL), undefined);
  assert.equal(caminhoActual("", ACTUAL), "");
  assert.equal(caminhoActual(ANTIGA + FICHEIRO, null), ANTIGA + FICHEIRO);
});

const guardarAntigo = async () => {
  const r = await bd.createDocument("Apolice.png", "/tmp/origem.png", ANTIGA + FICHEIRO, "cat", "u1", "{}");
  return r.document;
};

test("os documentos lidos da base trazem o caminho da pasta actual", async () => {
  const doc = await guardarAntigo();
  assert.equal((await bd.getDocumentById(doc.id)).destinationPath, ACTUAL + FICHEIRO);
  assert.equal((await bd.getDocumentsByCategory("u1", "cat"))[0].destinationPath, ACTUAL + FICHEIRO);
  assert.equal((await bd.getDocuments())[0].destinationPath, ACTUAL + FICHEIRO);
  assert.equal((await bd.searchDocuments("apolice", "u1"))[0].destinationPath, ACTUAL + FICHEIRO);
});

test("ao editar, o caminho corrigido fica gravado", async () => {
  const doc = await guardarAntigo();
  await bd.updateDocument(doc.id, {description: "Seguro do carro"});
  const gravado = JSON.parse(armazenamento.dados.get("documents"));
  assert.equal(gravado[0].destinationPath, ACTUAL + FICHEIRO);
});
