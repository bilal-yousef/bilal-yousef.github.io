/* The writing workspace. Every pause in typing saves the note, and the answer brings the preview and the checklist. */
import { createEditor } from '/editor.js';

const $ = (q, r = document) => r.querySelector(q);
const { key, nonce } = $('script[data-key]').dataset, pane = $('#pane');
const el = (tag, props = {}, ...children) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
};

async function call(method, path, data) {
  const raw = data instanceof Blob;
  const res = await fetch(`/api/${path}`, { method, headers: { 'X-Key': key }, body: data && (raw ? data : JSON.stringify(data)) });
  const got = await res.json();
  if (!res.ok) throw Object.assign(new Error(got.error), { told: true, twice: got.twice });
  return got;
}

/* ---- messages ---- */
const toast = $('.toast');
function say(message, { url, bad } = {}) {
  toast.hidden = !message;
  $('p', toast).textContent = message ?? '';
  $('p', toast).classList.toggle('warn', !!bad);
  const link = $('a', toast);
  link.hidden = !url;
  if (url) link.href = url;
}
$('button', toast).onclick = () => say();
/** Runs something the user asked for, and says so plainly when it does not work. */
const safely = (work) => async (...args) => {
  try {
    await work(...args);
  } catch (error) {
    say(error.told ? error.message : 'The workspace program is not running. Start it again, then try once more.', { bad: true });
  }
};
const ask = ({ title, message, yes, no = 'Cancel', tick, line, value = '' }) =>
  new Promise((done) => {
    const box = $('#ask'), label = $('.tick', box), row = $('.line', box);
    $('h2', box).textContent = title;
    $('p', box).textContent = message;
    $('.go', box).textContent = yes;
    $('[value=no]', box).textContent = no;
    label.hidden = !tick;
    $('span', label).textContent = tick ?? '';
    $('input', label).checked = false;
    row.hidden = $('#browse').hidden = !line;
    $('span', row).textContent = line ?? '';
    $('input', row).value = value;
    box.returnValue = 'no';
    box.onclose = () => done(box.returnValue === 'yes' && { ticked: $('input', label).checked, line: $('input', row).value.trim() });
    box.showModal();
  });

