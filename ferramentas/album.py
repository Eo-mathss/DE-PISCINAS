"""Prepara as fotos novas da pasta fotos/ e refaz fotos/lista.js. Roda no GitHub Actions.

Foto nova = arquivo que ainda não está na lista. Ela é girada, reduzida, salva em JPG sem
dados de localização e renomeada, porque o celular costuma repetir nomes como "image.jpg".
A legenda é o nome original do arquivo. O arquivo chamado "edemilson" é o retrato, não vai
para o álbum.
"""
import io
import json
import re
import subprocess
import unicodedata
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from PIL import Image, ImageCms, ImageOps
from pillow_heif import register_heif_opener

register_heif_opener()  # fotos .heic do iPhone
Image.MAX_IMAGE_PIXELS = 300_000_000  # há celular com câmera de 200 megapixels
PASTA = Path("fotos")
LISTA = PASTA / "lista.js"
RETRATO = PASTA / "edemilson.jpg"
LADO = 1400
TIPOS = {".jpg", ".jpeg", ".jfif", ".png", ".webp", ".heic", ".heif", ".avif", ".gif", ".bmp", ".tif", ".tiff"}
CABECALHO = "// Gerado sozinho pelo robô (.github/workflows/album.yml). Não precisa mexer.\n"
# Mensagens que o GitHub põe sozinho não servem de legenda.
MSG_PADRAO = re.compile(r"^(add files via upload|atualiza o álbum de fotos|(create|update|delete|rename|merge|revert)\b.*)$", re.I)
# Nomes que a câmera ou o WhatsApp inventam: IMG_2031, PXL_2026..., foto (3), WhatsApp Image 2026-...
NOME_CAMERA = re.compile(
    r"^((whatsapp (image|video|imagem)|screenshot|screen shot|captura de tela)\b.*|[0-9a-f ]{16,}|unnamed|sem t[ií]tulo|"
    r"(img|img e|mvimg|fb img|image|imagem|dsc[nf]?|dji|gopr|p|pxl|photo|foto|received|snapchat|inshot|signal)?"
    r"[\d\s().,~]*(wa\d+|mp|portrait|edited|editada|hdr|cover|burst\d*)?[\d\s().,~]*)$",
    re.I,
)


def ler_lista():
    """Lista estragada ou apagada não pode parar o álbum: nesse caso ela é refeita das fotos."""
    try:
        texto = LISTA.read_text(encoding="utf-8")
        return json.loads(texto[texto.index("{"): texto.rindex("}") + 1])["album"]
    except (OSError, ValueError, KeyError) as erro:
        print(f"::warning::Não consegui ler a lista, vou refazer: {erro}")
        return []


def commit_da_foto(foto):
    data, titulo, corpo = (subprocess.run(
        ["git", "--literal-pathspecs", "log", "-1", "--format=%cI%x00%s%x00%b", "--", foto.as_posix()],
        capture_output=True, text=True, encoding="utf-8", check=True,
    ).stdout.split("\0") + ["", ""])[:3]
    agora = datetime.now(ZoneInfo("America/Sao_Paulo"))
    quando = datetime.fromisoformat(data).astimezone(agora.tzinfo) if data.strip() else agora
    titulo = titulo.strip()
    if not titulo or MSG_PADRAO.match(titulo):
        # A tela de envio tem dois campos; a legenda pode ter sido escrita no de baixo.
        linhas = [x.strip() for x in corpo.splitlines()]
        titulo = next((x for x in linhas if x and not re.match(r"[\w-]+-by:", x)), "")
    return quando.isoformat(timespec="seconds"), titulo


def legenda_da_foto(foto, mensagem):
    """O nome do arquivo é a legenda. Se for nome de câmera, vale a mensagem escrita no envio."""
    nome = unicodedata.normalize("NFC", foto.stem)
    nome = re.sub(r"^\d{4}-\d{2}-\d{2}-(.+)-\d+$", r"\1", nome)  # nome já dado pelo robô, se a lista for refeita
    nome = re.sub(r"[-_{}\s]+", " ", nome).strip()
    nome = re.sub(r"\s*\(\d+\)$", "", nome)  # "Piscina nova (1)" é só cópia repetida
    legenda = mensagem if not nome or NOME_CAMERA.match(nome) else nome[0].upper() + nome[1:]
    return legenda[:120].strip()


