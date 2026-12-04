'use strict';
/* Dicta Studio : génère les voix off des dictées avec l'API Gemini (TTS),
   les convertit en MP3 et les regroupe dans un zip prêt pour www/audio/. */
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const wait = ms => new Promise(r => setTimeout(r, ms));
const LS = { get: (k, d) => { try { const v = localStorage.getItem('studio.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set: (k, v) => localStorage.setItem('studio.' + k, JSON.stringify(v)) };

const VOICES = ['Kore', 'Aoede', 'Leda', 'Callirrhoe', 'Autonoe', 'Despina', 'Erinome', 'Laomedeia', 'Achernar', 'Gacrux', 'Pulcherrima', 'Vindemiatrix', 'Sulafat', 'Zephyr',
  'Charon', 'Iapetus', 'Schedar', 'Orus', 'Rasalgethi', 'Alnilam', 'Algieba', 'Achird', 'Algenib', 'Enceladus', 'Fenrir', 'Puck', 'Sadachbia', 'Sadaltager', 'Umbriel', 'Zubenelgenubi'];
const ST_LONG = "Voix calme et claire d'un professeur de français qui lit une dictée à sa classe : diction nette, rythme posé, intonation naturelle, en français standard.";
const ST_GRP = "Professeur qui dicte à sa classe : lentement, en articulant bien chaque mot. Les mots de ponctuation (virgule, point…) sont dits clairement, après une petite pause.";

/* ---------- Textes ---------- */
const PONCT = { ',': 'virgule', '.': 'point', ';': 'point-virgule', ':': 'deux-points', '?': "point d'interrogation", '!': "point d'exclamation", '«': 'ouvrez les guillemets', '»': 'fermez les guillemets' };
const dit = (g, last) => { const t = g.match(/[«»,.;:!?]|[^«»,.;:!?]+/g) || []; return t.map((x, i) => PONCT[x] ? (x === '.' && last && i === t.length - 1 ? 'point final' : PONCT[x]) : x.trim()).filter(Boolean).join(' … '); };
const extra = LS.get('extra', []);
const allTexts = () => [...(window.DICTEES || []).map(d => ({ id: d.id, titre: d.titre, phrases: d.phrases })), ...extra];
function tracks(d) {
  const T = [{ id: d.id, f: 'integrale.mp3', text: d.phrases.map(p => p.join(' ')).join(' '), kind: 'long' }];
  d.phrases.forEach((p, s) => T.push({ id: d.id, f: `p${s + 1}.mp3`, text: p.join(' '), kind: 'long' }));
  d.phrases.forEach((p, s) => p.forEach((g, k) => T.push({ id: d.id, f: `p${s + 1}-g${k + 1}.mp3`, text: dit(g, s === d.phrases.length - 1 && k === p.length - 1), kind: 'grp' })));
  return T;
}
const chosen = () => { const sel = LS.get('sel', null); return allTexts().filter(d => !sel || sel.includes(d.id)); };
const allTracks = () => chosen().flatMap(tracks);

/* ---------- Stockage des pistes (IndexedDB) ---------- */
let db;
const dbOpen = () => new Promise((res, rej) => { const r = indexedDB.open('dicta-studio', 1); r.onupgradeneeded = () => r.result.createObjectStore('pistes'); r.onsuccess = () => res(db = r.result); r.onerror = () => rej(r.error); });
const tx = (mode, fn) => new Promise((res, rej) => { const t = db.transaction('pistes', mode); const st = t.objectStore('pistes'); const r = fn(st); t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); });
const dbGet = k => tx('readonly', s => s.get(k));
const dbPut = (k, v) => tx('readwrite', s => s.put(v, k));
const dbClear = () => tx('readwrite', s => s.clear());
const FORMAT = 3; // change quand la façon d'écrire la demande à Gemini change : les anciennes pistes passent « à refaire »
const sig = t => [FORMAT, t.text, $('voice').value, $('model').value, $('stMode').value, $('stMode').value === 'detail' ? (t.kind === 'grp' ? $('stGrp').value : $('stLong').value) : ''].join('|');

/* ---------- Gemini ---------- */
function b64ToBytes(b) { const s = atob(b); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
function findAudio(o) { // cherche la première donnée audio en base64 dans la réponse, quelle que soit sa forme
  let hit = null;
  (function walk(x) {
    if (hit || !x || typeof x !== 'object') return;
    const mime = x.mimeType || x.mime_type || '';
    if (typeof x.data === 'string' && x.data.length > 200 && (!mime || /audio/.test(mime))) { hit = { data: x.data, mime }; return; }
    for (const k in x) walk(x[k]);
  })(o);
  return hit;
}
async function apiCall(url, body, key) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error((j.error && j.error.message) || ('Erreur ' + r.status)); e.status = r.status; e.retry = r.headers.get('retry-after'); throw e; }
  return j;
}
async function tts(text, kind) {
  const key = $('key').value.trim(); if (!key) throw new Error('Ajoute ta clé API Gemini (étape 1).');
  const model = $('model').value, voice = $('voice').value;
  // Forme courte documentée par Google (« Say …: texte ») : la consigne, très brève, n'est pas lue à voix haute.
  const mode = $('stMode').value, grp = kind === 'grp';
  const prompt = mode === 'aucune' ? text
    : mode === 'court' ? (grp ? 'Say slowly and very clearly, like a French teacher dictating to a class' : 'Say calmly and clearly, like a French teacher reading a dictation to a class') + ': ' + text
    : `Synthétise la voix uniquement pour la partie TEXTE À LIRE. Ne lis jamais à voix haute les consignes ni les titres.\n\n### CONSIGNES DE LECTURE\n${grp ? $('stGrp').value : $('stLong').value}\n\n#### TEXTE À LIRE\n${text}`;
  let j;
  try { // API « interactions » (actuelle)
    j = await apiCall('https://generativelanguage.googleapis.com/v1beta/interactions', {
      model, input: prompt, response_format: { type: 'audio' }, generation_config: { speech_config: [{ voice }] } }, key);
  } catch (e) {
    if (e.status === 429 || e.status === 401 || e.status === 403) throw e;
    // Repli : ancienne méthode generateContent
    j = await apiCall(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } } }, key);
  }
  const a = findAudio(j); if (!a) throw new Error("Pas d'audio dans la réponse.");
  return toPcm(b64ToBytes(a.data), a.mime);
}
function toPcm(bytes, mime) { // WAV ou PCM brut 16 bits -> { pcm: Int16Array, rate }
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length > 44 && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF') {
    let p = 12, rate = 24000, ch = 1;
    while (p + 8 <= bytes.length) {
      const id = String.fromCharCode(...bytes.slice(p, p + 4)), n = dv.getUint32(p + 4, true);
      if (id === 'fmt ') { ch = dv.getUint16(p + 10, true); rate = dv.getUint32(p + 12, true); }
      if (id === 'data') { const len = Math.min(n, bytes.length - p - 8) >> 1; let pcm = new Int16Array(len); for (let i = 0; i < len; i++) pcm[i] = dv.getInt16(p + 8 + i * 2, true); if (ch === 2) pcm = pcm.filter((_, i) => i % 2 === 0); return { pcm, rate }; }
      p += 8 + n + (n & 1);
    }
  }
  const m = /rate=(\d+)/.exec(mime || ''); const rate = m ? +m[1] : 24000;
  const len = bytes.length >> 1, pcm = new Int16Array(len); for (let i = 0; i < len; i++) pcm[i] = dv.getInt16(i * 2, true);
  return { pcm, rate };
}
function trim({ pcm, rate }) { // retire les silences au début et à la fin (garde 120 ms)
  const th = 500, pad = Math.round(rate * 0.12); let a = 0, b = pcm.length - 1;
  while (a < b && Math.abs(pcm[a]) < th) a++; while (b > a && Math.abs(pcm[b]) < th) b--;
  return { pcm: pcm.slice(Math.max(0, a - pad), Math.min(pcm.length, b + pad)), rate };
}
function toMp3({ pcm, rate }) {
  const enc = new lamejs.Mp3Encoder(1, rate, 64), out = [];
  for (let i = 0; i < pcm.length; i += 1152) { const b = enc.encodeBuffer(pcm.subarray(i, i + 1152)); if (b.length) out.push(new Uint8Array(b)); }
  const e = enc.flush(); if (e.length) out.push(new Uint8Array(e));
  return new Blob(out, { type: 'audio/mpeg' });
}

