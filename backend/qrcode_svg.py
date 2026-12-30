"""Generador nativo de códigos QR (ISO/IEC 18004) en SVG puro sin dependencias externas.

Soporta Modo Byte (UTF-8), Corrección de Errores Nivel M (15%) y Versiones 1 a 10
(hasta 213 bytes UTF-8). Pensado para generar códigos QR nítidos y 100% offline.
"""

from __future__ import annotations

from typing import Any

# Tabla EC Level M (15%) para versiones 1..10:
# (grupos_b1, data_cw_b1, grupos_b2, data_cw_b2, ec_cw_por_bloque)
_EC_M_TABLE: dict[int, tuple[int, int, int, int, int]] = {
    1: (1, 16, 0, 0, 10),
    2: (1, 28, 0, 0, 16),
    3: (1, 44, 0, 0, 26),
    4: (2, 32, 0, 0, 18),
    5: (2, 43, 0, 0, 24),
    6: (4, 27, 0, 0, 16),
    7: (4, 31, 0, 0, 18),
    8: (2, 38, 2, 39, 22),
    9: (3, 36, 2, 37, 22),
    10: (4, 43, 1, 44, 26),
}

_ALIGNMENT_CENTERS: dict[int, list[int]] = {
    1: [],
    2: [6, 18],
    3: [6, 22],
    4: [6, 26],
    5: [6, 30],
    6: [6, 34],
    7: [6, 22, 38],
    8: [6, 24, 42],
    9: [6, 26, 46],
    10: [6, 28, 50],
}

# Polinomio primitivo GF(256): x^8 + x^4 + x^3 + x^2 + 1 = 0x11D
_GF_EXP = [0] * 512
_GF_LOG = [0] * 256
_x = 1
for _i in range(255):
    _GF_EXP[_i] = _x
    _GF_LOG[_x] = _i
    _x <<= 1
    if _x & 0x100:
        _x ^= 0x11D
for _i in range(255, 512):
    _GF_EXP[_i] = _GF_EXP[_i - 255]


def _gf_mul(a: int, b: int) -> int:
    if a == 0 or b == 0:
        return 0
    return _GF_EXP[_GF_LOG[a] + _GF_LOG[b]]


def _gf_poly_mul(p: list[int], q: list[int]) -> list[int]:
    out = [0] * (len(p) + len(q) - 1)
    for i, a in enumerate(p):
        if a == 0:
            continue
        for j, b in enumerate(q):
            out[i + j] ^= _gf_mul(a, b)
    return out


def _rs_generator_poly(ec_count: int) -> list[int]:
    poly = [1]
    for i in range(ec_count):
        poly = _gf_poly_mul(poly, [1, _GF_EXP[i]])
    return poly


def gf_eval_poly(poly: list[int], x: int) -> int:
    """Evalúa un polinomio (coeficientes MSB->LSB) en GF(256)."""
    acc = 0
    for coef in poly:
        acc = _gf_mul(acc, x) ^ coef
    return acc


def rs_encode(data: list[int], ec_count: int) -> list[int]:
    """Calcula los ec_count bytes de corrección Reed-Solomon para data."""
    gen = _rs_generator_poly(ec_count)
    buf = list(data) + [0] * ec_count
    for i in range(len(data)):
        coef = buf[i]
        if coef != 0:
            for j in range(1, len(gen)):
                buf[i + j] ^= _gf_mul(gen[j], coef)
    return buf[len(data) :]


def _select_version(byte_len: int) -> int:
    for version in range(1, 11):
        g1, cw1, g2, cw2, _ = _EC_M_TABLE[version]
        total_data_cw = g1 * cw1 + g2 * cw2
        count_bits = 8 if version <= 9 else 16
        # Modo (4) + contador (8 o 16) + datos (8 * byte_len)
        used_bits = 4 + count_bits + byte_len * 8
        if used_bits <= total_data_cw * 8:
            return version
    raise ValueError("El texto es demasiado largo para el código QR (máximo 213 bytes UTF-8).")


