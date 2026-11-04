import assert from "node:assert/strict";
import {beforeEach, test} from "node:test";
import armazenamento from "./async-storage-falso.mjs";

const bd = await import("../database/database.ts");

const SENHA = "Senha-Muito-Secreta-1";
const PIN = "482915";

/** Tudo o que ficou guardado no telemovel, como texto: e o que quem copia os dados da app ve. */
const guardado = () => [...armazenamento.dados.values()].join("\n");
const utilizadores = () => JSON.parse(armazenamento.dados.get("users"));

const novaConta = async () => (await bd.createUser("Ana", "ana@exemplo.ao", SENHA)).user;

/** Como o pin-unlock-screen define o PIN: o DialPad entrega {val} e grava nos dois sitios. */
const definirPin = async (id, val = PIN) => {
  await bd.createPin(id, {val});
  await bd.updateUser(id, {pin: {val}});
};

/** Telemovel com a versao 1.0.0 instalada: tudo em texto simples. */
const contaAntiga = () => {
  const conta = {id: "u1", name: "Ana", email: "ana@exemplo.ao", password: SENHA, pin: {val: PIN}, location: "", phone: "", created_at: "2026-10-29"};
  armazenamento.dados.set("users", JSON.stringify([conta]));
  armazenamento.dados.set("user_pins", JSON.stringify({u1: {val: PIN}}));
  armazenamento.dados.set("user", JSON.stringify({id: "u1", name: "Ana", email: "ana@exemplo.ao", password: SENHA}));
};

beforeEach(() => armazenamento.dados.clear());

test("a senha de uma conta nova nao fica guardada em claro", async () => {
  await novaConta();
  assert.ok(!guardado().includes(SENHA));
});

test("entra com a senha certa", async () => {
  await novaConta();
  assert.equal((await bd.authenticateUser("ana@exemplo.ao", SENHA)).success, true);
});

test("nao entra com a senha errada", async () => {
  await novaConta();
  assert.equal((await bd.authenticateUser("ana@exemplo.ao", "outra-senha")).error, "Senha incorreta");
});

test("o que esta guardado nao serve de senha", async () => {
  await novaConta();
  assert.equal((await bd.authenticateUser("ana@exemplo.ao", utilizadores()[0].password)).success, false);
});

test("mudar a senha: a nova entra, a antiga nao e nenhuma fica em claro", async () => {
  const conta = await novaConta();
  await bd.updateUser(conta.id, {password: "Outra-Senha-2"});
  assert.equal((await bd.authenticateUser("ana@exemplo.ao", "Outra-Senha-2")).success, true);
  assert.equal((await bd.authenticateUser("ana@exemplo.ao", SENHA)).success, false);
  assert.ok(!guardado().includes("Outra-Senha-2"));
});

test("o PIN nao fica guardado em claro em nenhum dos dois sitios", async () => {
  const conta = await novaConta();
  await definirPin(conta.id);
  assert.ok(!guardado().includes(PIN));
});

test("entra com o PIN certo e nao com o errado", async () => {
  const conta = await novaConta();
  await definirPin(conta.id);
  assert.equal((await bd.authenticateUserPin(PIN)).user?.id, conta.id);
  assert.equal((await bd.authenticateUserPin("000000")).success, false);
});

test("mudar o PIN: o novo entra e o antigo nao", async () => {
  const conta = await novaConta();
  await definirPin(conta.id);
  await bd.updatePin(conta.id, {val: "111222"});
  await bd.updateUser(conta.id, {pin: {val: "111222"}});
  assert.equal((await bd.authenticateUserPin("111222")).success, true);
  assert.equal((await bd.authenticateUserPin(PIN)).success, false);
  assert.ok(!guardado().includes("111222"));
});

test("o ecra continua a saber se ha PIN definido", async () => {
  const conta = await novaConta();
  assert.equal(await bd.getPin(conta.id), null);
  await definirPin(conta.id);
  assert.ok((await bd.getPin(conta.id))?.val);
});

test("uma conta antiga, em claro, continua a entrar antes da migracao", async () => {
  contaAntiga();
  assert.equal((await bd.authenticateUser("ana@exemplo.ao", SENHA)).success, true);
  assert.equal((await bd.authenticateUserPin(PIN)).success, true);
});

test("a migracao tira a senha e o PIN de tudo o que esta guardado", async () => {
  contaAntiga();
  await bd.migrarSegredos();
  assert.ok(!guardado().includes(SENHA));
  assert.ok(!guardado().includes(PIN));
});

test("depois da migracao a mesma senha e o mesmo PIN continuam a entrar", async () => {
  contaAntiga();
  await bd.migrarSegredos();
  assert.equal((await bd.authenticateUser("ana@exemplo.ao", SENHA)).success, true);
  assert.equal((await bd.authenticateUserPin(PIN)).success, true);
});

test("a migracao mantem a pessoa com a sessao aberta", async () => {
  contaAntiga();
  await bd.migrarSegredos();
  assert.equal(JSON.parse(armazenamento.dados.get("user")).id, "u1");
});

test("correr a migracao outra vez nao muda nada", async () => {
  contaAntiga();
  await bd.migrarSegredos();
  const antes = guardado();
  await bd.migrarSegredos();
  assert.equal(guardado(), antes);
});

test("abrir a app faz a migracao", async () => {
  contaAntiga();
  await bd.initDatabase();
  assert.ok(!guardado().includes(SENHA));
});

test("uma senha com acentos e emoji funciona sem TextEncoder, que o motor do telemovel pode nao ter", async () => {
  const original = globalThis.TextEncoder;
  delete globalThis.TextEncoder;
  try {
    await bd.createUser("Ana", "ana@exemplo.ao", "Çãé-😀-senha");
    assert.equal((await bd.authenticateUser("ana@exemplo.ao", "Çãé-😀-senha")).success, true);
    assert.equal((await bd.authenticateUser("ana@exemplo.ao", "Çãe-😀-senha")).success, false);
  } finally {
    globalThis.TextEncoder = original;
  }
});

test("entrar com PIN nao escreve segredos no registo do telemovel", async (t) => {
  contaAntiga();
  const escrito = [];
  t.mock.method(console, "log", (...args) => escrito.push(JSON.stringify(args)));
  await bd.authenticateUserPin(PIN);
  assert.ok(!escrito.join("\n").includes(SENHA));
});