/* ---------- Zip (sans compression) ---------- */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
async function makeZip(files) {
  const enc = new TextEncoder(), parts = [], central = []; let off = 0;
  for (const f of files) {
    const name = enc.encode(f.name), data = new Uint8Array(await f.blob.arrayBuffer()), crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
    parts.push(h.buffer, name, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
    central.push(c.buffer, name); off += 30 + name.length + data.length;
  }
  const cs = central.reduce((n, x) => n + (x.byteLength || x.length), 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cs, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...central, e.buffer], { type: 'application/zip' });
}

/* ---------- Interface ---------- */
let busy = false, stopAsked = false;
const state = {}; // clé -> 'ok' | 'err:…' | 'run' | 'old'
function drawTexts() {
  const sel = LS.get('sel', null);
  $('texts').innerHTML = allTexts().map(d => `<label class="t"><input type="checkbox" data-id="${esc(d.id)}" ${!sel || sel.includes(d.id) ? 'checked' : ''}> <span class="grow"><b>${esc(d.titre)}</b><br><span class="hint">${d.phrases.length} phrases · ${tracks(d).length} pistes</span></span></label>`).join('');
}
async function drawRows() {
  const T = allTracks(); let done = 0;
  const html = [];
  for (const t of T) {
    const k = t.id + '/' + t.f, rec = await dbGet(k);
    let s = state[k]; if (!s || s === 'ok' || s === 'old') s = rec ? (rec.sig === sig(t) ? 'ok' : 'old') : '';
    if (s === 'ok') done++;
    const lab = s === 'ok' ? '<span class="ok">✓ prête</span>' : s === 'old' ? '<span class="wait">à refaire</span>' : s === 'run' ? '<span class="run">en cours…</span>' : s.startsWith('err') ? `<span class="err" title="${esc(s.slice(4))}">erreur</span>` : '<span class="wait">à faire</span>';
    html.push(`<tr><td class="f">${esc(k)}</td><td><span class="tx">${esc(t.text)}</span></td><td class="s">${lab}</td><td class="s">${rec ? `<button data-play="${esc(k)}">▶</button> ` : ''}<button data-one="${esc(k)}">↻</button></td></tr>`);
  }
  $('rows').innerHTML = html.join('');
  playIcons();
  $('count').textContent = `${done} / ${T.length} prêtes`;
  $('fill').style.width = T.length ? (done / T.length * 100) + '%' : '0';
  return { done, total: T.length };
}
async function genOne(t) {
  const k = t.id + '/' + t.f; state[k] = 'run'; drawRows();
  for (let tryN = 0; tryN < 4; tryN++) {
    try {
      const mp3 = toMp3(trim(await tts(t.text, t.kind)));
      await dbPut(k, { blob: mp3, sig: sig(t), text: t.text });
      state[k] = 'ok'; return true;
    } catch (e) {
      if (e.status === 429 && tryN < 3) { const s = +e.retry || 30 * (tryN + 1); log(`Limite de Google atteinte : je patiente ${s} s…`); await wait(s * 1000); if (stopAsked) break; continue; }
      state[k] = 'err:' + e.message; log('Erreur sur ' + k + ' : ' + e.message); return false;
    }
  }
  state[k] = 'err:interrompu'; return false;
}
const log = m => { $('log').textContent = m; };
async function run(all) {
  if (busy) return; busy = true; stopAsked = false; $('bStop').disabled = false; $('bGo').disabled = $('bAll').disabled = true;
  const T = allTracks(); let n = 0, errs = 0;
  for (const t of T) {
    if (stopAsked) break;
    const k = t.id + '/' + t.f, rec = await dbGet(k);
    if (!all && rec && rec.sig === sig(t)) continue;
    n++; log(`Génération : ${k}`);
    if (!await genOne(t)) { errs++; if (errs >= 3 && n === errs) { log('Trois erreurs de suite : vérifie la clé et le modèle. ' + $('log').textContent); break; } }
    await drawRows();
  }
  busy = false; $('bStop').disabled = true; $('bGo').disabled = $('bAll').disabled = false;
  const r = await drawRows();
  if (!stopAsked && errs === 0) log(r.done === r.total ? 'Terminé : toutes les pistes sont prêtes. Télécharge le zip (étape 4).' : 'Terminé.');
  else if (stopAsked) log('Arrêté. Relance « Générer ce qui manque » pour continuer.');
}
// Un seul lecteur : un nouvel appui sur ▶ met en pause / reprend, une autre piste arrête la précédente.
let player = null, playing = null;
function playBlob(blob, k) {
  if (player) { player.pause(); URL.revokeObjectURL(player.src); }
  player = new Audio(URL.createObjectURL(blob)); playing = k;
  player.onplay = player.onpause = player.onended = playIcons;
  player.play();
}
function playIcons() {
  document.querySelectorAll('button[data-play]').forEach(b => { b.textContent = b.dataset.play === playing && player && !player.paused && !player.ended ? '⏸' : '▶'; });
}
async function play(k) {
  if (player && playing === k) { if (player.paused || player.ended) player.play(); else player.pause(); return; }
  const rec = await dbGet(k); if (rec) playBlob(rec.blob, k);
}

