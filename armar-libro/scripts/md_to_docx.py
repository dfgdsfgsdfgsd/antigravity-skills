import sys
import re
import os
import base64
import tempfile
import urllib.request
from pathlib import Path
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import parse_xml
from docx.oxml.ns import nsdecls

def set_cell_background(cell, fill_hex):
    shading_elm = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_hex}"/>')
    cell._tc.get_or_add_tcPr().append(shading_elm)

def set_table_borders(table, color="D3D3D3"):
    tblPr = table._tbl.tblPr
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        f'  <w:top w:val="single" w:sz="4" w:space="0" w:color="{color}"/>'
        f'  <w:left w:val="none"/>'
        f'  <w:bottom w:val="single" w:sz="6" w:space="0" w:color="{color}"/>'
        f'  <w:right w:val="none"/>'
        f'  <w:insideH w:val="single" w:sz="4" w:space="0" w:color="{color}"/>'
        f'  <w:insideV w:val="none"/>'
        f'</w:tblBorders>'
    )
    tblPr.append(borders)

def format_inline(paragraph, text):
    pattern = re.compile(r'(\*\*.*?\*\*|\*.*?\*|`.*?`)')
    tokens = pattern.split(text)
    for token in tokens:
        if not token:
            continue
        if token.startswith('**') and token.endswith('**') and len(token) >= 4:
            run = paragraph.add_run(token[2:-2])
            run.bold = True
        elif token.startswith('*') and token.endswith('*') and len(token) >= 2:
            run = paragraph.add_run(token[1:-1])
            run.italic = True
        elif token.startswith('`') and token.endswith('`') and len(token) >= 2:
            run = paragraph.add_run(token[1:-1])
            run.font.name = 'Consolas'
            run.font.size = Pt(9.5)
            run.font.color.rgb = RGBColor(180, 40, 60)
        else:
            paragraph.add_run(token)

def render_mermaid_to_png(mermaid_code):
    try:
        clean_code = mermaid_code.strip()
        encoded = base64.urlsafe_b64encode(clean_code.encode('utf-8')).decode('ascii')
        url = f"https://mermaid.ink/img/{encoded}"
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'})
        with urllib.request.urlopen(req, timeout=12) as resp:
            data = resp.read()
            if data and len(data) > 100:
                tmp = tempfile.NamedTemporaryFile(delete=False, suffix='.png')
                tmp.write(data)
                tmp.close()
                return tmp.name
    except Exception as e:
        print(f"Aviso: No se pudo renderizar Mermaid online ({e}), usando modo texto.", file=sys.stderr)
    return None

