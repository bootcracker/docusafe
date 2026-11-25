// GERADO por distribuicao/atualizacao/kit/instalar.mjs do Nduta (app «docusafe»). Nao editar aqui: mudar o original e voltar a gerar.
/*
 * Atualizacoes sem loja (1.6.4): o JavaScript e as imagens podem vir do servidor em vez de virem da App Store.
 *
 * Em Application Support/atualizacoes/ ficam as pastas de cada atualizacao (o nome e o id) e o estado.json:
 *   build       o CFBundleVersion que escreveu o estado; se a app vier da loja com outro, tudo se apaga
 *   actual      a atualizacao em uso (nil = o main.jsbundle que veio da loja)
 *   pendente    descarregada e por estrear (ou "embutida": voltar ao da loja no proximo arranque)
 *   tentativas  arranques com a pendente sem o JavaScript confirmar; ao 2.o volta-se atras sozinho
 *   falhadas    ids que nao arrancaram: nao se descarregam outra vez
 *
 * So se aceita um manifesto assinado com a chave da Mayongi (a privada so existe no Mac), e cada
 * ficheiro tem de ter o tamanho e o SHA-256 que o manifesto assinado diz. O mesmo existe no Android
 * (MayongiAtualizacao.kt) e no servidor (AtualizacaoService.php). A ponte para o JavaScript esta em
 * MayongiAtualizacao.m.
 */

import CryptoKit
import Foundation
import React

@objc(MayongiAtualizacao)
class MayongiAtualizacao: NSObject {
  static let EMBUTIDA = "embutida"
  private static let PRINCIPAL = "main.jsbundle"
  /** A app de sempre: os manifestos dela nao trazem «app». */
  static let APP_OMISSAO = "nduta"
  /** Uma chave por app (MayongiApp no Info.plist diz qual e esta): a do Nduta nao assina para a Nduta VIP, nem ao contrario. */
  private static let CHAVES = [
    "docusafe": "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEC/xbvf4PyhVhuA54iGUTFV+2d07qWasPJj2FVIFEGA6Wb4vTNifHIQH77pT2W/P4q6hNrxZS6zCeqshaJSld7Q==",
  ]
  private static let CAMINHO = try! NSRegularExpression(pattern: "^[A-Za-z0-9_@][A-Za-z0-9_.@-]*(/[A-Za-z0-9_@][A-Za-z0-9_.@-]*)*$")
  private static let ID = try! NSRegularExpression(pattern: "^ios-([1-9][0-9]{0,3})-[0-9]{14}$")

  private static let trinco = NSLock()
  private static var escolhido = false
  private static var urlEmUso: URL?
  /** O id que este processo esta a correr (nil = o da loja). */
  private(set) static var emUso: String?
  private static var aDescarregar = false

  /** Info.plist: MayongiNativa (sobe so quando o nativo muda; igual a MAYONGI_NATIVA do Android). */
  static var nativa: Int {
    if let n = Bundle.main.object(forInfoDictionaryKey: "MayongiNativa") as? Int { return n }
    return Int(Bundle.main.object(forInfoDictionaryKey: "MayongiNativa") as? String ?? "") ?? 0
  }

  /** Info.plist: MayongiApp ("nduta" ou "ndutavip"; igual a MAYONGI_APP do Android). */
  static var app: String {
    (Bundle.main.object(forInfoDictionaryKey: "MayongiApp") as? String) ?? APP_OMISSAO
  }

  static var build: Int {
    Int(Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "") ?? 0
  }

  static var pasta: URL {
    let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    return base.appendingPathComponent("atualizacoes", isDirectory: true)
  }

  @objc static func requiresMainQueueSetup() -> Bool { false }

  @objc func constantsToExport() -> [AnyHashable: Any]! {
    ["nativa": MayongiAtualizacao.nativa, "build": MayongiAtualizacao.build, "app": MayongiAtualizacao.app]
  }

  // ------------------------------------------------------------------ arranque

