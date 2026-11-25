// GERADO por distribuicao/atualizacao/kit/instalar.mjs do Nduta (app «docusafe»). Nao editar aqui: mudar o original e voltar a gerar.
package ao.mayongi.docusafe

import android.content.Context
import android.util.Base64
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.security.KeyFactory
import java.security.MessageDigest
import java.security.Signature
import java.security.spec.X509EncodedKeySpec
import java.util.concurrent.atomic.AtomicBoolean
import org.json.JSONArray
import org.json.JSONObject

/**
 * Atualizacoes sem loja (1.6.4): o JavaScript e as imagens podem vir do servidor em vez de virem da Play.
 *
 * Em filesDir/atualizacoes/ ficam as pastas de cada atualizacao (o nome e o id) e o estado.json:
 *   build       o versionCode que escreveu o estado; se a app vier da loja com outro, tudo se apaga
 *   actual      a atualizacao em uso (null = o bundle que veio da loja)
 *   pendente    descarregada e por estrear (ou "embutida": voltar ao da loja no proximo arranque)
 *   tentativas  arranques com a pendente sem o JavaScript confirmar; ao 2.o volta-se atras sozinho
 *   falhadas    ids que nao arrancaram: nao se descarregam outra vez
 *
 * So se aceita um manifesto assinado com a chave da Mayongi (a privada so existe no Mac), e cada
 * ficheiro tem de ter o tamanho e o SHA-256 que o manifesto assinado diz. O mesmo existe no iOS
 * (MayongiAtualizacao.swift) e no servidor (AtualizacaoService.php).
 */
object Atualizacoes {
  const val EMBUTIDA = "embutida"
  private const val PRINCIPAL = "index.android.bundle"
  /** A app de sempre: os manifestos dela nao trazem «app». */
  const val APP_OMISSAO = "nduta"

  /** Uma chave por app (BuildConfig.MAYONGI_APP diz qual e esta): a do Nduta nao assina para a Nduta VIP, nem ao contrario. */
  private val CHAVES = mapOf(
      "docusafe" to "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEC/xbvf4PyhVhuA54iGUTFV+2d07qWasPJj2FVIFEGA6Wb4vTNifHIQH77pT2W/P4q6hNrxZS6zCeqshaJSld7Q==",
  )
  private val ID = Regex("^android-([1-9][0-9]{0,3})-[0-9]{14}$")
  private val CAMINHO = Regex("^[A-Za-z0-9_@][A-Za-z0-9_.@-]*(/[A-Za-z0-9_@][A-Za-z0-9_.@-]*)*$")

  private val trinco = Any()
  private var escolhido = false
  private var caminhoEmUso: String? = null

  /** O id que este processo esta a correr (null = o da loja). */
  @Volatile var emUso: String? = null
    private set

  fun pasta(ctx: Context): File = File(ctx.filesDir, "atualizacoes")

  /**
   * Chamado uma vez, quando o React arranca: o bundle a usar, ou null para o da loja.
   * Nunca deixa a app sem arrancar: qualquer problema aqui da o da loja.
   */
  fun ficheiroBundle(ctx: Context): String? = synchronized(trinco) {
    if (escolhido) return caminhoEmUso
    escolhido = true
    try {
      val dir = pasta(ctx)
      var e = ler(ctx)
      if (e.optInt("build", -1) != BuildConfig.VERSION_CODE) {
        // Veio da loja uma versao nova (ou e o primeiro arranque): o que estava descarregado era para a outra.
        dir.deleteRecursively()
        e = JSONObject().put("build", BuildConfig.VERSION_CODE).put("falhadas", JSONArray())
        gravar(ctx, e)
      }
      val pendente = texto(e, "pendente")
      if (pendente != null) {
        if (e.optInt("tentativas", 0) >= 1) {
          // Ja arrancou com ela e o JavaScript nunca confirmou: volta ao que estava.
          if (pendente != EMBUTIDA) {
            e.getJSONArray("falhadas").put(pendente)
            File(dir, pendente).deleteRecursively()
          }
          e.put("pendente", JSONObject.NULL).put("tentativas", 0)
          gravar(ctx, e)
        } else if (pendente == EMBUTIDA) {
          e.put("tentativas", 1)
          gravar(ctx, e)
          return null
        } else {
          val f = File(File(dir, pendente), PRINCIPAL)
          if (f.isFile) {
            e.put("tentativas", 1)
            gravar(ctx, e)
            emUso = pendente
            caminhoEmUso = f.absolutePath
            return caminhoEmUso
          }
          e.put("pendente", JSONObject.NULL).put("tentativas", 0)
          gravar(ctx, e)
        }
      }
      val actual = texto(e, "actual") ?: return null
      val f = File(File(dir, actual), PRINCIPAL)
      if (!f.isFile) {
        e.put("actual", JSONObject.NULL)
        gravar(ctx, e)
        return null
      }
      emUso = actual
      caminhoEmUso = f.absolutePath
      caminhoEmUso
    } catch (t: Throwable) {
      emUso = null
      caminhoEmUso = null
      null
    }
  }

