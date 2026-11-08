import assert from "node:assert/strict";
import {beforeEach, test} from "node:test";
import armazenamento from "./async-storage-falso.mjs";

const bd = await import("../database/database.ts");

const ler = (chave) => JSON.parse(armazenamento.dados.get(chave) ?? "null");

/** Dois perfis no mesmo telemovel, cada um com um documento, uma categoria propria e PIN; a Ana tem a sessao. */
const doisPerfis = async () => {
  await bd.initDatabase(); // categorias comuns (sem dono)
  const ana = (await bd.createUser("Ana", "ana@exemplo.ao", "Senha-Ana-1")).user;
  const rui = (await bd.createUser("Rui", "rui@exemplo.ao", "Senha-Rui-1")).user;
  for (const u of [ana, rui]) {
    await bd.createCategory("Minha " + u.name, "folder", "#000", u.id);
    await bd.createDocument("bi.jpg", "/tmp/bi.jpg", "/tmp/bi.jpg", "cat", u.id, "{}");
    await bd.createPin(u.id, {val: "4829"});
  }
  armazenamento.dados.set("user", JSON.stringify({id: ana.id, name: "Ana"}));
  return {ana, rui};
};

beforeEach(() => armazenamento.dados.clear());

test("apagar o perfil tira a conta, os documentos, as categorias dele, o PIN e a sessao", async () => {
  const {ana} = await doisPerfis();
  assert.deepEqual(await bd.apagarPerfil(ana.id), {success: true});

  assert.ok(!ler("users").some((u) => u.id === ana.id));
  assert.ok(!ler("documents").some((d) => d.user_id === ana.id));
  assert.ok(!ler("categories").some((c) => c.user_id === ana.id));
  assert.equal(ler("user_pins")[ana.id], undefined);
  assert.equal(armazenamento.dados.get("user"), undefined);
  assert.equal((await bd.authenticateUser("ana@exemplo.ao", "Senha-Ana-1")).success, false);
});

test("o outro perfil e as categorias comuns ficam intactos", async () => {
  const {ana, rui} = await doisPerfis();
  const comuns = ler("categories").filter((c) => !c.user_id).length;
  await bd.apagarPerfil(ana.id);

  assert.ok(ler("users").some((u) => u.id === rui.id));
  assert.equal(ler("documents").filter((d) => d.user_id === rui.id).length, 1);
  assert.equal(ler("categories").filter((c) => c.user_id === rui.id).length, 1);
  assert.equal(ler("categories").filter((c) => !c.user_id).length, comuns);
  assert.ok(ler("user_pins")[rui.id]);
  assert.equal((await bd.authenticateUser("rui@exemplo.ao", "Senha-Rui-1")).success, true);
});

test("a sessao de outro perfil nao e apagada", async () => {
  const {ana, rui} = await doisPerfis();
  armazenamento.dados.set("user", JSON.stringify({id: rui.id, name: "Rui"}));
  await bd.apagarPerfil(ana.id);
  assert.equal(ler("user").id, rui.id);
});

test("sem id nao apaga nada", async () => {
  await doisPerfis();
  const antes = ler("users").length;
  assert.equal((await bd.apagarPerfil("")).success, false);
  assert.equal(ler("users").length, antes);
});
