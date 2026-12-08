// Livora Studio - logika strony głównej.
// Dane (liverki, produkty i opinie) pochodzą z bota i odświeżają się same co 15 sekund.
'use strict';

const $ = (id) => document.getElementById(id);
const state = {
  pozycje: [], opinie: [], kategorie: ['Liverki'], kategoria: 'Liverki', frakcja: 'Wszystkie',
  szukaj: '', sortuj: 'nowe', podpis: '', okno: null, zdjecie: 0,
};

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
const zl = (n) => `${Number(n).toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł`;
const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
const imageUrl = (item, name) => `img/${item.folder}/${encodeURIComponent(name)}`;

function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 2200);
}

async function copyCode(code) {
  try {
    await navigator.clipboard.writeText(code);
    toast(`Skopiowano kod ${code}`);
  } catch {
    toast(`Kod: ${code}`);
  }
}

// Liverki (z /liverki) i produkty (z /dodaj) sprowadzamy do jednego kształtu.
function normalize(data) {
  const liverki = (data.liverki || []).map((l) => ({
    liverka: true, folder: 'liverki', kategoria: 'Liverki', code: l.code, tytul: l.pojazd, podtytul: l.frakcja, opis: '',
    images: l.images, zl: l.zl, robux: l.robux, jakosc: l.jakosc, up: l.up, down: l.down, added: l.added,
  }));
  const produkty = (data.produkty || []).map((p) => ({
    liverka: false, folder: 'produkty', kategoria: p.kategoria, code: p.code, tytul: p.nazwa, podtytul: p.kategoria, opis: p.opis,
    images: p.images, zl: p.zl, robux: p.robux, jakosc: 0, up: 0, down: 0, added: p.added,
  }));
  return [...liverki, ...produkty];
}

// ───────────────────────── KATEGORIE I FILTRY ─────────────────────────
function visibleItems() {
  const q = state.szukaj.trim().toLowerCase();
  const list = state.pozycje.filter((p) => {
    if (p.kategoria !== state.kategoria) return false;
    if (p.liverka && state.frakcja !== 'Wszystkie' && p.podtytul !== state.frakcja) return false;
    if (!q) return true;
    return `${p.tytul} ${p.podtytul} ${p.opis} ${p.code}`.toLowerCase().includes(q);
  });
  const by = {
    nowe: (a, b) => b.added - a.added,
    tanie: (a, b) => a.zl - b.zl,
    drogie: (a, b) => b.zl - a.zl,
    jakosc: (a, b) => b.jakosc - a.jakosc || b.added - a.added,
    lubiane: (a, b) => (b.up - b.down) - (a.up - a.down) || b.added - a.added,
  };
  return list.sort(by[state.sortuj] || by.nowe);
}

function renderTabs() {
  if (!state.kategorie.includes(state.kategoria)) state.kategoria = state.kategorie[0];
  $('kategorie').replaceChildren(...state.kategorie.map((name) => {
    const count = state.pozycje.filter((p) => p.kategoria === name).length;
    const tab = el('button', `tab${name === state.kategoria ? ' active' : ''}`, name);
    tab.type = 'button';
    tab.setAttribute('aria-pressed', String(name === state.kategoria));
    tab.append(el('span', 'tab-count', String(count)));
    tab.addEventListener('click', () => {
      state.kategoria = name;
      state.frakcja = 'Wszystkie';
      renderTabs(); renderChips(); renderItems();
    });
    return tab;
  }));
}

function renderChips() {
  const box = $('frakcje');
  const liverki = state.pozycje.filter((p) => p.liverka);
  box.hidden = state.kategoria !== 'Liverki' || !liverki.length;
  const names = ['Wszystkie', ...new Set(liverki.map((l) => l.podtytul))];
  if (!names.includes(state.frakcja)) state.frakcja = 'Wszystkie';
  box.replaceChildren(...names.map((name) => {
    const chip = el('button', `chip${name === state.frakcja ? ' active' : ''}`, name);
    chip.type = 'button';
    chip.setAttribute('aria-pressed', String(name === state.frakcja));
    chip.addEventListener('click', () => { state.frakcja = name; renderChips(); renderItems(); });
    return chip;
  }));
}

