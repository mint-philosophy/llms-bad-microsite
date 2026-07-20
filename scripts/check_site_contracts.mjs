import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = (path) => fs.readFileSync(path, 'utf8');
const exists = (path) => fs.existsSync(path);
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const html = read('index.html');
const css = read('styles.css');
const script = read('script.js');
const themeCss = read('theme.css');
const themeScript = read('theme.js');
const scrollingHeroCss = read('examples/scrolling-hero/scrolling-hero.css');
const instantiated = exists('paper.config.json');
const configPath = instantiated ? 'paper.config.json' : 'paper.config.json.template';
const config = JSON.parse(read(configPath));

function loadInlineNavigationConfig() {
  const inlineScripts = Array.from(
    html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi),
    (match) => match[1]
  );
  const source = inlineScripts.find((candidate) => candidate.includes('window.MintSiteNavConfig'));
  assert.ok(source, 'declare window.MintSiteNavConfig inline before the shared renderer');
  const context = { window: {} };
  vm.runInNewContext(source, context, { filename: 'index.html#MintSiteNavConfig' });
  return context.window.MintSiteNavConfig;
}

function flattenSections(sections, output = []) {
  for (const section of sections) {
    output.push(section);
    if (Array.isArray(section.children)) flattenSections(section.children, output);
  }
  return output;
}

function assertDeferredScript(src) {
  const tag = html.match(new RegExp(`<script[^>]*src=["']${escapeRegExp(src)}["'][^>]*>`, 'i'))?.[0];
  assert.ok(tag, `load shared script ${src}`);
  assert.match(tag, /\sdefer(?:\s|>|=)/i, `defer shared script ${src}`);
}

const navConfig = loadInlineNavigationConfig();
const local = navConfig?.local;
assert.equal(navConfig?.target, '#siteNav', 'render shared navigation into #siteNav');
assert.equal(local?.parentId, 'microsites', 'inject a new paper into the canonical Microsites group');
assert.equal(typeof local?.currentId, 'string', 'provide a stable current paper id');
assert.ok(local.currentId.length > 0, 'current paper id must not be empty');
assert.equal(typeof local?.label, 'string', 'provide a current paper label');
assert.ok(local.label.length > 0, 'current paper label must not be empty');
assert.equal(local?.href, '#top', 'keep the injected paper link on the consumer page');
assert.ok(Array.isArray(local?.sections) && local.sections.length > 0, 'provide a local paper outline');
assert.ok(!Object.hasOwn(local, 'position'), 'the current paper must precede canonical sibling microsites');

