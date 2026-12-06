// Aniversário dos alunos: regras usadas no celular e no servidor (o servidor importa este arquivo).
// Guardamos só o dia e o mês ("MM-DD"): é o que basta para lembrar o personal, sem pedir a idade de ninguém.
// Quem nasceu em 29 de fevereiro comemora no dia 28 nos anos que não são bissextos.

export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const DIAS_NO_MES = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const bissexto = (ano) => (ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0;
const dois = (n) => String(n).padStart(2, '0');

// Aceita "MM-DD", "AAAA-MM-DD" ou { dia, mes }. Devolve "MM-DD", null (vazio) ou lança Error com a mensagem.
export function validarNascimento(valor) {
  if (valor == null || valor === '') return null;
  let dia;
  let mes;
  if (typeof valor === 'object') {
    dia = Number(valor.dia);
    mes = Number(valor.mes);
    if (!valor.dia && !valor.mes) return null;
  } else {
    const m = String(valor).match(/^(?:\d{4}-)?(\d{2})-(\d{2})$/);
    if (!m) throw new Error('Confira a data de aniversário.');
    mes = Number(m[1]);
    dia = Number(m[2]);
  }
  if (!Number.isInteger(mes) || mes < 1 || mes > 12) throw new Error('Escolha o mês do aniversário.');
  if (!Number.isInteger(dia) || dia < 1 || dia > DIAS_NO_MES[mes - 1]) throw new Error('Confira o dia do aniversário.');
  return `${dois(mes)}-${dois(dia)}`;
}

// Data em que o aniversário cai num ano ("AAAA-MM-DD").
export function aniversarioNoAno(nasc, ano) {
  const [mes, dia] = nasc.split('-').map(Number);
  const d = mes === 2 && dia === 29 && !bissexto(ano) ? 28 : dia;
  return `${ano}-${dois(mes)}-${dois(d)}`;
}

export const ehAniversario = (nasc, hojeISO) => !!nasc && aniversarioNoAno(nasc, Number(hojeISO.slice(0, 4))) === hojeISO;

// Quantos dias faltam para o próximo aniversário (0 = hoje).
export function diasAteAniversario(nasc, hojeISO) {
  if (!nasc) return null;
  const ano = Number(hojeISO.slice(0, 4));
  let alvo = aniversarioNoAno(nasc, ano);
  if (alvo < hojeISO) alvo = aniversarioNoAno(nasc, ano + 1);
  return Math.round((Date.parse(alvo + 'T12:00:00Z') - Date.parse(hojeISO + 'T12:00:00Z')) / 86400000);
}

// "12 de março"
export function rotuloNascimento(nasc) {
  if (!nasc) return '';
  const [mes, dia] = nasc.split('-').map(Number);
  return `${dia} de ${MESES[mes - 1]}`;
}

// Alunos que fazem aniversário hoje, por ordem de nome. Aluno inativo fica de fora.
export function aniversariantesDoDia(alunos, hojeISO) {
  return alunos
    .filter((a) => a.status !== 'inativo' && ehAniversario(a.nascimento, hojeISO))
    .sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR'));
}

// Próximos aniversários (sem contar hoje), até "dias" à frente.
export function proximosAniversarios(alunos, hojeISO, dias = 7) {
  return alunos
    .filter((a) => a.status !== 'inativo' && a.nascimento)
    .map((a) => ({ aluno: a, faltam: diasAteAniversario(a.nascimento, hojeISO) }))
    .filter((x) => x.faltam > 0 && x.faltam <= dias)
    .sort((x, y) => x.faltam - y.faltam || x.aluno.nome.localeCompare(y.aluno.nome, 'pt-BR'));
}

const primeiroNome = (nome) => String(nome || '').trim().split(/\s+/)[0];

// "Ana", "Ana e Bruno", "Ana, Bruno e Carla"; a partir de "max + 1" nomes: "Ana, Bruno, Carla e mais 2".
export function juntarNomes(nomes, max = 3) {
  const n = nomes.map(primeiroNome);
  if (n.length > max) return n.slice(0, max).join(', ') + ` e mais ${n.length - max}`;
  return n.length <= 1 ? n.join('') : n.slice(0, -1).join(', ') + ' e ' + n[n.length - 1];
}

// Mensagem pronta para o personal mandar pelo WhatsApp.
export function mensagemParabens(nomeAluno, nomePersonal) {
  return `Feliz aniversário, ${primeiroNome(nomeAluno)}! 🎂🎉 Que o seu novo ano venha com muita saúde, energia e conquistas, dentro e fora do treino. Conte comigo nessa jornada! Um abraço, ${primeiroNome(nomePersonal)}`;
}

// Título e texto da notificação no celular. Vários aniversariantes no mesmo dia: uma notificação só, com os nomes.
export function textoDoAviso(nomes) {
  const titulo = nomes.length === 1
    ? `🎂 Hoje é aniversário de ${juntarNomes(nomes)}`
    : `🎂 Hoje tem ${nomes.length} aniversariantes: ${juntarNomes(nomes)}`;
  const corpo = nomes.length === 1 ? 'Toque para mandar os parabéns pelo WhatsApp.' : 'Toque para mandar os parabéns de cada um pelo WhatsApp.';
  return { titulo, corpo };
}
