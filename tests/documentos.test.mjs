import assert from "node:assert/strict";
import {beforeEach, test} from "node:test";
import armazenamento from "./async-storage-falso.mjs";

const bd = await import("../database/database.ts");

const novoDocumento = async (userId = "u1") =>
  (await bd.createDocument("Contrato de arrendamento.png", "/tmp/origem.png", "/docs/user_u1/doc_1.png", "cat", userId, "{}")).document;

beforeEach(() => armazenamento.dados.clear());

test("editar grava a descricao sem mexer no caminho do ficheiro", async () => {
  const doc = await novoDocumento();
  const r = await bd.updateDocument(doc.id, {filename: "Contrato da casa", description: "Renovavel em Janeiro"});

  assert.equal(r.success, true);
  const guardado = await bd.getDocumentById(doc.id);
  assert.equal(guardado.filename, "Contrato da casa");
  assert.equal(guardado.description, "Renovavel em Janeiro");
  assert.equal(guardado.path, "/tmp/origem.png");
  assert.equal(guardado.destinationPath, "/docs/user_u1/doc_1.png");
  assert.ok(guardado.updated_at);
});

test("a pesquisa encontra pelo nome do documento", async () => {
  await novoDocumento();
  const r = await bd.searchDocuments("arrendamento", "u1");
  assert.equal(r.length, 1);
});

test("a pesquisa encontra pela descricao", async () => {
  const doc = await novoDocumento();
  await bd.updateDocument(doc.id, {description: "Casa da Maianga"});
  assert.equal((await bd.searchDocuments("maianga", "u1")).length, 1);
});

test("a pesquisa so devolve documentos do proprio perfil", async () => {
  await novoDocumento("u2");
  assert.equal((await bd.searchDocuments("arrendamento", "u1")).length, 0);
});
