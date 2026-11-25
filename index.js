import { registerRootComponent } from 'expo';

import { createElement, useEffect } from 'react';
import { AppState } from 'react-native';

import App from './App';
import { confirmarArranque, verificarAtualizacao } from './utils/atualizacao';

// Atualizacoes sem loja: confirmar logo que a raiz monta (senao o nativo volta atras no proximo arranque)
// e perguntar ao servidor se ha uma nova, ao abrir e ao voltar a app.
function Raiz() {
  useEffect(() => {
    void confirmarArranque().then(() => verificarAtualizacao(true));
    const s = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') void verificarAtualizacao();
    });
    return () => s.remove();
  }, []);
  return createElement(App);
}

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(Raiz);
