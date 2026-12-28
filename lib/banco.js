// Estrutura do banco (Cloudflare D1). As tabelas são criadas sozinhas no primeiro acesso.

const TABELAS = [
  `CREATE TABLE IF NOT EXISTS personais (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    nome TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    senha_hash TEXT NOT NULL,
    senha_sal TEXT NOT NULL,
    pix_tipo TEXT,
    pix_chave TEXT,
    pix_nome TEXT,
    pix_cidade TEXT,
    valor_padrao INTEGER,
    dia_padrao INTEGER DEFAULT 5,
    tom TEXT DEFAULT 'zoeiro',
    foto TEXT,
    criado_em TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessoes (
    token TEXT PRIMARY KEY,
    personal_id INTEGER NOT NULL,
    expira_em INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS alunos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    personal_id INTEGER NOT NULL,
    token TEXT NOT NULL UNIQUE,
    nome TEXT NOT NULL,
    whatsapp TEXT NOT NULL,
    mes_inicio TEXT,
    meses_pausa INTEGER DEFAULT 0,
    base_meses INTEGER NOT NULL DEFAULT 1,
    seq_base INTEGER NOT NULL DEFAULT 0,
    mes_cadastro TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'novo',
    valor INTEGER,
    dia_venc INTEGER,
    lembrado_em TEXT,
    criado_em TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS alunos_por_personal ON alunos (personal_id)`,
  `CREATE TABLE IF NOT EXISTS pagamentos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    aluno_id INTEGER NOT NULL,
    mes TEXT NOT NULL,
    status TEXT NOT NULL,
    informado_em TEXT,
    confirmado_em TEXT,
    UNIQUE (aluno_id, mes)
  )`,
  `CREATE TABLE IF NOT EXISTS frases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    personal_id INTEGER NOT NULL,
    texto TEXT NOT NULL,
    ativa INTEGER NOT NULL DEFAULT 1,
    origem TEXT NOT NULL DEFAULT 'padrao'
  )`,
];

