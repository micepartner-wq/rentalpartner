// 검색 노출이 망가진 채 배포되는 것을 막는 점검.
//   node scripts/seo-check.cjs          빌드 결과(dist) 점검. 문제가 있으면 종료 코드 1 → 배포 중단
//   node scripts/seo-check.cjs --live   실제 사이트 점검(읽기 전용)
const fs = require('fs');
const path = require('path');

const SITE_URL = 'https://rentalpartner.kr';
const DIST_DIR = path.join(__dirname, '..', 'dist');
// 새 빌드의 주소 수가 실제 사이트의 이 비율보다 적으면, 데이터 조회 실패 등을 의심해 배포를 막는다.
const MIN_KEEP_RATIO = 0.8;
const PRODUCT_URL = /\/products\/[0-9a-f]{8}-[0-9a-f-]{27}$/;

const unescapeXml = (value) =>
  value.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, '&');

const sitemapUrls = (xml) => [...xml.matchAll(/<loc>([\s\S]*?)<\/loc>/g)].map((match) => unescapeXml(match[1].trim()));

const stripCode = (html) =>
  html.replace(/<!--[\s\S]*?-->/g, '').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '');

/**
 * HTML 한 장의 문제 목록.
 * shell: 목록에 없는 주소에 쓰는 빈 화면(app-shell.html). canonical·h1 이 없어야 한다.
 * url: 사이트맵에 올린 주소. 대표 주소가 같아야 하고 검색 제외(noindex)면 안 된다.
 */
function checkHtml(html, { shell = false, url } = {}) {
  const markup = stripCode(html);
  const problems = [];
  const expected = [
    ['title', /<title[\s>]/g, 1],
    ['meta description', /<meta\s[^>]*name="description"/g, 1],
    ['canonical', /<link\s[^>]*rel="canonical"/g, shell ? 0 : 1],
    ['og:title', /<meta\s[^>]*property="og:title"/g, 1],
    ['h1', /<h1[\s>]/g, shell ? 0 : 1],
  ];
  for (const [label, pattern, want] of expected) {
    const got = (markup.match(pattern) || []).length;
    if (got !== want) problems.push(`${label} ${got}개 (정상 ${want}개)`);
  }

  const title = markup.match(/<title[^>]*>([\s\S]*?)<\/title>/);
  const description = markup.match(/<meta\s+name="description"\s+content="([^"]*)"/);
  const h1 = markup.match(/<h1[^>]*>([\s\S]*?)<\/h1>/);
  for (const [label, match] of [['title', title], ['meta description', description], ['h1', h1]]) {
    if (match && !match[1].replace(/<[^>]+>/g, '').trim()) problems.push(`${label} 내용이 비어 있음`);
  }
  if (/\bundefined\b|\[object Object\]|\bNaN\b/.test(markup)) problems.push('undefined·NaN·[object Object] 가 글에 섞임');
  if (/(?:src|href|content|srcset)="http:\/\//.test(markup)) problems.push('http:// 주소가 있음');

  if (url) {
    const canonical = markup.match(/<link\s+rel="canonical"\s+href="([^"]*)"/);
    if (canonical && unescapeXml(canonical[1]) !== url) problems.push(`canonical 이 다른 주소를 가리킴: ${canonical[1]}`);
    if (/<meta\s[^>]*name="robots"[^>]*noindex/.test(markup)) problems.push('사이트맵 주소인데 noindex');
  }
  return problems;
}

function checkRobots(text) {
  const problems = [];
  if (/^\s*Disallow:\s*\/\s*$/im.test(text)) problems.push('robots.txt 가 사이트 전체를 차단함');
  if (!text.includes(`Sitemap: ${SITE_URL}/sitemap.xml`)) problems.push('robots.txt 에 사이트맵 주소가 없음');
  return problems;
}

