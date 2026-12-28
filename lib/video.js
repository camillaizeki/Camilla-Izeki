// Vídeos da página de vendas. O Safari só toca vídeo de servidor que atende pedidos de trecho (cabeçalho Range),
// e a entrega direta dos arquivos não garante isso. /video/<nome> lê public/vendas/<nome>.mp4 e devolve o trecho pedido.
export async function entregarVideo(request, env, nome) {
  if (!/^[a-z0-9-]+$/.test(nome)) return new Response('Não encontrado', { status: 404 });
  const r = await env.ASSETS.fetch(new Request(new URL(`/vendas/${nome}.mp4`, request.url)));
  if (r.status !== 200 || !/^video\//.test(r.headers.get('content-type') || '')) return new Response('Não encontrado', { status: 404 });
  const dados = await r.arrayBuffer();
  const total = dados.byteLength;
  const cabecalhos = { 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'cache-control': 'public, max-age=86400' };
  const trecho = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') || '');
  if (!trecho || (!trecho[1] && !trecho[2])) return new Response(dados, { headers: { ...cabecalhos, 'content-length': String(total) } });
  // "bytes=0-99", "bytes=100-" (até o fim) ou "bytes=-100" (os últimos 100)
  const inicio = trecho[1] ? Number(trecho[1]) : Math.max(0, total - Number(trecho[2]));
  const fim = trecho[1] && trecho[2] ? Math.min(Number(trecho[2]), total - 1) : total - 1;
  if (inicio > fim) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${total}` } });
  return new Response(dados.slice(inicio, fim + 1), {
    status: 206,
    headers: { ...cabecalhos, 'content-length': String(fim - inicio + 1), 'content-range': `bytes ${inicio}-${fim}/${total}` },
  });
}
