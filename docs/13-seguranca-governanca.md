# 13. Segurança e Governança

[← Testes e qualidade](12-testes-qualidade.md) · [Índice](README.md) · Próximo: [Diagnóstico e recomendações →](14-diagnostico-recomendacoes.md)

Este documento não contém senhas, tokens, chaves ou dados pessoais.

## 13.1 Dados tratados e classificação

| Dado | Titular | Classificação | Onde fica | Proteção |
|---|---|---|---|---|
| Nome, e-mail do personal | personal | pessoal | `personais` | acesso só pela sessão do próprio personal |
| Celular do personal (opcional) | personal | pessoal | `personais.celular` | visto pelo próprio personal e pela administração; apagado com a conta |
| Autorização para novidades e mensagens já enviadas | personal | pessoal | `personais.novidades_em`, `novidades_retirada_em`, `contatos` | guarda só datas e tipo, nunca o texto enviado |
| Senha | personal | credencial | `personais.senha_hash` + `senha_sal` | PBKDF2-SHA256, 100 mil iterações, sal aleatório de 16 bytes |
| Código de recuperação | personal | credencial | `personais.recuperacao_hash` | hash PBKDF2; texto mostrado uma única vez |
| Chave Pix | personal | pessoal/financeiro | `personais.pix_*` | exposta ao aluno dentro do código Pix (necessário) |
| Foto do personal | personal | pessoal | `personais.foto` | pública por `/api/foto/<link>` (usada na arte) |
| Nome, WhatsApp, aniversário, início dos treinos | aluno | pessoal | `alunos` | visível ao personal; o aluno vê só o primeiro nome no próprio link |
| Anamnese (objetivos, rotina, jeito) | aluno | pessoal | `alunos.anamnese` | visível ao personal |
| **Anamnese de saúde** (lesões, condições, remédios, liberação) | aluno | **sensível (LGPD art. 11)** | `alunos.anamnese` | só com consentimento específico (data registrada); retirada apaga |
| Aceite da proposta: nome completo, **CPF**, IP, navegador | aluno | pessoal | `propostas` | CPF mascarado na página pública; completo só para o personal |
| Pagamentos do aluno ao personal | aluno | financeiro | `pagamentos`, `pacotes` | personal |
| Hash de comprovante, pagadores lembrados | aluno/terceiro | pessoal | `comprovantes`, `pagadores` | só hash do ID Pix; imagem nunca sai do celular |
| Registros de acesso (IP, data, hora, navegador) | personal | pessoal | `acessos` | 6 meses (Marco Civil) |
| Grade da semana baixada (imagem, PDF, planilha) com nomes dos alunos e compromissos | aluno/personal | pessoal | gerada no aparelho do personal; não é guardada nem enviada ao servidor | o personal decide com quem compartilha; para quem quer contratar, a mensagem de vagos não tem nomes (RN-29, RN-53) |
| Inscrições de push | personal | técnico | `push_inscricoes` | só serviços conhecidos |
| Pagamentos da assinatura | personal | financeiro/fiscal | `assinatura_pagamentos` | dados de cartão nunca passam pelo app (token do Mercado Pago) |

## 13.2 Conformidade com a LGPD

