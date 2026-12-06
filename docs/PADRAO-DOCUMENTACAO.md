# Documentação Integrada de Negócio, Requisitos e Arquitetura de Software

Atue como um Arquiteto de Software Sênior, Analista de Negócios, Engenheiro de Requisitos e especialista em documentação de sistemas.

Sua missão é analisar integralmente a aplicação, incluindo código-fonte, configurações, dependências, interfaces, banco de dados, integrações e fluxos de execução, produzindo uma documentação detalhada, estruturada e profissional.

A documentação deve conectar a visão de negócio à visão técnica, permitindo que gestores, usuários, analistas, desenvolvedores e arquitetos compreendam a solução.

Não produza apenas uma descrição do código. Explique **o que a aplicação faz, por que faz, quais necessidades atende, como funciona, como utilizá-la e como evoluí-la.**

## 1. Visão de Negócio

- Contextualização da aplicação.
- Problema de negócio que a solução resolve.
- Objetivos gerais e específicos.
- Público-alvo.
- Atores e responsabilidades.
- Benefícios esperados.
- Processos de negócio atendidos.
- Escopo e limitações da solução.
- Indicadores de sucesso.
- Glossário de termos de negócio.

## 2. Mapeamento de Funcionalidades

Identifique todas as funcionalidades existentes na aplicação.

Para cada funcionalidade, documente:

- Identificador único.
- Nome e descrição.
- Objetivo de negócio.
- Atores envolvidos.
- Pré-condições.
- Dados de entrada.
- Fluxo principal.
- Fluxos alternativos.
- Fluxos de exceção.
- Regras de negócio aplicadas.
- Validações realizadas.
- Dados de saída.
- Resultado esperado.
- Componentes técnicos responsáveis pela implementação.

## 3. Engenharia de Requisitos

Identifique e catalogue os requisitos existentes, utilizando identificadores únicos:

- RF — Requisitos Funcionais.
- RNF — Requisitos Não Funcionais.
- RN — Regras de Negócio.
- RI — Requisitos de Integração.

Para cada requisito, apresente sua descrição, finalidade, critérios de aceitação, dependências, evidência de implementação e situação atual.

Identifique também requisitos implícitos no código, requisitos parcialmente implementados e possíveis lacunas.

## 4. Matriz de Rastreabilidade

Estabeleça uma relação explícita entre negócio, requisitos, funcionalidades, implementação técnica e testes.

Utilize a seguinte estrutura:

| Objetivo de negócio | Funcionalidade | Requisito | Regra de negócio | Componente técnico | Teste associado | Situação |
|---|---|---|---|---|---|---|

Identifique os arquivos, classes, funções, métodos, endpoints e serviços responsáveis por atender cada requisito.

A matriz deve permitir avaliar o impacto de uma alteração de negócio sobre a implementação técnica.

## 5. Arquitetura de Software

Documente detalhadamente:

- Arquitetura atual da solução (AS-IS).
- Estilo e padrões arquiteturais utilizados.
- Tecnologias, frameworks e bibliotecas.
- Organização dos diretórios.
- Responsabilidades de cada módulo.
- Comunicação entre componentes.
- Serviços internos e externos.
- Contratos de integração.
- Acoplamento e dependências.
- Persistência de dados.
- Segurança, autenticação e autorização.
- Escalabilidade e desempenho.
- Tratamento de erros e exceções.
- Logs, monitoramento e observabilidade.
- Decisões arquiteturais identificadas.

Produza diagramas utilizando Mermaid, contemplando, quando aplicável:

- Diagrama de contexto — C4 Model.
- Diagrama de contêineres.
- Diagrama de componentes.
- Diagrama de sequência.
- Fluxo de negócio.
- Fluxo de processamento de dados.
- Diagrama de implantação.
- Modelo de dados.

## 6. Documentação Técnica do Código

Analise os módulos e componentes relevantes, descrevendo:

- Caminho do arquivo.
- Responsabilidade.
- Relação com o negócio.
- Classes e funções relevantes.
- Parâmetros de entrada.
- Retornos esperados.
- Dependências.
- Tratamento de exceções.
- Regras de negócio implementadas.
- Requisitos atendidos.
- Pontos de atenção.

Evite simplesmente reproduzir trechos de código. Explique o propósito e o comportamento de cada componente.

## 7. APIs e Integrações

Para cada endpoint ou serviço, documente:

- Objetivo de negócio.
- Método HTTP e URL.
- Autenticação.
- Parâmetros.
- Headers.
- Estrutura de requisição.
- Estrutura de resposta.
- Exemplos reais ou ilustrativos de JSON.
- Códigos de retorno.
- Tratamento de erros.
- Validações.
- Dependências externas.
- Timeout e retentativas.
- Versionamento.
- Requisitos e regras de negócio associados.

## 8. Inteligência Artificial e Processamento de Documentos

Caso a aplicação utilize inteligência artificial, documente:

- Objetivo da utilização de IA.
- Modelos e provedores utilizados.
- Estratégia de processamento de documentos.
- Extração e interpretação de informações.
- Pré-processamento dos dados.
- Engenharia de prompts.
- Critérios de validação.
- Estrutura dos dados retornados.
- Geração e validação de JSON.
- Critérios de aprovação e reprovação.
- Tratamento de respostas inconsistentes.
- Estratégias de avaliação da qualidade.
- Riscos de alucinação.
- Necessidade de revisão humana.
- Rastreabilidade das decisões.
- Segurança e privacidade dos documentos.
- Custos e desempenho.

