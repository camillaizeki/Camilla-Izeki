# Instruções do projeto Renova.AI

## Documentação sempre atualizada (obrigatório)

Toda alteração que mude comportamento, regra de negócio, API, banco de dados, tela, integração, configuração, segurança ou operação **deve atualizar a documentação em `docs/` no mesmo commit / pull request**, sem precisar de pedido.

- Siga o padrão em `docs/PADRAO-DOCUMENTACAO.md` e a seção "Manutenção desta documentação" de `docs/README.md` (tabela "Mudou… / Atualize").
- Se a skill `documentacao-renova` estiver disponível, use-a para fazer a atualização.
- Mantenha os identificadores (OB, F, RF, RNF, RI, RN, DA, S, D): números novos continuam a sequência; itens removidos ficam marcados como "Removido", nunca renumerados.
- `testes/documentacao.test.js` confere parte disso sozinho. Se falhar, corrija o documento, nunca o teste para fazê-lo passar.
- Depois do merge, regrave as cópias dos documentos alterados no projeto do Claude (`5-documentacao-tecnica/`) e atualize `claude/00-indice.md`.
- Não espere pedido nem pergunta: antes de encerrar cada tarefa, confira se algo que foi dito, decidido ou feito deixou algum documento desatualizado e corrija.
- Ao final, informe quais documentos foram atualizados.

## Regras de trabalho

- Há clientes usando o app: **nunca apague dados do banco**. Mudanças de estrutura só acrescentam tabelas/colunas, com nova versão em `CONVERSOES` (`lib/banco.js`) e ajuste de `testes/migracao.test.js`.
- Rode `npm test` antes de publicar e confira as telas afetadas com `node testes/servidor-local.js`.
- O merge na `main` publica automaticamente na Cloudflare: trabalhe em branch e pull request.