| Requisito | Situação | Evidência |
|---|---|---|
| Papéis definidos (personal controlador dos dados dos alunos; Renova.AI operador e controlador dos dados do personal) | Implementado | `public/termos.html` seção de dados |
| Base legal e finalidade por dado | Implementado | tabela da `public/privacidade.html` |
| Consentimento do personal (termos e política), com versão e data | Implementado | RN-41 |
| Consentimento específico para dado de saúde, com data; retirada | Implementado | RN-34 |
| Consentimento do personal para novidades e ofertas, separado dos termos, com data e retirada | Implementado | RN-59 |
| Autorização de uso de imagem (proposta), com retirada | Implementado | rota `propostas/:id/imagem` |
| Aviso de compartilhamento ao aluno no convite | Implementado | `convite.js` ("Ao continuar, você concorda...") |
| Acesso e portabilidade (exportação) | Implementado | RN-43 |
| Eliminação (exclusão de conta e de aluno) | Implementado | RN-42 |
| Retenção definida (incl. cópias e registros de acesso) | Implementado no texto; exclusão após 90 dias **não automatizada** (decisão) | `privacidade.html` seção 9 |
| Encarregado (DPO) e canal | Implementado | política de privacidade |
| Minimização (só dia/mês do aniversário; comprovante não guardado; IA sem dados sensíveis) | Implementado | RN-36, RN-47, [09](09-inteligencia-artificial.md) |
| Medição de audiência (Google Analytics) por legítimo interesse, com oposição | Implementado; avaliação abaixo da tabela | RN-54; `public/js/medicao.js`; `privacidade.html` seção 12 |
| Consentimento para publicidade (Meta Pixel) | Desligado; exige aviso com aceite antes de ligar ([11 §11.12](11-instalacao-operacao.md#1112-ligar-o-google-analytics-e-o-meta-pixel)) | RN-54; `public/js/medicao.js` |
| Uso das telas do painel e do aluno | Implementado sem dado pessoal: só totais por tela e dia | RN-57; `lib/uso.js` |
| Registro de incidentes | Compromisso no texto; sem processo técnico [V] | termos e política |

**Avaliação do legítimo interesse na medição (24/12/2026)**, decisão do negócio, a validar com assessoria jurídica [V]:

- **Finalidade:** saber quais vídeos e páginas trazem visitas e cadastros. Sem publicidade, perfil ou identificação.
- **Necessidade:** só a página de vendas; sinais e personalização de anúncios desligados; formulários, vídeos, busca e downloads não coletados.
- **Equilíbrio:** nenhum dado de aluno ou de saúde; painel e páginas dos alunos fora; o cookie e o IP são tratados pelo Google como fornecedor.
- **Salvaguardas:** política com finalidade, base legal e link do Google; botão para desligar na própria política (seção 12), que apaga os cookies. O botão saiu do rodapé em 24/12/2026, por decisão do negócio; o guia da ANPD recomenda um mecanismo direto e fácil, então vale rever se houver questionamento [V].
- **Referência:** guia "Cookies e proteção de dados pessoais", da ANPD (out/2022). Mudar a finalidade exige refazer a avaliação.

## 13.3 Gerenciamento de credenciais

- Segredos (`ADMIN_KEY`, `MP_ACCESS_TOKEN`, `MP_PUBLIC_KEY`, `MP_WEBHOOK_SECRET`, `VAPID_*` e `GA_CREDENCIAL` opcionais) ficam nas variáveis/segredos do Worker; `keep_vars: true` evita que a publicação os apague.
- Nenhum segredo no repositório (verificado: só nomes de variáveis aparecem no código e no README).
- **Ponto de atenção:** se `VAPID_PRIVATE_KEY` não for definida, a chave privada do Web Push fica na tabela `meta` — e, portanto, nas **cópias de segurança** baixadas pela administração. Proteja os arquivos de cópia como dados sensíveis.
- `ADMIN_KEY` precisa ter 20+ caracteres; a comparação usa SHA-256 e tempo constante.

## 13.4 Controle de acesso

| Recurso | Regra | Implementação |
|---|---|---|
| Rotas do personal | sessão válida; dados filtrados por `personal_id`; 402 sem plano (exceto rotas livres) | `personalLogado()`, `alunoDoPersonal()` |
| Página do aluno, convite, proposta | posse do link (token aleatório de 96 bits) ou link público de convite | `aleatorio(12)` |
| Administração | `ADMIN_KEY` → sessão de 12 h com cookie restrito a `/api/admin` e `SameSite=Strict` | `adminLogado()`, `cookieAdmin()` |
| Webhook | assinatura HMAC do Mercado Pago (se configurada); o conteúdo é sempre conferido na API | `avisoAutentico()` |
| Foto | pública por link do personal | rota `foto/:slug` |

**Isolamento entre personais** é testado (`comprovantes.test.js` – "validações e isolamento entre personais").

**Privacidade na tela:** os valores em dinheiro do painel começam sempre escondidos e só aparecem quando o personal toca no olhinho (RN-58). É proteção visual, no aparelho; o controle de acesso continua sendo a senha e a sessão.

## 13.5 Auditoria e rastreabilidade

| Evento | Registro |
|---|---|
| Aceite dos termos | `personais.termos_versao`, `termos_aceitos_em` |
| Consentimento e retirada de saúde | datas dentro de `alunos.anamnese` |
| Aceite da proposta | data, nome, CPF, IP, navegador em `propostas` |
| Retirada da autorização de imagem | `propostas.imagem_retirada_em` |
| Acessos do personal | `acessos` (6 meses) |
| Pagamentos da assinatura e estornos | `assinatura_pagamentos` (status, `aplicado`, observação) |
| Exclusão de conta | `contas_excluidas` |
| Baixas de mensalidade | `pagamentos.confirmado_em`, `recebido_em` (sem registro de quem/qual dispositivo) |
| Ações da administração | **não registradas** (lacuna) |

## 13.6 Validação de entradas

- Servidor valida todos os campos (`texto`, `inteiro`, `dataValida`, `normalizarWhats`, `validarAgenda`, `validarCompromissos`, `validarFaixas`, `validarHorarios`, `validarAnamnese`, `validarModelo`, `cpfValido`, `lerChave`, `validarConfig`), com limites de tamanho e de quantidade.
- SQL sempre parametrizado (`prepare().bind()`); nomes de tabela interpolados só a partir de listas fixas no código.
- Corpo limitado a 800 KB; foto só `data:image/jpeg;base64` até 600 mil caracteres.
- Front-end monta a interface com `el()` (texto, nunca HTML); o leitor de comprovantes usa `esc()` antes de `innerHTML`.
- Endpoints de push aceitos só de serviços conhecidos (evita o servidor ser usado para chamar endereços arbitrários).

## 13.7 Vulnerabilidades e riscos identificados

| ID | Risco | Criticidade | Situação / recomendação |
|---|---|---|---|
| S-01 | **Sem limite de tentativas** em login, recuperação de senha e chave de administração (força bruta) | Média | Rate limiting da Cloudflare (regra WAF) ou contador por IP/e-mail no D1 |
| S-02 | Sessões não são apagadas quando expiram (só deixam de valer) | Baixa | Limpeza periódica na rotina diária |
| S-03 | Ações da administração sem trilha de auditoria | Média | Tabela de auditoria (quem/quando/o quê) |
| S-04 | Chave privada VAPID e configuração dentro das cópias de segurança | Baixa | Definir `VAPID_PRIVATE_KEY` como segredo; tratar cópias como sensíveis |
| S-05 | Sem cabeçalhos de segurança explícitos (CSP, HSTS, X-Frame-Options) | Baixa | Adicionar no Worker para HTML |
| S-06 | Fórmulas em CSV (nome começando com "=") | Baixa | **Decisão:** não tratar por ora |
| S-07 | Bibliotecas de terceiros carregadas por URL (jsDelivr, SDK MP, Google Fonts) sem verificação de integridade | Baixa | Versões fixas já usadas; considerar SRI onde possível |
| S-08 | Links do aluno e da proposta não expiram | Baixa | Aceitável pelo desenho (sem login); permitir gerar novo link [V] |
| S-09 | Foto do personal pública por link previsível (slug) | Baixa | Por desenho (usada na arte do aluno) |
| S-10 | Contador de uso das páginas do aluno é público: alguém pode inflar os totais | Baixa | Aceitável: só estatística interna, sem dado pessoal |

## 13.8 Gestão de dependências

- **Servidor:** nenhuma dependência npm (só APIs do Workers e WebCrypto). Risco de cadeia de suprimentos mínimo.
- **Navegador:** pdf.js 6.2.108 e Tesseract.js 5.1.1 (versões fixas, jsDelivr), SDK JS v2 do Mercado Pago, Google Fonts.
- **Plataforma:** modelos do Workers AI podem ser desativados (já ocorreu em 30/05/2026); manter `MODELOS` atualizado.

## 13.9 Governança de IA

Ver [09-inteligencia-artificial.md](09-inteligencia-artificial.md#94-governança-de-ia): revisão humana obrigatória, sem dados sensíveis no modelo, sem decisões automáticas com efeito financeiro.

## 13.10 Governança da documentação e de mudanças

- Toda mudança de código que afete comportamento, regra, API, banco, tela ou operação deve atualizar `docs/` no mesmo pull request (regra registrada em `CLAUDE.md` na raiz do repositório e no [README desta documentação](README.md#manutenção-desta-documentação)).
- Mudanças passam por pull request, testes e merge na `main` (publicação automática).
