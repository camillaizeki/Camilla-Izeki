# Renova.AI

> Documentação completa (negócio, requisitos, arquitetura, API, manuais): [`docs/`](docs/README.md).

Renovação de mensalidade para personal trainers, sem cara de cobrança.
O aluno acompanha uma trilha de meses de treino, desbloqueia cada mês por Pix e compartilha a conquista.
O personal acompanha tudo em um painel e envia lembretes pelo próprio WhatsApp.

## Como funciona

- **Personal:** cria a conta em `/painel`, cadastra a chave Pix e os alunos, ou envia o link de convite (`/c/seu-link`).
- **Aluno:** se cadastra pelo convite com nome e WhatsApp e ganha um link pessoal (`/a/código`), sem senha.
- **Controle mensal:** cada aluno ativo ganha uma mensalidade por mês, com valor previsto e vencimento. No painel ela aparece como paga, pendente, atrasada ou em pausa.
- **Recebimento:** o personal marca como pago em um toque, e pode ajustar a data e o valor. O faturamento usa a data real do recebimento, e cada mensalidade tem um único registro.
- **Dashboard:** a tela Início mostra o recebido no mês, o previsto, o que falta vencer, o que está em atraso e a contagem de alunos ativos, pausados e inadimplentes, com navegação pelos últimos 12 meses.
- **Ler comprovante:** o personal manda o comprovante que o aluno enviou (print da galeria, PDF do banco ou foto) e o app dá a baixa com um toque.
  A leitura acontece no próprio celular: o PDF do banco é lido direto e as imagens passam por OCR (Tesseract.js); a imagem nunca vai para o servidor e não é guardada.
  O app identifica o aluno pelo nome de quem pagou, pergunta quando há dois nomes parecidos ou quando ninguém tem aquele nome (o personal digita o aluno e pode pedir para lembrar que "Maria paga pelo Lucas"),
  avisa se o valor é diferente da mensalidade ou se o Pix não foi para o personal, e barra o mesmo comprovante lançado duas vezes (só o hash do ID da transação Pix fica guardado).
  Vale para mensalidade (mês em aberto mais antigo ou o próximo, adiantado) e para pacote de aulas. Dá para enviar vários comprovantes de uma vez.
  No Android, o Renova.AI aparece no "Compartilhar" do WhatsApp depois de instalado na tela de início; no iPhone, o caminho é o botão "Ler comprovante".
- **Pagamento adiantado:** dá para lançar um ou vários meses futuros de uma vez. O valor entra no faturamento do dia em que foi recebido, o mês futuro já aparece como pago, e a trilha do aluno só avança quando o mês chega.
- **Pacote de aulas:** em vez de mensalidade, o aluno pode pagar por pacote (ex.: 10 aulas). O personal registra cada aula em um toque, o app mostra o saldo, avisa quando o pacote está acabando e conta o valor do pacote no faturamento do dia em que foi pago. Aulas dadas além do pacote ficam devendo, pelo valor de cada aula.
- **Vencimento no autocadastro:** o aluno pode escolher o dia de pagamento no convite; o personal confirma ou ajusta.
- **Agenda (horários vagos):** no primeiro acesso, antes do painel, o personal configura seus horários de atendimento ou escolhe "Não uso agenda" (só controle de mensalidades; o link de cadastro não pede horário). Enquanto ele não decide, o link de cadastro mostra que a agenda está sendo configurada e não cadastra ninguém. Dá para ligar ou desligar a agenda depois, na aba Agenda; a grade fica guardada.
  O personal configura os horários de atendimento: os dias, o início e o fim de cada período, a duração da aula e quantos alunos cabem por horário. Nenhum horário antes ou depois do atendimento pode ser usado, nem pelo personal nem pelo aluno no cadastro; ao encurtar o atendimento, o app mostra quem ficaria fora e só salva com a confirmação (esses horários saem). A aba Agenda mostra, a qualquer momento, os horários vagos dia a dia e o mapa da semana (livre, ocupado com o nome, aluno em pausa, cadastro aguardando confirmação e horário com mais alunos que vagas). A tela Início traz um atalho com o número de vagos.
  Um toque envia pelo WhatsApp a mensagem com os horários vagos e o link de cadastro para quem quer contratar.
  No link de cadastro, o aluno diz se é novo ou se já treina, e o horário é obrigatório: o aluno novo escolhe entre os vagos (o horário fica reservado até o personal confirmar ou recusar); quem já treina marca os horários em que treina, entre todos os de atendimento. Ninguém vê quem ocupa os horários. Se quem já treina marcar um horário já ocupado, o painel avisa do conflito para o personal resolver.
  O personal associa ou troca o horário de qualquer aluno quando quiser (pela agenda, pela ficha ou ao confirmar um cadastro), e ao cadastrar um aluno ele mesmo já segue para os horários. Os alunos cadastrados antes da agenda aparecem em "Alunos sem horário". O aluno não altera horário depois do cadastro. Aluno inativo ou cadastro recusado libera a vaga.