// Tabelas acrescentadas depois da primeira versão.
const TABELAS_NOVAS = [
  `CREATE TABLE IF NOT EXISTS pausas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    aluno_id INTEGER NOT NULL,
    inicio TEXT NOT NULL,
    fim TEXT,
    cobrar INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS meta (chave TEXT PRIMARY KEY, valor TEXT)`,
  // Controle por pacote de aulas
  `CREATE TABLE IF NOT EXISTS pacotes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    aluno_id INTEGER NOT NULL,
    aulas INTEGER NOT NULL,
    valor INTEGER NOT NULL,
    recebido_em TEXT NOT NULL,
    criado_em TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS aulas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    aluno_id INTEGER NOT NULL,
    data TEXT NOT NULL,
    criado_em TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS aulas_por_aluno ON aulas (aluno_id)`,
  `CREATE INDEX IF NOT EXISTS pacotes_por_aluno ON pacotes (aluno_id)`,
  // Assinatura do personal: cada tentativa de pagamento do app (Mercado Pago ou lançamento manual da administração).
  `CREATE TABLE IF NOT EXISTS assinatura_pagamentos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    personal_id INTEGER NOT NULL,
    plano TEXT NOT NULL,
    metodo TEXT NOT NULL,
    valor INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'criado',
    valor_pago INTEGER,
    parcelas INTEGER,
    mp_preferencia TEXT,
    mp_pagamento TEXT,
    aplicado INTEGER NOT NULL DEFAULT 0,
    observacao TEXT,
    criado_em TEXT NOT NULL,
    atualizado_em TEXT,
    aprovado_em TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS assinatura_por_personal ON assinatura_pagamentos (personal_id)`,
  // Renovação automática no cartão: uma assinatura recorrente do Mercado Pago por personal.
  `CREATE TABLE IF NOT EXISTS assinaturas_recorrentes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    personal_id INTEGER NOT NULL,
    plano TEXT NOT NULL,
    valor INTEGER NOT NULL,
    mp_preapproval TEXT,
    status TEXT NOT NULL DEFAULT 'criada',
    proxima_cobranca TEXT,
    criado_em TEXT NOT NULL,
    atualizado_em TEXT,
    cancelado_em TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS recorrentes_por_personal ON assinaturas_recorrentes (personal_id)`,
  `CREATE TABLE IF NOT EXISTS admin_sessoes (
    token TEXT PRIMARY KEY,
    expira_em INTEGER NOT NULL
  )`,
  // Comprovantes lidos pelo app. A imagem nunca é guardada: só o hash do ID da transação Pix
  // ("e2e", exato) ou de pagador + valor + data ("aproximada", quando o comprovante não traz o ID).
  `CREATE TABLE IF NOT EXISTS comprovantes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    personal_id INTEGER NOT NULL,
    aluno_id INTEGER NOT NULL,
    hash TEXT NOT NULL,
    tipo TEXT NOT NULL,
    mes TEXT,
    pacote_id INTEGER,
    valor INTEGER NOT NULL,
    recebido_em TEXT NOT NULL,
    criado_em TEXT NOT NULL
  )`,
  // O mesmo comprovante Pix não dá baixa duas vezes.
  `CREATE UNIQUE INDEX IF NOT EXISTS comprovante_unico ON comprovantes (personal_id, hash) WHERE tipo = 'e2e'`,
  `CREATE INDEX IF NOT EXISTS comprovantes_por_hash ON comprovantes (personal_id, hash)`,
  `CREATE INDEX IF NOT EXISTS comprovantes_por_aluno ON comprovantes (aluno_id)`,
  // Quem paga por um aluno (ex.: a mãe), lembrado quando o personal pede.
  `CREATE TABLE IF NOT EXISTS pagadores (
    personal_id INTEGER NOT NULL,
    nome_normalizado TEXT NOT NULL,
    nome TEXT NOT NULL,
    aluno_id INTEGER NOT NULL,
    criado_em TEXT NOT NULL,
    PRIMARY KEY (personal_id, nome_normalizado, aluno_id)
  )`,
  // Horários fixos de treino de cada aluno na semana (dia 0 = domingo; hora "HH:MM").
  `CREATE TABLE IF NOT EXISTS horarios (
    aluno_id INTEGER NOT NULL,
    dia INTEGER NOT NULL,
    hora TEXT NOT NULL,
    PRIMARY KEY (aluno_id, dia, hora)
  )`,
  // Propostas enviadas aos alunos. "conteudo" é a cópia exata do que o aluno viu (JSON); o aceite fica junto.
  `CREATE TABLE IF NOT EXISTS propostas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    personal_id INTEGER NOT NULL,
    token TEXT NOT NULL UNIQUE,
    aluno_id INTEGER,
    nome TEXT NOT NULL,
    whatsapp TEXT,
    modalidade TEXT NOT NULL,
    conteudo TEXT NOT NULL,
    criado_em TEXT NOT NULL,
    valida_ate TEXT NOT NULL,
    vista_em TEXT,
    aceita_em TEXT,
    aceite_nome TEXT,
    aceite_cpf TEXT,
    aceite_imagem INTEGER,
    aceite_ip TEXT,
    aceite_agente TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS propostas_por_personal ON propostas (personal_id)`,
  // Notificações no celular (Web Push): uma inscrição por aparelho em que o personal ativou os avisos.
  `CREATE TABLE IF NOT EXISTS push_inscricoes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    personal_id INTEGER NOT NULL,
    endpoint TEXT NOT NULL UNIQUE,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    aparelho TEXT,
    criado_em TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS push_por_personal ON push_inscricoes (personal_id)`,
  // Contas que o próprio personal apagou. Fica só o mínimo para a administração saber que houve a exclusão:
  // primeiro nome, e-mail mascarado e números da conta. Os dados dos alunos são apagados de vez.
  `CREATE TABLE IF NOT EXISTS contas_excluidas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    personal_id INTEGER NOT NULL,
    nome TEXT,
    email TEXT,
    plano TEXT,
    situacao TEXT,
    alunos INTEGER NOT NULL DEFAULT 0,
    criada_em TEXT,
    motivo TEXT,
    detalhe TEXT,
    excluida_em TEXT NOT NULL
  )`,
  // Avisos diários já enviados (aniversários): cada personal recebe no máximo um por dia e por canal.
  `CREATE TABLE IF NOT EXISTS avisos_enviados (
    personal_id INTEGER NOT NULL,
    data TEXT NOT NULL,
    canal TEXT NOT NULL,
    PRIMARY KEY (personal_id, data, canal)
  )`,
  // Registros de acesso do personal (Marco Civil da Internet, art. 15): IP, data e hora, guardados por 6 meses.
  // Ficam mesmo se a conta for apagada, até completar o prazo (obrigação legal).
  `CREATE TABLE IF NOT EXISTS acessos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    personal_id INTEGER NOT NULL,
    evento TEXT NOT NULL,
    ip TEXT,
    agente TEXT,
    em TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS acessos_por_personal ON acessos (personal_id, em)`,
  // Contador de uso (lib/uso.js): quantas vezes cada tela foi aberta por dia, sem dizer por quem.
  `CREATE TABLE IF NOT EXISTS uso (
    dia TEXT NOT NULL,
    tela TEXT NOT NULL,
    total INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (dia, tela)
  )`,
];

