# Demo local do editor de publicação no Instagram

Execute na raiz do repositório, com as dependências já instaladas:

```powershell
node node_modules/vite/bin/vite.js --config scripts/demo-instagram/vite.config.mts
```

Abra http://127.0.0.1:4178.

A demo usa `InstagramPostEditor`, o tema MUI e as traduções reais do projeto.
Não depende do banco, S3 ou de uma conta Instagram. Não publica nem salva dados.
O servidor escuta somente em loopback e pode ser encerrado com Ctrl+C.

As três imagens de exemplo são geradas em memória a partir de
`apps/web/public/maintenance/kitchen-leak-attachments.png`, em paisagem, retrato e quadrado.
São amostras visuais; não representam fotos de um imóvel real.
O tema é o mesmo do app; a fonte usa Roboto, quando instalada, ou Arial como alternativa local.

## Conferir

1. Veja o aviso logo abaixo das fotos, antes da legenda, sem resolução em pixels.
2. Compare as miniaturas com as imagens originais pelo botão de comparação.
3. Clique em Editar enquadramento. Veja a foto inteira com a moldura e as áreas externas escurecidas.
   Arraste o centro da moldura para mover o recorte e os quatro cantos para ajustar seu tamanho.
   Use as setas do teclado no centro ou nos cantos para ajustar sem arrastar.
4. Aplique o enquadramento e veja a miniatura atualizada. Cancelar descarta o rascunho.
5. Reordene as fotos e reabra o ajuste: o enquadramento acompanha a foto. Durante a edição, a reordenação fica bloqueada.
   A primeira foto selecionada define o formato do conjunto. Ao trocar ou desmarcar
   a primeira foto, todas as prévias assumem o novo formato, dentro dos limites do Instagram.
6. Selecione, desmarque fotos e edite a legenda.
7. Troque o idioma entre português, inglês e espanhol.
8. Abra a visualização de celular, com viewport próprio de até 390 px.

O editor no celular tem estado independente. Trocar o idioma remonta essa prévia.
O texto auxiliar da demo está em português; o editor usa o idioma selecionado.
A demo verifica a interface. Os testes de `S3InstagramMedia` verificam o JPEG preparado
e as chamadas ao storage, incluindo posição escolhida, zoom e orientação EXIF,
usando mocks sem acessar serviços externos. O fluxo real precisa da migration
`20261201120000_instagram_photo_crops`, ainda não aplicada por esta tarefa.