def convert_md_to_docx(md_path, docx_path=None):
    md_file = Path(md_path)
    if not md_file.exists():
        print(f"Error: {md_path} no existe.", file=sys.stderr)
        return False
    
    if docx_path is None:
        docx_file = md_file.with_suffix('.docx')
    else:
        docx_file = Path(docx_path)

    doc = Document()

    # Configuración de márgenes estándar de libro
    for section in doc.sections:
        section.top_margin = Inches(1)
        section.bottom_margin = Inches(1)
        section.left_margin = Inches(1.1)
        section.right_margin = Inches(1.1)

    lines = md_file.read_text(encoding='utf-8').splitlines()

    in_code_block = False
    code_lang = ""
    code_lines = []
    in_table = False
    table_lines = []
    temp_images_to_clean = []

    def flush_table():
        nonlocal in_table, table_lines
        if not table_lines:
            in_table = False
            return
        
        # Filtrar separadores |---|---|
        rows = []
        for tl in table_lines:
            raw_cells = [c.strip() for c in tl.strip().strip('|').split('|')]
            if all(re.match(r'^:?-+:?$', c) for c in raw_cells):
                continue
            rows.append(raw_cells)

        if rows:
            col_count = max(len(r) for r in rows)
            table = doc.add_table(rows=len(rows), cols=col_count)
            table.alignment = WD_TABLE_ALIGNMENT.CENTER
            set_table_borders(table)

            for i, row in enumerate(rows):
                for j, cell_text in enumerate(row):
                    if j < col_count:
                        cell = table.cell(i, j)
                        p = cell.paragraphs[0]
                        p.paragraph_format.space_before = Pt(2)
                        p.paragraph_format.space_after = Pt(2)
                        format_inline(p, cell_text)
                        if i == 0:
                            set_cell_background(cell, "F1F5F9")
                            for r in p.runs:
                                r.bold = True
            doc.add_paragraph() # Espacio después de tabla
        table_lines = []
        in_table = False

    def flush_code():
        nonlocal in_code_block, code_lines, code_lang
        if not code_lines:
            in_code_block = False
            code_lang = ""
            return

        # Si es un bloque de Mermaid, intentar renderizar la imagen PNG o usar diagrama local
        if code_lang == 'mermaid':
            mermaid_src = "\n".join(code_lines)
            png_path = None
            is_temp = False

            # 1. Búsqueda inteligente de diagramas locales de alta resolución
            diagrams_dir = md_file.parent / "assets" / "diagrams"
            if ("license_lock" in mermaid_src or "Anti-Bypass" in mermaid_src or "Bypass" in mermaid_src) and (diagrams_dir / "diagrama_antibypass.png").exists():
                png_path = str(diagrams_dir / "diagrama_antibypass.png")
            elif ("Separación" in mermaid_src or "Distribución Pública" in mermaid_src or "Consola" in mermaid_src or "control.json" in mermaid_src and "doPost" in mermaid_src) and (diagrams_dir / "diagrama_dominios.png").exists():
                png_path = str(diagrams_dir / "diagrama_dominios.png")
            elif ("Directo Remoto" in mermaid_src or "Buffer Rodante" in mermaid_src or "F9" in mermaid_src) and (diagrams_dir / "diagrama_clipping_hls.png").exists():
                png_path = str(diagrams_dir / "diagrama_clipping_hls.png")
            elif ("GitHub Gist" in mermaid_src or "Topología" in mermaid_src or "Arquitectura General" in mermaid_src) and (diagrams_dir / "diagrama_topologia.png").exists():
                png_path = str(diagrams_dir / "diagrama_topologia.png")

            # 2. Si no se encontró diagrama predefinido local, intentar renderizar online
            if not png_path:
                png_path = render_mermaid_to_png(mermaid_src)
                if png_path:
                    is_temp = True

            if png_path and os.path.exists(png_path):
                try:
                    p_img = doc.add_paragraph()
                    p_img.alignment = WD_ALIGN_PARAGRAPH.CENTER
                    p_img.paragraph_format.space_before = Pt(10)
                    p_img.paragraph_format.space_after = Pt(2)
                    run_img = p_img.add_run()
                    run_img.add_picture(png_path, width=Inches(5.8))

                    p_cap = doc.add_paragraph()
                    p_cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
                    p_cap.paragraph_format.space_before = Pt(2)
                    p_cap.paragraph_format.space_after = Pt(12)
                    r_cap = p_cap.add_run("Diagrama visual de arquitectura de flujo")
                    r_cap.italic = True
                    r_cap.font.name = "Arial"
                    r_cap.font.size = Pt(8.5)
                    r_cap.font.color.rgb = RGBColor(100, 116, 139)

                    if is_temp:
                        temp_images_to_clean.append(png_path)
                    code_lines = []
                    in_code_block = False
                    code_lang = ""
                    return
                except Exception as ex:
                    print(f"Aviso: Falló inserción de imagen ({ex}), fallback a texto.", file=sys.stderr)

        code_p = doc.add_paragraph()
        code_p.paragraph_format.space_before = Pt(4)
        code_p.paragraph_format.space_after = Pt(4)
        code_p.paragraph_format.left_indent = Inches(0.4)
        for cl in code_lines:
            run = code_p.add_run(cl + "\n")
            run.font.name = "Consolas"
            run.font.size = Pt(8.5)
            run.font.color.rgb = RGBColor(40, 50, 60)
        code_lines = []
        in_code_block = False
        code_lang = ""

    for line in lines:
        stripped = line.strip()

        # 1. Bloques de código ```
        if stripped.startswith('```'):
            if in_code_block:
                flush_code()
            else:
                if in_table:
                    flush_table()
                in_code_block = True
                code_lang = stripped[3:].strip().lower()
                code_lines = []
            continue

        if in_code_block:
            code_lines.append(line)
            continue

        # 2. Tablas Markdown |
        if stripped.startswith('|') and stripped.endswith('|'):
            in_table = True
            table_lines.append(stripped)
            continue
        elif in_table:
            flush_table()

        # 3. Líneas en blanco
        if not stripped:
            continue

        # 3.1 Imágenes Markdown: ![alt](path)
        img_match = re.match(r'^!\[(.*?)\]\((.*?)\)$', stripped)
        if img_match:
            caption = img_match.group(1).strip()
            raw_path = img_match.group(2).strip()
            img_file = Path(raw_path)
            if not img_file.is_absolute():
                img_file = md_file.parent / raw_path

            if img_file.exists():
                try:
                    p_img = doc.add_paragraph()
                    p_img.alignment = WD_ALIGN_PARAGRAPH.CENTER
                    p_img.paragraph_format.space_before = Pt(10)
                    p_img.paragraph_format.space_after = Pt(2)
                    run_img = p_img.add_run()
                    pic_w = Inches(5.8)
                    try:
                        from PIL import Image as _PILImage
                        with _PILImage.open(str(img_file)) as _im:
                            iw, ih = _im.size
                        if iw > 0 and ih > 0:
                            scale = min(5.8 / iw, 5.8 / ih)
                            # Mantener escala por pulgada (no superar 5.8" de ancho ni 5.8" de alto)
                            if (5.8 * ih / iw) > 5.8:
                                pic_w = Inches(5.8 * iw / ih)
                    except Exception:
                        pass
                    run_img.add_picture(str(img_file), width=pic_w)

                    if caption:
                        p_cap = doc.add_paragraph()
                        p_cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
                        p_cap.paragraph_format.space_before = Pt(2)
                        p_cap.paragraph_format.space_after = Pt(12)
                        r_cap = p_cap.add_run(caption)
                        r_cap.italic = True
                        r_cap.font.name = "Arial"
                        r_cap.font.size = Pt(8.5)
                        r_cap.font.color.rgb = RGBColor(100, 116, 139)
                    continue
                except Exception as ex_img:
                    print(f"Aviso: Error insertando imagen {img_file} ({ex_img})", file=sys.stderr)

        # 4. Separadores horizontales ---
        if re.match(r'^-{3,}$', stripped) or re.match(r'^\*{3,}$', stripped):
            p = doc.add_paragraph()
            p.paragraph_format.space_before = Pt(6)
            p.paragraph_format.space_after = Pt(6)
            run = p.add_run("―" * 40)
            run.font.color.rgb = RGBColor(180, 180, 180)
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            continue

        # 5. Encabezados (#, ##, ###, ####)
        if stripped.startswith('# '):
            p = doc.add_heading(level=0)
            format_inline(p, stripped[2:])
            p.paragraph_format.space_after = Pt(8)
            continue
        elif stripped.startswith('## '):
            p = doc.add_heading(level=1)
            format_inline(p, stripped[3:])
            p.paragraph_format.space_before = Pt(14)
            p.paragraph_format.space_after = Pt(6)
            continue
        elif stripped.startswith('### '):
            p = doc.add_heading(level=2)
            format_inline(p, stripped[4:])
            p.paragraph_format.space_before = Pt(10)
            p.paragraph_format.space_after = Pt(4)
            continue
        elif stripped.startswith('#### '):
            p = doc.add_heading(level=3)
            format_inline(p, stripped[5:])
            p.paragraph_format.space_before = Pt(8)
            p.paragraph_format.space_after = Pt(3)
            continue

        # 6. Citas / Diálogos (> ...)
        if stripped.startswith('> '):
            quote_text = stripped[2:].strip()
            # Alertas GitHub (> [!NOTE], etc.)
            if quote_text.startswith('[!'):
                quote_text = re.sub(r'^\[!\w+\]\s*', '📌 NOTA: ', quote_text)
            p = doc.add_paragraph()
            p.paragraph_format.left_indent = Inches(0.4)
            p.paragraph_format.space_before = Pt(3)
            p.paragraph_format.space_after = Pt(3)
            format_inline(p, quote_text)
            continue

        # 7. Listas con viñetas (- o * )
        if re.match(r'^[-*]\s+', stripped):
            item_text = re.sub(r'^[-*]\s+', '', stripped)
            p = doc.add_paragraph(style='List Bullet')
            p.paragraph_format.space_before = Pt(1)
            p.paragraph_format.space_after = Pt(2)
            format_inline(p, item_text)
            continue

        # 8. Listas numeradas (1. , 2. )
        if re.match(r'^\d+\.\s+', stripped):
            item_text = re.sub(r'^\d+\.\s+', '', stripped)
            p = doc.add_paragraph(style='List Number')
            p.paragraph_format.space_before = Pt(1)
            p.paragraph_format.space_after = Pt(2)
            format_inline(p, item_text)
            continue

        # 9. Párrafo normal
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(2)
        p.paragraph_format.space_after = Pt(4)
        p.paragraph_format.line_spacing = 1.15
        format_inline(p, stripped)

    if in_code_block:
        flush_code()
    if in_table:
        flush_table()

    try:
        doc.save(str(docx_file))
        print(f"Exportación exitosa: {docx_file}")
    except PermissionError:
        alt_file = docx_file.with_stem(docx_file.stem + "_actualizado")
        doc.save(str(alt_file))
        print(f"Aviso: '{docx_file.name}' está abierto en Word. Se guardó copia actualizada en: {alt_file.name}")

    # Limpiar imágenes temporales
    for tmp_img in temp_images_to_clean:
        try:
            if os.path.exists(tmp_img):
                os.remove(tmp_img)
        except Exception:
            pass

    return True

if __name__ == '__main__':
    if len(sys.argv) < 2:
        print("Uso: python md_to_docx.py <archivo.md> [archivo.docx]")
        sys.exit(1)
    md_in = sys.argv[1]
    docx_out = sys.argv[2] if len(sys.argv) > 2 else None
    success = convert_md_to_docx(md_in, docx_out)
    sys.exit(0 if success else 1)