const flatSections = flattenSections(local.sections);
const sectionIds = new Set();
for (const section of flatSections) {
  assert.equal(typeof section?.id, 'string', 'each local section requires an id');
  assert.equal(typeof section?.label, 'string', `local section ${section?.id || '(unknown)'} requires a label`);
  assert.match(section?.href || '', /^#[^#\s]+$/, `local section ${section?.id || '(unknown)'} requires a fragment href`);
  assert.ok(!sectionIds.has(section.id), `local section id must be unique: ${section.id}`);
  sectionIds.add(section.id);
}

if (instantiated) {
  assert.ok(!/\{\{[A-Z0-9_]+\}\}/.test(html), 'replace every template placeholder before publishing');
} else {
  assert.equal(local.currentId, '{{PAPER_SLUG}}', 'template paper id must stay parameterized');
  assert.equal(local.label, '{{PAPER_TITLE_SHORT}}', 'template paper label must stay parameterized');
}

for (const asset of [
  'https://mintresearch.org/assets/mint-banner.css',
  'https://mintresearch.org/assets/mint-banner.js',
  'https://mintresearch.org/assets/mint-site-nav.v1.js'
]) {
  assert.equal((html.match(new RegExp(escapeRegExp(asset), 'g')) || []).length, 1, `load ${asset} exactly once`);
}
assertDeferredScript('https://mintresearch.org/assets/mint-banner.js');
assertDeferredScript('https://mintresearch.org/assets/mint-site-nav.v1.js');
assert.ok(html.indexOf('window.MintSiteNavConfig') < html.indexOf('mint-site-nav.v1.js'), 'declare local config before loading the shared renderer');
assert.ok(!html.includes('https://mintresearch.org/assets/theme.css'), 'paper sites must not import the main-site theme');
assert.ok(!html.includes('https://mintresearch.org/assets/theme.js'), 'paper sites must own their local theme behaviour');

assert.ok(html.includes('id="siteNav" data-mint-site-nav'), 'provide a marked shared-navigation mount');
assert.ok(html.includes('id="top"'), 'provide the local #top target used by the injected paper row');
assert.ok(html.includes('href="https://mintresearch.org/" aria-label="MINT Lab home"'), 'the sidebar header must return to the canonical MINT home');
assert.ok(html.includes('data-nav-fallback-outline'), 'provide a local-outline fallback mount');
assert.ok(html.indexOf('data-microsite-current') < html.indexOf('data-nav-fallback-outline'), 'the fallback outline must immediately follow the current paper row');
assert.ok(script.includes('window.MintSiteNavConfig?.local?.sections'), 'derive the fallback outline from the one local section config');
assert.ok(script.includes('mint-site-nav:rendered'), 'refresh local scroll-spy references after the shared renderer replaces the fallback');
assert.ok(script.includes('refreshSharedNavigation()'), 'reacquire shared navigation hooks after rendering');
assert.ok(!/on this page/i.test(html), 'do not add a synthetic On this page divider');
assert.ok(!html.includes('data-local-outline'), 'do not ship the retired duplicate paper-map rail');
assert.ok(!script.includes('leftRail'), 'do not retain the retired duplicate paper-map runtime');

for (const copiedCanonicalEntry of [
  'https://blindrefusal.mintresearch.org/',
  'https://mintresearch.org/lab-overview/',
  'https://mintresearch.org/nc/',
  'https://mintresearch.org/FDC',
  'Can Machines Reason Morally?',
  'Evaluating LLM Normative Competence',
  'The AGI-Ready Policy Student'
]) {
  assert.ok(!html.includes(copiedCanonicalEntry), `do not copy canonical navigation entry: ${copiedCanonicalEntry}`);
}

assert.ok(html.includes('<div class="top-banner" aria-label="MINT Lab masthead"></div>'), 'provide an empty shared-banner mount');
assert.ok(!html.includes('class="top-banner-logo"'), 'do not duplicate shared banner markup');
assert.ok(!html.includes('class="top-banner-minty"'), 'do not duplicate the shared Minty list');
assert.ok(!script.includes('style.setProperty("--banner-h"'), 'the shared banner alone must publish --banner-h');
assert.ok(!themeScript.includes('mint-banner') && !themeCss.includes('mint-banner'), 'the local theme must not load banner assets implicitly');

for (const selector of ['.top-banner-inner', '.top-banner-logo', '.top-banner-minties', '.top-banner-minty']) {
  assert.ok(!css.includes(`${selector} {`), `${selector} geometry belongs to mintresearch.org`);
}
for (const match of css.matchAll(/(?:^|\n)\.top-banner\s*\{([^}]*)\}/g)) {
  assert.doesNotMatch(match[1], /\b(?:display|align-items|justify-content|padding|height|min-height)\s*:/, 'local .top-banner CSS may position the mount but must not own its internals');
}
assert.ok(!exists('assets/mint-banner.png'), 'do not vendor the banner logo owned by mintresearch.org');
for (const color of ['red', 'brown', 'yellow', 'green', 'indigo', 'purple', 'cool']) {
  assert.ok(!exists(`assets/minty-${color}.png`), `do not vendor banner Minty asset: ${color}`);
}

assert.match(css, /nav\.sidebar\s*\{[^}]*overflow-y:\s*auto/s, 'the full inherited sitemap must be vertically scrollable');
assert.match(css, /\.nav-pages\s*\{[^}]*overflow-y:\s*auto/s, 'the navigation list must remain scrollable inside the shell');
assert.match(css, /\.nav-site-group\.expanded\s*\{[^}]*max-height:\s*none[^}]*overflow:\s*visible/s, 'the inherited sitemap group must not clip sibling microsites');
assert.match(css, /\.nav-local-sections\.expanded\s*\{[^}]*max-height:\s*none[^}]*overflow:\s*visible/s, 'the active paper outline must not be clipped');

