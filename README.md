# Etiquetas ZPL para Paperclip

Visualiza e edita etiquetas ZPL (Zebra) dos projetos e das tarefas.

- **Página Etiquetas ZPL** (`/etiquetas`): arquivos `.zpl` da pasta principal de cada projeto, inclusive os ignorados pelo git. Mostra os 200 mais recentes; a busca cobre todos.
- **Colar ZPL**: texto avulso, guardado só no navegador até ser salvo no projeto ou na tarefa.
- **Aba Etiquetas ZPL na tarefa**: blocos `zpl` dos documentos. Salvar cria uma nova revisão.
- **Pelo desenho**: arrastar, setas (Shift anda 10), texto, medidas, rotação, adicionar, duplicar e remover.
- **Pelo código**: sugestões ao digitar `^`, explicação ao parar o mouse e verificação de erros.
- Exporta PNG.

## Como funciona

- O desenho é feito no navegador por `zpl-renderer-js` (Zebrash em WebAssembly). Nada é enviado a serviços externos.
- O renderizador ignora `^SN` e `^CI27`; `forRenderer` troca por equivalentes só na prévia.
- A codificação (UTF-8 ou Latin-1) e as quebras de linha do arquivo são mantidas ao salvar.
- Se o arquivo ou documento mudou depois de aberto, o salvamento para e pede uma decisão.

## Limites

- A prévia é uma aproximação: fontes e imagens gravadas na impressora não aparecem. Confirme no papel.
- Não imprime. Salvar altera o arquivo no disco, sem commit nem push.
- Agentes não salvam por aqui.
- Com `^CC`, `^CD`, `^CT` ou `^MU` em outra unidade, só edição pelo código.

## Desenvolvimento

    npm install && npm run typecheck && npm run build && npm test
    node test/browser.mjs <pasta-saida> pagina            # interface em Chrome, parte 1
    node test/browser.mjs <pasta-saida> extras            # interface em Chrome, parte 2
    node test/browser.mjs <pasta-saida> reais <arquivos>  # abre cópias de etiquetas reais
    node test/corpus.mjs <pasta> [parte/total]            # confere etiquetas reais sem gravar

Instalar: `POST /api/plugins/install {"packageName":"<pasta>","isLocalPath":true}`. Recarregar após build: `POST /api/plugins/<id>/upgrade`.
