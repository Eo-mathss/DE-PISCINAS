# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Site de uma página da DE+PISCINAS (construção e reforma de piscinas, Marília/SP). HTML, CSS e módulos JS puros: não há build, dependências npm, lint nem testes.

## Rodar e publicar

- Precisa de um servidor HTTP: abrir `index.html` direto pelo disco bloqueia os módulos JS e a maquete 3D não carrega. Ex.: `npx http-server . -c-1`.
- Fotos do álbum: push que mexe em `fotos/` roda `.github/workflows/album.yml`. Antes de um push seu, faça `git pull --rebase`: o robô também faz commits em `main`.
- GitHub Pages publica a raiz da branch `main`: todo push em `main` vai ao ar em https://www.demaispiscinas.com.br. O arquivo `CNAME` mantém o domínio; não apague.

## Arquitetura

- `js/piscina3d.js`: a maquete, toda gerada por código (sem `.glb`), em metros, com o terreno cortado no plano `z = FRENTE`. A classe `Piscina3D` guarda um **estado** de números de 0 a 1 (`escavar`, `concreto`, `agua`, `noite`...). `ETAPAS` e `SERVICOS` são só estados prontos; `irPara()` anima entre eles usando os atrasos de `TEMPO`, e `_aplicar()` é o único lugar que traduz estado em cena. Para um efeito novo: criar a chave em `ESTADO_BASE`, o tempo em `TEMPO` e o efeito em `_aplicar()`. Se ele usar material novo, inclua a chave também na lista de `_aquecer()`, que compila os shaders antes da abertura para a animação não travar.
- As partes "crescem" por planos de corte (`clippingPlanes`) em coordenadas do mundo, então os grupos da cena não podem ser girados nem movidos; quem gira é a câmera.
- `js/main.js`: menu, abas, galeria e duas maquetes (topo e serviços). A segunda só é criada perto da tela, e ambas param de desenhar fora dela. As instâncias ficam em `window.__maquetes` para inspeção.
- O id do serviço (`alvenaria`, `vinil`, `reforma`, `vazamento`, `equipamentos`) liga `data-servico` no HTML, a chave de `SERVICOS` e os seletores `#palco-servicos[data-servico=...]` no CSS.
- Sem WebGL, a classe `sem-3d` no `<html>` troca as maquetes por `img/exemplo-alvenaria.jpg`; não apague esse arquivo mesmo que ele saia da galeria.
- `js/monte.js`: "Monte a sua piscina", planta em SVG e mensagem do WhatsApp a partir do formulário. É independente da maquete 3D. Os `value` dos campos no `index.html` (`Prainha`, `Iluminação em LED`, `Vinil`...) são comparados por texto no JS e vão na mensagem: mude nos dois lugares.
- Álbum e "Novidades": pessoas não técnicas enviam fotos pelo site do GitHub para `fotos/` (guia em `fotos/README.md`). O robô roda `ferramentas/album.py`, que trata cada foto fora da lista, renomeia e refaz `fotos/lista.js` (`window.FOTOS`: `retrato` e `album`, da mais nova para a mais antiga); depois pede a publicação pela API, porque commit do robô não publica o Pages. Não edite a lista à mão. O arquivo `edemilson.*` é o retrato e fica fora do álbum.
- Em `fotos/` só entra foto de verdade: qualquer imagem ali vai para o álbum. Imagens do próprio site (exemplos, compartilhamento) ficam em `img/`. Sem fotos, os elementos `data-album` e `#novidade` ficam escondidos.
- `main.js` carrega `fotos/lista.js` com um número que muda a cada minuto, para não mostrar lista antiga.
- `js/vendor/three.module.min.js`: Three.js r170, hospedado junto do site.

- O `?v=` em `index.html` (CSS, JS e favicon) evita que o navegador misture versão nova e antiga; aumente todos juntos ao mudar esses arquivos. `main.js` repassa o dele ao importar `piscina3d.js`.
- `marca/`: logo em PNG e SVG. O símbolo "D+" também está embutido no `index.html` e no `favicon.svg`.
- `cartao/`: cartão postal para a gráfica (PDF) e prévias em JPG. São só os arquivos finais; o que os gerou não está no projeto. A pasta está fora do Git.

## Conteúdo

- O telefone do WhatsApp aparece no `index.html` (links `wa.me`, link de ligação, texto e JSON-LD), em `js/monte.js`, no `404.html` e impresso no cartão (`cartao/`); troque todos juntos.
- Serviços, dúvidas e contato são em primeira pessoa, na voz do Edemilson; abertura, "Monte a sua piscina" e botões falam dele em terceira pessoa. As imagens da galeria (`exemplo-*.jpg`) são geradas pela maquete; a pedido do dono, a legenda não diz que são ilustração, mas não as descreva como obras realizadas.