// ───────────────────────── KARTY ─────────────────────────
function itemCard(p, index) {
  const card = el('button', 'card');
  card.type = 'button';
  card.style.animationDelay = `${Math.min(index, 12) * 40}ms`;
  card.setAttribute('aria-label', `${p.tytul}, ${p.podtytul}, kod ${p.code}`);

  const media = el('div', 'card-media');
  if (p.images[0]) {
    const img = el('img');
    img.src = imageUrl(p, p.images[0]);
    img.alt = p.tytul;
    img.loading = 'lazy';
    media.append(img);
  }
  if (Date.now() - p.added < 3 * 24 * 60 * 60 * 1000) media.append(el('span', 'card-badge', 'NOWOŚĆ'));
  if (p.images.length > 1) media.append(el('span', 'card-count', `Zdjęcia: ${p.images.length}`));

  const body = el('div', 'card-body');
  body.append(el('span', 'card-frakcja', p.podtytul), el('h3', 'card-title', p.tytul));

  if (p.liverka) {
    const quality = el('div', 'quality');
    const bar = el('div', 'bar');
    const fill = el('div', 'bar-fill');
    fill.style.width = `${Math.min(10, Math.max(0, p.jakosc)) * 10}%`;
    bar.append(fill);
    quality.append(el('span', '', 'Jakość'), bar, el('span', '', `${p.jakosc}/10`));
    body.append(quality, el('span', 'card-votes', `👍 ${p.up}   👎 ${p.down}`));
  } else if (p.opis) {
    body.append(el('p', 'card-desc', p.opis));
  }

  const foot = el('div', 'card-foot');
  const price = el('div', 'price');
  price.append(el('b', '', zl(p.zl)), el('span', '', `lub ${p.robux} Robux`));
  const side = el('div');
  side.append(el('span', 'card-code', `#${p.code}`));
  foot.append(price, side);

  body.append(foot);
  card.append(media, body);
  card.addEventListener('click', () => openModal(p.code));
  return card;
}

function renderItems() {
  const list = visibleItems();
  $('lista-liverek').replaceChildren(...list.map(itemCard));
  const empty = $('brak-liverek');
  empty.hidden = list.length > 0;
  const any = state.pozycje.some((p) => p.kategoria === state.kategoria);
  empty.textContent = any
    ? 'Nic nie pasuje do filtrów.'
    : `W kategorii „${state.kategoria}” nie ma jeszcze nic. Nowe pozycje pojawią się tu, gdy tylko zostaną dodane na Discordzie.`;
}

// ───────────────────────── OKNO PRODUKTU ─────────────────────────
function showImage(index) {
  const p = state.pozycje.find((x) => x.code === state.okno);
  if (!p || !p.images.length) return;
  state.zdjecie = (index + p.images.length) % p.images.length;
  const img = $('okno-zdjecie');
  img.src = imageUrl(p, p.images[state.zdjecie]);
  img.alt = `${p.tytul}, zdjęcie ${state.zdjecie + 1} z ${p.images.length}`;
  [...$('okno-miniatury').children].forEach((t, n) => t.classList.toggle('active', n === state.zdjecie));
}

function openModal(code) {
  const p = state.pozycje.find((x) => x.code === code);
  if (!p) return;
  state.okno = code;
  $('okno-frakcja').textContent = p.podtytul;
  $('okno-pojazd').textContent = p.tytul;
  $('okno-opis').textContent = p.opis;
  $('okno-opis').hidden = !p.opis;
  $('okno-kod').textContent = `#${p.code}`;
  $('okno-jakosc').textContent = `${p.jakosc}/10`;
  $('okno-cena').textContent = `${zl(p.zl)} / ${p.robux} R$`;
  $('okno-glosy').textContent = `👍 ${p.up}  👎 ${p.down}`;
  $('okno-jakosc-pole').hidden = !p.liverka;
  $('okno-glosy-pole').hidden = !p.liverka;
  const many = p.images.length > 1;
  $('okno-wstecz').hidden = !many;
  $('okno-dalej').hidden = !many;
  $('okno-miniatury').replaceChildren(...(many ? p.images.map((name, n) => {
    const thumb = el('button', 'thumb');
    thumb.type = 'button';
    thumb.setAttribute('aria-label', `Zdjęcie ${n + 1}`);
    const img = el('img');
    img.src = imageUrl(p, name);
    img.alt = '';
    thumb.append(img);
    thumb.addEventListener('click', () => showImage(n));
    return thumb;
  }) : []));
  showImage(0);
  const dialog = $('okno');
  if (!dialog.open) dialog.showModal();
}