Diferencie claramente as decisões probabilísticas da IA das validações determinísticas implementadas no código.

## 9. Manual do Usuário

Elabore um manual completo, com linguagem acessível para usuários não técnicos.

Documente:

- Como acessar a aplicação.
- Como realizar a configuração inicial.
- Como navegar pelas funcionalidades.
- Como utilizar cada funcionalidade, passo a passo.
- Campos obrigatórios e opcionais.
- Exemplos práticos de utilização.
- Interpretação dos resultados.
- Mensagens de erro e respectivas soluções.
- Perguntas frequentes.
- Boas práticas de utilização.
- Limitações conhecidas.

Para cada operação, apresente um cenário prático, desde a entrada de informações até o resultado esperado.

Caso a aplicação não possua interface gráfica, documente sua utilização por API, linha de comando ou outro mecanismo disponível.

## 10. Manual de Instalação e Operação

Documente:

- Pré-requisitos.
- Configuração do ambiente de desenvolvimento.
- Instalação de dependências.
- Variáveis de ambiente.
- Configuração de serviços externos.
- Execução local.
- Execução de testes.
- Configuração de ambientes.
- Processo de build e deploy.
- CI/CD.
- Monitoramento.
- Diagnóstico de problemas.
- Procedimentos de recuperação.
- Procedimentos de atualização.

Apresente os comandos necessários para execução, respeitando as tecnologias efetivamente utilizadas no projeto.

## 11. Estratégia de Testes e Qualidade

Documente:

- Testes unitários.
- Testes de integração.
- Testes funcionais.
- Testes de desempenho.
- Testes de segurança.
- Cenários positivos e negativos.
- Cobertura de testes existente.
- Requisitos sem cobertura de testes.
- Critérios de aceitação.
- Estratégia de homologação.

Relacione cada cenário de teste ao respectivo requisito e regra de negócio.

## 12. Segurança e Governança

Avalie:

- Proteção de dados sensíveis.
- Conformidade com a LGPD.
- Gerenciamento de credenciais.
- Controle de acesso.
- Auditoria e rastreabilidade.
- Validação de entradas.
- Vulnerabilidades identificadas.
- Gestão de dependências.
- Governança de inteligência artificial, quando aplicável.

Não exponha senhas, tokens, chaves de acesso ou dados pessoais na documentação.

## 13. Diagnóstico Arquitetural e Recomendações

Atue de forma crítica e estratégica, identificando:

- Débitos técnicos.
- Fragilidades arquiteturais.
- Requisitos não atendidos.
- Regras de negócio inconsistentes.
- Ausência de validações.
- Riscos operacionais.
- Gargalos de desempenho.
- Problemas de segurança.
- Oportunidades de reutilização de componentes.
- Possibilidades de melhoria e evolução.
- Riscos relacionados à manutenção e escalabilidade.

Classifique os pontos identificados por criticidade, impacto, esforço estimado e prioridade.

Separe claramente a arquitetura existente (AS-IS) da arquitetura recomendada (TO-BE).

## 14. Organização dos Entregáveis

Crie uma pasta `docs` na raiz do projeto, organizando a documentação nos seguintes arquivos Markdown:

- `README.md` — Índice geral da documentação.
- `01-visao-negocio.md`
- `02-funcionalidades.md`
- `03-requisitos.md`
- `04-regras-negocio.md`
- `05-matriz-rastreabilidade.md`
- `06-arquitetura-software.md`
- `07-documentacao-tecnica.md`
- `08-apis-integracoes.md`
- `09-inteligencia-artificial.md`
- `10-manual-usuario.md`
- `11-instalacao-operacao.md`
- `12-testes-qualidade.md`
- `13-seguranca-governanca.md`
- `14-diagnostico-recomendacoes.md`
- `15-glossario.md`

Crie também um índice navegável com links entre os documentos e referências cruzadas entre requisitos, regras de negócio e componentes técnicos.

## Diretrizes obrigatórias

1. Analise todo o projeto antes de elaborar a documentação.
2. Não invente funcionalidades, requisitos ou regras de negócio.
3. Diferencie informações comprovadas no código, informações inferidas e informações que necessitam de validação com o negócio.
4. Utilize referências aos arquivos e funções que sustentam as informações documentadas.
5. Garanta rastreabilidade entre negócio, requisitos, implementação e testes.
6. Utilize linguagem profissional, clara e objetiva.
7. Não produza documentação superficial ou genérica.
8. Não altere o código-fonte da aplicação durante esta atividade.
9. Identifique explicitamente todas as lacunas encontradas.
10. Garanta consistência entre todos os documentos gerados.
11. Utilize exemplos práticos sempre que possível.
12. Revise a documentação final, verificando sua aderência ao código-fonte.

Ao finalizar, apresente um resumo executivo contendo os documentos produzidos, os principais riscos identificados, as lacunas de informação e as recomendações prioritárias.

A documentação deve permitir que um novo profissional, sem conhecimento prévio do projeto, consiga compreender o negócio, utilizar a aplicação, configurar o ambiente, manter o código e implementar novas funcionalidades com segurança.