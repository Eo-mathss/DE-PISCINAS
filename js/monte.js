// "Monte a sua piscina": desenha a planta conforme as escolhas e prepara a mensagem do WhatsApp.
// Nada é enviado nem guardado: a pessoa só manda se tocar no botão e confirmar no WhatsApp.
const form = document.querySelector('#monte-form');
const planta = document.querySelector('#planta');
const PRAINHA = 1.5, FUNDO_PRAINHA = 0.4; // metros

const num = (v, casas) => v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
const metros = (v) => num(v, 2) + ' m';

function escolhas() {
  const d = new FormData(form);
  return {
    tipo: d.get('tipo'), c: +d.get('comprimento'), l: +d.get('largura'), p: +d.get('fundo'),
    extras: d.getAll('extra'), cidade: (d.get('cidade') || '').trim(),
  };
}

function litros({ c, l, p, extras }) {
  const raso = extras.includes('Prainha') ? PRAINHA : 0;
  const m3 = (c - raso) * l * p + raso * l * Math.min(FUNDO_PRAINHA, p);
  return Math.round(m3 * 10) * 100;
}

function desenhar({ tipo, c, l, extras }) {
  const W = 560, H = 400, e = Math.min(400 / c, 215 / l, 48);
  const w = c * e, h = l * e, x = (W - w) / 2 - 12, y = (H - h) / 2 - 4, b = 15;
  const tem = (n) => extras.includes(n), led = tem('Iluminação em LED');
  const t = [];
  t.push(`<defs>
    <pattern id="pt-alvenaria" width="13" height="13" patternUnits="userSpaceOnUse"><path d="M13 0H0V13" fill="none" stroke="#fff" stroke-opacity=".34" stroke-width="1.4"/></pattern>
    <pattern id="pt-vinil" width="46" height="22" patternUnits="userSpaceOnUse"><path d="M0 11q11.500-9 23 0t23 0" fill="none" stroke="#fff" stroke-opacity=".34" stroke-width="2"/></pattern>
    <radialGradient id="g-led"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#8ff0ff" stop-opacity="0"/></radialGradient>
    <clipPath id="corta-agua"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5"/></clipPath></defs>`);
  t.push(`<rect x="${x - b}" y="${y - b}" width="${w + 2 * b}" height="${h + 2 * b}" rx="9" fill="#f4f1ea"/>`);
  t.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="${led ? '#0a6fa8' : '#1c9fca'}"/>`);
  if (tem('Prainha')) t.push(`<rect x="${x}" y="${y}" width="${PRAINHA * e}" height="${h}" rx="5" fill="#7fdcf2"/><text x="${x + PRAINHA * e / 2}" y="${y + h / 2}" class="pl-dentro" transform="rotate(-90 ${x + PRAINHA * e / 2} ${y + h / 2})">Prainha</text>`);
  if (tipo !== 'Ainda não sei') t.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="url(#pt-${tipo === 'Vinil' ? 'vinil' : 'alvenaria'})"/>`);
  if (led) t.push(`<g clip-path="url(#corta-agua)">${[0.45, 0.85].flatMap((k) => [[x + w * k, y], [x + w * k, y + h]]).map(([a, d]) => `<circle cx="${a}" cy="${d}" r="${Math.min(h * 0.55, 60)}" fill="url(#g-led)"/>`).join('')}</g>`);
  if (tem('Hidromassagem')) t.push([0.3, 0.5, 0.7].map((k) => `<g fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"><path d="M${x + w - 6} ${y + h * k}h-20M${x + w - 32} ${y + h * k - 5}h-9M${x + w - 32} ${y + h * k + 5}h-9"/></g>`).join(''));
  if (tem('Aquecimento')) t.push(`<g transform="translate(${x + w + b + 10} ${y})"><rect width="34" height="34" rx="5" fill="#e9edee"/><circle cx="17" cy="17" r="11" fill="#26343a"/><path d="M17 9v16M9 17h16" stroke="#ff6a3d" stroke-width="3"/></g>`);
  const cy = y + h + b + 20, cx = x - b - 20;
  t.push(`<g stroke="#fff" stroke-width="1.8"><path d="M${x} ${cy}h${w}M${x} ${cy - 7}v14M${x + w} ${cy - 7}v14M${cx} ${y}v${h}M${cx - 7} ${y}h14M${cx - 7} ${y + h}h14"/></g>`);
  t.push(`<text x="${x + w / 2}" y="${cy + 27}" class="pl-medida">${metros(c)}</text><text x="${cx - 12}" y="${y + h / 2}" class="pl-medida" transform="rotate(-90 ${cx - 12} ${y + h / 2})">${metros(l)}</text>`);
  planta.innerHTML = t.join('');
}

function atualizar() {
  const s = escolhas();
  for (const n of ['comprimento', 'largura', 'fundo']) {
    const i = form.elements[n];
    form.querySelector(`[data-valor=${n}]`).textContent = metros(+i.value);
    i.setAttribute('aria-valuetext', num(+i.value, 2) + ' metros');
    form.querySelector(`[data-menos=${n}]`).disabled = +i.value <= +i.min;
    form.querySelector(`[data-mais=${n}]`).disabled = +i.value >= +i.max;
  }
  desenhar(s);
  const agua = num(litros(s), 0);
  document.querySelector('#litros').textContent = agua;
  const linhas = [
    'Olá! Montei uma ideia de piscina no site e gostaria de um orçamento:',
    `• Tipo: ${s.tipo}`,
    `• Tamanho: ${metros(s.c)} x ${metros(s.l)}, com ${metros(s.p)} de fundo`,
    `• Extras: ${s.extras.length ? s.extras.join(', ') : 'nenhum'}`,
    `• Água: cerca de ${agua} litros`,
  ];
  if (s.cidade) linhas.push(`• Cidade ou bairro: ${s.cidade}`);
  document.querySelector('#monte-enviar').href = 'https://wa.me/5514996945087?text=' + encodeURIComponent(linhas.join('\n'));
}

form.addEventListener('input', atualizar);
form.addEventListener('click', (e) => {
  const b = e.target.closest('[data-menos], [data-mais]');
  if (!b) return;
  const i = form.elements[b.dataset.menos || b.dataset.mais];
  b.dataset.menos ? i.stepDown() : i.stepUp();
  atualizar();
  // Botão desativado no limite perderia o foco do teclado.
  if (b.disabled) i.focus();
});
form.addEventListener('submit', (e) => { e.preventDefault(); document.querySelector('#monte-enviar').click(); });
atualizar();
