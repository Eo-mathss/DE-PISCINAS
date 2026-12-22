// Maquete 3D da piscina, desenhada por código (sem arquivos .glb).
// 1 unidade = 1 metro. O terreno é cortado na frente (z = FRENTE) para mostrar
// estrutura, tubulação e água. Tudo é controlado por um objeto de estado com
// números de 0 a 1; `irPara()` anima do estado atual até o novo.
import * as THREE from './vendor/three.module.min.js';

const FRENTE = 1.75, FUNDO = -1.75;
const NIVEL_CHEIO = -0.13, PISO = -1.4;

export const ESTADO_BASE = {
  escavar: 0, ferro: 0, concreto: 0, tubos: 0, revestir: 0, deck: 0, agua: 0, moveis: 0,
  vinil: 0, descerVinil: 1, antigo: 0, corte: 1, vazamento: 0, noite: 0, aquecer: 0, cotas: 0,
};
const PRONTA = {
  ...ESTADO_BASE, escavar: 1, ferro: 1, concreto: 1, tubos: 1, revestir: 1, deck: 1, agua: 1, moveis: 1, cotas: 1,
};

export const ETAPAS = [
  { ...ESTADO_BASE, escavar: 1 },
  { ...ESTADO_BASE, escavar: 1, ferro: 1, concreto: 0.65 }, // ferragem ainda à vista no alto
  { ...ESTADO_BASE, escavar: 1, ferro: 1, concreto: 1, tubos: 1 },
  { ...ESTADO_BASE, escavar: 1, ferro: 1, concreto: 1, tubos: 1, revestir: 1, deck: 1 },
  PRONTA,
];

export const SERVICOS = {
  alvenaria: PRONTA,
  vinil: { ...PRONTA, vinil: 1 },
  reforma: { ...PRONTA, vinil: 1, antigo: 1, corte: 0.5, agua: 0 },
  vazamento: { ...PRONTA, agua: 0.62, vazamento: 1, cotas: 0 },
  equipamentos: { ...PRONTA, noite: 1, aquecer: 1, cotas: 0 },
};

// Atraso e duração de cada parte, em segundos: o ferro vem antes do concreto etc.
const TEMPO = {
  escavar: [0, 1.1], ferro: [0, 0.6], concreto: [0.5, 1.1], tubos: [0, 0.9], revestir: [0, 1.2],
  deck: [0.3, 1.1], agua: [0.1, 1.5], moveis: [0.7, 0.7], descerVinil: [0, 1.2], noite: [0, 0.9],
  corte: [0, 0.9], vazamento: [0.4, 0.5], aquecer: [0.2, 0.6], cotas: [1.2, 0.6],
};

const suave = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const limitar = (v, a, b) => Math.min(b, Math.max(a, v));

// ---------- texturas desenhadas em canvas ----------
function textura(w, h, desenhar) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  // Gerador com semente fixa, para a maquete ser igual em toda visita.
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  desenhar(c.getContext('2d'), rnd, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const texTerra = () => textura(512, 256, (g, r, w, h) => {
  [['#6b4335', 0, 0.16], ['#8d5b45', 0.16, 0.5], ['#a0705a', 0.5, 0.78], ['#8a6a59', 0.78, 1]].forEach(([cor, a, b]) => {
    g.fillStyle = cor; g.fillRect(0, a * h, w, (b - a) * h + 1);
  });
  for (let i = 0; i < 1500; i++) {
    g.fillStyle = r() > 0.5 ? 'rgba(60,20,8,.16)' : 'rgba(255,205,165,.13)';
    g.fillRect(r() * w, r() * h, 1 + r() * 5, 1 + r() * 2);
  }
  for (let i = 0; i < 26; i++) {
    g.fillStyle = 'rgba(222,190,160,.5)';
    g.beginPath(); g.ellipse(r() * w, h * (0.35 + r() * 0.6), 2 + r() * 5, 1.5 + r() * 3, r() * 3, 0, 7); g.fill();
  }
});

const texPastilha = () => textura(256, 256, (g, r, w) => {
  const cores = ['#3fb4d6', '#58c3e0', '#2f9fc6', '#7ad3e8', '#4abbdb'];
  g.fillStyle = '#d9f1f6'; g.fillRect(0, 0, w, w);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    g.fillStyle = cores[(r() * cores.length) | 0]; g.fillRect(x * 32 + 1.5, y * 32 + 1.5, 29, 29);
  }
});

const texVinil = () => textura(256, 256, (g, r, w) => {
  g.fillStyle = '#2387cf'; g.fillRect(0, 0, w, w);
  g.lineWidth = 5;
  for (let i = 0; i < 26; i++) {
    const x = r() * w, y = r() * w, raio = 18 + r() * 26;
    g.strokeStyle = r() > 0.5 ? 'rgba(140,215,250,.5)' : 'rgba(12,84,160,.35)';
    for (const dx of [-w, 0, w]) for (const dy of [-w, 0, w]) {
      g.beginPath(); g.ellipse(x + dx, y + dy, raio, raio * 0.55, i, 0, 7); g.stroke();
    }
  }
});

const texAntiga = () => textura(512, 512, (g, r, w) => {
  g.fillStyle = '#7c7a68'; g.fillRect(0, 0, w, w);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    if (r() < 0.09) continue; // azulejo caído
    g.fillStyle = ['#a9bdb4', '#9bb0a4', '#b7c3b4', '#8fa595'][(r() * 4) | 0];
    g.fillRect(x * 64 + 3, y * 64 + 3, 58, 58);
  }
  for (let i = 0; i < 34; i++) {
    g.fillStyle = 'rgba(76,84,40,.17)';
    g.beginPath(); g.arc(r() * w, r() * w, 15 + r() * 50, 0, 7); g.fill();
  }
  g.strokeStyle = '#3d3a2f'; g.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    let x = r() * w, y = r() * w; g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 8; k++) { x += (r() - 0.35) * 60; y += (r() - 0.4) * 60; g.lineTo(x, y); }
    g.stroke();
  }
});