def nome_livre(data, legenda):
    limpo = unicodedata.normalize("NFKD", legenda).encode("ascii", "ignore").decode().lower()
    limpo = re.sub(r"[^a-z0-9]+", "-", limpo).strip("-")[:40].strip("-") or "foto"
    n = 1
    while (PASTA / f"{data}-{limpo}-{n}.jpg").exists():
        n += 1
    return PASTA / f"{data}-{limpo}-{n}.jpg"


def preparar(foto):
    """Devolve só os pixels, já girados e reduzidos: sem GPS nem outros dados da câmera."""
    with Image.open(foto) as original:
        perfil = original.info.get("icc_profile")
        img = ImageOps.exif_transpose(original)
    if img.mode in ("P", "LA", "PA") or "transparency" in img.info:
        img = img.convert("RGBA")
    img.thumbnail((LADO, LADO))
    if img.mode == "RGBA":
        fundo = Image.new("RGBA", img.size, "white")  # transparente viraria preto no JPG
        img = Image.alpha_composite(fundo, img).convert("RGB")
    if perfil and img.mode in ("RGB", "CMYK"):
        try:  # o iPhone usa outra tabela de cores; sem converter, a foto fica desbotada
            img = ImageCms.profileToProfile(img, ImageCms.ImageCmsProfile(io.BytesIO(perfil)),
                                            ImageCms.createProfile("sRGB"), outputMode="RGB")
        except (ImageCms.PyCMSError, OSError):
            pass
    img = img.convert("RGB")
    limpa = Image.new("RGB", img.size)
    limpa.paste(img)
    return limpa


def salvar(img, destino):
    img.save(destino, "JPEG", quality=80, optimize=True, progressive=True)


def avisar(foto, erro):
    print(f"::warning::Não consegui abrir {foto.name}: {erro}")


def preparar_retrato(candidatos):
    """Quem mandou por último vale. Retrato já pronto (sem dados da câmera) não é refeito."""
    candidatos.sort(key=lambda p: (commit_da_foto(p)[0], p != RETRATO), reverse=True)
    for foto in candidatos:
        try:
            with Image.open(foto) as img:
                pronto = (foto == RETRATO and img.format == "JPEG" and max(img.size) <= LADO
                          and not img.getexif() and not {"exif", "xmp", "icc_profile", "photoshop"} & set(img.info))
            if not pronto:
                salvar(preparar(foto), RETRATO)
        except Exception as erro:
            avisar(foto, erro)
            continue
        for outra in candidatos:
            if outra != RETRATO:
                outra.unlink()
        return RETRATO.name
    return None


def main():
    lista = [f for f in ler_lista() if (PASTA / f["arquivo"]).exists()]
    conhecidas = {PASTA / f["arquivo"] for f in lista}
    # Pasta dentro da pasta também vale: acontece ao arrastar uma pasta inteira para o GitHub.
    arquivos = sorted(p for p in PASTA.rglob("*") if p.is_file() and p not in conhecidas)
    novas = [p for p in arquivos if p.suffix.lower() in TIPOS]
    retratos = [p for p in novas if p.stem.strip().lower() == RETRATO.stem]
    for p in arquivos:
        if p not in novas and p.name not in ("lista.js", "README.md"):
            print(f"::warning::{p.name} não é foto e foi ignorado")
    for foto in novas:
        if foto in retratos:
            continue
        quando, mensagem = commit_da_foto(foto)
        legenda = legenda_da_foto(foto, mensagem)
        try:
            limpa = preparar(foto)
        except Exception as erro:  # um arquivo estragado não pode travar as outras fotos
            avisar(foto, erro)
            continue
        destino = nome_livre(quando[:10], legenda)
        salvar(limpa, destino)
        foto.unlink()
        lista.append({"arquivo": destino.name, "legenda": legenda, "data": quando[:10], "quando": quando,
                      "largura": limpa.width, "altura": limpa.height})
        print(f"{foto.name} -> {destino.name}")
    # A primeira da lista é a mais recente: é ela que aparece em "Novidades".
    lista.sort(key=lambda f: f["quando"], reverse=True)
    dados = {"retrato": preparar_retrato(retratos), "album": lista}
    LISTA.write_text(CABECALHO + "window.FOTOS = " + json.dumps(dados, ensure_ascii=False, indent=1) + ";\n",
                     encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
