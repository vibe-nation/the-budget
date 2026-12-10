"""Cells of the first worksheet of an .xlsx or a legacy .xls file, with the standard library only.

Both readers return the sheet as `[(row_number, {column_letter: value})]`, where a value is a
string or a float, so one parser can read a ministry table whichever format it came in.
"""

import re
import struct
import zipfile
import xml.etree.ElementTree as ET

_NS = {'m': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
_REL = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id'


def column_letter(index):
    """0 → A, 25 → Z, 26 → AA."""
    letters = ''
    index += 1
    while index:
        index, rest = divmod(index - 1, 26)
        letters = chr(65 + rest) + letters
    return letters


def read_xlsx(path, sheet_name=None):
    """The first sheet, or the one named `sheet_name`."""
    with zipfile.ZipFile(path) as book:
        names = book.namelist()
        strings = []
        if 'xl/sharedStrings.xml' in names:
            for item in ET.fromstring(book.read('xl/sharedStrings.xml')).findall('m:si', _NS):
                strings.append(''.join(t.text or '' for t in item.iter(f'{{{_NS["m"]}}}t')))
        sheet = _first_sheet_xlsx(book, names, sheet_name)
        rows = []
        for row in ET.fromstring(book.read(sheet)).iter(f'{{{_NS["m"]}}}row'):
            cells = {}
            for cell in row.findall('m:c', _NS):
                kind = cell.get('t')
                if kind == 'inlineStr':
                    value = ''.join(t.text or '' for t in cell.iter(f'{{{_NS["m"]}}}t'))
                else:
                    raw = cell.find('m:v', _NS)
                    if raw is None or raw.text is None:
                        continue
                    if kind == 's':
                        value = strings[int(raw.text)]
                    elif kind in ('str', 'e', 'b'):
                        value = raw.text
                    else:
                        value = float(raw.text)
                cells[re.sub(r'\d', '', cell.get('r') or '')] = value
            rows.append((int(row.get('r') or 0), cells))
        return rows


def _first_sheet_xlsx(book, names, sheet_name=None):
    """The sheet the workbook lists first, which is not always sheet1.xml, or the one named."""
    try:
        workbook = ET.fromstring(book.read('xl/workbook.xml'))
        sheets = workbook.findall('m:sheets/m:sheet', _NS)
        if sheet_name is not None:
            sheets = [s for s in sheets if (s.get('name') or '').strip() == sheet_name.strip()]
            if not sheets:
                raise ValueError(f'no sheet named {sheet_name!r}')
        sheet = sheets[0] if sheets else None
        first = sheet.get(_REL) if sheet is not None else None
        rels = ET.fromstring(book.read('xl/_rels/workbook.xml.rels'))
        for rel in rels:
            if first and rel.get('Id') == first:
                target = (rel.get('Target') or '').lstrip('/')
                return target if target.startswith('xl/') else f'xl/{target}'
    except (KeyError, AttributeError):
        pass
    return sorted(n for n in names if n.startswith('xl/worksheets/sheet'))[0]


# --- Legacy .xls: a BIFF8 workbook stream inside an OLE compound file. ---

_END_OF_CHAIN = 0xFFFFFFFE


def _ole_stream(data, wanted):
    if data[:8] != b'\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1':
        raise ValueError('not an OLE compound file')
    sector_size = 1 << struct.unpack_from('<H', data, 0x1E)[0]
    fat_sectors, first_dir = struct.unpack_from('<I', data, 0x2C)[0], struct.unpack_from('<I', data, 0x30)[0]
    cutoff = struct.unpack_from('<I', data, 0x38)[0]
    first_difat, difat_count = struct.unpack_from('<II', data, 0x44)
    sector = lambda n: data[512 + n * sector_size : 512 + (n + 1) * sector_size]

    fat_list = list(struct.unpack_from('<109I', data, 0x4C))
    next_difat = first_difat
    for _ in range(difat_count):
        block = struct.unpack(f'<{sector_size // 4}I', sector(next_difat))
        fat_list.extend(block[:-1])
        next_difat = block[-1]
    fat = []
    for n in fat_list[:fat_sectors]:
        fat.extend(struct.unpack(f'<{sector_size // 4}I', sector(n)))

    def chain(start):
        out, n, seen = bytearray(), start, set()
        while n != _END_OF_CHAIN and n not in seen:
            seen.add(n)
            out += sector(n)
            n = fat[n]
        return bytes(out)

    directory = chain(first_dir)
    for offset in range(0, len(directory), 128):
        entry = directory[offset : offset + 128]
        name_len = struct.unpack_from('<H', entry, 0x40)[0]
        name = entry[: max(name_len - 2, 0)].decode('utf-16-le', 'replace')
        start, size = struct.unpack_from('<II', entry, 0x74)
        if name in wanted:
            if size < cutoff:
                raise ValueError(f'{name} is in the mini stream, which this reader does not handle')
            return chain(start)[:size]
    raise ValueError(f'no {" or ".join(wanted)} stream')


def _records(stream):
    pos = 0
    while pos + 4 <= len(stream):
        kind, length = struct.unpack_from('<HH', stream, pos)
        yield kind, stream[pos + 4 : pos + 4 + length]
        pos += 4 + length


def _rk(value):
    """BIFF's packed number: bit 0 divides by 100, bit 1 marks a 30-bit integer."""
    if value & 2:
        number = float(value >> 2 if value < 0x80000000 else (value >> 2) - (1 << 30))
    else:
        number = struct.unpack('<d', struct.pack('<Q', (value & 0xFFFFFFFC) << 32))[0]
    return number / 100 if value & 1 else number


def _shared_strings(parts):
    """The SST record and its CONTINUE records. A string's characters may run on into the next
    record, which then opens with a fresh flag byte saying whether they are one or two bytes wide."""
    strings = []
    part, pos = 0, 8
    count = struct.unpack_from('<I', parts[0], 4)[0]

    def take(n):
        nonlocal part, pos
        out = b''
        while n:
            if pos >= len(parts[part]):
                part, pos = part + 1, 0
            chunk = parts[part][pos : pos + n]
            out += chunk
            pos += len(chunk)
            n -= len(chunk)
        return out

    for _ in range(count):
        if pos >= len(parts[part]):
            part, pos = part + 1, 0
        chars, flags = struct.unpack('<HB', take(3))
        runs = struct.unpack('<H', take(2))[0] if flags & 8 else 0
        ext = struct.unpack('<I', take(4))[0] if flags & 4 else 0
        wide, text = flags & 1, []
        while chars:
            if pos >= len(parts[part]):
                part, pos = part + 1, 0
                wide = parts[part][0] & 1
                pos = 1
            room = (len(parts[part]) - pos) // (2 if wide else 1)
            n = min(chars, room)
            raw = take(n * (2 if wide else 1))
            text.append(raw.decode('utf-16-le' if wide else 'latin-1'))
            chars -= n
        take(runs * 4 + ext)
        strings.append(''.join(text))
    return strings


def read_xls(path):
    with open(path, 'rb') as handle:
        stream = _ole_stream(handle.read(), ('Workbook', 'Book'))
    strings, sst_parts, in_sst = [], [], False
    cells, bof_count = {}, 0
    for kind, body in _records(stream):
        if kind == 0x0809:  # BOF: the globals, then one per sheet
            bof_count += 1
            if bof_count > 2:
                break
            continue
        if kind == 0x00FC:
            sst_parts, in_sst = [body], True
            continue
        if kind == 0x003C and in_sst:
            sst_parts.append(body)
            continue
        if in_sst:
            strings, in_sst = _shared_strings(sst_parts), False
        if bof_count < 2:
            continue
        if kind == 0x00FD:  # LABELSST
            row, col, _, index = struct.unpack_from('<HHHI', body)
            cells[(row, col)] = strings[index]
        elif kind == 0x0203:  # NUMBER
            row, col, _, number = struct.unpack_from('<HHHd', body)
            cells[(row, col)] = number
        elif kind == 0x027E:  # RK
            row, col, _, value = struct.unpack_from('<HHHI', body)
            cells[(row, col)] = _rk(value)
        elif kind == 0x00BD:  # MULRK
            row, first = struct.unpack_from('<HH', body)
            for i in range((len(body) - 6) // 6):
                cells[(row, first + i)] = _rk(struct.unpack_from('<I', body, 4 + i * 6 + 2)[0])
        elif kind == 0x0006:  # FORMULA, with its cached result when that is a number
            row, col, _ = struct.unpack_from('<HHH', body)
            if body[12:14] != b'\xff\xff':
                cells[(row, col)] = struct.unpack_from('<d', body, 6)[0]
    rows = {}
    for (row, col), value in cells.items():
        rows.setdefault(row + 1, {})[column_letter(col)] = value
    return sorted(rows.items())


def read_sheet(path):
    return read_xls(path) if path.lower().endswith('.xls') else read_xlsx(path)
