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

// ---------- WhatsApp flutuante: some enquanto já há um botão grande na tela ----------
const flutua = $('.flutua'), visiveis = new Set();
const olho = new IntersectionObserver((es) => {
  es.forEach((e) => visiveis[e.isIntersecting ? 'add' : 'delete'](e.target));
  flutua.classList.toggle('escondida', visiveis.size > 0);
});
$$('main .zap').forEach((z) => olho.observe(z));

// ---------- fotos ----------
const fotos = window.FOTOS || { obras: [] };
const galeria = $('#galeria');
const conferirGaleria = () => { $('#fotos').hidden = !galeria.children.length; };
$('#fotos-titulo').textContent = fotos.titulo || 'Fotos';
for (const f of fotos.obras) {
  const fig = document.createElement('figure');
  const img = new Image();
  img.alt = f.legenda; img.loading = 'lazy'; img.decoding = 'async';
  // Nome digitado errado: some só aquela foto, sem quadro quebrado no site.
  img.onerror = () => { fig.remove(); conferirGaleria(); };
  img.src = 'fotos/' + encodeURIComponent(f.arquivo);
  const leg = document.createElement('figcaption');
  leg.textContent = f.legenda;
  fig.append(img, leg); galeria.append(fig);
}
conferirGaleria();
if (fotos.retrato) {
  const img = new Image();
  img.alt = 'Edemilson Martins'; img.className = 'retrato';
  img.onload = () => $('#especialista-texto').before(img);
  img.src = 'fotos/' + encodeURIComponent(fotos.retrato);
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
    relogio = setTimeout(seguir, 500, 0);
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
