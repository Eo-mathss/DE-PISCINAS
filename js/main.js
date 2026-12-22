// Interface da página. A maquete fica em piscina3d.js e as fotos em fotos/lista.js.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

// ---------- menu do celular ----------
const menu = $('#menu'), btnMenu = $('#btn-menu');
const abrirMenu = (sim) => {
  menu.classList.toggle('aberto', sim);
  btnMenu.setAttribute('aria-expanded', sim);
  btnMenu.textContent = sim ? 'Fechar' : 'Menu';
};
btnMenu.addEventListener('click', () => abrirMenu(!menu.classList.contains('aberto')));
menu.addEventListener('click', (e) => { if (e.target.closest('a')) abrirMenu(false); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu.classList.contains('aberto')) { abrirMenu(false); btnMenu.focus(); } });

// ---------- letra maior ----------
const btnLetra = $('#btn-letra');
const letra = (sim) => { document.documentElement.classList.toggle('letra-maior', sim); btnLetra.setAttribute('aria-pressed', sim); };
// O navegador pode bloquear o armazenamento (aba anônima); o botão funciona mesmo assim.
try { letra(localStorage.getItem('letra') === '1'); } catch { /* sem armazenamento */ }
btnLetra.addEventListener('click', () => {
  const sim = btnLetra.getAttribute('aria-pressed') !== 'true';
  letra(sim);
  try { localStorage.setItem('letra', sim ? '1' : '0'); } catch { /* sem armazenamento */ }
});

// ---------- WhatsApp flutuante: some enquanto já há um botão grande na tela ----------
const flutua = $('.flutua'), visiveis = new Set();
const olho = new IntersectionObserver((es) => {
  es.forEach((e) => visiveis[e.isIntersecting ? 'add' : 'delete'](e.target));
  flutua.classList.toggle('escondida', visiveis.size > 0);
});
// No formulário ele também some, para não cobrir os botões de medida.
$$('main .zap, #monte-form').forEach((z) => olho.observe(z));

// ---------- fotos ----------
const fotos = window.FOTOS || {};
const galeria = $('#galeria'), ampliar = $('#ampliar');
const caminho = (nome) => 'fotos/' + encodeURIComponent(nome);
const conferirGaleria = () => { $('#fotos').hidden = !galeria.children.length; };
$('#fotos-titulo').textContent = fotos.titulo || 'Fotos';
for (const f of fotos.obras || []) {
  const legenda = f.legenda || 'Piscina';
  const fig = document.createElement('figure'), bt = document.createElement('button'), img = new Image();
  bt.type = 'button'; bt.setAttribute('aria-label', 'Ampliar foto: ' + legenda);
  img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; img.width = 1200; img.height = 900;
  // Nome digitado errado: some só aquela foto, sem quadro quebrado no site.
  img.onerror = () => { fig.remove(); conferirGaleria(); };
  img.src = caminho(f.arquivo);
  const leg = document.createElement('figcaption');
  leg.textContent = legenda;
  bt.append(img); fig.append(bt, leg); galeria.append(fig);
  bt.addEventListener('click', () => { verFoto(fig); ampliar.showModal(); });
}
conferirGaleria();
const andar = (d) => galeria.scrollBy({ left: d * (galeria.firstElementChild?.offsetWidth + 16) });
$('#foto-volta').addEventListener('click', () => andar(-1));
$('#foto-vai').addEventListener('click', () => andar(1));

let fotoAtual = null;
function verFoto(fig) {
  fotoAtual = fig;
  const legenda = $('figcaption', fig).textContent;
  $('img', ampliar).src = $('img', fig).src; $('img', ampliar).alt = legenda; $('p', ampliar).textContent = legenda;
}
function trocarFoto(d) {
  const todas = [...galeria.children], i = todas.indexOf(fotoAtual);
  verFoto(todas[(i + d + todas.length) % todas.length]);
}
ampliar.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (e.target === ampliar || b?.hasAttribute('data-fechar')) ampliar.close();
  else if (b) trocarFoto(+b.dataset.passo);
});
ampliar.addEventListener('keydown', (e) => {
  const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (d) { e.preventDefault(); trocarFoto(d); }
});