// Colunas acrescentadas depois da primeira versão. Se já existirem, o erro é ignorado.
const COLUNAS_NOVAS = [
  'ALTER TABLE personais ADD COLUMN recuperacao_hash TEXT',
  'ALTER TABLE alunos ADD COLUMN data_inicio TEXT', // AAAA-MM-DD
  'ALTER TABLE alunos ADD COLUMN mes_controle TEXT', // primeiro mês com mensalidade controlada
  'ALTER TABLE alunos ADD COLUMN gerar_desde TEXT', // retomada depois de um período inativo
  'ALTER TABLE pagamentos ADD COLUMN valor_previsto INTEGER',
  'ALTER TABLE pagamentos ADD COLUMN vencimento TEXT', // AAAA-MM-DD
  'ALTER TABLE pagamentos ADD COLUMN recebido_em TEXT', // data real do recebimento
  'ALTER TABLE pagamentos ADD COLUMN valor_recebido INTEGER',
  "ALTER TABLE alunos ADD COLUMN modo TEXT NOT NULL DEFAULT 'mensal'", // 'mensal' ou 'pacote'
  'ALTER TABLE alunos ADD COLUMN pacote_aulas INTEGER', // aulas por pacote (o valor do pacote fica em "valor")
  'ALTER TABLE alunos ADD COLUMN pacote_informado_em TEXT', // o aluno avisou que pagou um pacote novo
  "ALTER TABLE personais ADD COLUMN plano TEXT NOT NULL DEFAULT 'teste'", // 'teste', 'mensal' ou 'anual'
  'ALTER TABLE personais ADD COLUMN acesso_ate TEXT', // fim do teste ou do plano pago (ISO)
  'ALTER TABLE personais ADD COLUMN cortesia INTEGER NOT NULL DEFAULT 0', // acesso liberado pela administração, sem prazo
  'ALTER TABLE personais ADD COLUMN bloqueado INTEGER NOT NULL DEFAULT 0', // conta suspensa pela administração
  'ALTER TABLE assinatura_pagamentos ADD COLUMN recorrente_id INTEGER', // cobrança de uma renovação automática
  'ALTER TABLE alunos ADD COLUMN anamnese TEXT', // respostas do autocadastro (JSON); saúde só com consentimento
  'ALTER TABLE personais ADD COLUMN anamnese_ativa INTEGER NOT NULL DEFAULT 1', // o personal escolhe se o convite pede a anamnese
  'ALTER TABLE personais ADD COLUMN agenda TEXT', // grade de atendimento (JSON): duração da aula, vagas por horário e períodos de cada dia
  'ALTER TABLE alunos ADD COLUMN ja_treina INTEGER', // no convite: 1 = já treinava com o personal, 0 = aluno novo
  'ALTER TABLE personais ADD COLUMN usa_agenda INTEGER', // null: ainda não decidiu (primeiro acesso); 1 usa; 0 "não uso agenda"
  'ALTER TABLE personais ADD COLUMN modalidades TEXT', // como atende: presencial, online ou ambos (vazio = presencial)
  'ALTER TABLE alunos ADD COLUMN modalidade TEXT', // presencial ou online (vazio = presencial)
  'ALTER TABLE personais ADD COLUMN proposta TEXT', // modelo da proposta (JSON): dados profissionais, valores e condições
  'ALTER TABLE alunos ADD COLUMN nascimento TEXT', // aniversário "MM-DD" (sem o ano)
  'ALTER TABLE personais ADD COLUMN termos_versao TEXT', // versão dos termos de uso aceita (data da publicação)
  'ALTER TABLE personais ADD COLUMN termos_aceitos_em TEXT', // quando aceitou essa versão (ISO)
  'ALTER TABLE propostas ADD COLUMN imagem_retirada_em TEXT', // o aluno retirou a autorização de uso de imagem
  'ALTER TABLE pagamentos ADD COLUMN cobrar_na_pausa INTEGER', // 1: o personal pediu para cobrar este mês mesmo com a pausa
  'ALTER TABLE personais ADD COLUMN celular TEXT', // celular do personal, opcional (55 + DDD + número)
  'ALTER TABLE personais ADD COLUMN celular_pedido_em TEXT', // quando o app pediu o celular; não pede de novo
  'ALTER TABLE personais ADD COLUMN novidades_em TEXT', // autorizou receber novidades e ofertas (ISO)
  'ALTER TABLE personais ADD COLUMN novidades_retirada_em TEXT', // retirou essa autorização (ISO)
  'ALTER TABLE personais ADD COLUMN contatos TEXT', // mensagens da administração já enviadas (JSON: tipo e data)
];

