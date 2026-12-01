// 由 GitHub Actions 运行：抓 Steam 数据并写入 data/library.json
const fs = require('fs');
const path = require('path');

const KEY = process.env.STEAM_API_KEY;
const ID_INPUT = process.env.STEAM_ID;
if (!KEY || !ID_INPUT) { console.error('缺少 STEAM_API_KEY 或 STEAM_ID'); process.exit(1); }

const DATA_DIR = path.join(__dirname, 'data');
const CACHE_FILE = path.join(DATA_DIR, 'cache.json');
const OUT_FILE = path.join(DATA_DIR, 'library.json');
const GENRE_PER_RUN = 250; // 每次最多补 250 个游戏的类型，多跑几次就补齐
fs.mkdirSync(DATA_DIR, { recursive: true });
let cache = { ach: {}, genres: {}, price: {} };
try { cache = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')); } catch {}
cache.price = cache.price || {};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const api = (p) => `https://api.steampowered.com/${p}${p.includes('?') ? '&' : '?'}key=${KEY}`;

async function get(url) {
  for (let i = 0; i < 3; i++) {
    const r = await fetch(url, { headers: { 'User-Agent': 'steam-tracker' } });
    if (r.status === 429) { await sleep(30000 * (i + 1)); continue; }
    let json = null; try { json = await r.json(); } catch {}
    return { status: r.status, json };
  }
  return { status: 429, json: null };
}

async function pool(items, limit, worker) {
  let i = 0;
  await Promise.all(Array.from({ length: limit }, async () => {
    while (i < items.length) await worker(items[i++]);
  }));
}

(async () => {
  let steamid = ID_INPUT;
  if (!/^\d{17}$/.test(ID_INPUT)) {
    const { json } = await get(api(`ISteamUser/ResolveVanityURL/v1/?vanityurl=${encodeURIComponent(ID_INPUT)}`));
    if (json?.response?.success !== 1) throw new Error('找不到这个 Steam 用户，请检查 STEAM_ID');
    steamid = json.response.steamid;
  }

  const prof = await get(api(`ISteamUser/GetPlayerSummaries/v2/?steamids=${steamid}`));
  const p = prof.json?.response?.players?.[0];
  const profile = p ? { name: p.personaname, avatar: p.avatarfull, url: p.profileurl } : null;

  const own = await get(api(`IPlayerService/GetOwnedGames/v1/?steamid=${steamid}&include_appinfo=1&include_played_free_games=1`));
  const owned = own.json?.response?.games;
  if (!owned?.length) throw new Error('游戏列表为空：请把 Steam 隐私设置里的「游戏详情」设为公开。');
  console.log(`拥有 ${owned.length} 个游戏`);

  const needAch = owned.filter((g) => g.playtime_forever > 0 && cache.ach[g.appid]?.pt !== g.playtime_forever);
  console.log(`需要更新成就：${needAch.length}`);
  await pool(needAch, 5, async (g) => {
    try {
      const { status, json } = await get(api(`ISteamUserStats/GetPlayerAchievements/v1/?steamid=${steamid}&appid=${g.appid}`));
      if (status === 200 && json?.playerstats?.achievements) {
        const l = json.playerstats.achievements;
        cache.ach[g.appid] = { total: l.length, achieved: l.filter((a) => a.achieved).length, pt: g.playtime_forever };
      } else if (status === 400 || status === 403 || json?.playerstats?.success === false) {
        cache.ach[g.appid] = { total: 0, achieved: 0, pt: g.playtime_forever };
      }
    } catch {}
  });

  const needGenre = owned.filter((g) => !cache.genres[g.appid] || cache.price[g.appid] === undefined).sort((a, b) => b.playtime_forever - a.playtime_forever).slice(0, GENRE_PER_RUN);
  console.log(`本次补充类型：${needGenre.length}`);
  for (const g of needGenre) {
    try {
      const { status, json } = await get(`https://store.steampowered.com/api/appdetails?appids=${g.appid}&filters=genres,price_overview&cc=my&l=english`);
      if (status === 403 || status === 429) { console.log('商店限速，本次先到这里'); break; }
      const d = json?.[g.appid];
      cache.genres[g.appid] = d?.success && d.data?.genres ? d.data.genres.map((x) => x.description) : [];
      // 价格：原价（马币）。免费或没有价格信息 = 0；商店查不到（已下架等）= null
      cache.price[g.appid] = d?.success ? (d.data?.price_overview ? d.data.price_overview.initial / 100 : 0) : null;
    } catch {}
    await sleep(1600);
  }

  fs.writeFileSync(CACHE_FILE, JSON.stringify(cache));
  const games = owned.map((g) => ({
    appid: g.appid, name: g.name, minutes: g.playtime_forever || 0, last: g.rtime_last_played || 0,
    img: `https://cdn.cloudflare.steamstatic.com/steam/apps/${g.appid}/header.jpg`,
    ach: cache.ach[g.appid] ? { total: cache.ach[g.appid].total, achieved: cache.ach[g.appid].achieved } : null,
    genres: cache.genres[g.appid] || null,
    price: cache.price[g.appid] ?? null,
  }));
  fs.writeFileSync(OUT_FILE, JSON.stringify({ updatedAt: Date.now(), profile, currency: 'MYR', games }));
  console.log('完成');
})().catch((e) => { console.error(e.message); process.exit(1); });