  /** O JavaScript arrancou bem: a pendente passa a actual e as outras pastas vao-se. */
  fun confirmar(ctx: Context): Boolean = synchronized(trinco) {
    val e = ler(ctx)
    val pendente = texto(e, "pendente") ?: return false
    if (e.optInt("tentativas", 0) < 1) return false
    val esperado = if (pendente == EMBUTIDA) null else pendente
    if (emUso != esperado) return false
    e.put("actual", esperado ?: JSONObject.NULL).put("pendente", JSONObject.NULL).put("tentativas", 0)
    gravar(ctx, e)
    limpar(ctx, esperado)
    true
  }

  /** Volta ao bundle da loja no proximo arranque (a gestao desligou as atualizacoes). */
  fun voltarAoOriginal(ctx: Context): Boolean = synchronized(trinco) {
    val e = ler(ctx)
    val pendente = texto(e, "pendente")
    if (texto(e, "actual") != null) {
      if (pendente != null && pendente != EMBUTIDA) File(pasta(ctx), pendente).deleteRecursively()
      e.put("pendente", EMBUTIDA).put("tentativas", 0)
    } else if (pendente != null) {
      if (pendente != EMBUTIDA) File(pasta(ctx), pendente).deleteRecursively()
      e.put("pendente", JSONObject.NULL).put("tentativas", 0)
    } else {
      return false
    }
    gravar(ctx, e)
    true
  }

