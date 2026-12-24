// Página da proposta (/p/<código>): o aluno vê valores e condições e aceita com nome e CPF.
// Também serve para salvar em PDF (imprimir), com o registro do aceite.
import { api, el, icone, reais, montar, formatarWhats } from './comum.js';
import { cpfValido, formatarCpf } from './proposta-modelo.js';
import { contarTela } from './uso.js';

const token = location.pathname.split('/').filter(Boolean)[1] || '';
let d = null; // { proposta, situacao, dono, aceite, cadastro }
let erro = '';
let enviando = false;

const dataBR = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '');
const dataHoraBR = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).replace(',', ' às');
const primeiro = (nome) => String(nome || '').trim().split(/\s+/)[0];

function foto(p) {
  if (p.temFoto) return el('img', { class: 'foto', src: '/api/foto/' + p.slug, alt: 'Foto de ' + p.nome });
  return el('div', { class: 'foto vazia', 'aria-hidden': 'true' }, p.nome.slice(0, 1));
}

const secao = (titulo, ...filhos) => el('section', { class: 'coluna', style: 'gap: 10px' }, el('h2', {}, titulo), ...filhos);

function linkWhats(texto) {
  return `https://wa.me/${d.proposta.personal.whatsapp}?text=${encodeURIComponent(texto)}`;
}

function cartaoAceite() {
  const pr = d.proposta;
  const P = pr.personal.nome;
  if (d.aceite) {
    const c = d.cadastro;
    const cadastro = c && `/c/${encodeURIComponent(c.slug)}?` + new URLSearchParams({
      nome: c.nome, ...(c.whatsapp && { whats: c.whatsapp }), mod: c.modalidade, ...(c.dia && { dia: String(c.dia) }), proposta: token,
    });
    return el('div', { class: 'cartao proposta-aceita' },
      el('div', { class: 'linha', style: 'gap: 8px' }, icone('check', { tamanho: 22, cor: '#00796A', traco: 3 }), el('h2', {}, 'Proposta aceita')),
      el('p', {}, `Aceita em ${dataHoraBR(d.aceite.em)} por ${d.aceite.nome}, CPF ${d.aceite.cpf}.`),
      el('p', { class: 'pequeno suave' }, d.aceite.imagem ? `Autorizou o uso de imagem nas redes de ${P}.` : 'Não autorizou o uso de imagem.'),
      !d.dono && el('div', { class: 'coluna nao-imprimir' },
        cadastro && el('a', { class: 'botao', href: cadastro }, 'Fazer meu cadastro'),
        cadastro && el('p', { class: 'pequeno suave' }, 'Leva 1 minuto. Seus dados já vão preenchidos.'),
        el('a', { class: 'botao claro', href: linkWhats(`Oi, ${primeiro(P)}! Acabei de aceitar a sua proposta de ${pr.titulo.toLowerCase()}.`), target: '_blank', rel: 'noopener' }, `Avisar ${primeiro(P)} no WhatsApp`)
      )
    );
  }
  if (d.situacao === 'vencida') {
    return el('div', { class: 'cartao' },
      el('h2', {}, 'Esta proposta venceu'),
      el('p', { class: 'suave' }, `O prazo para aceitar terminou em ${dataBR(pr.validaAte)}. Peça uma proposta atualizada.`),
      !d.dono && el('a', { class: 'botao nao-imprimir', href: linkWhats(`Oi, ${primeiro(P)}! A proposta que você me enviou venceu. Pode me mandar uma nova?`), target: '_blank', rel: 'noopener' }, `Falar com ${primeiro(P)}`)
    );
  }

  const nome = el('input', { id: 'aNome', type: 'text', required: true, autocomplete: 'name', value: pr.para });
  const cpf = el('input', { id: 'aCpf', type: 'text', required: true, inputmode: 'numeric', autocomplete: 'off', placeholder: '000.000.000-00', oninput: (e) => { e.target.value = formatarCpf(e.target.value); } });
  const imagem = el('input', { type: 'checkbox' });
  const aceite = el('input', { type: 'checkbox', required: true });
  const mensagem = el('p', { class: 'erro', role: 'alert', hidden: !erro }, erro);
  const avisar = (t) => { mensagem.textContent = t; mensagem.hidden = false; mensagem.scrollIntoView({ block: 'center', behavior: 'smooth' }); };
  return el('form', {
    class: 'cartao aceite nao-imprimir',
    onsubmit: async (e) => {
      e.preventDefault();
      if (d.dono) return avisar('Esta é a sua proposta: o aceite fica com o aluno.');
      if (nome.value.trim().split(/\s+/).length < 2) return avisar('Escreva seu nome completo.');
      if (!cpfValido(cpf.value)) return avisar('Confira o CPF.');
      if (!aceite.checked) return avisar('Marque que leu e aceita a proposta.');
      if (enviando) return;
      enviando = true;
      e.submitter && (e.submitter.disabled = true);
      try {
        await api(`proposta/${token}/aceite`, 'POST', { nome: nome.value, cpf: cpf.value, imagem: imagem.checked, aceite: true });
        erro = '';
        await carregar();
        desenhar();
        document.querySelector('.proposta-aceita')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      } catch (err) {
        avisar(err.message);
        e.submitter && (e.submitter.disabled = false);
      } finally {
        enviando = false;
      }
    },
  },
    el('h2', {}, 'Aceitar a proposta'),
    el('p', { class: 'pequeno suave' }, `Válida até ${dataBR(pr.validaAte)}.`),
    el('div', { class: 'campo' }, el('label', { for: 'aNome' }, 'Seu nome completo'), nome),
    el('div', { class: 'campo' }, el('label', { for: 'aCpf' }, 'CPF'), cpf),
    el('label', { class: 'marca' }, imagem, el('span', { class: 'pequeno' }, `Autorizo o uso de fotos e vídeos dos treinos nas redes de ${P} (opcional).`)),
    el('label', { class: 'marca' }, aceite, el('span', { class: 'pequeno', style: 'font-weight: 600' }, 'Li e aceito esta proposta e as condições acima.')),
    mensagem,
    el('button', { class: 'botao', type: 'submit' }, 'Aceitar proposta'),
    el('p', { class: 'pequeno suave' }, 'Ao aceitar, ficam registrados seu nome, CPF, data, hora e endereço IP. ', el('a', { href: '/privacidade' }, 'Privacidade'))
  );
}