assert.ok(html.includes('family=JetBrains+Mono'), 'load JetBrains Mono for structural UI');
assert.ok(html.includes('family=Newsreader') || html.includes('&family=Newsreader'), 'load Newsreader for paper prose');
for (const token of ['--font-ui', '--font-prose', '--font-display']) {
  assert.ok(css.includes(token), `define semantic typography token ${token}`);
}
assert.match(css, /--font-display:\s*var\(--font-ui\)/, 'hero display must use the Blind Refusal UI face');
assert.match(css, /\.paper-body\s*\{[^}]*font-family:\s*var\(--font-prose\)/s, 'paper body must inherit the prose font');
assert.match(css, /\.paper-text p\s*\{[^}]*font-size:\s*16\.5px[^}]*line-height:\s*1\.62/s, 'paper paragraphs must keep the Blind Refusal reading measure');
assert.match(css, /\.hero-kicker\s*\{[^}]*font-size:\s*16px[^}]*text-transform:\s*none/s, 'hero kicker must match Blind Refusal');
assert.match(css, /\.paper-hero-subtitle\s*\{[^}]*font-family:\s*var\(--font-ui\)/s, 'hero subtitle must use the UI face');
assert.match(css, /#paper \.paper-title\s*\{[^}]*font-family:\s*var\(--font-prose\)/s, 'paper title must use the prose face');
assert.match(css, /#paper \.author-byline\s*\{[^}]*font-family:\s*var\(--font-prose\)/s, 'paper authors must use the prose face');
assert.match(css, /#paper \.affiliation-footnotes\s*\{[^}]*font-family:\s*var\(--font-prose\)/s, 'paper affiliations must use the prose face');
assert.match(css, /\.reference-list\s*\{[^}]*line-height:\s*1\.72/s, 'references must keep the Blind Refusal line height');
assert.match(css, /a\[data-nav-depth="3"\]\s*\{[^}]*font-size:\s*10px/s, 'deep sitemap links must match Blind Refusal');
assert.match(scrollingHeroCss, /\.scrolling-hero-step > p:not\(\.scrolling-hero-kicker\)\s*\{[^}]*font-family:\s*var\(--font-ui\)/s, 'optional hero narrative must use the UI face');

assert.ok(!html.includes('demo-story'), 'default template must not ship the old sticky demo shell');
assert.ok(!script.includes('updateDemoStory'), 'default runtime must not ship paper-specific demo choreography');
assert.ok(html.includes('data-paper-demo-slot'), 'retain an inert opt-in demo extension point');
for (const example of [
  'examples/scrolling-hero/README.md',
  'examples/scrolling-hero/snippet.html',
  'examples/scrolling-hero/scrolling-hero.css',
  'examples/scrolling-hero/scrolling-hero.js'
]) {
  assert.ok(exists(example), `retain the opt-in scrolling-hero recipe: ${example}`);
}
assert.ok(!html.includes('examples/scrolling-hero/scrolling-hero'), 'the scrolling-hero recipe must remain opt-in');

if (!instantiated) {
  assert.match(html, /<h1 id="hero-title">\{\{PAPER_TITLE_SHORT\}\}<\/h1>/, 'the hero must use the short paper title');
  assert.match(html, /<p class="paper-title">\{\{PAPER_TITLE\}\}<\/p>/, 'the reading view must retain the full paper title');
}

assert.equal(typeof config.autoSyncFromSource, 'boolean', `${configPath} must declare autoSyncFromSource explicitly`);
if (!instantiated) {
  assert.equal(config.autoSyncFromSource, false, 'automatic paper syncing must be opt-in in the template');
}
if (config.source?.kind === 'private') {
  assert.equal(config.autoSyncFromSource, false, 'a private source cannot enable automatic source syncing');
}
if (config.autoSyncFromSource) {
  assert.equal(config.source?.kind, 'arxiv', 'automatic source syncing is supported only for an authoritative arXiv source');
}

if (exists('paper-content.js')) {
  const paperContext = { window: {} };
  vm.runInNewContext(read('paper-content.js'), paperContext, { filename: 'paper-content.js' });
  const generatedSections = paperContext.window.PAPER_SECTIONS;
  assert.ok(Array.isArray(generatedSections), 'paper-content.js must define window.PAPER_SECTIONS');
  const availableTargets = new Set(Array.from(html.matchAll(/\sid=["']([^"']+)["']/g), (match) => match[1]));
  for (const section of generatedSections) availableTargets.add(section.id);
  if (generatedSections.some((section) => /^[a-z](?:-|$)/i.test(section.id))) availableTargets.add('appendix');
  for (const section of flatSections) {
    const target = section.href.slice(1);
    assert.ok(availableTargets.has(target), `configured navigation target must exist: ${section.href}`);
  }
}

console.log(`Template contracts passed (${instantiated ? 'instantiated paper' : 'template source'}): inherited site chrome, safe sync policy, static default hero, optional scrolling hero, and semantic typography.`);
