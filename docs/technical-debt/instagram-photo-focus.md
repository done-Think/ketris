# Instagram: ponto de foco por foto

Status: implementado localmente para revisão. Aplicação da migration e validação
de persistência em banco real pendentes de autorização separada.

## Problema

O enquadramento quadrado central pode remover elementos importantes do imóvel.
Uma foto 16:9 perde cerca de 44% da largura; uma foto 4:3 perde 25%.
Fotos em retrato também perdem conteúdo nas bordas superior e inferior.

## Implementação

O botão Editar enquadramento ativa uma moldura na própria foto. O centro move
o recorte e os quatro cantos ajustam seu tamanho, com suporte a toque e teclado.
O recorte permanece quadrado. A publicação salva as coordenadas por URL no JSON
para o processamento posterior.
Prévia e backend compartilham a geometria do recorte e preservam os arquivos originais.

## Critérios de aceite

- O usuário pode ajustar o foco individualmente em fotos de paisagem, retrato e quadradas.
- A ordem e a seleção das fotos continuam funcionando com os ajustes de foco.
- A prévia e a imagem publicada usam o mesmo recorte, inclusive após orientação EXIF.
- A preparação escreve apenas cópias derivadas; não sobrescreve os originais.
- Fotos sem foco definido mantêm o recorte central quadrado atual.
- Não usar `sharp.attention` nem outro recorte automático que divirja da prévia.
- Incluir testes de correspondência entre prévia e imagem preparada.

## Dependência de integração

O PR dos ajustes do recorte central está empilhado no
[#279](https://github.com/done-Think/ketris/pull/279) e só deve entrar depois dele.
Esta task não altera esse encadeamento.
