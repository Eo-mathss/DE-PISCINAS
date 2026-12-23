// Interface da página. A maquete fica em piscina3d.js e a lista de fotos em fotos/lista.js, feita pelo robô.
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

// ---------- foto ampliada: serve às imagens de exemplo e ao álbum ----------
const ampliar = $('#ampliar');
let vendo = [], fotoAtual = 0; // vendo = [{ src, legenda }]
function verFoto(i) {
  fotoAtual = (i + vendo.length) % vendo.length;
  const f = vendo[fotoAtual], img = $('img', ampliar);
  img.removeAttribute('src'); // não deixa a foto anterior na tela enquanto a nova baixa
  img.src = f.src; img.alt = f.legenda; $('p', ampliar).textContent = f.legenda;
}
function abrirFotos(lista, i) {
  vendo = lista;
  $$('[data-passo]', ampliar).forEach((b) => { b.hidden = lista.length < 2; });
  verFoto(i); ampliar.showModal();
}
ampliar.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (e.target === ampliar || b?.hasAttribute('data-fechar')) ampliar.close();
  else if (b) verFoto(fotoAtual + +b.dataset.passo);
});
ampliar.addEventListener('keydown', (e) => {
  const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (d) { e.preventDefault(); verFoto(fotoAtual + d); }
});

// ---------- imagens de exemplo ----------
const galeria = $('#galeria');
const exemplos = $$('figure', galeria).map((f) => ({ src: $('img', f).src, legenda: $('figcaption', f).textContent }));
$$('button', galeria).forEach((b, i) => b.addEventListener('click', () => abrirFotos(exemplos, i)));
const andar = (d) => galeria.scrollBy({ left: d * (galeria.firstElementChild.offsetWidth + 16) });
$('#foto-volta').addEventListener('click', () => andar(-1));
$('#foto-vai').addEventListener('click', () => andar(1));

// ---------- álbum: a lista é gerada sozinha a partir da pasta fotos/ ----------
const album = $('#album-fotos'), maisFotos = $('#mais-fotos'), novidade = $('#novidade');
const POR_VEZ = 9;
const caminho = (nome) => 'fotos/' + encodeURIComponent(nome);
const dataBr = (d) => d.split('-').reverse().join('/');
let fotos = [], mostradas = 0;

function maisDoAlbum() {
  for (const f of fotos.slice(mostradas, mostradas += POR_VEZ)) {
    const fig = document.createElement('figure'), bt = document.createElement('button'), img = new Image();
    const leg = document.createElement('figcaption'), dia = document.createElement('small');
    bt.type = 'button'; bt.setAttribute('aria-label', 'Ampliar foto: ' + f.legenda);
    img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; img.width = f.largura; img.height = f.altura;
    // Foto apagada há instantes, antes de o robô refazer a lista: some só ela.
    f.figura = fig;
    img.onerror = () => tirarFoto(f);
    img.src = f.src;
    if (f.titulo) leg.append(f.titulo);
    dia.textContent = dataBr(f.data); leg.append(dia);
    bt.append(img); fig.append(bt, leg); album.append(fig);
    bt.addEventListener('click', () => abrirFotos(fotos, fotos.indexOf(f)));
  }
  maisFotos.hidden = mostradas >= fotos.length;
}
function tirarFoto(f) {
  const i = fotos.indexOf(f);
  if (i < 0) return;
  f.figura?.remove();
  fotos.splice(i, 1);
  if (i < mostradas) mostradas--;
  mostrarAlbum();
}
function mostrarAlbum() {
  $$('[data-album]').forEach((e) => { e.hidden = !fotos.length; });
  maisFotos.hidden = mostradas >= fotos.length;
  novidade.hidden = !fotos.length;
  $('.abertura').classList.toggle('com-novidade', fotos.length > 0);
  if (!fotos.length) return;
  // A foto mais recente é a novidade da abertura.
  const nova = fotos[0], img = $('img', novidade);
  img.onerror = () => tirarFoto(nova);
  if (img.getAttribute('src') !== nova.src) img.src = nova.src;
  $('#novidade-legenda').textContent = nova.titulo || 'Foto de ' + dataBr(nova.data);
}
maisFotos.addEventListener('click', () => {
  const primeira = album.children.length;
  maisDoAlbum();
  // O botão pode sumir; o foco do teclado segue para a primeira foto nova.
  $('button', album.children[primeira] || album)?.focus({ preventScroll: true });
});

// O endereço muda a cada minuto, para foto nova aparecer logo e não ficar presa no cache.
const lista = document.createElement('script');
lista.src = 'fotos/lista.js?t=' + Math.floor(Date.now() / 60000);
lista.onload = () => {
  const { retrato, album: itens = [] } = window.FOTOS || {};
  fotos = itens.map((f) => ({
    ...f, titulo: f.legenda, src: caminho(f.arquivo),
    legenda: [f.legenda, dataBr(f.data)].filter(Boolean).join(' · '),
  }));
  mostrarAlbum(); maisDoAlbum();
  // Quem chegou por um link direto para o álbum: ele estava escondido quando a página abriu.
  if (fotos.length && location.hash === '#album') $('#album').scrollIntoView();
  // Enquanto não há retrato, fica o quadro com a marca.
  if (retrato) {
    const img = new Image();
    img.alt = 'Edemilson Martins';
    img.onload = () => $('#retrato').replaceChildren(img);
    img.src = caminho(retrato);
  }
};
document.head.append(lista);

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
