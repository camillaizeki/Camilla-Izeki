# Documentação do Renova.AI

Documentação integrada de negócio, requisitos, arquitetura e operação do **Renova.AI**, app para personal trainers controlarem alunos e mensalidades sem "cara de cobrança". Produzida a partir da análise integral do código (dezembro de 2026, banco na versão 17) e mantida a cada mudança — veja [Manutenção desta documentação](#manutenção-desta-documentação).

> **Legenda usada em todos os documentos:** **[C]** comprovado no código · **[I]** inferido · **[V]** precisa de validação com o negócio.

## Índice

| # | Documento | Para quem | Conteúdo |
|---|---|---|---|
| 01 | [Visão de negócio](01-visao-negocio.md) | todos | problema, objetivos (OB), público, atores, processos, escopo, indicadores |
| 02 | [Funcionalidades](02-funcionalidades.md) | negócio, analistas | F01–F28 com fluxos, exceções, regras e componentes |
| 03 | [Requisitos](03-requisitos.md) | analistas, devs | RF, RNF, RI, implícitos e lacunas |
| 04 | [Regras de negócio](04-regras-negocio.md) | negócio, devs | RN-01–RN-56 com implementação e teste |
| 05 | [Matriz de rastreabilidade](05-matriz-rastreabilidade.md) | analistas, devs | objetivo → funcionalidade → requisito → regra → código → teste; análise de impacto |
| 06 | [Arquitetura de software](06-arquitetura-software.md) | arquitetos, devs | AS-IS, tecnologias, diagramas C4, sequência, implantação, modelo de dados, decisões |
| 07 | [Documentação técnica](07-documentacao-tecnica.md) | devs | módulos, funções, esquema do banco, como implementar com segurança |
| 08 | [APIs e integrações](08-apis-integracoes.md) | devs | todos os endpoints, exemplos JSON, códigos, integrações externas |
| 09 | [Inteligência artificial](09-inteligencia-artificial.md) | devs, gestão | IA de texto, leitura de comprovantes, probabilístico × determinístico |
| 10 | [Manual do usuário](10-manual-usuario.md) | personal, aluno, administração | passo a passo, cenários, erros, perguntas frequentes |
| 11 | [Instalação e operação](11-instalacao-operacao.md) | devs, operação | ambiente, segredos, deploy, monitoramento, recuperação |
| 12 | [Testes e qualidade](12-testes-qualidade.md) | devs, QA | testes existentes, cobertura, lacunas, critérios |
| 13 | [Segurança e governança](13-seguranca-governanca.md) | gestão, devs | dados, LGPD, acesso, auditoria, riscos |
| 14 | [Diagnóstico e recomendações](14-diagnostico-recomendacoes.md) | gestão, arquitetos | débitos, riscos, TO-BE, prioridades |
| 15 | [Glossário](15-glossario.md) | todos | termos de negócio e técnicos, siglas |
| — | [Padrão de documentação](PADRAO-DOCUMENTACAO.md) | quem mantém | especificação que esta documentação segue |

## Por onde começar

- **Gestor ou sócio:** [01](01-visao-negocio.md) → [14](14-diagnostico-recomendacoes.md) → [13](13-seguranca-governanca.md).
- **Personal ou suporte:** [10 Manual do usuário](10-manual-usuario.md).
- **Novo desenvolvedor:** [06](06-arquitetura-software.md) → [11](11-instalacao-operacao.md) (rodar local) → [07](07-documentacao-tecnica.md) → [04](04-regras-negocio.md) → [05](05-matriz-rastreabilidade.md) → [12](12-testes-qualidade.md).
- **Mudar uma regra:** ache o `RN-xx` em [04](04-regras-negocio.md), veja o impacto em [05 §5.2](05-matriz-rastreabilidade.md#52-análise-de-impacto-por-componente).

## Identificadores e referências cruzadas

| Prefixo | Onde é definido | Exemplo |
|---|---|---|
| OB-xx | [01 §1.3](01-visao-negocio.md#13-objetivos) | OB-01 controle de mensalidades |
| Fxx | [02](02-funcionalidades.md) | [F13 Leitura de comprovantes](02-funcionalidades.md#f13) |
| RF-xx, RNF-xx, RI-xx | [03](03-requisitos.md) | RF-21 baixa por comprovante |
| RN-xx | [04](04-regras-negocio.md) | RN-47 comprovante só por hash |
| DA-xx | [06 §6.12](06-arquitetura-software.md#612-decisões-arquiteturais-identificadas) | DA-07 OCR no celular |
| S-xx | [13 §13.7](13-seguranca-governanca.md#137-vulnerabilidades-e-riscos-identificados) | S-01 limite de tentativas |
| D-xx | [14](14-diagnostico-recomendacoes.md) | D-01 testes de tela |

## Manutenção desta documentação

**Regra do projeto:** toda alteração que mude comportamento, regra de negócio, API, banco de dados, tela, integração, configuração, segurança ou operação **atualiza esta documentação no mesmo pull request**, seguindo o [padrão](PADRAO-DOCUMENTACAO.md). A regra também está no `CLAUDE.md` da raiz do repositório.

**O que atualizar, conforme a mudança:**

| Mudou… | Atualize |
|---|---|
| Regra de cálculo, validação ou limite | [04](04-regras-negocio.md) (RN), [03](03-requisitos.md) (RF), [05](05-matriz-rastreabilidade.md), [12](12-testes-qualidade.md) |
| Funcionalidade nova ou fluxo de tela | [02](02-funcionalidades.md), [10](10-manual-usuario.md), [03](03-requisitos.md), [05](05-matriz-rastreabilidade.md) |
| Rota, corpo ou resposta da API | [08](08-apis-integracoes.md), [07](07-documentacao-tecnica.md) |
| Tabela ou coluna do banco / nova versão em `CONVERSOES` | [07 §7.1](07-documentacao-tecnica.md#71-libbancojs--estrutura-do-banco), [06 §6.4.10](06-arquitetura-software.md#6410-modelo-de-dados), versão citada neste README |
| Integração, segredo ou variável | [08 §8.3](08-apis-integracoes.md#83-integrações-externas), [11 §11.4](11-instalacao-operacao.md#114-variáveis-de-ambiente-e-segredos) |
| IA (modelos, prompts) ou leitura de comprovantes | [09](09-inteligencia-artificial.md) |
| Dados pessoais, consentimento, retenção, acesso | [13](13-seguranca-governanca.md) e, se for o caso, `public/privacidade.html` e `VERSAO_TERMOS` |
| Arquitetura, módulo novo, dependência | [06](06-arquitetura-software.md), [07](07-documentacao-tecnica.md) |
| Testes | [12](12-testes-qualidade.md) (contagem e cobertura) |
| Débito resolvido ou risco novo | [14](14-diagnostico-recomendacoes.md) |
| Termo novo | [15](15-glossario.md) |

**Conferência automática:** `npm test` inclui `testes/documentacao.test.js`, que falha quando contagem de testes, função, rota, versão do banco, requisito ou link da documentação não bate com o código. Ele não lê o sentido do texto: fluxos e regras continuam conferidos por quem faz a mudança.

**Checklist do pull request:** identificadores novos seguem a numeração existente (nunca reutilize um número removido; marque como "Removido"); referências a arquivos e funções conferidas no código; diagramas Mermaid válidos; links entre documentos funcionando; contagem de testes atualizada.

## Histórico

| Data | Mudança |
|---|---|
| 06/12/2026 | Criação da documentação completa (estado após os PRs #28 e #29) |
| 14/12/2026 | Grade: escolha por dia entre aulas em sequência e horários quebrados, erro no próprio dia e junto do Salvar; sinal de processando em todas as gravações e erro sempre à vista (RF-44 e RNF-17) |
| 14/12/2026 | Exemplos dos campos sem nomes comerciais de lugares, academias e certificações (modelo da proposta e manual)|
| 14/12/2026 | Prévias por branch (Worker Previews) com banco D1 só de testes; corrige a falha do build das branches |
| 14/12/2026 | Agenda: horários avulsos, compromissos do personal, nomes de duplas e turmas no mapa, cartão de ocupação com períodos do dia e "Baixar minha semana" (RF-44–RF-47, RN-51–RN-53; RN-29 e RN-31 ajustadas) |
| 23/12/2026 | Página de vendas para o personal em `/`, com cadastro e plano em um toque, preços do app e medição com aceite, desligada; botão "Instalar o app" sempre visível até instalar (F25, F27, RF-43, RF-48, RF-49, RN-54–RN-56; D-17 resolvido) |
| 24/12/2026 | Google Analytics ligado na página de vendas, só com aceite, com rolagem e cliques de saída e sem sinais de anúncios; aviso e Política de privacidade atualizados; Meta Pixel segue desligado (RF-49, RN-54) |
| 24/12/2026 | Medição sem aviso na página de vendas: Google Analytics por legítimo interesse, com botão para desligar no rodapé; conversão do painel só de quem foi medido; Meta Pixel segue desligado e exigirá aceite (RF-49, RN-54, 13 §13.2) |
| 24/12/2026 | Aba Visitas na administração, com o Google Analytics e o contador de uso do painel e das páginas do aluno; banco na versão 16 (tabela `uso`); botão de desligar a medição sai do rodapé e fica só na Política de privacidade (F21, RF-50, RN-54, RN-57, RI-09, DA-14, S-10) |
| 25/12/2026 | Quem já tem conta e tenta criar outra com o mesmo e-mail vai para a tela de entrar, com o e-mail preenchido; atalho "Já usa o Renova.AI? Entrar" no topo do cadastro; erro no cadastro não apaga mais o que foi digitado (F01, F27, RF-01) |
| 26/12/2026 | Olhinho no painel para esconder e mostrar os valores em dinheiro, com a escolha guardada no aparelho (F10, RF-51, RN-58, 13 §13.4) |
| 26/12/2026 | Olhinho sempre fechado ao abrir o app e ao voltar para ele; a escolha deixa de ser guardada no aparelho (F10, RF-51, RN-58) |
| 26/12/2026 | Conferência automática da documentação (`testes/documentacao.test.js`) e testes rodando em todo pull request; corrigidos trechos antigos sobre prévias, versão do banco e testes (11, 12, 14 D-02 e D-05, 07 §7.1) |
| 26/12/2026 | E-mail de contato e suporte passa a ser app.renova.ai@gmail.com no app, na página de vendas, nos Termos e na Política; `VERSAO_TERMOS` não muda, então ninguém aceita de novo (F26, RN-41) |
| 27/12/2026 | Página de vendas: a seção "Duas amigas, um app" passa a contar a história verdadeira, do treino e dos domingos conferindo pagamento (F27) |
| 27/12/2026 | Página de vendas: ajuste de redação na história das duas (F27) |
| 27/12/2026 | Página de vendas: seção "Quem usa, recomenda", com o primeiro depoimento real (F27) |
| 27/12/2026 | Link curto `/insta` para o perfil do Instagram, com a origem da visita marcada (F27, 07 §7.13, 08) |
| 27/12/2026 | Página de vendas e imagem de compartilhamento com os valores escondidos, como no app; novo texto ao compartilhar o link (F27, RN-58) |
| 27/12/2026 | Página de vendas no celular: a tela da abertura aparece até o cartão das mensalidades, sem corte no meio (F27) |
| 27/12/2026 | Página de vendas: a abertura passa a dizer que funciona "sem baixar nada da loja de aplicativos" (F27) |
| 27/12/2026 | Criar conta: o campo do link de convite não mostra mais o "/c/"; o endereço completo aparece logo abaixo, sem partir o nome (F01) |
| 27/12/2026 | Página de vendas no celular: faixa no topo explica como pôr o ícone na tela, conforme o aparelho e o navegador, com opção de fechar só naquela visita (F27, RN-56) |
| 27/12/2026 | Faixa de instalar no iPhone dentro do Instagram em dois passos numerados, e passo a passo do Safari corrigido conforme um iPhone real, com "Ver Mais" (F25, F27, 10) |
| 27/12/2026 | Página de vendas: vídeos sem som de iPhone e Android no lugar do passo a passo desenhado, entregues por `/video/:nome` (F27, 07 §7.13, 08) |
| 28/12/2026 | Celular opcional e autorização para novidades no cadastro e na Conta; mensagens prontas aos personais na administração, por WhatsApp ou e-mail; cartão Primeiros passos no teste; Política de privacidade atualizada; banco na versão 17 (F28, RF-52 a RF-54, RN-59 a RN-61) |
| 28/12/2026 | Página de vendas: texto da abertura resumido em duas frases, mantendo "como mensagem automática do aplicativo" (F27) |
| 28/12/2026 | Página de vendas: vídeos de instalar refeitos começando no próprio site (Safari e Chrome), sem citar o Instagram; quem está no navegador do Instagram segue orientado pela faixa do topo e pelo aviso da seção (F27) |
| 28/12/2026 | Página de vendas: título da seção de instalar passa a "Um app completo que não ocupa memória"; a resposta das perguntas frequentes segue "Quase nada" (F27) |
| 29/12/2026 | Administração: opção "Mensagem livre" na ficha do personal, com a saudação pronta e o resto escrito na hora (F28, RN-60) |
| 29/12/2026 | Mensagens da administração aos personais passam a se apresentar como "Aqui é a Japa, do Renova.AI" (F28) |
| 29/12/2026 | Mensagem de boas-vindas ao personal em três passos, separando o link do painel do link de convite dos alunos (F28) |
