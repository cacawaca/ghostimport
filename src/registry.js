const POPULAR = 10_000; // weekly downloads that make the age of a package irrelevant
const PARALLEL = 5;
const TIMEOUT = 15_000;

// Asks npm and PyPI about packages. Returns, in order, { name, exists, created?, downloads? } or { name, error }.
export async function lookUp(packages, fetcher = fetch) {
  const results = Array(packages.length);
  let next = 0;
  const worker = async () => {
    while (next < packages.length) {
      const i = next++;
      const { ecosystem, name } = packages[i];
      try {
        results[i] = { name, ...(await (ecosystem === 'npm' ? npm : pypi)(name, fetcher)) };
      } catch (error) {
        results[i] = { name, error: error.message };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALLEL, packages.length) }, worker));
  return results;
}

// null when the server says "not found".
async function getJson(url, fetcher) {
  const response = await fetcher(url, { headers: { 'user-agent': 'ghostimport' }, signal: AbortSignal.timeout(TIMEOUT) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

// The download counter is a small answer; the full document of a popular package can be many megabytes.
async function npm(name, fetcher) {
  const downloads = (await getJson(`https://api.npmjs.org/downloads/point/last-week/${name}`, fetcher).catch(() => null))?.downloads;
  if (downloads >= POPULAR) return { exists: true, downloads };
  const document = await getJson(`https://registry.npmjs.org/${name.replace('/', '%2F')}`, fetcher);
  if (!document || document.time?.unpublished) return { exists: false };
  return { exists: true, downloads: downloads ?? 0, created: Date.parse(document.time?.created) || undefined };
}

async function pypi(name, fetcher) {
  const document = await getJson(`https://pypi.org/pypi/${encodeURIComponent(name)}/json`, fetcher);
  if (!document) return { exists: false };
  const uploads = Object.values(document.releases ?? {}).flat().map((file) => Date.parse(file.upload_time_iso_8601)).filter(Boolean);
  return { exists: true, created: uploads.length ? uploads.reduce((a, b) => Math.min(a, b)) : undefined };
}
