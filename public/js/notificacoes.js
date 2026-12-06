// Notificações no celular (Web Push) para o aviso de aniversário dos alunos.
// Android: funcionam no Chrome, mesmo sem instalar. iPhone: só com o Renova.AI na tela de início (iOS 16.4 ou mais novo).
import { api } from './comum.js';
import { ehIOS, instalado } from './instalar.js';

export const pushSuportado = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

// 'ativo' | 'inativo' | 'bloqueado' (o personal negou no navegador) | 'instalar' (iPhone fora da tela de início) | 'indisponivel'
export async function estadoDoPush() {
  if (ehIOS && !instalado()) return 'instalar';
  if (!pushSuportado()) return 'indisponivel';
  if (Notification.permission === 'denied') return 'bloqueado';
  try {
    const registro = await navigator.serviceWorker.getRegistration('/');
    const inscricao = await registro?.pushManager.getSubscription();
    return inscricao && Notification.permission === 'granted' ? 'ativo' : 'inativo';
  } catch {
    return 'indisponivel';
  }
}

const deBase64url = (t) => {
  let s = t.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
};

const nomeDoAparelho = () => {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua) || ehIOS) return 'iPad';
  if (/Android/.test(ua)) return 'Android';
  if (/Windows/.test(ua)) return 'Windows';
  if (/Mac/.test(ua)) return 'Mac';
  return 'Navegador';
};

async function enviarInscricao(inscricao) {
  const j = inscricao.toJSON();
  await api('notificacoes', 'POST', { endpoint: j.endpoint, keys: j.keys, aparelho: nomeDoAparelho() });
}

// Precisa ser chamado no toque de um botão (o navegador só pede a permissão assim).
export async function ativarPush() {
  if (!pushSuportado()) throw new Error('Este navegador não mostra notificações. No iPhone, abra o Renova.AI pela tela de início.');
  const permissao = await Notification.requestPermission();
  if (permissao !== 'granted') {
    throw new Error(permissao === 'denied'
      ? 'As notificações estão bloqueadas para o Renova.AI. Libere nas configurações do navegador ou do celular e tente de novo.'
      : 'Toque em "Permitir" para receber os avisos.');
  }
  const registro = (await navigator.serviceWorker.getRegistration('/')) || (await navigator.serviceWorker.register('/sw.js'));
  await navigator.serviceWorker.ready;
  const { chave } = await api('notificacoes/chave');
  let inscricao = await registro.pushManager.getSubscription();
  // Inscrição feita com outra chave (ex.: chaves trocadas no servidor): refaz.
  const atual = inscricao?.options?.applicationServerKey;
  if (inscricao && atual && btoa(String.fromCharCode(...new Uint8Array(atual))) !== btoa(String.fromCharCode(...deBase64url(chave)))) {
    await inscricao.unsubscribe().catch(() => {});
    inscricao = null;
  }
  if (!inscricao) inscricao = await registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deBase64url(chave) });
  await enviarInscricao(inscricao);
}

export async function desativarPush() {
  const registro = await navigator.serviceWorker.getRegistration('/');
  const inscricao = await registro?.pushManager.getSubscription();
  if (!inscricao) return;
  await api('notificacoes', 'DELETE', { endpoint: inscricao.endpoint }).catch(() => {});
  await inscricao.unsubscribe().catch(() => {});
}

// Ao abrir o painel com as notificações ativas, confirma a inscrição no servidor (uma vez por sessão).
let confirmado = false;
export async function confirmarInscricao() {
  if (confirmado || !pushSuportado() || Notification.permission !== 'granted') return;
  confirmado = true;
  try {
    const registro = await navigator.serviceWorker.getRegistration('/');
    const inscricao = await registro?.pushManager.getSubscription();
    if (inscricao) await enviarInscricao(inscricao);
  } catch { /* tenta de novo na próxima abertura */ }
}

export const testarPush = () => api('notificacoes/teste', 'POST', {});