const texPedra = () => textura(256, 256, (g, r, w) => {
  g.fillStyle = '#bdbbb5'; g.fillRect(0, 0, w, w);
  for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
    g.fillStyle = ['#dedcd6', '#d8d6cf', '#e2e0da', '#dad8d2'][y * 2 + x];
    g.fillRect(x * 128 + 2, y * 128 + 2, 124, 124);
  }
  for (let i = 0; i < 500; i++) { g.fillStyle = 'rgba(120,105,80,.12)'; g.fillRect(r() * w, r() * w, 2, 2); }
});

// ---------- auxiliares de geometria ----------
// Extrusão de um contorno XY entre z0 e z1. O UV sai em metros.
function perfil(pontos, z0, z1) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pontos.map((p) => new THREE.Vector2(p[0], p[1]))),
    { depth: z1 - z0, bevelEnabled: false });
  g.translate(0, 0, z0);
  // Nas laterais, usa profundidade x altura para as camadas de terra ficarem deitadas.
  const { position: p, normal: n, uv } = g.attributes;
  for (let i = 0; i < uv.count; i++) {
    if (Math.abs(n.getX(i)) > 0.5) uv.setXY(i, p.getZ(i), p.getY(i));
    else if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, p.getX(i), -0.8 + p.getZ(i) * 0.08); // chão: uma camada só
  }
  return g;
}
const ret = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

function plano(larg, alt, lado) {
  const g = new THREE.PlaneGeometry(larg, alt);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * larg / lado, uv.getY(i) * alt / lado);
  return g;
}

const CONTORNO = [[-3.65, 0], [-3.65, -0.55], [-2.25, -0.55], [-2.25, -1.55], [3.65, -1.55], [3.65, 0]];
const VAO = [[3.5, 0], [3.5, PISO], [-2.1, PISO], [-2.1, -0.4], [-3.5, -0.4], [-3.5, 0]];

export function temWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!c.getContext('webgl2');
  } catch { return false; }
}

export class Piscina3D {
  /** @param {HTMLElement} caixa elemento que recebe o canvas */
  constructor(caixa, { angulo = 0.42, inicial = PRONTA } = {}) {
    this.caixa = caixa;
    this.estado = { ...inicial };
    this.anim = null;
    this.visivel = false;
    this.calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.az = this.azAlvo = this.azBase = angulo;
    this.el = this.elAlvo = 0.42;
    this.corLed = new THREE.Color('#19c8ff');
    this.corLedAlvo = this.corLed.clone();

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    this.dpr = Math.min(devicePixelRatio || 1, 1.75);
    this.renderer.setPixelRatio(this.dpr);
    // Conferir cada shader obriga o navegador a parar e esperar a placa de vídeo. Ligue ao mexer nos shaders.
    this.renderer.debug.checkShaderErrors = false;
    this.renderer.localClippingEnabled = true;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    caixa.appendChild(this.renderer.domElement);

    this.cena = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(26, 1, 1, 80);
    this.uni = {
      uTempo: { value: 0 }, uNivel: { value: -9 }, uNoite: { value: 0 }, uLed: { value: this.corLed },
    };
    this._montar();
    this._arrastar();
    this._aplicar();
    this.aquecendo = true;
    /** Resolve quando a maquete pode animar sem engasgar. */
    this.pronta = this._aquecer();

    new ResizeObserver(() => this._medir()).observe(caixa);
    this._medir();
    new IntersectionObserver(([e]) => {
      this.visivel = e.isIntersecting;
      this._ligar();
    }, { rootMargin: '80px' }).observe(caixa);
    document.addEventListener('visibilitychange', () => this._ligar());
    // Celular pode derrubar o WebGL em segundo plano; ao voltar, refaz sombras e desenho.
    this.renderer.domElement.addEventListener('webglcontextrestored', () => { this._aplicar(); this._ligar(); });
  }