def _encode_codewords(raw: bytes, version: int) -> list[int]:
    g1, cw1, g2, cw2, ec_per_block = _EC_M_TABLE[version]
    total_data_cw = g1 * cw1 + g2 * cw2
    count_bits = 8 if version <= 9 else 16

    bits: list[int] = []

    def _push(val: int, width: int) -> None:
        for shift in range(width - 1, -1, -1):
            bits.append((val >> shift) & 1)

    # Modo Byte (0100) + longitud + datos
    _push(0b0100, 4)
    _push(len(raw), count_bits)
    for b in raw:
        _push(b, 8)

    # Terminador (hasta 4 bits cero)
    max_bits = total_data_cw * 8
    term_len = min(4, max_bits - len(bits))
    for _ in range(term_len):
        bits.append(0)

    # Rellenar hasta múltiplo de 8
    while len(bits) % 8 != 0:
        bits.append(0)

    data_cw: list[int] = []
    for i in range(0, len(bits), 8):
        val = 0
        for b in bits[i : i + 8]:
            val = (val << 1) | b
        data_cw.append(val)

    # Bytes de relleno alternos 0xEC / 0x11
    pad_idx = 0
    while len(data_cw) < total_data_cw:
        data_cw.append(0xEC if pad_idx % 2 == 0 else 0x11)
        pad_idx += 1

    # Dividir en bloques y calcular EC
    blocks_data: list[list[int]] = []
    blocks_ec: list[list[int]] = []
    pos = 0
    for _ in range(g1):
        blk = data_cw[pos : pos + cw1]
        pos += cw1
        blocks_data.append(blk)
        blocks_ec.append(rs_encode(blk, ec_per_block))
    for _ in range(g2):
        blk = data_cw[pos : pos + cw2]
        pos += cw2
        blocks_data.append(blk)
        blocks_ec.append(rs_encode(blk, ec_per_block))

    # Intercalar codewords de datos y después de EC
    interleaved: list[int] = []
    max_data_len = max(len(b) for b in blocks_data)
    for i in range(max_data_len):
        for blk in blocks_data:
            if i < len(blk):
                interleaved.append(blk[i])
    for i in range(ec_per_block):
        for ec in blocks_ec:
            interleaved.append(ec[i])
    return interleaved


def _bch_format_bits(mask: int) -> int:
    """BCH(15,5) con EC Level M (0b00) y máscara XOR 0x5412."""
    data = (0b00 << 3) | (mask & 0x7)
    rem = data << 10
    poly = 0x537
    for shift in range(14, 9, -1):
        if rem & (1 << shift):
            rem ^= poly << (shift - 10)
    return ((data << 10) | rem) ^ 0x5412


def _bch_version_bits(version: int) -> int:
    """BCH(18,6) para versiones >= 7."""
    rem = version << 12
    poly = 0x1F25
    for shift in range(17, 11, -1):
        if rem & (1 << shift):
            rem ^= poly << (shift - 12)
    return (version << 12) | rem


def _apply_finder(matrix: list[list[bool]], reserved: list[list[bool]], top: int, left: int) -> None:
    size = len(matrix)
    for dr in range(-1, 8):
        for dc in range(-1, 8):
            r, c = top + dr, left + dc
            if not (0 <= r < size and 0 <= c < size):
                continue
            reserved[r][c] = True
            if 0 <= dr <= 6 and 0 <= dc <= 6:
                is_border = dr in (0, 6) or dc in (0, 6)
                is_center = 2 <= dr <= 4 and 2 <= dc <= 4
                matrix[r][c] = is_border or is_center
            else:
                matrix[r][c] = False


def _apply_alignment(matrix: list[list[bool]], reserved: list[list[bool]], cr: int, cc: int) -> None:
    for dr in range(-2, 3):
        for dc in range(-2, 3):
            r, c = cr + dr, cc + dc
            reserved[r][c] = True
            matrix[r][c] = max(abs(dr), abs(dc)) != 1


