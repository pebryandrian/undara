/* Pembuat elemen DOM sederhana. Semua teks dibuat lewat node teks / textContent
   sehingga data pelanggan (yang boleh berisi "&", "<", dll.) selalu aman. */
export function h(tag, props, ...anak) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style') el.setAttribute('style', v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k === 'on') { for (const [nama, fn] of Object.entries(v)) el.addEventListener(nama, fn); }
      else if (k in el && k !== 'list' && k !== 'form') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  tambah(el, anak);
  return el;
}

export function tambah(induk, anak) {
  for (const a of anak.flat(Infinity)) {
    if (a == null || a === false) continue;
    induk.append(a.nodeType ? a : String(a));
  }
  return induk;
}

export const $ = (pemilih, akar = document) => akar.querySelector(pemilih);

/* Membuat SVG statis dari markup internal (bukan dari data pelanggan). */
export function svg(markup) {
  const wadah = document.createElement('div');
  wadah.innerHTML = markup.trim();
  return wadah.firstElementChild;
}