  // ---------- montagem da cena ----------
  _add(geo, mat, pai = this.cena, sombra = true) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = m.receiveShadow = sombra;
    pai.add(m);
    return m;
  }

  _montar() {
    const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, ...o });
    const caixa = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const cil = (r1, r2, h, n = 16) => new THREE.CylinderGeometry(r1, r2, h, n);

    this.ceu = new THREE.HemisphereLight('#eaf7ff', '#b08a6c', 1.7);
    this.sol = new THREE.DirectionalLight('#fff0d6', 2.7);
    this.sol.position.set(-6, 10, 7);
    this.sol.castShadow = true;
    this.sol.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sol.shadow.camera, { left: -9, right: 9, top: 8, bottom: -8, near: 1, far: 30 });
    this.sol.shadow.bias = -0.0008;
    this.sol.shadow.normalBias = 0.03;
    this.led = new THREE.PointLight('#19c8ff', 0, 9, 1.6);
    this.led.position.set(0.6, -0.5, 0.2);
    this.cena.add(this.ceu, this.sol, this.led);

    // Terreno
    const tt = texTerra(); tt.repeat.set(1 / 5, 1 / 2.5);
    // polygonOffset: onde terra e concreto se encostam, o concreto sempre ganha (sem piscar).
    const terra = std({ map: tt, roughness: 1, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 });
    this._add(perfil([[-6, 0], [-6, -2.5], [6, -2.5], [6, 0], ...[...CONTORNO].reverse()], -1.9, FRENTE), terra);
    this._add(perfil(ret(-6, -2.5, 6, 0), -4.2, -1.9), terra);
    const tampao = (x0, x1, y0) => {
      const m = this._add(perfil(ret(x0, 0, x1, -y0), -1.9, FRENTE), terra);
      m.position.y = y0;
      // Alinha as camadas de terra do tampão com as do terreno em volta.
      const { uv, normal } = m.geometry.attributes;
      for (let i = 0; i < uv.count; i++) if (Math.abs(normal.getY(i)) < 0.5) uv.setY(i, uv.getY(i) + y0);
      return m;
    };
    this.tampoes = [tampao(-2.25, 3.65, -1.55), tampao(-3.65, -2.25, -0.55)];

    const grama = std({ color: '#7d9668', roughness: 1 });
    const placa = (x0, x1, z0, z1, h, mat) => this._add(perfil(ret(x0, 0, x1, h), z0, z1), mat);
    placa(-6, -3.65, -1.9, FRENTE, 0.07, grama);
    placa(3.65, 6, -1.9, FRENTE, 0.07, grama);
    placa(-6, 6, -4.2, -1.9, 0.07, grama);
    this.cGrama = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);
    this.gramaVao = placa(-3.65, 3.65, -1.9, FRENTE, 0.07, std({ color: '#7d9668', roughness: 1, clippingPlanes: [this.cGrama], clipShadows: true }));

    // Estrutura
    this.cConcreto = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
    this.cDerrama = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);  // piso: da esquerda para a direita
    this.cPrainha = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);  // prainha: do fundo para a frente
    const concreto = std({ color: '#b9bdbb', clippingPlanes: [this.cConcreto, this.cDerrama], clipShadows: true });
    this.estrutura = new THREE.Group(); this.cena.add(this.estrutura);
    this._add(perfil([...CONTORNO, ...VAO], FUNDO, FRENTE - 0.005), concreto, this.estrutura);
    this._add(perfil(CONTORNO, -1.9, FUNDO), concreto, this.estrutura);
    // O corte deixa a parede oca; estas tampas fecham o topo na altura em que o concreto está.
    // Cada uma: x0, x1, z0, z1 e a faixa de altura em que existe concreto ali.
    const matTampa = std({ color: '#b9bdbb', clippingPlanes: [this.cDerrama] });
    const matPrainha = std({ color: '#b9bdbb', clippingPlanes: [this.cPrainha] });
    this.tampas = [
      [-2.25, 3.65, FUNDO, FRENTE, -1.55, PISO], [3.5, 3.65, FUNDO, FRENTE, PISO, 0], [-2.25, -2.1, FUNDO, FRENTE, PISO, -0.55],
      [-3.65, -2.1, FUNDO, FRENTE, -0.55, -0.4], [-3.65, -3.5, FUNDO, FRENTE, -0.4, 0],
      [-2.25, 3.65, -1.9, FUNDO, -1.55, -0.55], [-3.65, 3.65, -1.9, FUNDO, -0.55, 0],
    ].map(([x0, x1, z0, z1, de, ate], i) => {
      const m = this._add(new THREE.PlaneGeometry(x1 - x0, z1 - z0), i === 3 ? matPrainha : matTampa, this.estrutura);
      m.castShadow = false; m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2 - 0.005);
      m.userData = { de, ate };
      return m;
    });

    this.ferros = new THREE.Group(); this.cena.add(this.ferros);
    this.cFerro = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);
    const barras = [];
    for (let x = -1.95; x <= 3.5; x += 0.3) {
      barras.push([x, -0.7, FUNDO - 0.07, 0, 1.5]);
      barras.push([x, PISO - 0.07, -0.05, 1, 3.5]);
    }
    for (let y = -1.25; y < 0; y += 0.3) barras.push([0.7, y, FUNDO - 0.07, 2, 5.7]);
    for (let z = -1.6; z <= 1.7; z += 0.3) {
      barras.push([0.7, PISO - 0.07, z, 2, 5.7]);
      barras.push([-2.9, -0.47, z, 2, 1.35]);
      barras.push([3.57, -0.7, z, 0, 1.5], [-2.17, -0.97, z, 0, 1.0], [-3.57, -0.24, z, 0, 0.45]);
    }
    for (let x = -3.4; x < -2.2; x += 0.3) barras.push([x, -0.47, -0.05, 1, 3.5], [x, -0.24, FUNDO - 0.07, 0, 0.45]);
    for (let y = -1.25; y < 0; y += 0.3) barras.push([3.57, y, -0.05, 1, 3.5]);
    const inst = new THREE.InstancedMesh(cil(0.016, 0.016, 1, 5), std({ color: '#8a4a2d', roughness: 0.7, clippingPlanes: [this.cFerro], clipShadows: true }), barras.length);
    const o = new THREE.Object3D();
    barras.forEach(([x, y, z, eixo, comp], i) => {
      o.position.set(x, y, z);
      o.rotation.set(eixo === 1 ? Math.PI / 2 : 0, 0, eixo === 2 ? Math.PI / 2 : 0);
      o.scale.set(1, comp, 1); o.updateMatrix(); inst.setMatrixAt(i, o.matrix);
    });
    this.ferros.add(inst);

    // Revestimentos: pastilha, vinil e o azulejo antigo da reforma
    this.cNovo = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);
    this.cVelho = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);
    this.revest = {};
    const forrar = (nome, map, lado, corte, rugoso) => {
      const mat = this._matMolhado(std({ map, roughness: rugoso, clippingPlanes: [corte], side: THREE.DoubleSide }));
      const g = new THREE.Group(); const e = 0.012, prof = FRENTE - FUNDO;
      const por = (w, h, x, y, z, rx, ry) => {
        const m = this._add(plano(w, h, lado), mat, g); m.castShadow = false;
        m.position.set(x, y, z); m.rotation.set(rx, ry, 0);
      };
      const PI = Math.PI / 2;
      por(5.6, prof, 0.7, PISO + e, 0, -PI, 0);
      por(1.4, prof, -2.8, -0.4 + e, 0, -PI, 0);
      por(5.6, 1.4, 0.7, -0.7, FUNDO + e, 0, 0);
      por(1.4, 0.4, -2.8, -0.2, FUNDO + e, 0, 0);
      por(prof, 0.4, -3.5 + e, -0.2, 0, 0, PI);
      por(prof, 1.0, -2.1 + e, -0.9, 0, 0, PI);
      por(prof, 1.4, 3.5 - e, -0.7, 0, 0, -PI);
      this.cena.add(g); this.revest[nome] = g;
    };
    forrar('pastilha', texPastilha(), 0.8, this.cNovo, 0.35);
    forrar('vinil', texVinil(), 1.5, this.cNovo, 0.4);
    forrar('antigo', texAntiga(), 1.7, this.cVelho, 0.95);

    // Deck e borda
    this.cDeck = new THREE.Plane(new THREE.Vector3(-1, 0, -0.5), 0);
    const tp = texPedra(); tp.repeat.set(0.8, 0.8);
    const pedra = std({ map: tp, clippingPlanes: [this.cDeck] });
    const borda = std({ color: '#fbfaf6', roughness: 0.6, clippingPlanes: [this.cDeck] });
    // O UV da extrusão não serve no topo; caixas com UV em metros sim.
    const laje = (x0, x1, z0, z1, h, mat) => {
      const g = caixa(x1 - x0, h, z1 - z0), uv = g.attributes.uv;
      for (let i = 8; i < 12; i++) uv.setXY(i, uv.getX(i) * (x1 - x0), uv.getY(i) * (z1 - z0));
      const m = this._add(g, mat, this.deck); m.position.set((x0 + x1) / 2, h / 2, (z0 + z1) / 2);
    };
    this.deck = new THREE.Group(); this.cena.add(this.deck);
    laje(-4.9, -3.75, -3.5, FRENTE + 0.006, 0.1, pedra);
    laje(3.75, 4.55, -3.5, FRENTE + 0.006, 0.1, pedra);
    laje(-3.75, 3.75, -3.5, -2.0, 0.1, pedra);
    laje(-3.78, -3.46, -2.03, FRENTE + 0.01, 0.13, borda);
    laje(3.46, 3.78, -2.03, FRENTE + 0.01, 0.13, borda);
    laje(-3.46, 3.46, -2.03, -1.71, 0.13, borda);

    this._agua();
    this._hidraulica(std, caixa, cil);
    this._moveis(std, caixa, cil);
    this._cotas();

    // Bomba de calor
    this.calor = new THREE.Group(); this.calor.position.set(5.3, 0.07, -1.5); this.cena.add(this.calor);
    this._add(caixa(0.95, 0.85, 0.5), std({ color: '#e9edee', roughness: 0.5 }), this.calor).position.y = 0.45;
    const boca = this._add(cil(0.31, 0.31, 0.03, 28), std({ color: '#26343a' }), this.calor);
    boca.rotation.x = Math.PI / 2; boca.position.set(-0.08, 0.46, 0.26);
    this.helice = new THREE.Group(); this.helice.position.set(-0.08, 0.46, 0.29); this.calor.add(this.helice);
    for (let i = 0; i < 3; i++) {
      const p = this._add(caixa(0.54, 0.09, 0.015), std({ color: '#8fa3aa' }), this.helice, false);
      p.rotation.z = (i * Math.PI) / 3;
    }
  }

  // Material que clareia com cáusticas e azula conforme a profundidade, abaixo do nível da água.
  _matMolhado(mat) {
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.uni);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMundo;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMundo = (modelMatrix * vec4(position, 1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vMundo; uniform float uTempo, uNivel, uNoite; uniform vec3 uLed;
        float caustica(vec2 p) {
          float t = uTempo * .55, c = 0.; vec2 q = p * 2.1;
          for (int i = 0; i < 3; i++) {
            float f = float(i) + 1.;
            q += vec2(sin(q.y * 1.3 + t * f * .8), cos(q.x * 1.2 - t * f * .7)) * .62;
            c += 1. - abs(sin(q.x + f) * cos(q.y - f));
          }
          return pow(c / 3., 5.);
        }`)
        .replace('#include <opaque_fragment>', `
        float fundo = uNivel - vMundo.y;
        if (fundo > 0.) {
          float k = 1. - exp(-fundo * .75);
          outgoingLight = mix(outgoingLight, outgoingLight * vec3(.42, .86, 1.02), k);
          float c = caustica(vMundo.xz + vec2(vMundo.y * .7, vMundo.y * .4));
          outgoingLight += c * mix(vec3(.5, .62, .6), uLed * .9, uNoite);
          outgoingLight += uLed * uNoite * .34;
        }
        #include <opaque_fragment>`);
    };
    return mat;
  }

  _agua() {
    this.agua = new THREE.Group(); this.cena.add(this.agua);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.uni,
      vertexShader: `varying vec3 vP; void main() {
        vec4 m = modelMatrix * vec4(position, 1.); vP = m.xyz; gl_Position = projectionMatrix * viewMatrix * m; }`,
      fragmentShader: `varying vec3 vP; uniform float uTempo, uNoite; uniform vec3 uLed;
        vec2 onda(vec2 p) {
          float t = uTempo; vec2 g = vec2(0.);
          g += vec2(1., .4) * cos(dot(p, vec2(1., .4)) * 2.6 + t * 1.1) * .5;
          g += vec2(-.5, 1.) * cos(dot(p, vec2(-.5, 1.)) * 4.1 - t * 1.4) * .4;
          g += vec2(.8, -.9) * cos(dot(p, vec2(.8, -.9)) * 7.3 + t * 2.) * .3;
          g += vec2(.3, 1.2) * cos(dot(p, vec2(.3, 1.2)) * 12. + t * 2.7) * .2;
          return g * .085;
        }
        void main() {
          vec2 g = onda(vP.xz);
          vec3 n = normalize(vec3(-g.x, 1., -g.y)), v = normalize(cameraPosition - vP);
          float fres = .05 + .95 * pow(1. - max(dot(n, v), 0.), 4.);
          vec3 r = reflect(-v, n);
          vec3 ceu = mix(mix(vec3(.80, .94, 1.), vec3(.36, .72, .95), clamp(r.y, 0., 1.)), vec3(.05, .13, .24), uNoite);
          float brilho = pow(max(dot(r, normalize(vec3(-6., 10., -7.))), 0.), 90.) * (1. - uNoite);
          vec3 base = mix(vec3(.10, .62, .80), uLed * .8, uNoite);
          vec3 cor = mix(base, ceu, clamp(fres * 1.5, 0., 1.)) + brilho * 1.2;
          float a = clamp(.24 + fres * 1.1 + brilho + (g.x + g.y) * .9, 0., .92);
          gl_FragColor = vec4(cor, a);
          #include <colorspace_fragment>
        }`,
    });
    this.lamina = this._add(new THREE.PlaneGeometry(6.98, 3.48), mat, this.agua, false);
    this.lamina.rotation.x = -Math.PI / 2;
    this.lamina.renderOrder = 3;

    // Face da água no corte da frente
    this.cAgua = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
    this.matFace = new THREE.MeshBasicMaterial({
      color: '#2aa9d2', transparent: true, opacity: 0.3, depthWrite: false, clippingPlanes: [this.cAgua],
    });
    const face = this._add(new THREE.ShapeGeometry(new THREE.Shape(VAO.map((p) => new THREE.Vector2(p[0], p[1])))),
      this.matFace, this.agua, false);
    face.position.z = FRENTE - 0.01; face.renderOrder = 2;
    this.linha = this._add(new THREE.BoxGeometry(7, 0.025, 0.012), new THREE.MeshBasicMaterial({ color: '#e8fbff' }), this.agua, false);
    this.linha.position.z = FRENTE - 0.005;
  }

  _hidraulica(std, caixa, cil) {
    this.tubos = new THREE.Group(); this.cena.add(this.tubos);
    this.cTubos = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);
    const pvc = std({ color: '#f4f1ea', roughness: 0.45, clippingPlanes: [this.cTubos] });
    const latao = std({ color: '#cfd6d8', roughness: 0.4, clippingPlanes: [this.cTubos] });
    const linha = (pts, r = 0.075) => pts.forEach((p, i) => {
      const a = new THREE.Vector3(...p);
      this._add(new THREE.SphereGeometry(r * 1.28, 14, 10), pvc, this.tubos).position.copy(a);
      if (!pts[i + 1]) return;
      const b = new THREE.Vector3(...pts[i + 1]), d = b.clone().sub(a);
      const m = this._add(cil(r, r, d.length(), 14), pvc, this.tubos);
      m.position.copy(a).addScaledVector(d, 0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    });
    const z = FRENTE;
    linha([[1.1, -1.6, z], [1.1, -2.02, z], [5.0, -2.02, z], [5.0, 0.25, z], [5.0, 0.25, z - 0.4]]);   // ralo de fundo
    linha([[3.68, -0.5, z], [4.45, -0.5, z], [4.45, 0.25, z], [4.45, 0.25, z - 0.4]]);                  // retorno
    linha([[4.45, 0.25, z - 0.4], [5.45, 0.25, z - 0.4]], 0.06);
    const ralo = this._add(cil(0.16, 0.16, 0.05, 20), latao, this.tubos); ralo.position.set(1.1, PISO + 0.03, 1.4);
    const bico = this._add(cil(0.09, 0.09, 0.1, 16), latao, this.tubos); bico.rotation.z = Math.PI / 2; bico.position.set(3.46, -0.5, 1.4);

    // Filtro e motobomba
    this.casa = new THREE.Group(); this.casa.position.set(5.4, 0.07, 0.75); this.cena.add(this.casa);
    this._add(caixa(1.05, 0.08, 1.7), std({ color: '#c3c7c6' }), this.casa).position.y = 0.04;
    const azul = std({ color: '#3b4a50', roughness: 0.4 });
    this._add(cil(0.33, 0.33, 0.5, 26), azul, this.casa).position.set(0, 0.43, -0.4);
    const topo = this._add(new THREE.SphereGeometry(0.33, 26, 12, 0, 7, 0, Math.PI / 2), azul, this.casa); topo.position.set(0, 0.68, -0.4);
    this._add(cil(0.1, 0.1, 0.16, 14), std({ color: '#ff6a3d' }), this.casa).position.set(0, 1.06, -0.4);
    const bomba = this._add(cil(0.15, 0.15, 0.55, 18), std({ color: '#26343a' }), this.casa);
    bomba.rotation.z = Math.PI / 2; bomba.position.set(0, 0.27, 0.42);

    // Vazamento: ponto pulsando, gotas e terra molhada
    this.vaza = new THREE.Group(); this.vaza.position.set(2.7, -2.02, FRENTE); this.cena.add(this.vaza);
    const vermelho = new THREE.MeshBasicMaterial({ color: '#ff4d2e' });
    const trinca = this._add(cil(0.09, 0.09, 0.2, 14), vermelho, this.vaza, false); trinca.rotation.z = Math.PI / 2;
    this.anel = this._add(new THREE.TorusGeometry(0.3, 0.025, 8, 40), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true }), this.vaza, false);
    this.anel.position.z = 0.12;
    const molhado = this._add(new THREE.CircleGeometry(0.62, 30), new THREE.MeshBasicMaterial({ color: '#2b0f08', transparent: true, opacity: 0.45, depthWrite: false }), this.vaza, false);
    molhado.scale.y = 0.62; molhado.position.set(0, -0.09, 0.006);
    this.gotas = Array.from({ length: 9 }, (_, i) => {
      const m = this._add(new THREE.SphereGeometry(0.032, 8, 6), new THREE.MeshBasicMaterial({ color: '#8fe3ff' }), this.vaza, false);
      m.userData.f = i / 9; m.position.x = ((i * 5) % 9 - 4) * 0.035; m.position.z = 0.1;
      return m;
    });
  }

  // Medidas de exemplo, como em desenho técnico.
  _cotas() {
    this.cotas = new THREE.Group(); this.cena.add(this.cotas);
    this.matCota = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthTest: false });
    const z = FRENTE + 0.02;
    const traco = (x0, y0, x1, y1, e = 0.018) => {
      const m = this._add(new THREE.BoxGeometry(Math.abs(x1 - x0) + e, Math.abs(y1 - y0) + e, 0.004), this.matCota, this.cotas, false);
      m.position.set((x0 + x1) / 2, (y0 + y1) / 2, z); m.renderOrder = 5;
    };
    const texto = (t, x, y) => {
      const map = textura(320, 112, (g, r, w, h) => {
        g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(4, 8, w - 8, h - 16, 48); g.fill();
        g.fillStyle = '#06303c'; g.font = '700 60px Archivo, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(t, w / 2, h / 2 + 4);
      });
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, toneMapped: false }));
      s.scale.set(1.12, 0.392, 1); s.position.set(x, y, z); s.renderOrder = 6; this.cotas.add(s);
    };
    traco(-3.5, -2.85, 3.5, -2.85);
    for (const x of [-3.5, 3.5]) traco(x, -2.98, x, -2.6);
    texto('7,00 m', 0, -2.85);
    traco(2.55, -0.02, 2.55, PISO); traco(2.43, -0.02, 2.67, -0.02); traco(2.43, PISO, 2.67, PISO);
    texto('1,40 m', 2.55, -0.72);
    traco(-2.95, -0.02, -2.95, -0.4); traco(-3.05, -0.02, -2.85, -0.02); traco(-3.05, -0.4, -2.85, -0.4);
    texto('0,40 m', -2.95, 0.28);
  }

  _moveis(std, caixa, cil) {
    this.moveis = [];
    const grupo = (x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); this.cena.add(g); this.moveis.push(g); return g; };
    const branco = std({ color: '#ffffff', roughness: 0.7 }), madeira = std({ color: '#b98350' });

    // Guarda-sol
    const gs = grupo(-0.1, 0.1, -2.85);
    this._add(cil(0.035, 0.035, 2.1, 10), madeira, gs).position.y = 1.05;
    this._add(new THREE.ConeGeometry(1.2, 0.42, 8, 1, true), std({ color: '#f1eee6', side: THREE.DoubleSide, flatShading: true }), gs).position.y = 2.1;

    // Espreguiçadeiras
    for (const x of [-1.25, 1.05]) {
      const g = grupo(x, 0.1, -2.75);
      this._add(caixa(0.62, 0.07, 1.0), madeira, g).position.set(0, 0.24, 0.12);
      this._add(caixa(0.56, 0.08, 0.98), branco, g).position.set(0, 0.31, 0.12);
      const enc = this._add(caixa(0.56, 0.08, 0.62), branco, g); enc.position.set(0, 0.5, -0.56); enc.rotation.x = 0.8;
      for (const [px, pz] of [[-0.25, 0.5], [0.25, 0.5], [-0.25, -0.3], [0.25, -0.3]]) this._add(caixa(0.05, 0.22, 0.05), madeira, g).position.set(px, 0.11, pz);
    }

    // Plantas
    const folha = std({ color: '#5b8056', side: THREE.DoubleSide }), folha2 = std({ color: '#6b8a5c' });
    const palmeira = (x, z, h) => {
      const g = grupo(x, 0.07, z);
      const tronco = this._add(cil(0.07, 0.12, h, 9), std({ color: '#9b7650' }), g); tronco.position.y = h / 2;
      for (let i = 0; i < 9; i++) {
        const f = new THREE.PlaneGeometry(0.34, 1.35, 2, 6), p = f.attributes.position;
        for (let k = 0; k < p.count; k++) {
          const t = (p.getY(k) + 0.675) / 1.35, lado = p.getX(k);
          p.setXYZ(k, lado * Math.sin(Math.PI * (0.12 + t * 0.86)), 0.42 * t - 1.0 * t * t - Math.abs(lado) * 0.5, t * 1.25);
        }
        f.computeVertexNormals();
        const m = this._add(f, folha, g); m.position.y = h; m.rotation.y = (i / 9) * Math.PI * 2 + (i % 2) * 0.2;
      }
    };
    palmeira(-5.35, -3.35, 2.5); palmeira(5.2, -3.3, 2.05);
    for (const [x, z, r] of [[-5.4, -1.6, 0.36], [-5.45, -0.7, 0.28], [-5.35, 0.3, 0.34], [-3.7, -3.85, 0.26], [-2.7, -3.85, 0.3], [2.6, -3.85, 0.3], [3.6, -3.85, 0.25]]) {
      const g = grupo(x, 0.07, z);
      this._add(new THREE.IcosahedronGeometry(r, 4), folha2, g).position.y = r * 0.75;
    }
  }

  // Desenha cada etapa uma vez antes de animar: compila os shaders agora, e não no meio da
  // animação. Um pedaço por quadro, para a página continuar respondendo.
  async _aquecer() {
    const vez = (e) => new Promise((ok) => requestAnimationFrame(() => {
      const atual = this.estado;
      this.estado = { ...e }; this._aplicar(); this._posicionar(); this.renderer.render(this.cena, this.camera);
      this.estado = atual; this._aplicar(); this.renderer.render(this.cena, this.camera);
      setTimeout(ok);
    }));
    // Vai ligando as partes aos poucos, cada uma com seus materiais.
    const acumulado = { ...ESTADO_BASE };
    for (const parte of [{}, { escavar: 1, ferro: 1 }, { concreto: 0.3 }, { concreto: 1, tubos: 1 }, { revestir: 1, deck: 1 }, { agua: 1 }, { moveis: 1, cotas: 1 }]) {
      await vez(Object.assign(acumulado, parte));
    }
    this.aquecendo = false;
    this._ligar();
  }

  // ---------- estado ----------
  _aplicar() {
    const s = this.estado;
    // Primeiro sai a grama, depois a terra desce.
    const cava = limitar((s.escavar - 0.25) / 0.75, 0, 1);
    this.tampoes.forEach((t) => { t.scale.y = Math.max(1 - cava, 0.001); t.visible = cava < 0.999; });
    const semGrama = limitar(s.escavar / 0.35, 0, 1);
    this.cGrama.constant = 3.66 - 7.32 * semGrama; this.gramaVao.visible = semGrama < 1;
    this.ferros.visible = s.ferro > 0.01 && s.concreto < 0.99;
    this.cFerro.constant = -3.7 + 7.5 * s.ferro;
    this.estrutura.visible = s.concreto > 0.005; 
    // Até 25% o piso é despejado de um lado ao outro; daí em diante as paredes sobem.
    const topo = PISO - 0.005 + 1.415 * limitar((s.concreto - 0.25) / 0.75, 0, 1);
    this.cConcreto.constant = topo;
    this.cDerrama.constant = -2.3 + 6.1 * limitar(s.concreto / 0.25, 0, 1);
    if (s.concreto >= 0.25) this.cDerrama.constant = 9;
    this.cPrainha.constant = -1.9 + 3.7 * limitar((topo + 0.55) / 0.15, 0, 1);
    this.tampas.forEach((t) => { t.position.y = topo; t.visible = topo > t.userData.de && topo <= t.userData.ate; });

    const { pastilha, vinil, antigo } = this.revest;
    if (s.antigo > 0.5) {
      const x = -3.6 + 7.2 * s.corte;
      this.cNovo.normal.set(-1, 0, 0); this.cNovo.constant = x; this.cVelho.constant = -x;
    } else { // na obra, o revestimento avança em diagonal para nenhuma parede aparecer de uma vez
      this.cNovo.normal.set(-1, 0, -0.5); this.cNovo.constant = -4.5 + 9.1 * s.revestir;
    }
    pastilha.visible = s.vinil < 0.5 && s.revestir > 0.005;
    vinil.visible = s.vinil >= 0.5 && s.revestir > 0.005;
    antigo.visible = s.antigo > 0.5;
    vinil.position.y = 1.5 * (1 - s.descerVinil);

    this.deck.visible = s.deck > 0.005; this.cDeck.constant = -6.8 + 12.4 * s.deck;
    this.cTubos.constant = -(5.7 - 5 * s.tubos); this.tubos.visible = s.tubos > 0.005;
    this.casa.visible = s.tubos > 0.02; this.casa.scale.setScalar(Math.max(Math.min(s.tubos * 2, 1), 0.001));

    const nivel = PISO + (NIVEL_CHEIO - PISO) * s.agua;
    this.agua.visible = s.agua > 0.01;
    this.lamina.position.y = this.linha.position.y = nivel;
    // Abaixo da prainha a linha de água só existe na parte funda.
    const raso = nivel > -0.4;
    this.linha.scale.x = raso ? 1 : 0.8; this.linha.position.x = raso ? 0 : 0.7;
    this.cAgua.constant = nivel;
    this.uni.uNivel.value = s.agua > 0.01 ? nivel : -9;

    this.moveis.forEach((m, i) => {
      const k = limitar(s.moveis * 1.6 - i * 0.04, 0, 1);
      m.visible = k > 0.01; m.scale.setScalar(Math.max(k, 0.001));
    });
    this.cotas.visible = s.cotas > 0.01; this.matCota.opacity = s.cotas;
    this.cotas.children.forEach((c) => { if (c.isSprite) c.material.opacity = s.cotas; });
    this.vaza.visible = s.vazamento > 0.01; this.vaza.scale.setScalar(Math.max(s.vazamento, 0.001));
    this.calor.visible = s.aquecer > 0.01; this.calor.scale.setScalar(Math.max(s.aquecer, 0.001));

    this.uni.uNoite.value = s.noite;
    this.ceu.intensity = 1.7 - 1.25 * s.noite;
    this.sol.intensity = 2.7 - 2.45 * s.noite;
    this.led.intensity = 26 * s.noite;
    this.matFace.color.set('#2aa9d2').lerp(this.corLed, s.noite * 0.8);
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** Anima até o estado `alvo`. `de` força um ponto de partida (ex.: vinil descendo). */
  irPara(alvo, { de = {}, imediato = false } = {}) {
    if (imediato || this.calmo) {
      this.anim = null; this.estado = { ...alvo };
    } else {
      this.estado = { ...this.estado, vinil: alvo.vinil, antigo: alvo.antigo, ...de };
      this.anim = { de: { ...this.estado }, para: alvo, t: 0 };
    }
    this._aplicar(); this._ligar();
  }

  /** Posição do antes/depois da reforma, de 0 a 1. */
  corte(v) { this.anim = null; this.estado = { ...SERVICOS.reforma, corte: v }; this._aplicar(); this._ligar(); }

  cor(hex) {
    this.corLedAlvo.set(hex);
    if (this.calmo) { this.corLed.copy(this.corLedAlvo); this._aplicar(); }
    this._ligar();
  }

  /** Gira um passo para o lado: -1 esquerda, 1 direita. */
  girar(lado) { this.tocou = true; this.azAlvo = limitar(this.azAlvo + lado * 0.35, -1.05, 1.05); this._ligar(); }

  // ---------- câmera ----------
  _medir() {
    const w = this.caixa.clientWidth, h = this.caixa.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // Em tela estreita as medidas crescem para continuar legíveis.
    const k = limitar(600 / w, 1, 1.65);
    this.cotas.children.forEach((c) => { if (c.isSprite) c.scale.set(1.12 * k, 0.392 * k, 1); });
    this._ligar();
  }

  _posicionar() {
    // Afasta o suficiente para o terreno caber na largura e na altura.
    const meia = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const d = Math.max(6.7 / (meia * this.camera.aspect), 4.35 / meia) + 2.2;
    const c = Math.cos(this.el);
    this.camera.position.set(Math.sin(this.az) * c * d, Math.sin(this.el) * d - 0.4, Math.cos(this.az) * c * d - 1.1);
    this.camera.lookAt(0, -0.85, -1.1);
    this.led.color.copy(this.corLed);
  }

  _arrastar() {
    const el = this.renderer.domElement;
    // pan-y: arrastar na horizontal gira a maquete, na vertical rola a página.
    el.style.touchAction = 'pan-y';
    let p = null;
    el.addEventListener('pointerdown', (e) => { p = { x: e.clientX, y: e.clientY }; el.setPointerCapture(e.pointerId); this.tocou = true; });
    el.addEventListener('pointermove', (e) => {
      if (!p) return;
      this.azAlvo = limitar(this.azAlvo - (e.clientX - p.x) * 0.006, -1.05, 1.05);
      if (e.pointerType === 'mouse') this.elAlvo = limitar(this.elAlvo + (e.clientY - p.y) * 0.004, 0.12, 1.1);
      p = { x: e.clientX, y: e.clientY };
      this._ligar();
    });
    for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, () => { p = null; });
  }

  // ---------- laço de desenho ----------
  _ligar() {
    if (this.quadro || this.aquecendo) return;
    this.ultimo = 0;
    this.quadro = requestAnimationFrame((t) => this._quadro(t));
  }

  _quadro(agora) {
    this.quadro = 0;
    if (!this.visivel || document.hidden) return;
    const dt = this.ultimo ? Math.min((agora - this.ultimo) / 1000, 0.05) : 0.016;
    this._aliviar(agora);
    this.ultimo = agora;
    this.passo(dt);
    // Com "reduzir movimento" só redesenha quando algo muda.
    const parado = Math.abs(this.az - this.azAlvo) + Math.abs(this.el - this.elAlvo) < 0.001;
    if (!this.calmo || !parado) this.quadro = requestAnimationFrame((t) => this._quadro(t));
  }

  // Em aparelho lento, baixa a resolução em vez de travar.
  _aliviar(agora) {
    if (!this.ultimo) { this.lentos = 0; return; }
    const ms = agora - this.ultimo;
    this.lentos = ms > 30 ? this.lentos + 1 : Math.max(0, this.lentos - 1);
    if (this.lentos > 25 && this.dpr > 0.8) {
      this.dpr = Math.max(0.8, this.dpr * 0.75); this.lentos = 0;
      this.renderer.setPixelRatio(this.dpr);
    }
  }

  passo(dt) {
    if (this.anim) {
      const a = this.anim; a.t += dt;
      let fim = true;
      for (const k in a.para) {
        const [atraso, dur] = TEMPO[k] || [0, 0.01];
        const t = limitar((a.t - atraso) / dur, 0, 1);
        if (t < 1) fim = false;
        this.estado[k] = a.de[k] + (a.para[k] - a.de[k]) * suave(t);
      }
      if (fim) this.anim = null;
      this._aplicar();
    }
    if (!this.calmo) {
      this.uni.uTempo.value += dt;
      const t = this.uni.uTempo.value;
      if (!this.tocou) this.azAlvo = this.azBase + Math.sin(t * 0.28) * 0.16;
      this.helice.rotation.z += dt * 9;
      const k = (t * 0.8) % 1;
      this.anel.scale.setScalar(0.7 + k * 0.9); this.anel.material.opacity = 1 - k;
      this.gotas.forEach((g) => { const q = (t * 1.1 + g.userData.f) % 1; g.position.y = -0.08 - q * q * 0.4; });
    }
    if (!this.corLed.equals(this.corLedAlvo)) {
      this.corLed.lerp(this.corLedAlvo, Math.min(dt * 6, 1));
      this.matFace.color.set('#2aa9d2').lerp(this.corLed, this.estado.noite * 0.8);
    }
    const f = this.calmo ? 1 : Math.min(dt * 7, 1);
    this.az += (this.azAlvo - this.az) * f; this.el += (this.elAlvo - this.el) * f;
    this._posicionar();
    this.renderer.render(this.cena, this.camera);
  }
}