  /**
   * Chamado pelo AppDelegate: o bundle a usar, ou nil para o da loja. Decide uma vez por processo.
   * Nunca deixa a app sem arrancar: qualquer problema aqui da o da loja.
   */
  static func urlBundle() -> URL? {
    trinco.lock()
    defer { trinco.unlock() }
    if escolhido { return urlEmUso }
    escolhido = true
    var e = ler()
    if (e["build"] as? Int) != build {
      // Veio da loja uma versao nova (ou e o primeiro arranque): o que estava descarregado era para a outra.
      try? FileManager.default.removeItem(at: pasta)
      e = ["build": build, "falhadas": [String]()]
      gravar(e)
    }
    if let pendente = e["pendente"] as? String {
      if (e["tentativas"] as? Int ?? 0) >= 1 {
        // Ja arrancou com ela e o JavaScript nunca confirmou: volta ao que estava.
        if pendente != EMBUTIDA {
          e["falhadas"] = (e["falhadas"] as? [String] ?? []) + [pendente]
          try? FileManager.default.removeItem(at: pasta.appendingPathComponent(pendente))
        }
        e["pendente"] = NSNull()
        e["tentativas"] = 0
        gravar(e)
      } else if pendente == EMBUTIDA {
        e["tentativas"] = 1
        gravar(e)
        return nil
      } else {
        let f = pasta.appendingPathComponent(pendente).appendingPathComponent(PRINCIPAL)
        if FileManager.default.fileExists(atPath: f.path) {
          e["tentativas"] = 1
          gravar(e)
          emUso = pendente
          urlEmUso = f
          return f
        }
        e["pendente"] = NSNull()
        e["tentativas"] = 0
        gravar(e)
      }
    }
    guard let actual = e["actual"] as? String else { return nil }
    let f = pasta.appendingPathComponent(actual).appendingPathComponent(PRINCIPAL)
    if !FileManager.default.fileExists(atPath: f.path) {
      e["actual"] = NSNull()
      gravar(e)
      return nil
    }
    emUso = actual
    urlEmUso = f
    return f
  }

  // ------------------------------------------------------------------ JavaScript

  @objc func estado(_ resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    MayongiAtualizacao.trinco.lock()
    let e = MayongiAtualizacao.ler()
    MayongiAtualizacao.trinco.unlock()
    resolve([
      "app": MayongiAtualizacao.app,
      "nativa": MayongiAtualizacao.nativa,
      "build": MayongiAtualizacao.build,
      "actual": MayongiAtualizacao.ouNulo(e["actual"] as? String),
      "pendente": MayongiAtualizacao.ouNulo(e["pendente"] as? String),
      "emUso": MayongiAtualizacao.ouNulo(MayongiAtualizacao.emUso),
      "falhadas": e["falhadas"] as? [String] ?? [],
    ])
  }

  /** O JavaScript arrancou bem: a pendente passa a actual e as outras pastas vao-se. */
  @objc func confirmar(_ resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    MayongiAtualizacao.trinco.lock()
    defer { MayongiAtualizacao.trinco.unlock() }
    var e = MayongiAtualizacao.ler()
    guard let pendente = e["pendente"] as? String, (e["tentativas"] as? Int ?? 0) >= 1 else { resolve(false); return }
    let esperado: String? = pendente == MayongiAtualizacao.EMBUTIDA ? nil : pendente
    guard MayongiAtualizacao.emUso == esperado else { resolve(false); return }
    e["actual"] = MayongiAtualizacao.ouNulo(esperado)
    e["pendente"] = NSNull()
    e["tentativas"] = 0
    MayongiAtualizacao.gravar(e)
    let fm = FileManager.default
    for nome in (try? fm.contentsOfDirectory(atPath: MayongiAtualizacao.pasta.path)) ?? [] where nome != esperado {
      var d: ObjCBool = false
      let url = MayongiAtualizacao.pasta.appendingPathComponent(nome)
      if fm.fileExists(atPath: url.path, isDirectory: &d), d.boolValue { try? fm.removeItem(at: url) }
    }
    resolve(true)
  }

