// Corre o codigo da app no Node: troca o que so existe no telemovel e resolve imports sem extensao.
import {existsSync} from "node:fs";
import {registerHooks} from "node:module";
import {fileURLToPath} from "node:url";

const falso = new URL("./async-storage-falso.mjs", import.meta.url).href;
const vazio = "data:text/javascript,export {};";

registerHooks({
  resolve(especificador, contexto, seguinte) {
    if (especificador === "@react-native-async-storage/async-storage") {
      return {url: falso, shortCircuit: true};
    }
    if (especificador === "react-native-get-random-values") {
      return {url: vazio, shortCircuit: true};
    }
    if (especificador.startsWith(".") && contexto.parentURL?.startsWith("file:")) {
      const comTs = new URL(especificador + ".ts", contexto.parentURL);
      if (existsSync(fileURLToPath(comTs))) {
        return {url: comTs.href, shortCircuit: true};
      }
    }
    return seguinte(especificador, contexto);
  },
});