/* Découpage automatique d'un nouveau texte (à vérifier à la main). */
const LIENS = new Set("le la les l' un une des du de d' au aux ce cet cette ces mon ma mes ton ta tes son sa ses notre nos votre vos leur leurs et ou ni mais que qu' qui ne n' se s' me m' te t' je j' tu il elle on nous vous ils elles y en à dans sur sous par pour avec sans chez vers très plus si".split(' '));
function autoCut(text) {
  const phr = text.replace(/\s+/g, ' ').trim().match(/[^.!?…]+[.!?…]+(\s*»)?|[^.!?…]+$/g) || [];
  return phr.map(p => {
    const words = p.trim().replace(/ ([!?;:»])/g, '\u00a0$1').replace(/« /g, '«\u00a0').split(' '), groups = []; let cur = [];
    words.forEach((w, i) => {
      cur.push(w);
      const next = words[i + 1], lw = w.toLowerCase().replace(/^«/, '');
      const weak = LIENS.has(lw) || /'$/.test(w) || /^(a|ai|as|avons|avez|ont|est|es|suis|sont|sommes|êtes|était|avait)$/i.test(lw);
      const punct = /[,;:»]$/.test(w);
      if (!next) return;
      if ((punct && cur.length >= 2) || (cur.length >= 3 && !weak) || cur.length >= 4) { groups.push(cur.join(' ')); cur = []; }
    });
    if (cur.length === 1 && groups.length && !/[,;:]$/.test(groups[groups.length - 1])) groups[groups.length - 1] += ' ' + cur[0]; // pas de mot seul à la fin
    else if (cur.length) groups.push(cur.join(' '));
    return groups.join(' / ').replace(/\u00a0/g, ' ');
  }).join('\n');
}
const slug = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'texte';
function readNew() {
  const titre = $('nTitre').value.trim(), cut = $('nCut').value.trim();
  if (!titre || !cut) { alertBox('Donne un titre et un découpage.'); return null; }
  const phrases = cut.split('\n').map(l => l.split('/').map(s => s.trim()).filter(Boolean)).filter(p => p.length);
  return { id: slug(titre), titre, phrases };
}
const alertBox = m => log(m);