- **Presencial e online:** o personal diz como atende (presencial, online ou os dois), no primeiro acesso, num cartão da tela Início ou na aba Novos. Cada aluno é presencial ou online: quem atende dos dois jeitos escolhe no cadastro do aluno, e no link de cadastro o próprio aluno diz. A lista de alunos filtra por modalidade e a tela Início mostra o recebido e os ativos de cada uma, mês a mês.
  Aluno online não tem horário de treino com o personal: não entra na agenda, não ocupa vaga, não aparece em "Alunos sem horário" e não informa horário no cadastro. Passar um aluno para online libera os horários dele. Quem atende só online não usa agenda (a aba some e o link de cadastro não espera por ela). Cobrança, pausas, pacotes, anamnese, lembretes e a jornada valem igual para os dois.
- **Proposta para alunos:** o personal preenche o modelo uma vez (CREF, WhatsApp, formação, anos de experiência, valores de cada modalidade, o que está incluso e os números das condições). Depois, cada proposta é escolher para quem, a modalidade e, se quiser, um plano em destaque; a tabela inteira sempre vai junto.
  O link `/p/código` mostra a proposta (Personal Trainer ou Consultoria Online) com seis condições curtas geradas dos números (o personal pode editar o texto, remover ou incluir condições no modelo, por modalidade, e voltar ao padrão; a desistência legal do online é fixa) (remarcação, pagamento, pausas, saúde, encerramento sem multa, dados; no online, a desistência em 7 dias do art. 49 do CDC). O aluno aceita com nome completo e CPF, e pode autorizar o uso de imagem; ficam registrados data, hora e IP. A proposta enviada guarda uma cópia do texto, então mudar o modelo depois não altera o que já foi aceito. Dá para salvar em PDF.
  O painel mostra se a proposta foi enviada, vista, aceita ou venceu. Depois do aceite, o aluno segue para o cadastro já preenchido, e a confirmação dele na aba Novos já vem com a mensalidade do plano em destaque e o dia do vencimento. Propostas ficam na aba Novos e na ficha de cada aluno ("Enviar proposta").
- **Aniversário dos alunos:** o aniversário (dia e mês, sem o ano) fica no cadastro do aluno, e o próprio aluno pode informar no link de cadastro. No dia, o personal fica sabendo de três jeitos:
  no app, o aniversariante aparece no topo da tela Início o dia todo, com o botão "Mandar parabéns" (abre o WhatsApp com a mensagem pronta); depois dos parabéns (ou ao minimizar) o cartão vira uma linha fina, que também aparece no topo das outras abas até o dia acabar. Nada abre por cima da tela.
  Às 8h chega a notificação no celular (Web Push; no iPhone, só com o app na tela de início). Vários aniversariantes no mesmo dia: uma notificação só com os nomes, e no cartão do Início um botão de parabéns para cada um.
  A tela Início também mostra os aniversários dos próximos 7 dias. Não há aviso por e-mail.
- **Pausas:** períodos com início e fim. Em cada pausa o personal escolhe se a mensalidade continua valendo.
- **Lembretes:** o painel abre o WhatsApp do personal com a mensagem pronta para cada aluno. O tom com o aluno é sempre leve.
- **Página do aluno:** trilha de meses, selos, Pix copia e cola e arte para compartilhar. O "Já paguei" do aluno é só um aviso; quem confirma é o personal.
- **IA:** sugere frases para a arte e reescreve o lembrete. O personal sempre aprova antes.
- **App na tela de início:** o painel é um PWA. No celular, o personal vê um aviso para colocar o Renova.AI na tela de início. No Android há um botão de instalar; no iPhone, o passo a passo do Safari. Nada passa pela App Store ou pelo Google Play. O "Agora não" esconde o aviso por 7 dias, e a opção continua na aba Conta.