  /** Volta ao bundle da loja no proximo arranque (a gestao desligou as atualizacoes). */
  @objc func voltarAoOriginal(_ resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    MayongiAtualizacao.trinco.lock()
    defer { MayongiAtualizacao.trinco.unlock() }
    var e = MayongiAtualizacao.ler()
    let pendente = e["pendente"] as? String
    if pendente != nil && pendente != MayongiAtualizacao.EMBUTIDA {
      try? FileManager.default.removeItem(at: MayongiAtualizacao.pasta.appendingPathComponent(pendente!))
    }
    if e["actual"] is String {
      e["pendente"] = MayongiAtualizacao.EMBUTIDA
    } else if pendente != nil {
      e["pendente"] = NSNull()
    } else {
      resolve(false)
      return
    }
    e["tentativas"] = 0
    MayongiAtualizacao.gravar(e)
    resolve(true)
  }

  /** Descarrega e confere; fica pendente para o proximo arranque. "pronta", "ja", "falhada" ou "ocupado". */
  @objc func descarregar(_ base: String, manifesto: String, assinatura: String,
                         resolver resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    MayongiAtualizacao.trinco.lock()
    if MayongiAtualizacao.aDescarregar {
      MayongiAtualizacao.trinco.unlock()
      resolve("ocupado")
      return
    }
    MayongiAtualizacao.aDescarregar = true
    MayongiAtualizacao.trinco.unlock()
    DispatchQueue.global(qos: .utility).async {
      defer {
        MayongiAtualizacao.trinco.lock()
        MayongiAtualizacao.aDescarregar = false
        MayongiAtualizacao.trinco.unlock()
      }
      do {
        resolve(try MayongiAtualizacao.descarregar(base: base, manifesto: manifesto, assinatura: assinatura))
      } catch {
        reject("descarregar", "\(error)", error)
      }
    }
  }

  // ------------------------------------------------------------------ por dentro

  struct Falha: Error, CustomStringConvertible {
    let description: String
    init(_ d: String) { description = d }
  }

  private static func descarregar(base: String, manifesto: String, assinatura: String) throws -> String {
    guard assinaturaValida(manifesto, assinatura),
          let m = try JSONSerialization.jsonObject(with: Data(manifesto.utf8)) as? [String: Any] else {
      throw Falha("assinatura invalida")
    }
    guard (m["app"] as? String ?? APP_OMISSAO) == app else { throw Falha("esta atualizacao e de outra app") }
    guard let id = m["id"] as? String, bate(ID, id),
          m["plataforma"] as? String == "ios", m["nativa"] as? Int == nativa, id.hasPrefix("ios-\(nativa)-"),
          m["principal"] as? String == PRINCIPAL,
          let lista = m["ficheiros"] as? [[String: Any]] else {
      throw Falha("esta atualizacao nao e para esta app")
    }
    trinco.lock()
    var e0 = ler()
    let pendente0 = e0["pendente"] as? String
    if id == pendente0 { trinco.unlock(); return "ja" }
    if id == e0["actual"] as? String {
      // A gestao voltou a por a que ja esta a correr: desfaz a troca que estava marcada.
      if let p = pendente0 {
        if p != EMBUTIDA { try? FileManager.default.removeItem(at: pasta.appendingPathComponent(p)) }
        e0["pendente"] = NSNull()
        e0["tentativas"] = 0
        gravar(e0)
      }
      trinco.unlock()
      return "ja"
    }
    trinco.unlock()
    if (e0["falhadas"] as? [String] ?? []).contains(id) { return "falhada" }

    let fm = FileManager.default
    let parcial = pasta.appendingPathComponent("\(id).parcial", isDirectory: true)
    try? fm.removeItem(at: parcial)
    try fm.createDirectory(at: parcial, withIntermediateDirectories: true)
    for f in lista {
      guard let caminho = f["caminho"] as? String, bate(CAMINHO, caminho),
            let tamanho = f["tamanho"] as? Int, let sha = f["sha256"] as? String else {
        throw Falha("ficheiro invalido no manifesto")
      }
      let destino = parcial.appendingPathComponent(caminho)
      guard destino.standardizedFileURL.path.hasPrefix(parcial.standardizedFileURL.path + "/") else { throw Falha("caminho fora da pasta") }
      try fm.createDirectory(at: destino.deletingLastPathComponent(), withIntermediateDirectories: true)
      let enc = caminho.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? caminho
      guard let url = URL(string: base + enc) else { throw Falha("endereco invalido") }
      let dados = try baixar(url)
      let hex = SHA256.hash(data: dados).map { String(format: "%02x", $0) }.joined()
      guard dados.count == tamanho, hex == sha else { throw Falha("\(caminho) diferente do assinado") }
      try dados.write(to: destino, options: .atomic)
    }
    let final = pasta.appendingPathComponent(id, isDirectory: true)
    try? fm.removeItem(at: final)
    try fm.moveItem(at: parcial, to: final)

    trinco.lock()
    defer { trinco.unlock() }
    var e = ler()
    if let antes = e["pendente"] as? String, antes != EMBUTIDA, antes != id {
      try? fm.removeItem(at: pasta.appendingPathComponent(antes))
    }
    e["pendente"] = id
    e["tentativas"] = 0
    gravar(e)
    return "pronta"
  }