// Conversão dos dados da primeira versão para o controle de mensalidades (roda uma única vez).
// Nada é apagado: só preenche o que faltava.
// Conversões de dados, uma por versão. Cada uma roda uma única vez, em ordem, e nada é apagado.
const CONVERSOES = [
  // Versão 2: dados da primeira versão passam a ter controle de mensalidades.
  {
    versao: 2,
    comandos: [
      "UPDATE alunos SET mes_controle = strftime('%Y-%m', mes_cadastro || '-01', '+1 month') WHERE mes_controle IS NULL AND status != 'novo'",
      "UPDATE alunos SET data_inicio = mes_inicio || '-01' WHERE data_inicio IS NULL AND mes_inicio IS NOT NULL",
      "INSERT INTO pausas (aluno_id, inicio, cobrar) SELECT id, date('now', '-3 hours'), 0 FROM alunos WHERE status = 'pausado'",
      "UPDATE alunos SET status = 'ativo' WHERE status = 'pausado'",
      'UPDATE pagamentos SET valor_previsto = (SELECT valor FROM alunos WHERE alunos.id = pagamentos.aluno_id) WHERE valor_previsto IS NULL',
      "UPDATE pagamentos SET vencimento = mes || '-' || printf('%02d', COALESCE((SELECT dia_venc FROM alunos WHERE alunos.id = pagamentos.aluno_id), 5)) WHERE vencimento IS NULL",
      "UPDATE pagamentos SET recebido_em = substr(confirmado_em, 1, 10) WHERE status = 'confirmado' AND recebido_em IS NULL",
      "UPDATE pagamentos SET valor_recebido = valor_previsto WHERE status = 'confirmado' AND valor_recebido IS NULL",
    ],
  },
  // Versão 3: alunos cadastrados antes do controle mensal tinham o mês do cadastro dado como quitado,
  // então esse mês ficava sem mensalidade. O controle deles passa a começar no próprio mês do cadastro.
  // Quem não tem data de início guardava esse mês na contagem de treino; ele sai de lá e volta quando for pago.
  {
    versao: 3,
    comandos: [
      "UPDATE alunos SET base_meses = MAX(base_meses - 1, 0), seq_base = MAX(seq_base - 1, 0) " +
        "WHERE status != 'novo' AND mes_inicio IS NULL AND criado_em < '2026-11-15T16:27:17' AND mes_controle = strftime('%Y-%m', mes_cadastro || '-01', '+1 month')",
      "UPDATE alunos SET mes_controle = mes_cadastro " +
        "WHERE status != 'novo' AND criado_em < '2026-11-15T16:27:17' AND mes_controle = strftime('%Y-%m', mes_cadastro || '-01', '+1 month')",
    ],
  },
  // Versão 4: controle por pacote de aulas. Só acrescenta colunas e tabelas; todos continuam como mensalidade.
  { versao: 4, comandos: ["UPDATE alunos SET modo = 'mensal' WHERE modo IS NULL"] },
  // Versão 5: assinatura do app. Quem já tinha conta ganha 7 dias de teste a partir de agora.
  {
    versao: 5,
    comandos: [
      "UPDATE personais SET plano = 'teste', acesso_ate = strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+7 days') WHERE acesso_ate IS NULL",
    ],
  },
  // Versão 6: renovação automática. Cada cobrança do Mercado Pago entra uma vez só.
  {
    versao: 6,
    comandos: [
      'CREATE UNIQUE INDEX IF NOT EXISTS cobranca_recorrente_unica ON assinatura_pagamentos (mp_pagamento) WHERE recorrente_id IS NOT NULL',
    ],
  },
  // Versão 7: anamnese no autocadastro do aluno (coluna nova, sem conversão de dados).
  { versao: 7, comandos: [] },
  // Versão 8: o personal liga ou desliga a anamnese no convite (coluna nova, ligada para todos).
  { versao: 8, comandos: [] },
  // Versão 9: agenda do personal e horários dos alunos. Todo personal decide no próximo acesso se usa a agenda.
  { versao: 9, comandos: ['UPDATE personais SET usa_agenda = 1 WHERE agenda IS NOT NULL AND usa_agenda IS NULL'] },
  // Versão 10: separação de alunos presenciais e online (colunas novas; quem já existe segue presencial).
  { versao: 10, comandos: [] },
  // Versão 11: propostas para alunos (tabela e coluna novas, sem conversão de dados).
  { versao: 11, comandos: [] },
  // Versão 12: aniversário dos alunos e aviso no celular (tabelas e coluna novas).
  { versao: 12, comandos: [] },
  // Versão 13: registro do aceite dos termos e da retirada da autorização de imagem (colunas novas).
  // Quem já tinha conta aceita a versão nova no próximo acesso.
  { versao: 13, comandos: [] },
  // Versão 14: o personal pode apagar a própria conta; a exclusão fica registrada para a administração (tabela nova).
  { versao: 14, comandos: [] },
  // Versão 15: vencimentos gravados com dia que o mês não tem (ex.: 2026-02-31, ao trocar o dia para 31 na edição
  // do aluno) passam para o último dia daquele mês. Datas válidas não mudam. Também cria os registros de acesso
  // e a opção de cobrar um mês mesmo durante a pausa (tabela e coluna novas).
  {
    versao: 15,
    comandos: [
      "UPDATE pagamentos SET vencimento = date(substr(vencimento, 1, 7) || '-01', '+1 month', '-1 day') " +
        "WHERE vencimento IS NOT NULL AND length(vencimento) = 10 AND date(vencimento) IS NOT vencimento",
    ],
  },
  // Versão 16: contador de uso das telas (tabela nova, sem conversão de dados).
  { versao: 16, comandos: [] },
  // Versão 17: celular do personal, autorização para novidades e mensagens da administração (colunas novas).
  { versao: 17, comandos: [] },
];
const VERSAO = CONVERSOES[CONVERSOES.length - 1].versao;

