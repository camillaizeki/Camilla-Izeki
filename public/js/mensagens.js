// Textos que a administração envia aos personais, assinados pela Japa, do Renova.AI. Podem ser editados antes do envio.
export const MOMENTOS = {
  boas_vindas: { nome: 'Boas-vindas', assunto: 'Que bom ter você no Renova.AI 💚' },
  parado: { nome: 'Oferecer ajuda', assunto: 'Quer uma ajuda para começar?' },
  teste_acabando: { nome: 'Teste acabando', assunto: 'Seu teste do Renova.AI está acabando' },
  teste_acabou: { nome: 'Teste acabou', assunto: 'O que faltou no Renova.AI?' },
  novidade: { nome: 'Novidade ou oferta', assunto: 'Novidade no Renova.AI 💚' },
  livre: { nome: 'Mensagem livre', assunto: 'Mensagem do Renova.AI 💚' },
};

const prazo = (dias) => (dias > 1 ? `em ${dias} dias` : dias === 1 ? 'em 1 dia' : 'hoje');

export function textoMensagem(tipo, u, endereco) {
  const oi = `Oi, ${u.nome.trim().split(/\s+/)[0]}! Aqui é a Japa, do Renova.AI 💚`;
  const painel = `${endereco}/painel`;
  return {
    boas_vindas:
      `${oi} Que bom ter você com a gente!\n\nPara começar sem trabalho:\n\n1. Entre no seu painel: ${painel}\n2. Na aba Novos, copie o seu link de convite\n3. Mande esse link de convite para seus alunos\n\nEles se cadastram sozinhos e você só confirma.\n\nQualquer dúvida, é só responder esta mensagem.`,
    parado:
      `${oi} Passando para saber se deu tudo certo no começo.\n\n${u.ativos ? `Você já tem ${u.ativos} ${u.ativos === 1 ? 'aluno cadastrado' : 'alunos cadastrados'}. Quer ajuda com o próximo passo?` : 'Quer ajuda para cadastrar seus primeiros alunos? Leva poucos minutos.'}\n\nÉ só responder esta mensagem.`,
    teste_acabando:
      `${oi} Seu teste grátis termina ${prazo(u.diasRestantes)}. Como foi até aqui?\n\nPara continuar de onde parou, abra a aba Conta e toque em Ver planos:\n${painel}\n\nSe ficou alguma dúvida, é só responder esta mensagem.`,
    teste_acabou:
      `${oi} Seu teste grátis terminou, e seus alunos e pagamentos continuam guardados.\n\nO que faltou para o Renova.AI ajudar na sua rotina? Sua resposta ajuda muito a gente.\n\nSe quiser continuar, é só escolher um plano:\n${painel}`,
    novidade:
      `${oi} Tem novidade no app:\n\n[escreva aqui a novidade ou a oferta]\n\n${painel}\n\nSe não quiser mais receber novidades, responda SAIR ou desligue na aba Conta.`,
    livre: `${oi}\n\n`, // só a saudação: o resto é escrito na hora
  }[tipo];
}
