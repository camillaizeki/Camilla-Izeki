// Contato do Renova.AI com o personal: em que momento ele está e quais mensagens já foram enviadas.
// Quem envia é a administração, pelo próprio WhatsApp ou e-mail; o app só prepara o texto e anota a data.
import { diasRestantes, situacaoDoAcesso } from './assinatura.js';

export const TIPOS_CONTATO = ['boas_vindas', 'parado', 'teste_acabando', 'teste_acabou', 'novidade', 'livre'];
// Personal ativado: meta usada nos "Primeiros passos" do painel e na escolha da mensagem.
export const META_ALUNOS = 5;
const DIA = 86400000;
const DIAS_DEPOIS_DO_TESTE = 30; // passado esse prazo, a conta sai da lista de quem chamar

export function lerContatos(texto) {
  try {
    const c = JSON.parse(texto || '{}');
    return c && typeof c === 'object' && !Array.isArray(c) ? c : {};
  } catch {
    return {};
  }
}

export const aceitaNovidades = (p) => !!p.novidades_em && !p.novidades_retirada_em;

// Mensagem que combina com o momento do personal (null: nada a dizer agora).
export function momentoDoContato(p, { alunos = 0, baixas = 0 } = {}, agora = new Date()) {
  const situacao = situacaoDoAcesso(p, agora);
  if (situacao === 'teste_encerrado') {
    return agora - new Date(p.acesso_ate || p.criado_em) <= DIAS_DEPOIS_DO_TESTE * DIA ? 'teste_acabou' : null;
  }
  if (situacao !== 'teste') return null;
  if (diasRestantes(p.acesso_ate, agora) <= 2) return 'teste_acabando';
  if (alunos >= META_ALUNOS && baixas > 0) return null;
  return agora - new Date(p.criado_em) < DIA ? 'boas_vindas' : 'parado';
}