def _write_format_info(matrix: list[list[bool]], mask: int) -> None:
    size = len(matrix)
    fmt = _bch_format_bits(mask)

    def bit(idx: int) -> bool:
        return bool((fmt >> idx) & 1)

    # Copia 1 (esquina superior izquierda)
    for c in range(6):
        matrix[8][c] = bit(14 - c)
    matrix[8][7] = bit(8)
    matrix[8][8] = bit(7)
    matrix[7][8] = bit(6)
    for r in range(5, -1, -1):
        matrix[r][8] = bit(r)

    # Copia 2 (abajo izquierda y arriba derecha)
    for i in range(7):
        matrix[size - 1 - i][8] = bit(14 - i)
    for i in range(8):
        matrix[8][size - 8 + i] = bit(7 - i)


def _write_version_info(matrix: list[list[bool]], reserved: list[list[bool]], version: int) -> None:
    if version < 7:
        return
    size = len(matrix)
    ver_bits = _bch_version_bits(version)
    for i in range(18):
        val = bool((ver_bits >> i) & 1)
        a = size - 11 + (i % 3)
        b = i // 3
        matrix[b][a] = val
        reserved[b][a] = True
        matrix[a][b] = val
        reserved[a][b] = True


def _mask_condition(mask: int, r: int, c: int) -> bool:
    if mask == 0:
        return (r + c) % 2 == 0
    if mask == 1:
        return r % 2 == 0
    if mask == 2:
        return c % 3 == 0
    if mask == 3:
        return (r + c) % 3 == 0
    if mask == 4:
        return ((r // 2) + (c // 3)) % 2 == 0
    if mask == 5:
        return ((r * c) % 2) + ((r * c) % 3) == 0
    if mask == 6:
        return (((r * c) % 2) + ((r * c) % 3)) % 2 == 0
    return (((r + c) % 2) + ((r * c) % 3)) % 2 == 0


def _penalty_score(matrix: list[list[bool]]) -> int:
    size = len(matrix)
    score = 0

    # Regla 1: Rachas >= 5 en filas y columnas
    for r in range(size):
        run = 1
        for c in range(1, size):
            if matrix[r][c] == matrix[r][c - 1]:
                run += 1
            else:
                if run >= 5:
                    score += 3 + (run - 5)
                run = 1
        if run >= 5:
            score += 3 + (run - 5)

    for c in range(size):
        run = 1
        for r in range(1, size):
            if matrix[r][c] == matrix[r - 1][c]:
                run += 1
            else:
                if run >= 5:
                    score += 3 + (run - 5)
                run = 1
        if run >= 5:
            score += 3 + (run - 5)

    # Regla 2: Bloques 2x2 del mismo color
    for r in range(size - 1):
        for c in range(size - 1):
            v = matrix[r][c]
            if v == matrix[r][c + 1] == matrix[r + 1][c] == matrix[r + 1][c + 1]:
                score += 3

    # Regla 3: Patrón tipo finder (10111010000 o 00001011101)
    pat_a = (True, False, True, True, True, False, True, False, False, False, False)
    pat_b = (False, False, False, False, True, False, True, True, True, False, True)
    for r in range(size):
        row = matrix[r]
        for c in range(size - 10):
            seg = tuple(row[c : c + 11])
            if seg == pat_a or seg == pat_b:
                score += 40
    for c in range(size):
        for r in range(size - 10):
            seg = tuple(matrix[r + k][c] for k in range(11))
            if seg == pat_a or seg == pat_b:
                score += 40

    # Regla 4: Balance oscuro / claro
    dark_count = sum(1 for r in matrix for v in r if v)
    total = size * size
    pct = (dark_count * 100.0) / total
    prev5 = int(abs(pct - 50.0) // 5)
    score += prev5 * 10
    return score


def build_qr_matrix(text: str) -> list[list[bool]]:
    """Construye la matriz booleana del código QR para text (EC M, modo Byte)."""
    if not isinstance(text, str) or not text:
        raise ValueError("El texto para generar el QR no puede estar vacío.")
    raw = text.encode("utf-8")
    version = _select_version(len(raw))
    size = 17 + 4 * version
    codewords = _encode_codewords(raw, version)

    matrix: list[list[bool]] = [[False] * size for _ in range(size)]
    reserved: list[list[bool]] = [[False] * size for _ in range(size)]

    # Finder patterns + separadores
    _apply_finder(matrix, reserved, 0, 0)
    _apply_finder(matrix, reserved, 0, size - 7)
    _apply_finder(matrix, reserved, size - 7, 0)

    # Alignment patterns (evitando los 3 finders)
    centers = _ALIGNMENT_CENTERS[version]
    for cr in centers:
        for cc in centers:
            if not reserved[cr][cc]:
                _apply_alignment(matrix, reserved, cr, cc)

    # Timing patterns
    for i in range(8, size - 8):
        val = (i % 2) == 0
        if not reserved[6][i]:
            matrix[6][i] = val
            reserved[6][i] = True
        if not reserved[i][6]:
            matrix[i][6] = val
            reserved[i][6] = True

    # Dark module fijo
    matrix[4 * version + 9][8] = True
    reserved[4 * version + 9][8] = True

    # Reservar zonas de información de formato
    for c in range(9):
        reserved[8][c] = True
    for r in range(9):
        reserved[r][8] = True
    for i in range(7):
        reserved[size - 1 - i][8] = True
    for i in range(8):
        reserved[8][size - 8 + i] = True

    # Version info para v >= 7
    _write_version_info(matrix, reserved, version)

    # Colocar bits de datos en zig-zag
    bit_stream: list[bool] = []
    for cw in codewords:
        for shift in range(7, -1, -1):
            bit_stream.append(bool((cw >> shift) & 1))

    bit_idx = 0
    col = size - 1
    up = True
    while col > 0:
        if col == 6:
            col -= 1
        rows = range(size - 1, -1, -1) if up else range(size)
        for r in rows:
            for dc in (0, -1):
                c = col + dc
                if not reserved[r][c]:
                    if bit_idx < len(bit_stream):
                        matrix[r][c] = bit_stream[bit_idx]
                        bit_idx += 1
        col -= 2
        up = not up

    # Evaluar las 8 máscaras y elegir la de menor penalización
    best_matrix: list[list[bool]] | None = None
    best_score: int | None = None
    for mask in range(8):
        cand = [row[:] for row in matrix]
        for r in range(size):
            for c in range(size):
                if not reserved[r][c] and _mask_condition(mask, r, c):
                    cand[r][c] = not cand[r][c]
        _write_format_info(cand, mask)
        sc = _penalty_score(cand)
        if best_score is None or sc < best_score:
            best_score = sc
            best_matrix = cand

    assert best_matrix is not None
    return best_matrix


def generate_qr_svg(
    text: str,
    *,
    border: int = 4,
    dark: str = "#111111",
    light: str = "#ffffff",
) -> str:
    """Devuelve un SVG nítido y compacto representando el código QR de text."""
    matrix = build_qr_matrix(text)
    size = len(matrix)
    pad = max(0, int(border))
    total = size + pad * 2
    parts: list[str] = []
    for r, row in enumerate(matrix):
        y = r + pad
        c = 0
        while c < size:
            if row[c]:
                start = c
                while c < size and row[c]:
                    c += 1
                width = c - start
                parts.append(f"M{start + pad},{y}h{width}v1h-{width}z")
            else:
                c += 1
    path_d = "".join(parts)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {total} {total}" '
        f'width="{total * 6}" height="{total * 6}" shape-rendering="crispEdges" '
        f'role="img" aria-label="Código QR">'
        f'<rect width="100%" height="100%" fill="{light}"/>'
        f'<path d="{path_d}" fill="{dark}"/>'
        f"</svg>"
    )
