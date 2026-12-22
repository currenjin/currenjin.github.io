const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
function gallery() {
  assert.ok(fs.existsSync(path.join(root, 'js/reviews.js')), 'review gallery controller must exist');
  return require('../../js/reviews.js');
}
const records = Array.from({length: 8}, (_, i) => ({title: `작품 ${i}`, author: i === 2 ? 'ＡＵＴＨＯＲ' : '저자', kind: i % 2 ? 'book' : 'music', status: i < 4 ? 'finished' : 'want', image: i === 7 ? '' : `https://example.test/${i}.jpg`, url: `/reviews/${i}/`, rating: '4.0', note: '원문 감상'}));

test('gallery uses real collection cards and loads assets only for the reviews layout', () => {
  const layout = read('_layouts/reviews.html'), head = read('_includes/head.html');
  assert.match(layout, /data-review-gallery/);
  assert.match(layout, /data-review-stage[^>]*hidden/);
  assert.doesNotMatch(layout, /data-review-search/);
  assert.match(layout, /include review-card.html review=review/);
  assert.match(head, /if page.layout == 'reviews'[\s\S]*css\/reviews.css[\s\S]*js\/reviews.js[\s\S]*endif/);
  assert.doesNotMatch(layout, /base64|DESIGN STUDY|head-note/);
  assert.match(read('js/ledger.js'), /if\(controls.hasAttribute\('data-review-gallery'\)\)return/);
});

test('all review controls precede the animated stage', () => {
  const layout = read('_layouts/reviews.html');
  const controls = layout.slice(layout.indexOf('data-review-strip'), layout.indexOf('data-review-stage'));
  for (const marker of ['data-review-filter-group="kind"', 'data-review-filter-group="status"', 'data-review-sort', 'data-review-count']) assert.ok(controls.includes(marker), marker);
  assert.match(controls, /value="rating"[^>]*>평점순/);
  assert.match(controls, /value="newest"[^>]*>최신순/);
  assert.match(controls, /value="oldest"[^>]*>오래된순/);
  assert.match(read('_includes/review-card.html'), /data-end-date=/);
});

test('sort and count form a right-aligned group without local search or the list jump', () => {
  const layout = read('_layouts/reviews.html'), css = read('css/reviews.css');
  const group = layout.match(/<div class="review-search-tools">([\s\S]*?)<\/div>/);
  assert.ok(group, 'search, sort and count share one alignment container');
  assert.match(group[1], /data-review-sort[\s\S]*data-review-count/);
  assert.doesNotMatch(layout, /data-review-search/);
  assert.doesNotMatch(layout, /review-list-jump|목록으로 바로 가기/);
  assert.match(css, /\.review-search-tools\s*\{[^}]*margin-left:auto/);
});

test('time ordering uses completion dates with undated reviews last and preserves default order', () => {
  const rows = records.slice(0, 5).map((r, i) => ({...r, endDate: ['', '2026-11-02', '2025-01-10', '2026-11-02', ''][i]}));
  const state = gallery().createState(rows);
  assert.deepEqual(state.visible, rows);
  state.filter('sort', 'newest');
  assert.deepEqual(state.visible, [rows[1], rows[3], rows[2], rows[0], rows[4]]);
  assert.equal(state.current, rows[1]);
  state.filter('sort', 'oldest');
  assert.deepEqual(state.visible, [rows[2], rows[1], rows[3], rows[0], rows[4]]);
  state.filter('kind', 'music');
  state.filter('status', 'finished');
  state.filter('query', '작품');
  assert.deepEqual(state.visible, [rows[2], rows[0]]);
  state.filter('sort', 'rating');
  assert.deepEqual(state.visible, [rows[0], rows[2]]);
  assert.deepEqual(rows.map(r => r.title), records.slice(0, 5).map(r => r.title));
});

test('sort change updates list DOM and the animated selection through real mount', () => {
  const rows = records.slice(0, 3).map((r, i) => ({...r, endDate: ['', '2025-02-01', '2026-01-01'][i]}));
  const f = fixture(rows), sort = element(), grid = element();
  grid.children = [...f.cards];
  grid.append = (...cards) => { for (const card of cards) { grid.children = grid.children.filter(c => c !== card); grid.children.push(card); } };
  f.cards.forEach((c, i) => { c.dataset.endDate = rows[i].endDate; c.parentElement = grid; });
  f.page.map['[data-review-sort]'] = sort;
  const state = gallery().mount(f.page, f.env);
  sort.value = 'newest'; sort.emit('change');
  assert.deepEqual(state.visible.map(r => r.title), [rows[2].title, rows[1].title, rows[0].title]);
  assert.deepEqual(grid.children, [f.cards[2], f.cards[1], f.cards[0]]);
  assert.equal(state.current.title, rows[2].title);
  assert.equal(f.count.textContent, '3/3');
  f.search.value = '작품 2'; f.search.emit('input');
  assert.equal(f.stage.hidden, false, 'search keeps the covered result in the animated stage');
  assert.equal(state.current.title, rows[2].title);
  f.search.value = ''; f.search.emit('input');
  sort.value = 'rating'; sort.emit('change');
  assert.deepEqual(grid.children, f.cards);
});

