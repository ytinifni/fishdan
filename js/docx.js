// Builds a real Word (.docx) file without any external library.
// A docx is a zip of several XML files; the zip is written here without compression.
//
// Input: a list of blocks
//   {type:'title'|'h1'|'meta'|'label'|'p'|'sep', text, color?}
//   {type:'image', data:Uint8Array, w, h}
//   {type:'table', rows:string[][]}

// ---------- zip ----------

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function zip(files) {
  const enc = new TextEncoder();
  const parts = [];
  const central = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // UTF-8 file name
    local.setUint16(8, 0, true); // No compression (stored)
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    parts.push(local, name, data);

    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true);
    cen.setUint16(4, 20, true);
    cen.setUint16(6, 20, true);
    cen.setUint16(8, 0x0800, true);
    cen.setUint32(16, crc, true);
    cen.setUint32(20, data.length, true);
    cen.setUint32(24, data.length, true);
    cen.setUint16(28, name.length, true);
    cen.setUint32(42, offset, true);
    central.push(cen, name);
    offset += 30 + name.length + data.length;
  }
  const cenSize = central.reduce((s, p) => s + p.byteLength, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, cenSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

// ---------- XML ----------

const x = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const FONT = 'Tahoma';

function run(text, { bold = false, size = 22, color = null } = {}) {
  const rPr = `<w:rPr><w:rFonts w:ascii="${FONT}" w:hAnsi="${FONT}" w:cs="${FONT}"/>${bold ? '<w:b/><w:bCs/>' : ''}${
    color ? `<w:color w:val="${color.replace('#', '')}"/>` : ''
  }<w:sz w:val="${size}"/><w:szCs w:val="${size}"/><w:rtl/><w:lang w:bidi="fa-IR"/></w:rPr>`;
  return String(text)
    .split('\n')
    .map((line, i) => `<w:r>${rPr}${i ? '<w:br/>' : ''}<w:t xml:space="preserve">${x(line)}</w:t></w:r>`)
    .join('');
}

function para(inner, { style = null, after = 120, before = 0, border = false, keepNext = false, center = false } = {}) {
  return `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${keepNext ? '<w:keepNext/>' : ''}${
    border ? '<w:pBdr><w:bottom w:val="dotted" w:sz="6" w:space="6" w:color="C9BDA8"/></w:pBdr>' : ''
  }<w:bidi/><w:spacing w:before="${before}" w:after="${after}" w:line="320" w:lineRule="auto"/>${center ? '<w:jc w:val="center"/>' : ''}</w:pPr>${inner}</w:p>`;
}

function table(rows) {
  const cols = Math.max(...rows.map((r) => r.length), 1);
  const colW = Math.floor(9000 / cols);
  const border = (side) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="BFB3A0"/>`;
  return `<w:tbl><w:tblPr><w:bidiVisual/><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
    .map(border)
    .join('')}</w:tblBorders><w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${colW}"/>`.repeat(cols)}</w:tblGrid>${rows
    .map(
      (r, i) =>
        `<w:tr>${Array.from({ length: cols }, (_, j) => r[j] ?? '')
          .map(
            (cell) =>
              `<w:tc><w:tcPr><w:tcW w:w="${colW}" w:type="dxa"/>${i === 0 ? '<w:shd w:val="clear" w:color="auto" w:fill="EFE7DA"/>' : ''}</w:tcPr>${para(run(cell, { bold: i === 0, size: 20 }), { after: 40 })}</w:tc>`,
          )
          .join('')}</w:tr>`,
    )
    .join('')}</w:tbl>${para('', { after: 60 })}`;
}

function image(rid, n, w, h) {
  const maxW = 5.6 * 914400; // Maximum width: 5.6 inches
  const maxH = 6 * 914400;
  let cx = maxW;
  let cy = Math.round((maxW * (h || 3)) / (w || 4));
  if (cy > maxH) {
    cx = Math.round((cx * maxH) / cy);
    cy = maxH;
  }
  cx = Math.round(cx);
  return para(
    `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="تصویر ${n}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${n}" name="image${n}.jpeg"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`,
    { after: 120, center: true },
  );
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault><w:rPr><w:rFonts w:ascii="${FONT}" w:hAnsi="${FONT}" w:cs="${FONT}"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-US" w:bidi="fa-IR"/></w:rPr></w:rPrDefault>
    <w:pPrDefault><w:pPr><w:bidi/></w:pPr></w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:bidi/></w:pPr></w:style>
  <w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:bCs/><w:sz w:val="40"/><w:szCs w:val="40"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:bCs/><w:color w:val="873B20"/><w:sz w:val="32"/><w:szCs w:val="32"/></w:rPr></w:style>
</w:styles>`;

export function buildDocx(blocks) {
  const media = [];
  let body = '';
  for (const b of blocks) {
    switch (b.type) {
      case 'title':
        body += para(run(b.text, { bold: true, size: 40 }), { style: 'Title', after: 60 });
        break;
      case 'h1':
        body += para(run(b.text, { bold: true, size: 32, color: '#873B20' }), { style: 'Heading1', before: 360, after: 60, keepNext: true });
        break;
      case 'meta':
        body += para(run(b.text, { size: 20, color: '#766a58' }), { after: 200 });
        break;
      case 'label':
        body += para(run(b.text, { bold: true, size: 20, color: b.color || '#555555' }), { before: 160, after: 40, keepNext: true });
        break;
      case 'p':
        body += para(run(b.text, { size: b.size || 23, color: b.color }), { after: 80 });
        break;
      case 'rich': // Several runs with different color/size in one paragraph (e.g. text + citation)
        body += para(b.runs.map((r) => run(r.text, { size: r.size || 23, color: r.color, bold: r.bold })).join(''), { after: b.after ?? 120 });
        break;
      case 'sep':
        body += para('', { border: true, after: 120 });
        break;
      case 'table':
        if (b.rows?.length) body += table(b.rows);
        break;
      case 'image': {
        const n = media.length + 1;
        media.push({ name: `word/media/image${n}.jpeg`, data: b.data });
        body += image(`rIdImg${n}`, n, b.w, b.h);
        break;
      }
    }
  }

  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">
<w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1300" w:right="1300" w:bottom="1300" w:left="1300" w:header="600" w:footer="600" w:gutter="0"/><w:bidi/></w:sectPr></w:body></w:document>`;

  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  ${media.map((m, i) => `<Relationship Id="rIdImg${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image${i + 1}.jpeg"/>`).join('\n  ')}
</Relationships>`;

  return zip([
    {
      name: '[Content_Types].xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="jpeg" ContentType="image/jpeg"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`,
    },
    {
      name: '_rels/.rels',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`,
    },
    { name: 'word/document.xml', data: doc },
    { name: 'word/styles.xml', data: STYLES },
    { name: 'word/_rels/document.xml.rels', data: rels },
    ...media,
  ]);
}
