import {abilityDemos} from './vault-ability-demos.mjs';
function element(tag, text) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  return node;
}

async function json(url, signal) {
  const response = await fetch(url, {signal, cache: 'no-store'});
  if (!response.ok) throw Error('Request failed (' + response.status + ').');
  return response.json();
}

function choices(select, values) {
  const previous = select.value;
  const unique = [...new Set(values)];
  select.replaceChildren(...unique.map(value => new Option(value, value)));
  if (unique.includes(previous)) select.value = previous;
}

export async function openVaultEntries(opener) {
  if (document.querySelector('#vault-entries')) return;
  if (!document.querySelector('link[data-vault-style]')) {
    const css = element('link');
    css.rel = 'stylesheet';
    css.href = '/local/vault-entries.css';
    css.dataset.vaultStyle = '';
    document.head.append(css);
  }
  const dialog = element('dialog');
  dialog.id = 'vault-entries';
  dialog.setAttribute('aria-labelledby', 'vault-title');
  const header = element('header');
  const title = element('h2', 'Vault entries');
  title.id = 'vault-title';
  const close = element('button', 'Close');
  close.onclick = () => dialog.close();
  header.append(title, close);
  const filters = element('div');
  filters.className = 'vault-filters';
  const cards = element('div');
  cards.className = 'vault-cards';
  const status = element('p', 'Loading entries…');
  status.setAttribute('role', 'status');
  const request = new AbortController();
  dialog.addEventListener('close', () => {
    request.abort();demos?.stop();
    dialog.remove();
    opener?.focus();
  }, {once: true});
  let clips={},demos;
  const bindings=element('details');
  bindings.append(element('summary','Ability keybinds'));
  const actions=['updraft','cloudburst','tailwind','bladestorm'];
  const labels=[];
  let editingAgent='Jett';
  for(const [i,slot] of actions.entries()){
    const button=element('button');
    const label=()=>{button.textContent=(clips[editingAgent]?.find(c=>c.slot===['Q','C','E','X'][i])?.ability || ['Ability Q','Ability C','Signature','Ultimate'][i])+' · '+window.__vaultKeyLabel(slot,editingAgent);};
    labels.push(label);label();
    button.onclick=()=>{
      button.textContent='Press a key (Esc cancels)';
      const onKey=e=>{
        e.preventDefault();e.stopPropagation();
        if(e.code!=='Escape'){
          const binds=JSON.parse(localStorage.getItem('al-keybinds-v1')||'{}');
          const action=window.__vaultAction(slot,editingAgent);
          binds[action]=[e.code,binds[action]?.[1]??null];
          localStorage.setItem('al-keybinds-v1',JSON.stringify(binds));
        }
        button.onblur=null;button.onkeydown=null;label();
      };
      button.onkeydown=onKey;button.onblur=()=>{button.onkeydown=null;label();};
    };
    bindings.append(button);
  }
  dialog.append(header, status, filters, bindings, cards);
  document.body.append(dialog);
  dialog.showModal();
  let routes;
  try {
    const [catalog,references]=await Promise.all([json('/api/local/vault-entries',request.signal),json('/local/vault-ability-clips.json',request.signal)]);
    routes=catalog.routes;clips=references;demos=abilityDemos(clips);cards.before(demos.element);
    if (!Array.isArray(routes) || !routes.length) throw Error('The catalog has no routes.');
  } catch (error) {
    status.textContent = 'Could not load vault entries. ' + error.message;
    return;
  }
  function filter(label) {
    const field = element('label', label);
    const control = element('select');
    field.append(control);
    filters.append(field);
    return control;
  }
  const agent = filter('Agent');
  const map = filter('Map');
  const site = filter('Site');
  const sentinel = filter('Defending sentinel');
  choices(agent, routes.map(route => route.agent));
  choices(sentinel, ['None', 'Cypher', 'Killjoy']);
  let saved={};
  try {saved=JSON.parse(sessionStorage.getItem('vault-entry-filters') || '{}') || {};} catch {}
  function restore(control,value) {
    if ([...control.options].some(option=>option.value===value)) control.value=value;
  }
  const preferred=localStorage.getItem('vault-agent') || localStorage.getItem('aim-agent') || 'jett';
  restore(agent,[...agent.options].find(o=>o.value.toLowerCase()===preferred.toLowerCase())?.value || 'Jett'); restore(sentinel,saved.sentinel);
  let launching = false;
  async function launch(route) {
    if (launching) return;
    launching = true;
    dialog.setAttribute('aria-busy', 'true');
    status.textContent = 'Opening ' + route.title + '…';
    try {
      const query = new URLSearchParams({id: route.id, sentinel: sentinel.value});
      const entry = await json('/api/local/vault-code?' + query, request.signal);
      const {code}=entry;
      if(entry.agent!==route.agent || entry.slot!==route.slot)throw Error('Route selection changed.');
      if (!/^[a-f0-9]{16}$/i.test(code)) throw Error('Invalid drill code.');
      window.__aimChooseVaultEntry(entry);
      sessionStorage.setItem('review-play', code);
      location.assign('/aim');
    } catch (error) {
      status.textContent = 'Could not open the drill. ' + error.message;
      launching = false;
      dialog.removeAttribute('aria-busy');
    }
  }
  function card(route) {
    const article = element('article');
    const evidence = element('small', route.evidence);
    const heading = element('h3', route.title);
    const details = element('dl');
    function detail(label, value) {
      if (value) details.append(element('dt', label), element('dd', value));
    }
    function source(label, url) {
      if (!url || !/^https?:\/\//i.test(url)) return;
      const link = element('a', label);
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      sources.append(link);
    }
    detail('Approach in trainer', route.approach);
    detail('Utility', route.instruction);
    if (sentinel.value==='Cypher') detail('In this rep','Clear the marked wire before crossing.');
    if (sentinel.value==='Killjoy') detail('In this rep','Time the crossing around a Nanoswarm on the landing.');

    detail('Fidelity', route.fidelity);
    const notes = element('details');
    notes.append(element('summary', 'Practice notes & sources'));
    if (route.replay) notes.append(element('p', route.replay));
    if (sentinel.value!=='None') notes.append(element('p', 'Vault setup: '+route[sentinel.value.toLowerCase()]));
    const sources = element('div');
    sources.className = 'vault-sources';
    source('Route tutorial ↗', route.source);
    for (const item of route.utilitySources || []) source(item.label + ' ↗', item.url);
    source(sentinel.value + ' setup ↗', route[sentinel.value.toLowerCase() + 'Source']);
    if (!sources.childElementCount) sources.textContent = 'No linked source for this route.';
    notes.append(sources);
    const play = element('button', 'Start as '+route.agent);
    play.setAttribute('aria-label', 'Start ' + route.title);
    play.onclick = () => launch(route);
    article.append(evidence, heading, details, notes, play);
    return article;
  }
  function refresh() {
    editingAgent=agent.value;demos.update(agent.value);labels.forEach(label=>label());
    const byAgent = routes.filter(route => route.agent === agent.value);
    choices(map, byAgent.map(route => route.map));
    const byMap = byAgent.filter(route => route.map === map.value);
    choices(site, byMap.map(route => route.site));
    const visible = byMap.filter(route => route.site === site.value).sort((a,b) => a.slot - b.slot);
    cards.replaceChildren(...visible.map(card));
    status.textContent = '';
  }
  filters.addEventListener('change', ()=>{
    localStorage.setItem('vault-agent',agent.value);
    refresh();
    sessionStorage.setItem('vault-entry-filters',JSON.stringify({agent:agent.value,map:map.value,site:site.value,sentinel:sentinel.value}));
  });
  refresh(); restore(map,saved.map); refresh(); restore(site,saved.site); refresh();
}