- **Assinatura do app:** cada personal ganha 7 dias de teste grátis. Depois, o painel trava e mostra os planos: mensal (R$ 24,90), trimestral (R$ 67,90), semestral (R$ 119,90) ou anual (R$ 199,00), com 5% de desconto no Pix. O Pix aparece na tela do app (QR Code e copia e cola). No cartão, a assinatura é com renovação automática (cartão digitado no formulário seguro do Mercado Pago dentro do app, cobrado de novo a cada período até cancelar na aba Conta). O cartão parcelado sem renovação (até o número de meses do plano, juros por conta de quem paga) só aparece quando a renovação não está disponível (sem `MP_PUBLIC_KEY`) ou quando o personal já tem uma renovação ativa. O acesso libera sozinho e os dias que ainda restam são somados. Com o painel travado, os alunos e os links continuam funcionando. Se o Mercado Pago avisar estorno total ou contestação no cartão, o app tira sozinho o período que aquele pagamento tinha liberado (devolução parcial não muda nada).
- **Administração (`/admin`):** resumo com receita do mês, receita recorrente, conversão do teste e gráfico de 12 meses; lista de usuários com situação, alunos e total pago; ajustes de acesso (somar dias, data final, cortesia, suspender), pagamento recebido por fora, código de recuperação de senha; lista de pagamentos com conferência no Mercado Pago; e configuração de preços, dias de teste, desconto no Pix e parcelas.

O pagamento entre aluno e personal continua fora do app (Pix direto). Só a assinatura do personal passa pelo Mercado Pago.

## Publicar na Cloudflare (gratuito)

O app roda como um **Worker** conectado a este repositório do GitHub.
O arquivo `wrangler.jsonc` já declara tudo: a pasta `public/`, o banco D1 (`DB`) e a IA (`AI`).
Na publicação, a Cloudflare cria o banco e liga a IA sozinha, e as tabelas são criadas no primeiro acesso.

Cada alteração enviada ao GitHub é publicada automaticamente.

Opcional: a variável `AI_MODEL` define o modelo de IA preferido. Sem ela, o app usa `@cf/meta/llama-3.3-70b-instruct-fp8-fast` e, se falhar, `@cf/meta/llama-3.1-8b-instruct-fast`.

## Aviso de aniversário (notificação no celular)

O agendamento diário já vem no `wrangler.jsonc` (`triggers.crons`, 11h UTC = 8h de Brasília) e roda sozinho depois da publicação.
Não precisa configurar nada: as chaves (VAPID) são criadas no primeiro uso e ficam no banco. O personal ativa em "Ativar notificações"
(aba Conta ou cartão da tela Início). Opcional: fixar as chaves nos segredos `VAPID_PUBLIC_KEY` e `VAPID_PRIVATE_KEY`.

## Pagamento da assinatura (Mercado Pago)

1. Crie uma conta no Mercado Pago e, em *Suas integrações*, crie uma aplicação (Checkout Pro).
2. Copie o **Access Token de produção** e cadastre na Cloudflare como segredo `MP_ACCESS_TOKEN`
   (*Settings > Variables and Secrets*, tipo *Secret*). Um token de teste (`TEST-...`) abre o ambiente de testes.
3. Em *Webhooks* da aplicação, cadastre `https://SEU-ENDERECO/api/assinatura/webhook` com os eventos **Pagamentos (legacy)** e **Planos e assinaturas**.
   Opcional: copie a assinatura secreta e cadastre como segredo `MP_WEBHOOK_SECRET`.
4. Para a renovação automática, cadastre também a **Public Key de produção** como `MP_PUBLIC_KEY`. Sem ela, a opção fica escondida.
5. Deixe o "parcelamento sem juros" desligado na conta: assim os juros das parcelas ficam com quem paga.

Sem o token, o app mostra os planos com o aviso de que o pagamento está sendo ativado. A administração pode liberar acesso
manualmente (cortesia, dias extras ou pagamento recebido por fora). Ao publicar esta versão, quem já tinha conta ganha 7 dias de teste
a partir da atualização.

Para testar no computador com um Mercado Pago simulado (todo pagamento é aprovado na hora):
`MP_SIMULADO=1 node testes/servidor-local.js`

## Estrutura

- `public/`: telas (convite, aluno, painel) em HTML, CSS e JavaScript puro, sem etapa de build.
  `manifest.webmanifest`, `sw.js` e `icones/` fazem o painel funcionar como app instalável.
  `comprovante/` tem a leitura de comprovantes (extração dos dados, OCR e PDF, tela e recebimento do compartilhamento),
  que roda no celular; as bibliotecas de OCR e PDF vêm do jsDelivr só na primeira leitura.