// ───────────────────────── OPINIE ─────────────────────────
function renderReviews() {
  const all = state.opinie;
  const summary = $('podsumowanie');
  const list = $('lista-opinii');
  if (!all.length) {
    summary.replaceChildren(el('div', 'rating-avg', '-'), el('p', 'rating-count', 'Nie ma jeszcze żadnej opinii.'));
    list.replaceChildren(el('p', 'empty', 'Opinie pojawią się tu, gdy klienci dodadzą je na Discordzie komendą /opinia.'));
    return;
  }
  const avg = all.reduce((sum, r) => sum + r.stars, 0) / all.length;
  const avgBox = el('div', 'rating-avg', avg.toFixed(2).replace('.', ','));
  avgBox.append(el('small', '', ' / 5'));
  const rows = [5, 4, 3, 2, 1].map((s) => {
    const n = all.filter((r) => r.stars === s).length;
    const row = el('div', 'bar-row');
    const bar = el('div', 'bar');
    const fill = el('div', 'bar-fill');
    fill.style.width = `${(n / all.length) * 100}%`;
    bar.append(fill);
    row.append(el('span', '', `${s} ★`), bar, el('span', '', String(n)));
    return row;
  });
  const left = el('div', 'rating-left');
  left.append(avgBox, el('div', 'stars', stars(Math.round(avg))), el('p', 'rating-count', `Liczba opinii: ${all.length}`));
  const right = el('div', 'rating-bars');
  right.append(...rows);
  summary.replaceChildren(left, right);

  list.replaceChildren(...all.map((r, n) => {
    const card = el('article', 'review');
    card.style.animationDelay = `${Math.min(n, 12) * 40}ms`;
    const head = el('div', 'review-head');
    head.append(el('span', 'stars', stars(r.stars)), el('span', 'review-meta', `${r.stars}/5`));
    const date = r.at ? new Date(r.at).toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
    card.append(head);
    if (r.product) card.append(el('span', 'review-product', r.product));
    card.append(el('p', 'review-text', r.text), el('span', 'review-meta', date ? `${r.author} • ${date}` : r.author));
    return card;
  }));
}

// ───────────────────────── DANE ─────────────────────────
function renderStats() {
  $('stat-liverki').textContent = String(state.pozycje.length);
  $('stat-opinie').textContent = String(state.opinie.length);
  const avg = state.opinie.length ? state.opinie.reduce((s, r) => s + r.stars, 0) / state.opinie.length : 0;
  $('stat-srednia').textContent = avg ? `${avg.toFixed(1).replace('.', ',')} ★` : '-';
  // Ceny "od" w kartach oferty bierzemy z najtańszej pozycji danej kategorii w sklepie.
  for (const [id, kategoria] of [['cena-liverki', 'Liverki'], ['cena-boty', 'Boty Discord'], ['cena-serwery', 'Serwery Discord']]) {
    const ceny = state.pozycje.filter((p) => p.kategoria === kategoria).map((p) => p.zl);
    $(id).textContent = ceny.length ? `od ${zl(Math.min(...ceny))}` : 'Wycena w tickecie';
  }
  const first = state.pozycje.find((p) => p.images.length);
  if (first) {
    const img = $('hero-art').querySelector('img');
    const src = imageUrl(first, first.images[0]);
    if (!img.src.endsWith(src)) img.src = src;
  }
}

async function load() {
  try {
    const res = await fetch('dane.json', { cache: 'no-store' });
    if (!res.ok) return;
    const text = await res.text();
    if (text === state.podpis) return; // nic się nie zmieniło
    const first = state.podpis === '';
    state.podpis = text;
    const data = JSON.parse(text);
    const before = state.pozycje.length;
    state.pozycje = normalize(data);
    state.opinie = data.opinie || [];
    if (Array.isArray(data.kategorie) && data.kategorie.length) state.kategorie = data.kategorie;
    renderStats();
    renderTabs();
    renderChips();
    renderItems();
    renderReviews();
    if (!first && state.pozycje.length > before) toast('Dodano nową pozycję w sklepie!');
  } catch { /* serwer chwilowo niedostępny, spróbujemy ponownie */ }
}

$('szukaj').addEventListener('input', (ev) => { state.szukaj = ev.target.value; renderItems(); });
$('sortuj').addEventListener('change', (ev) => { state.sortuj = ev.target.value; renderItems(); });
$('okno-zamknij').addEventListener('click', () => $('okno').close());
$('okno-wstecz').addEventListener('click', () => showImage(state.zdjecie - 1));
$('okno-dalej').addEventListener('click', () => showImage(state.zdjecie + 1));
$('okno-kopiuj').addEventListener('click', () => copyCode(state.okno));
$('okno').addEventListener('click', (ev) => { if (ev.target === $('okno')) $('okno').close(); });
$('okno').addEventListener('keydown', (ev) => {
  if (ev.key === 'ArrowLeft') showImage(state.zdjecie - 1);
  if (ev.key === 'ArrowRight') showImage(state.zdjecie + 1);
});