async function init() {
  await dbOpen();
  $('voice').innerHTML = VOICES.map(v => `<option>${v}</option>`).join('');
  $('key').value = LS.get('key', ''); $('model').value = LS.get('model', 'gemini-3.8-flash-tts'); $('voice').value = LS.get('voice', 'Kore');
  $('stMode').value = LS.get('stMode', 'court'); $('stLong').value = LS.get('stLong', ST_LONG); $('stGrp').value = LS.get('stGrp', ST_GRP);
  for (const id of ['key', 'model', 'voice', 'stMode', 'stLong', 'stGrp']) $(id).addEventListener('change', () => { LS.set(id, $(id).value); drawRows(); });
  $('bShow').onclick = () => { const k = $('key'); k.type = k.type === 'password' ? 'text' : 'password'; };
  $('bResetSt').onclick = () => { $('stLong').value = ST_LONG; $('stGrp').value = ST_GRP; LS.set('stLong', ST_LONG); LS.set('stGrp', ST_GRP); drawRows(); };
  $('bTry').onclick = async () => {
    LS.set('key', $('key').value.trim()); $('bTry').disabled = true; log('Essai de la voix ' + $('voice').value + '…');
    try { const blob = toMp3(trim(await tts('Chaque samedi matin … virgule … ma grand-mère m\'emmène au grand marché.', 'grp'))); playBlob(blob, 'essai'); log('Voix ' + $('voice').value + ' : ça fonctionne.'); }
    catch (e) { log('Erreur : ' + e.message); }
    $('bTry').disabled = false;
  };
  $('texts').addEventListener('change', () => { LS.set('sel', [...document.querySelectorAll('#texts input:checked')].map(i => i.dataset.id)); drawRows(); });
  $('bGo').onclick = () => run(false);
  $('bAll').onclick = () => { if (confirm('Refaire toutes les pistes des textes cochés ?')) run(true); };
  $('bStop').onclick = () => { stopAsked = true; log('Arrêt après la piste en cours…'); };
  $('rows').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.play) play(b.dataset.play);
    if (b.dataset.one && !busy) { const t = allTracks().find(t => t.id + '/' + t.f === b.dataset.one); busy = true; await genOne(t); busy = false; await drawRows(); playing = null; play(b.dataset.one); }
  });
  $('bCut').onclick = () => { $('nCut').value = autoCut($('nTexte').value); };
  $('bAdd').onclick = () => { const d = readNew(); if (!d) return; const i = extra.findIndex(x => x.id === d.id); if (i >= 0) extra[i] = d; else extra.push(d); LS.set('extra', extra); const sel = LS.get('sel', null); if (sel) LS.set('sel', [...new Set([...sel, d.id])]); drawTexts(); drawRows(); log(`« ${d.titre} » ajouté (dossier ${d.id}).`); };
  $('bSnippet').onclick = async () => {
    const d = readNew(); if (!d) return;
    const s = `  { id: '${d.id}', titre: ${JSON.stringify(d.titre)}, niveau: 'Moyen', tableau: [], phrases: [\n${d.phrases.map(p => '    ' + JSON.stringify(p)).join(',\n')}\n  ]},`;
    try { await navigator.clipboard.writeText(s); log('Bloc copié : à coller dans www/data.js (ou à m\'envoyer).'); } catch (e) { $('nCut').value += '\n\n' + s; }
  };
  $('bZip').onclick = async () => {
    const files = []; for (const t of allTracks()) { const rec = await dbGet(t.id + '/' + t.f); if (rec) files.push({ name: `${t.id}/${t.f}`, blob: rec.blob }); }
    if (!files.length) return log('Aucune piste prête pour l\'instant.');
    const z = await makeZip(files), a = document.createElement('a');
    a.href = URL.createObjectURL(z); a.download = 'dicta-voix.zip'; a.click();
    log(`Zip téléchargé : ${files.length} pistes.`);
  };
  $('bClear').onclick = async () => { if (confirm('Effacer toutes les pistes enregistrées dans ce navigateur ?')) { await dbClear(); for (const k in state) delete state[k]; drawRows(); } };
  drawTexts(); drawRows();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
init();