  private static func baixar(_ url: URL) throws -> Data {
    var pedido = URLRequest(url: url)
    pedido.timeoutInterval = 60
    let sinal = DispatchSemaphore(value: 0)
    var resultado: Result<Data, Error> = .failure(Falha("sem resposta"))
    URLSession.shared.dataTask(with: pedido) { dados, resposta, erro in
      if let erro = erro {
        resultado = .failure(erro)
      } else if let http = resposta as? HTTPURLResponse, http.statusCode != 200 {
        resultado = .failure(Falha("HTTP \(http.statusCode) em \(url)"))
      } else {
        resultado = .success(dados ?? Data())
      }
      sinal.signal()
    }.resume()
    sinal.wait()
    return try resultado.get()
  }

  private static func assinaturaValida(_ manifesto: String, _ assinatura: String) -> Bool {
    guard let publica = CHAVES[app], let der = Data(base64Encoded: publica),
          let chave = try? P256.Signing.PublicKey(derRepresentation: der),
          let sigDados = Data(base64Encoded: assinatura),
          let sig = try? P256.Signing.ECDSASignature(derRepresentation: sigDados) else { return false }
    return chave.isValidSignature(sig, for: Data(manifesto.utf8))
  }

  private static func ouNulo(_ s: String?) -> Any {
    if let s = s { return s }
    return NSNull()
  }

  private static func bate(_ re: NSRegularExpression, _ s: String) -> Bool {
    re.firstMatch(in: s, range: NSRange(s.startIndex..., in: s)) != nil
  }

  private static func ler() -> [String: Any] {
    let f = pasta.appendingPathComponent("estado.json")
    guard let d = try? Data(contentsOf: f),
          var e = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any] else { return ["falhadas": [String]()] }
    if e["falhadas"] == nil { e["falhadas"] = [String]() }
    return e
  }

  private static func gravar(_ e: [String: Any]) {
    let fm = FileManager.default
    var dir = pasta
    if !fm.fileExists(atPath: dir.path) {
      try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
      // Nao vai para o iCloud: volta a descarregar-se se for preciso.
      var v = URLResourceValues()
      v.isExcludedFromBackup = true
      try? dir.setResourceValues(v)
    }
    if let d = try? JSONSerialization.data(withJSONObject: e) {
      try? d.write(to: pasta.appendingPathComponent("estado.json"), options: .atomic)
    }
  }
}
