// Contador de uso: avisa que uma tela foi aberta, sem dizer por quem (lib/uso.js). Falha em silêncio.
let ultima = '';
export function contarTela(tela) {
  if (tela === ultima) return; // redesenhar a mesma tela não conta de novo
  ultima = tela;
  fetch('/api/uso', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tela }), keepalive: true }).catch(() => {});
}