// Enquanto a foto não existe, fica o quadro com a marca.
if (fotos.retrato) {
  const img = new Image();
  img.alt = 'Edemilson Martins';
  img.onload = () => $('#retrato').replaceChildren(img);
  img.src = caminho(fotos.retrato);
}

// ---------- abas de serviço ----------
const abas = $$('[role=tab]'), palco = $('#palco-servicos');
let maqueteServicos = null, servicoAtual = 'alvenaria';

function mostrarServico(id, { animar = true } = {}) {
  servicoAtual = id;
  abas.forEach((a) => {
    const ativa = a.dataset.servico === id;
    a.setAttribute('aria-selected', ativa); a.tabIndex = ativa ? 0 : -1;
    $('#' + a.getAttribute('aria-controls')).hidden = !ativa;
  });
  palco.dataset.servico = id;
  if (maqueteServicos) maqueteServicos.mostrar(id, animar);
}
abas.forEach((a, i) => {
  a.addEventListener('click', () => mostrarServico(a.dataset.servico));
  a.addEventListener('keydown', (e) => {
    const passo = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!passo) return;
    e.preventDefault();
    const n = abas[(i + passo + abas.length) % abas.length];
    n.focus(); mostrarServico(n.dataset.servico);
  });
});
mostrarServico(servicoAtual);

// ---------- maquetes 3D ----------
iniciar3D().catch((erro) => {
  console.error('A maquete 3D não abriu:', erro);
  document.documentElement.classList.add('sem-3d');
});

async function iniciar3D() {
  // Repassa o ?v= do index.html, para a maquete nunca ficar de uma versão e a página de outra.
  const { Piscina3D, ETAPAS, SERVICOS, ESTADO_BASE, temWebGL } = await import('./piscina3d.js' + new URL(import.meta.url).search);
  if (!temWebGL()) throw new Error('sem WebGL');
  const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Topo: a obra se monta sozinha uma vez; depois a pessoa escolhe a etapa.
  const botoes = $$('#etapas button');
  const topo = new Piscina3D($('#palco-topo'), { inicial: calmo ? ETAPAS[4] : ESTADO_BASE });
  document.documentElement.classList.add('com-3d');
  let relogio = 0;
  const irEtapa = (i) => {
    topo.irPara(ETAPAS[i]);
    botoes.forEach((b, k) => { b.setAttribute('aria-pressed', k === i); b.classList.toggle('feita', k <= i); });
  };
  botoes.forEach((b, i) => b.addEventListener('click', () => { clearTimeout(relogio); irEtapa(i); }));
  if (calmo) irEtapa(4);
  else {
    const seguir = (i) => { irEtapa(i); if (i < 4) relogio = setTimeout(seguir, 1650, i + 1); };
    let escolheu = false;
    botoes.forEach((b) => b.addEventListener('click', () => { escolheu = true; }));
    topo.pronta.then(() => { if (!escolheu) relogio = setTimeout(seguir, 300, 0); });
  }

  // Serviços: a segunda maquete só é criada quando a seção está chegando na tela.
  const obs = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    obs.disconnect();
    const m = new Piscina3D(palco, { angulo: -0.3, inicial: SERVICOS[servicoAtual] });
    const faixa = $('#corte');
    faixa.addEventListener('input', () => m.corte(faixa.value / 100));
    $$('#cores button').forEach((b, _, todos) => b.addEventListener('click', () => {
      todos.forEach((x) => x.setAttribute('aria-pressed', x === b));
      m.cor(b.dataset.cor);
    }));
    $$('[data-girar]').forEach((b) => b.addEventListener('click', () => m.girar(+b.dataset.girar)));
    maqueteServicos = {
      mostrar(id, animar) {
        const de = { vinil: { descerVinil: 0, agua: 0 }, reforma: { corte: 0 } }[id];
        if (id === 'reforma') faixa.value = 50;
        m.irPara(SERVICOS[id], { de, imediato: !animar });
      },
    };
    window.__maquetes.servicos = m;
  }, { rootMargin: '500px' });
  window.__maquetes = { topo };
  obs.observe(palco);
}
