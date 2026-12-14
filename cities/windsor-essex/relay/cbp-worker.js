// Cloudflare Worker that relays CBP's border wait table. CBP's network blocks data-centre servers (like the VPS this runs on),
// so the server reads the table through here instead: set CBP_URL to this worker's address.
// Only ever fetches this one public URL, and caches it for two minutes.
export default {
  async fetch() {
    const r = await fetch('https://bwt.cbp.gov/api/bwtnew', { headers: { accept: 'application/json' }, cf: { cacheTtl: 120, cacheEverything: true } });
    return new Response(r.body, { status: r.status, headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=120' } });
  },
};