function desenhar() {
  const pr = d.proposta;
  const p = pr.personal;
  const linhaProfissional = [p.titulo, `CREF ${p.cref}`].join(' · ');
  document.title = `Proposta para ${primeiro(pr.para)} | ${p.nome}`;
  montar(
    d.dono && el('p', { class: 'aviso nao-imprimir' }, 'Você está vendo a proposta como o aluno vai ver. Só ele pode aceitar.'),
    el('header', { class: 'linha', style: 'gap: 14px' },
      foto(p),
      el('div', { class: 'cresce' },
        el('h2', {}, p.nome),
        el('p', { class: 'pequeno suave' }, linhaProfissional)
      )
    ),
    el('div', { class: 'cartao escuro proposta-capa' },
      el('p', { class: 'proposta-rotulo' }, 'Proposta'),
      el('h1', {}, pr.titulo),
      el('p', {}, 'Para ', el('strong', {}, pr.para)),
      el('p', { class: 'pequeno suave' }, `Emitida em ${dataBR(pr.emitidaEm)} · válida até ${dataBR(pr.validaAte)}`)
    ),
    (p.anos || p.formacao.length || p.locais) && secao('Sobre mim',
      p.anos > 0 && el('span', { class: 'sequencia' }, `${p.anos} ${p.anos === 1 ? 'ano' : 'anos'} de experiência`),
      p.formacao.length > 0 && el('ul', { class: 'lista-proposta' }, p.formacao.map((f) => el('li', {}, f))),
      p.locais && el('p', { class: 'pequeno' }, el('span', { class: 'suave' }, 'Onde atendo: '), p.locais)
    ),
    pr.incluso.length > 0 && secao('O que está incluso',
      el('ul', { class: 'lista-check' }, pr.incluso.map((t) => el('li', {}, icone('check', { tamanho: 18, cor: '#00796A', traco: 3 }), el('span', {}, t))))
    ),
    secao('Investimento',
      pr.grupos.map((g) => el('div', { class: 'cartao', style: 'gap: 4px; padding: 6px 16px' },
        pr.grupos.length > 1 && el('h3', { style: 'padding-top: 10px' }, g.rotulo),
        g.itens.map((x) => el('div', { class: 'preco' + (x.destaque ? ' destaque' : '') },
          el('div', { class: 'cresce' },
            x.destaque && el('span', { class: 'preco-selo' }, 'Sugerido para você'),
            el('p', {}, x.descricao)
          ),
          el('p', { class: 'preco-valor' }, reais(x.valor), el('span', {}, g.unidade))
        ))
      )),
      pr.pagamento.textoProprio && pr.pagamento.dia && el('p', { class: 'pequeno' }, el('span', { class: 'suave' }, 'Vencimento: '), `todo dia ${pr.pagamento.dia}`),
      pr.observacao && el('p', { class: 'aviso', style: 'font-weight: 500; white-space: pre-line' }, pr.observacao)
    ),
    secao('Condições',
      el('div', { class: 'cartao', style: 'gap: 12px' },
        pr.condicoes.map((c) => el('div', {}, el('p', { style: 'font-weight: 600' }, c.titulo), el('p', { class: 'pequeno suave', style: 'white-space: pre-line' }, c.texto)))
      )
    ),
    cartaoAceite(),
    el('footer', { class: 'coluna', style: 'gap: 6px; padding-top: 4px' },
      el('p', { class: 'pequeno', style: 'font-weight: 600' }, p.nome),
      el('p', { class: 'pequeno suave' }, [linhaProfissional, p.documento && `CPF/CNPJ ${p.documento}`].filter(Boolean).join(' · ')),
      el('p', { class: 'pequeno suave' },
        el('a', { href: `https://wa.me/${p.whatsapp}`, target: '_blank', rel: 'noopener' }, 'WhatsApp ' + formatarWhats(p.whatsapp)),
        p.email && ' · ', p.email && el('a', { href: 'mailto:' + p.email }, p.email)
      ),
      el('div', { class: 'linha entre nao-imprimir', style: 'margin-top: 6px' },
        el('button', { class: 'link pequeno', onclick: () => window.print() }, 'Salvar em PDF'),
        el('a', { class: 'pequeno suave', href: '/privacidade' }, 'Privacidade')
      ),
      el('p', { class: 'pequeno suave so-impressao' }, `Documento gerado pelo Renova.AI em ${new Date().toLocaleDateString('pt-BR')}.`)
    )
  );
}

async function carregar() {
  d = await api('proposta/' + token);
}

try {
  await carregar();
  contarTela('aluno:proposta');
  desenhar();
} catch (e) {
  montar(el('h1', {}, 'Proposta não encontrada'), el('p', { class: 'suave' }, e.message));
}