/* ---- the lists on the left ---- */
let now = null, state = { notes: [], pictures: [] }; // now: { draft, checks, page, url, spare }
const clock = (iso) => {
  const d = new Date(iso), sameDay = d.toDateString() === new Date().toDateString();
  return d.toLocaleString('en-GB', sameDay ? { hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};
function lists(got) {
  state = got;
  const { notes, backup } = got;
  const item = (d) => {
    const about = d.gone ? 'The note is gone, the page is still online' : d.online ? (d.changed ? 'Changes not online yet' : d.platform) : `${d.sealed ? 'Sealed card on the site, edited' : 'Edited'} ${clock(d.edited)}`;
    const button = el('button', { className: 'item', onclick: d.gone ? bringBack(d) : safely(() => load(d.id)) }, d.title, el('small', { textContent: about }));
    if (now?.draft.id === d.id) button.setAttribute('aria-current', 'true');
    return button;
  };
  const fill = (where, items, none) => $(where).replaceChildren(...(items.length ? items.map(item) : [el('p', { textContent: none })]));
  // Redrawing would take the keyboard focus away from a list button, so put it back.
  const focused = document.activeElement?.closest('.item') && [...document.querySelectorAll('.item')].indexOf(document.activeElement);
  fill('#drafts', notes.filter((d) => !d.online), 'None');
  fill('#online', notes.filter((d) => d.online), 'Nothing yet');
  if (typeof focused === 'number') document.querySelectorAll('.item')[focused]?.focus();
  document.body.classList.toggle('empty', !now);
  copies(backup);
}
/** The note was deleted outside, but its page is still on the site. */
const bringBack = (d) => safely(async () => {
  if (!(await ask({ title: `Bring "${d.title}" back?`, message: 'Its page is still online. The note is written again from that page, and then you can change it or take it off the site.', yes: 'Bring it back' }))) return;
  await call('POST', `return/${d.slug}`);
  lists(await call('GET', 'state'));
  await load(state.notes.find((n) => n.slug === d.slug).id);
});
let folder = '';
function copies(state) {
  folder = state.folder;
  const p = $('#copied'), [head, rest] = !state.folder
    ? ['Not set up', 'Your drafts are in one place only.']
    : state.missing
      ? ['Folder not found', `Is the drive with ${state.folder} plugged in? Drafts are still saved on this computer, and copying goes on when it is back.`]
      : [`Copied ${clock(state.last)}`, [state.sameDrive ? `${state.folder} is on the same drive as your drafts, so it does not help if that drive breaks.` : state.folder, state.large && `Files over 50 MB are not copied: ${state.large}.`].filter(Boolean).join(' ')];
  p.replaceChildren(el('b', { textContent: head }), rest);
  p.classList.toggle('warn', !state.folder || !!state.missing);
  $('#folder').textContent = state.folder ? 'Change folder' : 'Choose folder';
  $('#history').hidden = !state.folder;
}

/* ---- open and save ---- */
const title = $('#title');
const fields = () => ({
  text: editor.text, title: title.value, kind: $('#kind').value, platform: $('#platform').value, status: $('#status').value,
  team: $('#team').value.split(',').map((n) => n.trim()).filter(Boolean), techniques: $('#techniques').value.split('\n').map((l) => l.trim()).filter(Boolean),
});
/** Fills the page with the note as it is on the disk. What is being typed in right now is left alone. */
const fill = ({ draft }, all) => {
  const set = (e, value) => (all || e !== document.activeElement) && e.value !== value && (e.value = value);
  set(title, draft.title);
  title.hidden = draft.ownTitle;
  set($('#kind'), draft.kind);
  set($('#platform'), draft.platform);
  set($('#status'), draft.status);
  set($('#team'), draft.team.join(', '));
  set($('#techniques'), draft.techniques.join('\n'));
};
let dirty = false, busy = null, timer, ticks = {};
const edited = () => {
  dirty = true;
  $('#saved').textContent = 'Saving';
  $('#publish').disabled = true;
  clearTimeout(timer);
  timer = setTimeout(save, 450);
};
async function save() {
  clearTimeout(timer);
  while (busy) await busy;
  if (!dirty || !now) return !dirty;
  dirty = false;
  // A title is a file name, so it is saved when it is finished and not letter by letter.
  const { id, hash: base } = now.draft, sent = { ...fields(), ...(document.activeElement === title && { title: undefined }), ...ticks };
  ticks = {};
  let done;
  busy = new Promise((r) => (done = r));
  try {
    const got = await call('PUT', `draft/${id}`, { base, ...sent }).catch(async (error) => {
      if (!error.twice) throw error;
      const mine = await ask({ title: 'Changed in two places', message: 'This note was changed somewhere else, probably in Obsidian, while you were typing here.\nNothing is lost: with "Keep this text" the other version becomes a note of its own.', yes: 'Keep this text', no: 'Take the other one' });
      return mine ? call('PUT', `draft/${id}`, { base, ...sent, force: true }) : { ...(await call('GET', `draft/${id}`)), ...(await call('GET', 'state')), other: true };
    });
    now = got;
    if (got.other) {
      dirty = false;
      editor.refresh(got.draft.text);
      fill(got, true);
    }
    if (!dirty) show();
    lists(got);
    $('#saved').classList.remove('warn');
  } catch (error) {
    dirty = true;
    $('#saved').textContent = error.told ? error.message : 'Not saved. The workspace program is closed. Start it again and keep this page open.';
    $('#saved').classList.add('warn');
    if (!error.told) timer = setTimeout(save, 2500);
  }
  busy = null;
  done();
  return !dirty;
}
const saved = async () => {
  if (document.activeElement === title) title.blur();
  if (!(await save())) throw Object.assign(new Error('Your last changes are not saved yet, so this has to wait.'), { told: true });
};
addEventListener('beforeunload', (e) => dirty && e.preventDefault());
let asked = 0;
async function load(id) {
  const mine = ++asked;
  let got;
  do {
    if (now && dirty) await saved();
    got = await call('GET', `draft/${id}`);
  } while (now && (dirty || busy)); // something was typed while this one was being fetched
  if (mine !== asked) return; // another note was chosen in the meantime
  const again = now?.draft.id === id; // choosing the open note once more keeps the cursor and the undo steps
  say();
  now = got;
  again ? editor.refresh(got.draft.text) : editor.open(got.draft.text);
  fill(now, !again);
  history.replaceState(null, '', `#${id}`);
  show();
  if (!again) {
    section = -1;
    pane.contentWindow.scrollTo(0, 0);
  }
  lists(await call('GET', 'state'));
}
/** Brings in what was written in Obsidian. Unsaved typing here always goes first. */
const refresh = async () => {
  if (!now || dirty || busy) return;
  const { id, hash } = now.draft, got = await call('GET', `draft/${id}`);
  if (dirty || busy || now.draft.id !== id || now.draft.hash !== hash) return;
  now = got;
  editor.refresh(got.draft.text);
  fill(got);
  show();
};
async function listen() {
  for (let turn = state.turn; ; ) {
    try {
      const got = await call('GET', `wait/${turn}`);
      if (got.turn === turn) continue;
      turn = got.turn;
      lists(got);
      const here = got.notes.filter((n) => !n.gone);
      if (now ? !dirty && !here.some((n) => n.id === now.draft.id) : here.length) {
        now = null;
        await begin();
      } else await refresh();
    } catch {
      await new Promise((r) => setTimeout(r, 2000)); // the program was closed or is starting again
    }
  }
}

/* ---- what the draft looks like, and what is still missing ---- */
function show() {
  const { draft, checks, page } = now;
  $('#saved').textContent = `Saved on this computer, ${clock(draft.edited)}`;
  const doc = pane.contentDocument, article = $('.text', doc);
  if (article) {
    $('h1', doc).textContent = page.title || 'Untitled';
    $('.lead p', doc).textContent = page.summary;
    if (article.source !== page.body) {
      article.innerHTML = article.source = page.body;
    }
  }
  const ready = checks.every((c) => c.ok);
  const publish = $('#publish');
  publish.textContent = draft.online ? 'Update' : 'Publish';
  publish.disabled = !ready || (draft.online && !draft.changed);
  publish.title = !ready ? 'See "Before publishing"' : publish.disabled ? 'The site already has this version' : '';
  const seal = $('#seal');
  seal.hidden = draft.online || (!draft.sealed && draft.status !== 'active');
  seal.textContent = draft.sealed ? 'Remove sealed card' : 'Show as sealed';
  $('#unpublish').hidden = !draft.online;
  $('#delete').hidden = !!draft.online || !!draft.sealed;
  $('#cover').hidden = $('#uncover').hidden = !draft.cover;
  $('#print').hidden = !!draft.cover;
  if (draft.cover) $('#cover').src = `/pictures/${draft.cover.split('/').map(encodeURIComponent).join('/')}?${draft.hash}`;
  $('#checks').replaceChildren(
    ...checks.map((c) => {
      const problems = c.problems.filter(Boolean).map((p) => {
        const line = p.match(/^Line (\d+)/)?.[1];
        return el('p', {}, line ? el('button', { type: 'button', textContent: p, onclick: () => editor.jump(+line) }) : p);
      });
      const box = c.tick && el('input', { type: 'checkbox', checked: c.ok, id: `tick-${c.tick}` });
      if (box) box.onchange = () => {
        ticks[c.tick] = box.checked;
        edited();
        save().then(() => $(`#tick-${c.tick}`)?.focus());
      };
      return el('li', { className: c.ok ? '' : 'no' }, el(c.tick ? 'label' : 'div', {}, c.label, box || el('b', { textContent: c.ok ? 'Yes' : 'No' })), ...problems);
    }),
  );
}
/** The preview follows the part that is being written. */
let section = -1;
const follow = () => {
  const at = editor?.section() ?? 0;
  if (at === section || !now) return;
  section = at;
  const target = pane.contentDocument.querySelectorAll('.text h2')[at - 1];
  pane.contentWindow.scrollTo({ top: target ? target.getBoundingClientRect().top + pane.contentWindow.scrollY - 24 : 0, behavior: 'smooth' });
};

/* ---- pictures ---- */
const pick = $('#pick');
const choose = (multiple, then) => {
  Object.assign(pick, { value: '', multiple, onchange: () => then([...pick.files]) });
  pick.click();
};
const upload = async (file) => (await call('POST', `picture?name=${encodeURIComponent(file.name || 'Screenshot')}`, file)).file;
const add = safely(async (files) => {
  const names = [];
  for (const file of files) names.push(await upload(file));
  editor.pictures(names);
  say('Type what the picture shows before the closing brackets. That becomes its caption.');
});
$('#choose').onclick = () => choose(false, safely(async ([file]) => {
  ticks.cover = await upload(file);
  edited();
  await saved();
}));
$('#uncover').onclick = safely(async () => {
  ticks.cover = '';
  edited();
  await saved();
});

/* ---- the text ---- */
const languages = await call('GET', 'languages');
const editor = createEditor({
  parent: $('#text'), bar: $('.tools'), strip: $('.strip'), nonce,
  changed: edited, moved: () => follow(), pictureFiles: add, choosePicture: () => choose(true, add),
  languages: () => languages, notes: () => state.notes.filter((n) => !n.gone && n.id !== now?.draft.id).map((n) => n.name), pictures: () => state.pictures.map((p) => p.split('/').pop()),
});
window.editor = editor; // for the tests

/* ---- buttons ---- */
const create = safely(async () => {
  if (dirty) await saved();
  await load((await call('POST', 'new', {})).id);
  title.focus();
});
$('#new').onclick = $('#first').onclick = create;
for (const q of ['#platform', '#team', '#techniques']) $(q).addEventListener('input', edited);
title.addEventListener('change', edited);
title.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== 'ArrowDown') return;
  e.preventDefault();
  editor.view.focus();
});
for (const q of ['#kind', '#status']) $(q).addEventListener('change', edited);
addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 's') return;
  e.preventDefault();
  save();
});
$('#look').onclick = safely(async () => {
  await saved();
  say('Building the page');
  const { url } = await call('POST', `preview/${now.draft.id}`);
  say('The page is ready.', { url });
  window.open(url, 'preview');
});
const name = () => now.page.title || 'Untitled';
/** Opens the note there, or says what is still missing for that. */
$('#obsidian').onclick = safely(async () => {
  await saved();
  const { installed, vault, folder: path } = (await call('GET', 'state')).obsidian;
  if (vault) return void (await call('POST', `obsidian/${now.draft.id}`));
  $('#get').hidden = installed;
  $('#vault').textContent = path;
  $('#copy').textContent = 'Copy the folder';
  $('#setup').showModal();
});
$('#copy').onclick = async () => {
  await navigator.clipboard.writeText($('#vault').textContent);
  $('#copy').textContent = 'Copied';
};
$('#publish').onclick = safely(async () => {
  await saved();
  const { draft, url, spare } = now, card = !draft.online && !draft.sealed && spare[0];
  const yes = await ask({
    title: `${draft.online ? 'Update' : 'Publish'} "${name()}"?`,
    message: `Everyone will be able to read it at\n${url}`,
    yes: draft.online ? 'Update' : 'Publish',
    tick: card && `This was one of the sealed ${card.platform} cards. Take that card away.`,
  });
  if (yes) await start('publish', yes.ticked ? { opens: card.id } : {});
});
$('#seal').onclick = safely(async () => {
  await saved();
  const { draft, spare } = now;
  if (draft.sealed) {
    if (await ask({ title: 'Remove the sealed card?', message: 'It disappears from the site. Your draft stays here.', yes: 'Remove' })) await start('unseal');
    return;
  }
  const yes = await ask({
    title: 'Show as a sealed case?',
    message: `Only this goes online: ${draft.platform}.\nThe title, the text and the name of the lab stay on this computer.`,
    yes: 'Show as sealed',
    tick: spare[0] && `It is already one of the sealed ${spare[0].platform} cards on the site.`,
  });
  if (yes) await start('seal', yes.ticked ? { use: spare[0].id } : {});
});
$('#unpublish').onclick = safely(async () => {
  await saved();
  if (await ask({ title: `Take "${name()}" off the site?`, message: 'The page disappears and your draft stays here. Versions that were online can still be found in the history on GitHub.', yes: 'Take off the site' })) await start('unpublish');
});
$('#delete').onclick = safely(async () => {
  await saved();
  if (!(await ask({ title: `Delete "${name()}"?`, message: 'It moves out of the drafts folder and can still be brought back.', yes: 'Delete' }))) return;
  await call('POST', `delete/${now.draft.id}`);
  now = null;
  await begin();
});