let pronto = false;

export async function prepararBanco(db) {
  if (pronto) return;
  await db.batch([...TABELAS, ...TABELAS_NOVAS].map((sql) => db.prepare(sql)));
  const meta = await db.prepare("SELECT valor FROM meta WHERE chave = 'versao'").first();
  const atual = Number(meta?.valor || 1);
  if (atual < VERSAO) {
    for (const sql of COLUNAS_NOVAS) {
      try {
        await db.prepare(sql).run();
      } catch {
        /* coluna já existe */
      }
    }
    for (const c of CONVERSOES) {
      if (c.versao <= atual) continue;
      // Cada versão é gravada junto com o número dela: ou entra tudo, ou nada.
      await db.batch([
        ...c.comandos.map((sql) => db.prepare(sql)),
        db.prepare("INSERT INTO meta (chave, valor) VALUES ('versao', ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor").bind(String(c.versao)),
      ]);
    }
  }
  pronto = true;
}

// Usado só nos testes, para simular um banco novo.
export function esquecerBanco() {
  pronto = false;
}

// {personal} vira o primeiro nome do personal e {meses} os meses de treino do aluno.
export const FRASES_PADRAO = [
  'Mais um mês aguentando {personal}.',
  '{meses} meses e {personal} ainda não desistiu de mim.',
  'Paguei para sofrer mais 30 dias. De nada, {personal}.',
  '{personal} disse “só mais uma”. Isso faz {meses} meses.',
  'Renovado: mais um mês ouvindo “tá fácil, vai!”',
  'Minha evolução agradece. Minhas pernas, não.',
];
