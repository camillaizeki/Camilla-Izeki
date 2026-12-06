// Campo de aniversário (dia e mês, sem o ano), usado no cadastro do painel e no link de cadastro do aluno.
import { el } from './comum.js';
import { MESES, validarNascimento } from './aniversario.js';

export function campoAniversario(prefixo, valor, { rotulo = 'Aniversário (opcional)', dica = '' } = {}) {
  const [mes, dia] = valor ? valor.split('-').map(Number) : [0, 0];
  const sDia = el('select', { id: prefixo + 'NascDia', name: prefixo + 'NascDia', 'aria-label': 'Dia do aniversário' },
    el('option', { value: '' }, 'Dia'),
    Array.from({ length: 31 }, (_, i) => el('option', { value: String(i + 1), selected: dia === i + 1 }, String(i + 1)))
  );
  const sMes = el('select', { id: prefixo + 'NascMes', name: prefixo + 'NascMes', 'aria-label': 'Mês do aniversário' },
    el('option', { value: '' }, 'Mês'),
    MESES.map((m, i) => el('option', { value: String(i + 1), selected: mes === i + 1 }, m.charAt(0).toUpperCase() + m.slice(1)))
  );
  return {
    no: el('div', { class: 'campo', role: 'group', 'aria-labelledby': prefixo + 'NascRotulo' },
      el('span', { class: 'rotulo-campo', id: prefixo + 'NascRotulo' }, rotulo),
      el('div', { class: 'dupla nascimento' }, sDia, sMes),
      dica && el('p', { class: 'pequeno suave' }, dica)
    ),
    // { valor: "MM-DD" | null } ou { erro }
    ler() {
      if (!sDia.value && !sMes.value) return { valor: null };
      if (!sDia.value || !sMes.value) return { erro: 'Escolha o dia e o mês do aniversário.' };
      try {
        return { valor: validarNascimento({ dia: sDia.value, mes: sMes.value }) };
      } catch (e) {
        return { erro: e.message };
      }
    },
  };
}