/** 실제 사이트보다 주소가 크게 줄었는지 확인한다. */
function checkUrlDrop(nextUrls, liveUrls) {
  const problems = [];
  const groups = [
    ['전체 주소', () => true],
    ['상품 주소', (url) => PRODUCT_URL.test(url)],
  ];
  for (const [label, filter] of groups) {
    const next = nextUrls.filter(filter).length;
    const live = liveUrls.filter(filter).length;
    if (next < live * MIN_KEEP_RATIO) problems.push(`${label}가 ${live}개 → ${next}개로 크게 줄어듦`);
  }
  return problems;
}

async function fetchText(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { 'Cache-Control': 'no-cache' } });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.text();
}

const htmlFiles = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const target = path.join(dir, entry.name);
    if (entry.isDirectory()) return htmlFiles(target);
    return entry.name.endsWith('.html') ? [target] : [];
  });

const urlToFile = (url) => path.join(DIST_DIR, decodeURIComponent(new URL(url).pathname), 'index.html');

async function checkBuild() {
  const problems = [];
  const read = (name) => fs.readFileSync(path.join(DIST_DIR, name), 'utf8');
  const urls = sitemapUrls(read('sitemap.xml'));
  const urlByFile = new Map(urls.map((url) => [urlToFile(url), url]));
  const files = htmlFiles(DIST_DIR);

  for (const file of files) {
    const name = path.relative(DIST_DIR, file).replace(/\\/g, '/');
    const found = checkHtml(fs.readFileSync(file, 'utf8'), { shell: name === 'app-shell.html', url: urlByFile.get(file) });
    problems.push(...found.map((problem) => `${name}: ${problem}`));
  }
  const present = new Set(files);
  for (const [file, url] of urlByFile) if (!present.has(file)) problems.push(`사이트맵에 있지만 파일이 없음: ${url}`);
  if (!present.has(path.join(DIST_DIR, 'app-shell.html'))) problems.push('app-shell.html 이 없음');
  if (!urls.some((url) => PRODUCT_URL.test(url))) problems.push('상품 페이지가 하나도 만들어지지 않음 (상품 조회 실패 가능성)');
  problems.push(...checkRobots(read('robots.txt')));

  if (process.env.SEO_ALLOW_URL_DROP !== '1') {
    try {
      const drop = checkUrlDrop(urls, sitemapUrls(await fetchText(`${SITE_URL}/sitemap.xml`)));
      problems.push(...drop.map((problem) => `${problem}. 의도한 삭제라면 환경변수 SEO_ALLOW_URL_DROP=1`));
    } catch (error) {
      console.warn(`실제 사이트맵과 비교하지 못함: ${error.message}`);
    }
  }
  return { checked: files.length, problems };
}

async function checkLive() {
  const problems = [];
  const urls = sitemapUrls(await fetchText(`${SITE_URL}/sitemap.xml`));
  if (!urls.some((url) => PRODUCT_URL.test(url))) problems.push('사이트맵에 상품 주소가 없음');
  try {
    problems.push(...checkRobots(await fetchText(`${SITE_URL}/robots.txt`)));
  } catch (error) {
    problems.push(`robots.txt 를 읽지 못함: ${error.message}`);
  }

  const queue = [...urls];
  const worker = async () => {
    for (let url = queue.shift(); url; url = queue.shift()) {
      try {
        problems.push(...checkHtml(await fetchText(url), { url }).map((problem) => `${url}: ${problem}`));
      } catch (error) {
        problems.push(`${url}: 열리지 않음 (${error.message})`);
      }
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  console.log(`상품 주소 ${urls.filter((url) => PRODUCT_URL.test(url)).length}개`);
  return { checked: urls.length, problems };
}

async function main() {
  const live = process.argv.includes('--live');
  const { checked, problems } = await (live ? checkLive() : checkBuild());
  console.log(`SEO 점검(${live ? '실제 사이트' : '빌드 결과'}): ${checked}개 확인, 문제 ${problems.length}건`);
  problems.slice(0, 30).forEach((problem) => console.log(`  - ${problem}`));
  if (problems.length > 30) console.log(`  … 외 ${problems.length - 30}건`);
  if (problems.length) process.exitCode = 1;
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`SEO 점검 실패: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { checkHtml, checkRobots, checkUrlDrop, sitemapUrls };