test('gallery mounts without a local search input', () => {
  const f = fixture(); delete f.page.map['[data-review-search]'];
  const state = gallery().mount(f.page, f.env);
  assert.equal(state.visible.length, records.length);
  assert.equal(f.stage.hidden, false);
  f.music.emit('click');
  assert.ok(state.visible.every(r => r.kind === 'music'));
});

test('gallery selects at most six covered reviews, never a copied snapshot', () => {
  const state = gallery().createState(records);
  assert.equal(state.visible.length, 8);
  assert.equal(state.featured.length, 6);
  assert.equal(state.current, records[0]);
  assert.equal(state.current.rating, '4.0');
});

test('next, previous and selectors wrap without automatic rotation', () => {
  const state = gallery().createState(records);
  state.select(-1); assert.equal(state.current, records[5]);
  state.move(1); assert.equal(state.current, records[0]);
  state.select(3); assert.equal(state.current, records[3]);
  assert.doesNotMatch(read('js/reviews.js'), /setInterval|scrollIntoView|scrollTo\(|localStorage|innerHTML/);
});

test('media, status and normalized title/author search intersect and reset selection', () => {
  const state = gallery().createState(records);
  state.select(4);
  state.filter('kind', 'music');
  state.filter('status', 'finished');
  state.filter('query', '  author ');
  assert.deepEqual(state.visible, [records[2]]);
  assert.deepEqual(state.featured, [records[2]]);
  assert.equal(state.index, 0);
  state.filter('query', '작품 0'); assert.deepEqual(state.visible, [records[0]]);
});

test('empty, single-item and missing-cover lists remain valid without duplicate artwork', () => {
  for (const rows of [[], [records[0]], [records[7]]]) {
    const state = gallery().createState(rows);
    state.move(-1); state.move(1);
    assert.equal(state.visible.length, rows.length);
    assert.equal(state.featured.length, rows[0]?.image ? 1 : 0);
    assert.equal(state.index, 0);
  }
});

test('scroll spreads covers, clamps progress, and reduced motion restores static transforms', () => {
  const {coverTransform} = gallery();
  const first = coverTransform(1, 0, false, false);
  const spread = coverTransform(1, 1, false, false);
  assert.notEqual(first.transform, spread.transform);
  assert.equal(first.opacity, 0.57);
  assert.equal(coverTransform(1, 2, false, false).transform, spread.transform);
  assert.equal(coverTransform(1, 1, false, true).transform, first.transform);
  assert.notEqual(coverTransform(1, 0, true, false).transform, first.transform);
  assert.equal(coverTransform(0, 1, false, false).opacity, 1);
});

// A tiny DOM fixture (like the existing ledger tests) exercises the real mount,
// event listeners and readback, without adding a runtime/test dependency.
function element(text = '') {
  return {textContent: text, hidden: false, dataset: {}, attrs: {}, children: [], listeners: {}, style: {setProperty(k,v){this[k]=v;}}, classList: {add(){}},
    setAttribute(k,v){this.attrs[k]=String(v);}, getAttribute(k){return this.attrs[k];},
    append(...els){this.children.push(...els);}, replaceChildren(...els){this.children=els;},
    addEventListener(k,fn){(this.listeners[k] ||= []).push(fn);}, emit(k){for(const fn of this.listeners[k]||[])fn({target:this});},
    querySelector(s){return this.map?.[s]||null;}, querySelectorAll(s){return this.all?.[s]||[];},
    getBoundingClientRect(){return {top: 140, height: 54};}, offsetHeight: 560};
}
function fixture(rows = records) {
  const page=element(), stage=element(), inner=element(), copy=element(), artwork=element(), dots=element(), prev=element(), next=element(), count=element(), empty=element(), search=element(), head=element(), strip=element();
  stage.hidden=true; stage.offsetHeight=880;
  const cards=rows.map(r=>{const card=element();card.dataset={kind:r.kind,status:r.status,writing:String(!!r.note)}; const title=element(r.title),author=element(r.author), link=element();link.href=r.url;const image=element();image.parentElement=element();image.src=r.image;image.alt=r.title+' 표지';const note=element(r.note), rating=element(r.rating);card.map={'.review-archive-title': title, '.review-archive-meta': author, '.review-archive-link':link, 'img.review-archive-cover':r.image?image:null, '.review-archive-note':note, '.review-archive-kind':element(r.kind), '.review-archive-rating':rating}; return card;});
  const kind=element(), status=element();kind.dataset.reviewFilterGroup='kind';status.dataset.reviewFilterGroup='status';
  const kindButtons=[['all','전체'],['book','책'],['music','음악'],['video','영상'],['webtoon','웹툰'],['other','기타']].map(([id,label])=>{const button=element(label);button.dataset.reviewFilter=id;return button;});
  const music=kindButtons.find(b=>b.dataset.reviewFilter==='music');const finished=element('완료');finished.dataset.reviewFilter='finished';
  kind.all={'[data-review-filter]':kindButtons};status.all={'[data-review-filter]':[finished]};
  page.map={'[data-review-stage]':stage,'[data-review-stage-inner]':inner,'[data-review-copy]':copy,'[data-review-artwork]':artwork,'[data-review-selectors]':dots,'[data-review-prev]':prev,'[data-review-next]':next,'[data-review-count]':count,'[data-empty]':empty,'[data-review-search]':search,'[data-review-strip]':strip};
  page.all={'[data-filter-item]':cards,'[data-review-filter-group]':[kind,status]};
  const media={matches:false,addEventListener(k,fn){this.change=fn;}}, events={};
  const env={document:{createElement:tag=>Object.assign(element(),{tagName:tag.toUpperCase()}),querySelector:()=>head},innerWidth:1440,matchMedia:()=>media,addEventListener(k,fn){events[k]=fn;},requestAnimationFrame:fn=>fn(), getComputedStyle:()=>({})};
  return {page,stage,inner,head,strip,copy,artwork,dots,prev,next,count,empty,search,cards,kind,kindButtons,music,finished,media,events,env};
}
const kicker = f => f.copy.children.find(c => c.className === 'review-scene-kicker').textContent;

test('scene group names keep the current labels, with unknown and "all" kinds shown as other', () => {
  for (const [kind, label] of [['book', '책'], ['music', '음악'], ['video', '영상'], ['webtoon', '웹툰'], ['other', '기타'], ['podcast', '기타'], ['all', '기타']]) {
    const f = fixture([{...records[0], kind}]); gallery().mount(f.page, f.env);
    assert.equal(kicker(f), `${label} / 감상문`, kind);
  }
});

test('scene group names come from the kind filter buttons', () => {
  const f = fixture();
  f.music.textContent = '\n  바뀐 음악 이름  ';
  gallery().mount(f.page, f.env);
  assert.equal(kicker(f), '바뀐 음악 이름 / 감상문');
  const unknown = fixture([{...records[0], kind: 'podcast'}]);
  unknown.kindButtons.find(b => b.dataset.reviewFilter === 'other').textContent = '바뀐 기타';
  gallery().mount(unknown.page, unknown.env);
  assert.equal(kicker(unknown), '바뀐 기타 / 감상문');
});

test('an unknown kind keeps the other label when no filter buttons exist', () => {
  const f = fixture([{...records[0], kind: 'podcast'}]);
  f.page.all['[data-review-filter-group]'] = [];
  gallery().mount(f.page, f.env);
  assert.equal(kicker(f), '기타 / 감상문');
});

function measuredFixture() {
  const f = fixture(), operations = [], observers = [];
  f.geometry = {top: 140, head: 54, strip: 54, stage: 880, inner: 560};
  for (const name of ['head', 'strip', 'stage', 'inner']) {
    f[name].getBoundingClientRect = () => {
      operations.push(`read:${name}:rect`);
      return {top: f.geometry.top, height: f.geometry[name]};
    };
    Object.defineProperty(f[name], 'offsetHeight', {get() {
      operations.push(`read:${name}:height`); return f.geometry[name];
    }});
  }
  const trackStyle = node => {
    node.style = new Proxy(node.style, {set(target, key, value) {
      operations.push(`write:${key}`); target[key] = value; return true;
    }});
    return node;
  };
  trackStyle(f.page);
  const create = f.env.document.createElement;
  f.env.document.createElement = tag => trackStyle(create(tag));
  f.env.ResizeObserver = class {
    constructor(callback) { this.callback = callback; this.nodes = []; observers.push(this); }
    observe(node) { this.nodes.push(node); }
  };
  f.operations = operations;
  f.resize = node => observers.filter(o => o.nodes.includes(node)).forEach(o => o.callback([{target: node}]));
  f.assertPose = (progress, mobile = false, reduced = false) => {
    for (const cover of f.artwork.children) {
      const expected = gallery().coverTransform(Number(cover.dataset.offset), progress, mobile, reduced);
      assert.equal(cover.style.transform, expected.transform);
      assert.equal(cover.style.opacity, String(expected.opacity));
    }
  };
  return f;
}

test('mounted offstage scrolls reuse dimensions and never repaint an unchanged clamped pose', t => {
  const f = measuredFixture(); gallery().mount(f.page, f.env);
  f.geometry.top = -2000; f.events.scroll(); f.assertPose(1);
  f.operations.length = 0;
  for (let i = 0; i < 60; i++) { f.geometry.top -= 10; f.events.scroll(); }
  const reads = f.operations.filter(op => op.startsWith('read:')).length;
  const cssWrites = f.operations.filter(op => op.startsWith('write:--')).length;
  const poseWrites = f.operations.filter(op => /write:(transform|opacity)/.test(op)).length;
  t.diagnostic(JSON.stringify({scrolls: 60, reads, cssWrites, poseWrites}));
  assert.equal(reads, 60, 'only stage position is read on ordinary scroll');
  assert.equal(cssWrites, 0, 'cached dimensions do not rewrite CSS variables');
  assert.equal(poseWrites, 0, 'offstage end pose is already painted');
  f.geometry.top = -52; f.events.scroll(); f.assertPose(.5);
  f.geometry.top = 2000; f.events.scroll(); f.assertPose(0);
  f.operations.length = 0;
  for (let i = 0; i < 60; i++) { f.geometry.top += 10; f.events.scroll(); }
  assert.equal(f.operations.filter(op => op.startsWith('write:')).length, 0);
  f.geometry.top = 28; f.events.scroll(); f.assertPose(.25);
});

test('mounted resize measurements precede writes and invalidate only changed dimensions and poses', () => {
  const f = measuredFixture(); gallery().mount(f.page, f.env);
  f.geometry.top = -52; f.events.scroll(); f.assertPose(.5);
  f.operations.length = 0;
  f.geometry.head = 70; f.geometry.strip = 62; f.geometry.inner = 600;
  f.resize(f.head);
  f.assertPose((70 + 62 + 52) / (880 - 600));
  assert.equal(f.page.style['--review-head-height'], '70px');
  assert.equal(f.page.style['--review-filter-height'], '62px');
  const firstWrite = f.operations.findIndex(op => op.startsWith('write:'));
  assert.ok(firstWrite > 0);
  assert.ok(f.operations.slice(firstWrite).every(op => !op.startsWith('read:')), 'all frame reads precede writes');
  f.operations.length = 0;
  f.resize(f.inner); // Theme/font observer notification with unchanged geometry.
  assert.equal(f.operations.filter(op => op.startsWith('write:')).length, 0);
  f.geometry.stage = 1000; f.resize(f.stage);
  f.assertPose(184 / 400);
  f.env.innerWidth = 600; f.events.resize(); f.assertPose(184 / 400, true);
  f.media.matches = true; f.media.change(); f.assertPose(0, true, true);
  f.operations.length = 0;
  f.geometry.top = -100; f.events.scroll();
  assert.equal(f.operations.filter(op => op.startsWith('write:')).length, 0);
  f.media.matches = false; f.media.change(); f.assertPose(232 / 400, true);
});

test('mounted filters and selection repaint new covers at the current pose without replacing focused selectors', () => {
  const f = measuredFixture(); gallery().mount(f.page, f.env);
  f.geometry.top = -2000; f.events.scroll();
  const button = f.dots.children[3]; button.emit('click');
  assert.equal(f.dots.children[3], button); f.assertPose(1);
  f.search.value = '없는 제목'; f.search.emit('input');
  assert.equal(f.stage.hidden, true);
  f.operations.length = 0; f.events.scroll();
  assert.equal(f.operations.length, 0, 'hidden empty stage needs no geometry or style work');
  f.geometry.top = -52; f.geometry.inner = 620;
  f.search.value = ''; f.search.emit('input');
  assert.equal(f.stage.hidden, false); f.assertPose(160 / 260);
});

test('real mount wires filtering, counts, selection and accessible pressed states', () => {
  const f=fixture(); gallery().mount(f.page,f.env);
  assert.equal(f.copy.children.find(c=>c.className==='review-scene-kicker').textContent,'음악 / 감상문');
  assert.equal(f.stage.hidden,false);assert.equal(f.count.textContent,'8/8');
  assert.equal(f.dots.children.length,6);assert.equal(f.dots.children[0].attrs['aria-pressed'],'true');
  f.next.emit('click');assert.equal(f.dots.children[1].attrs['aria-pressed'],'true');
  f.music.emit('click');f.finished.emit('click');f.search.value='author';f.search.emit('input');
  assert.equal(f.count.textContent,'1/8'); assert.equal(f.cards.filter(c=>!c.hidden).length,1);
  assert.equal(f.next.disabled,true);assert.equal(f.dots.children.length,1);assert.equal(f.artwork.children.length,1);
  assert.equal(f.music.attrs['aria-pressed'],'true');
  f.search.value='없는 제목';f.search.emit('input');
  assert.equal(f.stage.hidden,true);assert.equal(f.empty.dataset.visible,'true');assert.equal(f.count.textContent,'0/8');
});

test('failed images have visible textual fallback and reduced-motion changes repaint immediately', () => {
  const f=fixture(); gallery().mount(f.page,f.env);
  const cover=f.artwork.children.find(c=>c.dataset.offset==='0');
  const image=cover.children.find(c=>c.tagName==='IMG');
  assert.ok(image, 'artwork contains an actual image');image.emit('error');
  assert.equal(image.hidden,true);assert.ok(cover.children.some(c=>c.textContent==='표지 없음'&&!c.hidden));
  f.stage.getBoundingClientRect=()=>({top:-100,height:880});f.events.scroll();
  const moving=cover.style.transform;f.media.matches=true;f.media.change();
  assert.notEqual(cover.style.transform,moving);
  assert.equal(cover.style.opacity,'1');
});

test('selectors retain keyboard focus identity when the selected review changes', () => {
  const f=fixture();gallery().mount(f.page,f.env);
  const button=f.dots.children[3];button.emit('click');
  assert.equal(f.dots.children[3],button);
  assert.equal(button.attrs['aria-pressed'],'true');
  assert.equal(f.copy.children.find(c=>c.tagName==='H2').textContent,'작품 3');
  assert.equal(f.copy.children.find(c=>c.className==='review-scene-note').textContent,'원문 감상');
});

test('empty and uncovered mounts keep the original list usable without feature controls', () => {
  for(const rows of [[],[records[7]]]) {
    const f=fixture(rows);gallery().mount(f.page,f.env);
    assert.equal(f.stage.hidden,true);
    assert.equal(f.count.textContent,`${rows.length}/${rows.length}`);
    assert.equal(f.cards.filter(c=>!c.hidden).length,rows.length);
  }
});

test('selection animates the approved cover transition, and switching to reduced motion cancels it', () => {
  const f=fixture(), animations=[];
  for(const node of [f.copy,f.artwork]) node.animate=(frames,options)=>{
    const animation={cancelled:false,cancel(){this.cancelled=true;}};
    animations.push({frames,options,animation});return animation;
  };
  gallery().mount(f.page,f.env);
  assert.equal(animations.length,0,'initial scene stays visible without a transition');
  f.next.emit('click');
  assert.equal(animations.length,2,'selection animates both copy and cover artwork');
  assert.equal(animations[1].options.duration,650);
  f.media.matches=true;f.media.change();
  assert.ok(animations.every(a=>a.animation.cancelled),'in-flight animations stop under reduced motion');
  f.next.emit('click');assert.equal(animations.length,2,'no new animations under reduced motion');
});

test('mobile selectors never shrink below the required 44px target', () => {
  const css=read('css/reviews.css');
  assert.doesNotMatch(css,/\.review-selector\s*\{[^}]*min-width:0/);
  assert.match(css,/\.review-selectors\s*\{[^}]*flex-wrap:wrap/);
});

test('no JS leaves cards linkable, while new style rules stay review-scoped and targets accessible', () => {
  gallery();
  const css=read('css/reviews.css');
  assert.match(css,/prefers-reduced-motion/);
  assert.match(css,/min-width:44px/);
  assert.match(css,/min-height:44px/);
  assert.doesNotMatch(css,/opacity:\s*0[;}]|\.site-head\s*\{|:root\s*\{/);
  const selectors=[...css.replace(/\/\*[\s\S]*?\*\//g,'').matchAll(/([^{}]+)\{/g)].map(m=>m[1].trim()).filter(s=>!s.startsWith('@'));
  for(const selectorsGroup of selectors) for(const selector of selectorsGroup.split(',')) assert.ok(selector.trim().startsWith('.reviews-page'),selector);
});
