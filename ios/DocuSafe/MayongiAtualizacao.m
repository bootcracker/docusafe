// GERADO por distribuicao/atualizacao/kit/instalar.mjs do Nduta (app «docusafe»). Nao editar aqui: mudar o original e voltar a gerar.
/*
 * A ponte do MayongiAtualizacao.swift para o JavaScript (src/atualizacao.ts).
 * O mesmo modulo existe no Android (MayongiAtualizacao.kt).
 */

#import <React/RCTBridgeModule.h>

@interface RCT_EXTERN_MODULE(MayongiAtualizacao, NSObject)

RCT_EXTERN_METHOD(estado:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(confirmar:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(voltarAoOriginal:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(descarregar:(NSString *)base
                  manifesto:(NSString *)manifesto
                  assinatura:(NSString *)assinatura
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

@end