// ───────────────────────── KALENDARZ ADWENTOWY ─────────────────────────
// Okienko 1 = 1%, okienko 24 = 50%. Otworzyć można tylko okienko z dzisiejszą datą (czas polski).
// Kod ADWENT<dzień> bot przyjmuje wyłącznie w tym samym dniu, więc starych okienek nie da się użyć.
const adventPercent = (day) => Math.round(1 + ((day - 1) * 49) / 23);
function warsawToday() {
  const parts = {};
  for (const p of new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date())) {
    parts[p.type] = Number(p.value);
  }
  return parts;
}
// Losuje tajny kod LIV08-XXXXXXXXXX. Rabat wynika z samego kodu (skrót SHA-256) i bot liczy go identycznie,
// więc nie da się dopisać sobie większej zniżki ani zgadnąć cudzego kodu.
async function drawAdventCode(year, day) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const token = [...crypto.getRandomValues(new Uint8Array(10))].map((b) => alphabet[b % 32]).join('');
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`livora-adwent|${year}|${day}|${token}`));
  const percent = 1 + (new DataView(hash).getUint32(0) % adventPercent(day));
  return { code: `LIV${String(day).padStart(2, '0')}-${token}`, percent };
}
function renderAdvent() {
  const today = warsawToday();
  const active = today.month === 12 && today.day <= 24;
  const key = `livora-adwent-kod-${today.year}-${today.day}`;
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(key)); } catch { /* brak pamięci przeglądarki */ }
  if (!saved || typeof saved.code !== 'string' || typeof saved.percent !== 'number') saved = null;
  const opened = !!saved;

  $('okienka').replaceChildren(...Array.from({ length: 24 }, (_, n) => {
    const day = n + 1;
    const isToday = active && day === today.day;
    const past = today.month === 12 ? day < today.day : today.month === 1;
    const door = el('button', `door${isToday ? ' door-today' : past ? ' door-past' : ' door-locked'}${isToday && opened ? ' open' : ''}`);
    door.type = 'button';
    door.disabled = !isToday;
    door.setAttribute('aria-label', isToday ? `Okienko ${day}, dzisiejsze. Kliknij, aby otworzyć.` : past ? `Okienko ${day}, już minęło.` : `Okienko ${day}, jeszcze zamknięte.`);

    const inner = el('span', 'door-inner');
    const front = el('span', 'door-front');
    front.append(el('span', 'door-day', String(day)), el('span', 'door-state', isToday ? 'Otwórz' : past ? 'Minęło' : `${day} grudnia`));
    const back = el('span', 'door-back');
    const percentEl = el('span', 'door-percent', isToday && saved ? `-${saved.percent}%` : '?');
    const codeEl = el('span', 'door-code', isToday && saved ? saved.code : '');
    back.append(percentEl, codeEl, el('span', 'door-state', 'Kliknij, aby skopiować'));
    inner.append(front, back);
    door.append(inner);

    if (isToday) {
      let mine = saved;
      let busy = false;
      door.addEventListener('click', async () => {
        if (mine) {
          if (!door.classList.contains('open')) door.classList.add('open');
          else copyCode(mine.code);
          return;
        }
        if (busy) return;
        busy = true;
        try {
          mine = await drawAdventCode(today.year, day);
        } catch {
          busy = false;
          toast('Ta przeglądarka nie obsługuje losowania. Spróbuj w innej.');
          return;
        }
        try { localStorage.setItem(key, JSON.stringify(mine)); } catch { /* brak pamięci przeglądarki */ }
        percentEl.textContent = `-${mine.percent}%`;
        codeEl.textContent = mine.code;
        door.classList.add('open', 'just-opened');
        toast(`Wylosowano rabat -${mine.percent}%!`);
      });
    }
    return door;
  }));

  $('kalendarz-info').textContent = active
    ? `Dziś jest ${today.day} grudnia. Otwórz okienko ${today.day} i wylosuj rabat od 1% do ${adventPercent(today.day)}%. Dostaniesz własny tajny kod: działa tylko dzisiaj i tylko raz. Wpisz go w polu „Kod rabatowy” przy otwieraniu ticketu na Discordzie.`
    : 'Kalendarz adwentowy działa od 1 do 24 grudnia.';
}

renderAdvent();
// Po północy okienka przełączają się same.
setInterval(renderAdvent, 60 * 1000);

load();
setInterval(load, 15000);