  /**
   * Descarrega e confere a atualizacao do manifesto; fica pendente para o proximo arranque.
   * Devolve "pronta", "ja" (ja a tem ou ja esta pendente) ou "falhada" (nao arrancou antes).
   */
  fun descarregar(ctx: Context, base: String, manifesto: String, assinatura: String): String {
    if (!assinaturaValida(manifesto, assinatura)) throw IllegalArgumentException("assinatura invalida")
    val m = JSONObject(manifesto)
    if (m.optString("app", APP_OMISSAO) != BuildConfig.MAYONGI_APP) throw IllegalArgumentException("esta atualizacao e de outra app")
    val id = m.getString("id")
    val p = ID.matchEntire(id) ?: throw IllegalArgumentException("id invalido")
    if (m.getString("plataforma") != "android" || m.getInt("nativa") != BuildConfig.MAYONGI_NATIVA ||
        p.groupValues[1].toInt() != BuildConfig.MAYONGI_NATIVA || m.getString("principal") != PRINCIPAL) {
      throw IllegalArgumentException("esta atualizacao nao e para esta app")
    }
    synchronized(trinco) {
      val e = ler(ctx)
      val pendente = texto(e, "pendente")
      if (id == pendente) return "ja"
      if (id == texto(e, "actual")) {
        // A gestao voltou a por a que ja esta a correr: desfaz a troca que estava marcada.
        if (pendente != null) {
          if (pendente != EMBUTIDA) File(pasta(ctx), pendente).deleteRecursively()
          e.put("pendente", JSONObject.NULL).put("tentativas", 0)
          gravar(ctx, e)
        }
        return "ja"
      }
      val falhadas = e.optJSONArray("falhadas") ?: JSONArray()
      for (i in 0 until falhadas.length()) if (falhadas.optString(i) == id) return "falhada"
    }
    val dir = pasta(ctx)
    val parcial = File(dir, "$id.parcial")
    parcial.deleteRecursively()
    parcial.mkdirs()
    val lista = m.getJSONArray("ficheiros")
    for (i in 0 until lista.length()) {
      val f = lista.getJSONObject(i)
      val caminho = f.getString("caminho")
      if (!CAMINHO.matches(caminho)) throw IllegalArgumentException("caminho invalido: $caminho")
      val destino = File(parcial, caminho)
      if (!destino.canonicalPath.startsWith(parcial.canonicalPath + File.separator)) throw IllegalArgumentException("caminho fora da pasta")
      destino.parentFile?.mkdirs()
      baixar(base + URLEncoder.encode(caminho, "UTF-8"), destino, f.getLong("tamanho"), f.getString("sha256"))
    }
    val final = File(dir, id)
    final.deleteRecursively()
    if (!parcial.renameTo(final)) throw IllegalStateException("nao foi possivel guardar")
    synchronized(trinco) {
      val e = ler(ctx)
      val antes = texto(e, "pendente")
      if (antes != null && antes != EMBUTIDA && antes != id) File(dir, antes).deleteRecursively()
      e.put("pendente", id).put("tentativas", 0)
      gravar(ctx, e)
    }
    return "pronta"
  }

  fun estado(ctx: Context): JSONObject = synchronized(trinco) {
    val e = ler(ctx)
    JSONObject()
        .put("app", BuildConfig.MAYONGI_APP)
        .put("nativa", BuildConfig.MAYONGI_NATIVA)
        .put("build", BuildConfig.VERSION_CODE)
        .put("actual", e.opt("actual") ?: JSONObject.NULL)
        .put("pendente", e.opt("pendente") ?: JSONObject.NULL)
        .put("emUso", emUso ?: JSONObject.NULL)
        .put("falhadas", e.optJSONArray("falhadas") ?: JSONArray())
  }

  // ------------------------------------------------------------------ por dentro

  private fun assinaturaValida(manifesto: String, assinatura: String): Boolean = try {
    val publica = CHAVES[BuildConfig.MAYONGI_APP] ?: throw IllegalStateException("app sem chave")
    val chave = KeyFactory.getInstance("EC").generatePublic(X509EncodedKeySpec(Base64.decode(publica, Base64.DEFAULT)))
    val s = Signature.getInstance("SHA256withECDSA")
    s.initVerify(chave)
    s.update(manifesto.toByteArray(Charsets.UTF_8))
    s.verify(Base64.decode(assinatura, Base64.DEFAULT))
  } catch (t: Throwable) {
    false
  }

  private fun baixar(url: String, destino: File, tamanho: Long, sha256: String) {
    val ligacao = URL(url).openConnection() as HttpURLConnection
    ligacao.connectTimeout = 20_000
    ligacao.readTimeout = 60_000
    try {
      if (ligacao.responseCode != 200) throw IllegalStateException("HTTP ${ligacao.responseCode} em $url")
      val resumo = MessageDigest.getInstance("SHA-256")
      var total = 0L
      ligacao.inputStream.use { entrada ->
        destino.outputStream().use { saida ->
          val buf = ByteArray(64 * 1024)
          while (true) {
            val n = entrada.read(buf)
            if (n < 0) break
            total += n
            if (total > tamanho) throw IllegalStateException("maior do que o assinado")
            resumo.update(buf, 0, n)
            saida.write(buf, 0, n)
          }
        }
      }
      val hex = resumo.digest().joinToString("") { "%02x".format(it) }
      if (total != tamanho || hex != sha256) throw IllegalStateException("ficheiro diferente do assinado")
    } finally {
      ligacao.disconnect()
    }
  }