/* ---- publishing runs on its own, this only shows how far it is ---- */
const start = async (what, data = {}) => {
  await call('POST', `${what}/${now.draft.id}`, data);
  watch();
};
let watching = false;
const watch = safely(async () => {
  if (watching) return;
  watching = true;
  try {
    for (let last; ; await new Promise((r) => setTimeout(r, 700))) {
      const job = await call('GET', 'job');
      if (job.state !== 'idle' && job.text !== last) say(job.text, { url: job.url, bad: job.state === 'failed' });
      if (job.text !== last && now && !dirty && !busy) {
        await refresh();
        lists(await call('GET', 'state'));
      }
      last = job.text;
      if (job.state !== 'working') return;
    }
  } finally {
    watching = false;
  }
});

/* ---- backup ---- */
$('#folder').onclick = safely(async () => {
  const yes = await ask({ title: 'Where should the copies go?', message: 'A USB stick or a cloud folder is best. Every save is copied there, and older versions are kept.', yes: 'Use this folder', line: 'Folder', value: folder });
  if (yes) copies((await call('POST', 'backup', { folder: yes.line })).backup);
});
$('#browse').onclick = safely(async () => {
  const { folder: chosen } = await call('POST', 'choose');
  if (chosen) $('#ask .line input').value = chosen;
});
$('#history').onclick = safely(async () => {
  await saved();
  const all = await call('GET', 'history'), box = $('#back'), which = $('#which'), when = $('#when');
  if (!all.length) return say('The backup folder has no copies yet.');
  const option = (value, label) => el('option', { value, textContent: label });
  const read = safely(async () => ($('pre', box).textContent = (await call('GET', `copy/${which.value}?version=${encodeURIComponent(when.value)}`)).text));
  which.replaceChildren(...all.map((d) => option(d.id, d.here ? d.title : `${d.title} (deleted)`)));
  which.onchange = () => {
    when.replaceChildren(...all.find((d) => d.id === which.value).versions.map((v) => option(v, v.replace(/ (\d\d)\.(\d\d).*/, ', $1:$2'))));
    read();
  };
  when.onchange = read;
  if (now && all.some((d) => d.id === now.draft.id)) which.value = now.draft.id;
  which.onchange();
  box.returnValue = 'no';
  box.onclose = safely(async () => {
    if (box.returnValue !== 'yes') return;
    await call('POST', `restore/${which.value}`, { version: when.value });
    dirty = false;
    await load(which.value);
    say('That version is back. The text from before was kept as a copy too.');
  });
  box.showModal();
});

/* ---- start ---- */
async function begin() {
  const got = await call('GET', 'state'), notes = got.notes.filter((n) => !n.gone);
  const wanted = notes.find((d) => d.id === location.hash.slice(1)) ?? notes[0];
  if (wanted) await load(wanted.id);
  else {
    history.replaceState(null, '', location.pathname);
    lists(got);
  }
  if (got.job.state === 'working') watch();
}
if (pane.contentDocument?.readyState !== 'complete' || !$('.text', pane.contentDocument)) await new Promise((r) => pane.addEventListener('load', r, { once: true }));
await safely(begin)();
listen();