- `src/`: servidor (Cloudflare Workers). A entrada é `src/worker.js` e a API fica em `src/api.js`.
- `lib/`: regras da jornada (meses, selos, sequência), mensalidades, geração do Pix, assinatura do app (`assinatura.js`),
  Mercado Pago (`mercadopago.js`) e estrutura do banco.
  As mudanças no banco só acrescentam tabelas e colunas; a conversão dos dados antigos roda uma vez e é coberta por teste.
- `testes/`: testes automáticos e um servidor local com banco em memória.

## Testar no computador

Requer Node.js 22 ou mais novo. Não há dependências para instalar.

```
npm test                        # roda os testes
node testes/servidor-local.js   # abre o app em http://localhost:8788
```

## Recuperação de senha

Não há envio de e-mail. Ao criar a conta, o personal recebe um código de recuperação (mostrado uma vez).
Em "Esqueci minha senha", ele informa e-mail, código e a senha nova. Um novo código pode ser gerado na aba Conta.

Quem perder a senha e o código pede ajuda à administração. Em `/admin`, na ficha do usuário,
gera-se um código novo para o e-mail da conta. A chave fica na Cloudflare como segredo `ADMIN_KEY`
(em *Settings > Variables and Secrets*, tipo *Secret*, com 20 caracteres ou mais). Sem esse segredo, a área fica desligada.

## Termos, autorizações e exportação de dados

- `/termos` e `/privacidade` são as páginas legais. A versão em vigor fica em `VERSAO_TERMOS` (`src/api.js`).
  Ao publicar uma versão nova dos textos, troque essa data: cada personal aceita de novo no próximo acesso ao painel.
  O aceite (versão, data e hora) fica em `personais.termos_versao` e `personais.termos_aceitos_em`.
- O consentimento de saúde da anamnese guarda a data junto das respostas. Na ficha do aluno, "Retirou a autorização"
  apaga as respostas de saúde e registra a data. A autorização de uso de imagem da proposta também pode ser retirada.
- Na aba Conta, "Seus dados" baixa a planilha de alunos, a de pagamentos (CSV, abre no Excel) e a cópia completa (JSON).
  A exportação funciona mesmo com o teste ou o plano vencido. Senhas, sessões e códigos de acesso ficam de fora.

## Registros de acesso

O app guarda o IP, a data e a hora em que cada personal cria a conta, entra, troca a senha, abre o painel (no máximo uma
vez por hora por IP) e apaga a conta, na tabela `acessos`, como pede o Marco Civil da Internet (art. 15). Os registros
ficam 6 meses, mesmo se a conta for apagada, e a rotina diária apaga os mais antigos. Entram também na cópia completa
dos dados (aba Conta).

## Apagar a conta

Na aba Conta, o personal apaga a própria conta confirmando com a senha (também funciona com o teste ou o plano vencido).
A renovação automática no cartão é cancelada antes; se o Mercado Pago não responder, nada é apagado.
Somem o personal, os alunos e tudo ligado a eles. Ficam só os pagamentos da assinatura do app (obrigação fiscal,
aparecem como "Conta excluída" na administração) e um registro em `contas_excluidas` (primeiro nome, e-mail mascarado,
situação, número de alunos e motivo), mostrado no Resumo da administração.

## Cópias de segurança

- Todo domingo às 3h (Brasília) o app guarda uma cópia do banco inteiro no KV `BACKUPS` (criado sozinho na publicação),
  exceto as sessões e as fotos dos personais (pesadas demais para o limite do KV). Cada semana é um arquivo próprio
  (`backup-AAAA-MM-DD`); ficam as 8 mais recentes. Na restauração, as fotos que estão no banco são mantidas.
- Na administração, aba Configuração: lista das cópias, botão "Baixar" e "Fazer uma cópia agora". Se a cópia falhar
  ou atrasar, aparece um aviso no Resumo.
- Para os últimos 7 dias, o mais rápido é o Time Travel do D1: `npx wrangler d1 time-travel restore NOME_DO_BANCO --timestamp=...`.
- Para restaurar uma cópia semanal:
  1. Baixe a cópia na administração (`renova-ai-backup-AAAA-MM-DD.json`).
  2. `node scripts/restaurar-backup.mjs renova-ai-backup-AAAA-MM-DD.json` gera o `.sql`.
  3. `npx wrangler d1 execute NOME_DO_BANCO --remote --file=renova-ai-backup-AAAA-MM-DD.sql`
     (o nome do banco aparece em `npx wrangler d1 list`). Isso substitui os dados atuais pelos da cópia (as fotos ficam).