  /** Apaga as pastas de atualizacoes que nao sao a actual. */
  private fun limpar(ctx: Context, manter: String?) {
    pasta(ctx).listFiles()?.forEach { f ->
      if (f.isDirectory && f.name != manter) f.deleteRecursively()
    }
  }

  private fun ler(ctx: Context): JSONObject = try {
    val f = File(pasta(ctx), "estado.json")
    val e = if (f.isFile) JSONObject(f.readText()) else JSONObject()
    if (!e.has("falhadas")) e.put("falhadas", JSONArray())
    e
  } catch (t: Throwable) {
    JSONObject().put("falhadas", JSONArray())
  }

  private fun gravar(ctx: Context, e: JSONObject) {
    val dir = pasta(ctx)
    dir.mkdirs()
    val tmp = File(dir, "estado.json.tmp")
    tmp.writeText(e.toString())
    tmp.renameTo(File(dir, "estado.json"))
  }

  private fun texto(e: JSONObject, chave: String): String? =
      if (e.isNull(chave)) null else e.optString(chave).ifEmpty { null }
}

/** O lado JavaScript (src/atualizacao.ts). */
class MayongiAtualizacaoModule(contexto: ReactApplicationContext) : ReactContextBaseJavaModule(contexto) {
  private val aDescarregar = AtomicBoolean(false)

  override fun getName(): String = "MayongiAtualizacao"

  override fun getConstants(): Map<String, Any> =
      mapOf("nativa" to BuildConfig.MAYONGI_NATIVA, "build" to BuildConfig.VERSION_CODE, "app" to BuildConfig.MAYONGI_APP)

  @ReactMethod
  fun estado(promise: Promise) {
    try {
      promise.resolve(paraMapa(Atualizacoes.estado(reactApplicationContext)))
    } catch (t: Throwable) {
      promise.reject("estado", t.message, t)
    }
  }

  @ReactMethod
  fun confirmar(promise: Promise) {
    try {
      promise.resolve(Atualizacoes.confirmar(reactApplicationContext))
    } catch (t: Throwable) {
      promise.reject("confirmar", t.message, t)
    }
  }

  @ReactMethod
  fun voltarAoOriginal(promise: Promise) {
    try {
      promise.resolve(Atualizacoes.voltarAoOriginal(reactApplicationContext))
    } catch (t: Throwable) {
      promise.reject("voltar", t.message, t)
    }
  }

  @ReactMethod
  fun descarregar(base: String, manifesto: String, assinatura: String, promise: Promise) {
    if (!aDescarregar.compareAndSet(false, true)) {
      promise.resolve("ocupado")
      return
    }
    Thread {
      try {
        promise.resolve(Atualizacoes.descarregar(reactApplicationContext, base, manifesto, assinatura))
      } catch (t: Throwable) {
        promise.reject("descarregar", t.message, t)
      } finally {
        aDescarregar.set(false)
      }
    }.start()
  }

  private fun paraMapa(o: JSONObject) = Arguments.createMap().apply {
    putString("app", o.getString("app"))
    putInt("nativa", o.getInt("nativa"))
    putInt("build", o.getInt("build"))
    if (o.isNull("actual")) putNull("actual") else putString("actual", o.getString("actual"))
    if (o.isNull("pendente")) putNull("pendente") else putString("pendente", o.getString("pendente"))
    if (o.isNull("emUso")) putNull("emUso") else putString("emUso", o.getString("emUso"))
    val f = Arguments.createArray()
    val lista = o.getJSONArray("falhadas")
    for (i in 0 until lista.length()) f.pushString(lista.getString(i))
    putArray("falhadas", f)
  }
}

/** Para o MainApplication: add(MayongiAtualizacaoPackage()). */
class MayongiAtualizacaoPackage : ReactPackage {
  override fun createNativeModules(contexto: ReactApplicationContext): List<NativeModule> =
      listOf(MayongiAtualizacaoModule(contexto))

  override fun createViewManagers(contexto: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
