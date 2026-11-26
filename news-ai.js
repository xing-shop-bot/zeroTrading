/* Zoro Trading - news reader / analyzer (English + Khmer).
   Reads headlines and says, in plain words, whether the news leans BUY, SELL or WAIT for the selected asset.
   It is a transparent rule-based reader (keywords + market logic), not a language model: every call comes with the reasons behind it. */
(function (root) {
  "use strict";

  /* Which headlines are "about" the asset (price words only count when the headline talks about it). */
  var ABOUT = {
    gold: /\b(gold|xau|xauusd|bullion)\b|មាស/i,
    crypto: /\b(bitcoin|btc|ethereum|ether|eth|solana|sol|bnb|binance coin|xrp|ripple|crypto(currenc(y|ies))?|altcoins?|token)\b|គ្រីបតូ|ប៊ីតខយ|ប៊ីតខញ/i
  };
  var NEG = /\b(no|not|won'?t|unlikely|fade[sd]?|fading|dims?|dash(es|ed)?|delay(s|ed)?|rules? out|ruled out|slim|less likely|off the table|dies?)\b/i;

  /* g = effect on gold, c = effect on crypto (-3 .. +3). re = English, k = Khmer. neg = flip when the headline says "no / fade / unlikely". */
  var RULES = [
    { id: "cut", re: /rate[- ]cuts?|cuts? (interest )?rates?|dovish|easing|monetary easing|pivot|lower(ing)? (interest )?rates/i, k: /បន្ថយ(អត្រា)?ការប្រាក់/, g: 2, c: 2, neg: 1,
      en: "Rate-cut hopes (cheaper money supports prices)", km: "សង្ឃឹមថានឹងបន្ថយការប្រាក់ (លុយថោក ជួយឱ្យតម្លៃឡើង)" },
    { id: "hike", re: /rate[- ]hikes?|(raises?|hikes?|lifts?) (interest )?rates?|hawkish|higher for longer|tightening/i, k: /ដំឡើង(អត្រា)?ការប្រាក់/, g: -2, c: -2, neg: 1,
      en: "Rate-hike / hawkish central bank fears (pressure on prices)", km: "ការព្រួយបារម្ភពីការដំឡើងការប្រាក់ (ដាក់សម្ពាធលើតម្លៃ)" },
    { id: "cool", re: /inflation (cools?|cooled|eases?|eased|falls?|fell|slows?|slowed|drops?|lower)|cooler[- ]than[- ]expected (cpi|inflation)|cpi (misses|below|softer)/i, g: 1, c: 1,
      en: "Cooling inflation (rate cuts become more likely)", km: "អតិផរណាថយចុះ (ឱកាសបន្ថយការប្រាក់កើនឡើង)" },
    { id: "hot", re: /inflation (rises?|rose|jumps?|heats?|hotter|higher|accelerat|surges?|picks? up)|hotter[- ]than[- ]expected (cpi|inflation)|cpi (beats|above|hotter)/i, g: 0, c: -1,
      en: "Hotter inflation (rate-hike fears)", km: "អតិផរណាកើនខ្លាំង (ខ្លាចដំឡើងការប្រាក់)" },
    { id: "usd_up", re: /(dollar|usd|dxy|greenback)[^.]{0,25}(strengthens?|firms?|gains?|rall(y|ies|ied)|jumps?|climbs?|surges?|higher|rises?|steadies)|strong(er)? dollar|dollar index (rises|up)/i, k: /ដុល្លារ[^។]{0,12}(រឹង|ឡើង)/, g: -2, c: -1,
      en: "Stronger US dollar", km: "ដុល្លារអាមេរិកកាន់តែរឹងមាំ" },
    { id: "usd_dn", re: /(dollar|usd|dxy|greenback)[^.]{0,25}(weakens?|slips?|falls?|drops?|slides?|declines?|lower|tumbles?|sinks?)|weak(er)? dollar|dollar index (falls|down)/i, k: /ដុល្លារ[^។]{0,12}(ធ្លាក់|ខ្សោយ|ថយ)/, g: 2, c: 1,
      en: "Weaker US dollar", km: "ដុល្លារអាមេរិកចុះខ្សោយ" },
    { id: "y_up", re: /(treasury |bond )?yields? (rise|rises|rose|climb|jump|surge|higher|hit)/i, g: -1, c: -1,
      en: "Rising bond yields", km: "ផលចំណូលសញ្ញាបណ្ណរដ្ឋាភិបាលកើនឡើង" },
    { id: "y_dn", re: /(treasury |bond )?yields? (fall|falls|fell|drop|slip|slide|lower|retreat|decline)/i, g: 1, c: 1,
      en: "Falling bond yields", km: "ផលចំណូលសញ្ញាបណ្ណរដ្ឋាភិបាលថយចុះ" },
    { id: "war", re: /\bwar\b|missiles?|air ?strikes?|invasion|escalat|geopolitic|military (action|strike|tension)|\btensions?\b|\bconflict\b|\battack(s|ed)?\b/i, k: /សង្គ្រាម|ភាពតានតឹង|ជម្លោះ|ការវាយប្រហារ|មីស៊ីល/, g: 2, c: -1, neg: 1,
      en: "War / geopolitical tension (money runs to safe assets)", km: "សង្គ្រាម ឬភាពតានតឹងភូមិសាស្ត្រនយោបាយ (មនុស្សរត់រកទ្រព្យសុវត្ថិភាព)" },
    { id: "peace", re: /cease-?fire|peace (deal|talks|agreement|plan)|de-?escalat|truce/i, k: /បទឈប់បាញ់|កិច្ចចរចាសន្តិភាព/, g: -2, c: 1, neg: 1,
      en: "Ceasefire / peace talks (less need for safe assets)", km: "បទឈប់បាញ់ ឬកិច្ចចរចាសន្តិភាព (ត្រូវការទ្រព្យសុវត្ថិភាពតិចជាង)" },
    { id: "haven", re: /safe[- ]haven/i, g: 2, c: 0,
      en: "Safe-haven demand", km: "តម្រូវការទ្រព្យសុវត្ថិភាព" },
    { id: "slow", re: /recession|slowdown|slowing growth|weak (jobs|payrolls|data|economy)|jobless claims (rise|jump)|unemployment (rises?|jumps?|higher)|payrolls (miss|fall)|job losses|layoffs surge/i, g: 1, c: -1, neg: 1,
      en: "Weak economy / job worries (rate cuts more likely)", km: "សេដ្ឋកិច្ចខ្សោយ ឬបារម្ភពីការងារ (ឱកាសបន្ថយការប្រាក់)" },
    { id: "strong", re: /strong (jobs|payrolls|economy|data|retail)|payrolls (beat|jump|surge)|jobs? (beat|surge)|unemployment (falls?|drops?|lower)|retail sales (jump|beat|surge)/i, g: -1, c: 0, neg: 1,
      en: "Strong economy / jobs data (fewer rate cuts)", km: "សេដ្ឋកិច្ច ឬទិន្នន័យការងារខ្លាំង (បន្ថយការប្រាក់តិចជាង)" },
    { id: "cbgold", re: /central banks? (are )?(buy|buying|purchas|add|accumulat)|gold reserves? (rise|increase|grow)|(pboc|rbi|ecb) (buys|adds|buying) gold/i, g: 2, c: 0, neg: 1,
      en: "Central banks buying gold", km: "ធនាគារកណ្ដាលកំពុងទិញមាស" },
    { id: "inflow", re: /etf inflows?|inflows? (into|to|for)|net inflows?|record inflows?|fund inflows?/i, g: 1, c: 2, neg: 1,
      en: "Money flowing into ETFs / funds", km: "ប្រាក់ហូរចូលទៅក្នុងមូលនិធិ ETF" },
    { id: "outflow", re: /etf outflows?|outflows?|redemptions?|investors? (pull|withdraw|dump)/i, g: -1, c: -2, neg: 1,
      en: "Money flowing out of ETFs / funds", km: "ប្រាក់ហូរចេញពីមូលនិធិ ETF" },
    { id: "adopt", re: /etf (approv|launch|listing)|approves? .{0,30}etf|institutional (buying|demand|adoption|investors? (buy|pile))|(treasury|company|firm) (adds|buys|buying) (bitcoin|btc|eth)|strategic (bitcoin )?reserve|legal tender|adopts?\b|adoption/i, g: 0, c: 2, neg: 1,
      en: "Big institutions buying / adopting", km: "ស្ថាប័នធំៗកំពុងទិញ ឬទទួលយក" },
    { id: "whale", re: /whales? (buy|accumulat|bought)|accumulation|big buyers?/i, g: 0, c: 2,
      en: "Big buyers are accumulating", km: "អ្នកទិញធំកំពុងប្រមូលទិញ" },
    { id: "clear", re: /regulatory clarity|clear(er)? rules|legaliz|green light|friendly regulation|pro-crypto/i, g: 0, c: 1,
      en: "Clearer, friendlier rules", km: "ច្បាប់កាន់តែច្បាស់លាស់ និងគាំទ្រ" },
    { id: "ban", re: /\bbans?\b|\bbanned\b|crackdown|lawsuit|\bsues?\b|charged with|fraud|investigation|\bprobe\b|delist|sanctions? on (crypto|exchange)/i, k: /ហាមឃាត់|ក្លែងបន្លំ|បោកប្រាស់/, g: 0, c: -2,
      en: "Ban / crackdown / legal trouble", km: "ការហាមឃាត់ ការបង្ក្រាប ឬបញ្ហាផ្លូវច្បាប់" },
    { id: "hack", re: /\bhack(ed|s|ers?)?\b|exploit(ed)?|stolen|breach|rug ?pull|collapse|bankrupt|insolven|exchange halts? withdrawals|depeg/i, k: /ក្ស័យធន|ដួលរលំ|រលំ/, g: 0, c: -3,
      en: "Hack / collapse / insolvency", km: "ការលួចចូល ការដួលរលំ ឬក្ស័យធន" },
    { id: "tariff", re: /tariffs?|trade war|trade tensions?/i, k: /ពន្ធគយ|សង្គ្រាមពាណិជ្ជកម្ម/, g: 1, c: -1, neg: 1,
      en: "Tariffs / trade war", km: "ពន្ធគយ ឬសង្គ្រាមពាណិជ្ជកម្ម" },
    { id: "oil", re: /oil( prices?)? (surge|jump|spike|soar|rally|climb)|crude (jumps?|surges?|spikes?|soars?)/i, g: 1, c: -1,
      en: "Oil price spike (inflation worries)", km: "តម្លៃប្រេងកើនខ្លាំង (បារម្ភពីអតិផរណា)" },
    { id: "stk_dn", re: /stocks? (plunge|tumble|crash|sink|slump|slide|fall|drop)|wall street (falls|slides|tumbles|sinks|drops)|market rout|stock (sell-?off|market (crash|rout|sell-?off))/i, k: /ភាគហ៊ុន[^។]{0,10}ធ្លាក់/, g: 1, c: -2,
      en: "Stock market sell-off (fear in markets)", km: "ទីផ្សារភាគហ៊ុនធ្លាក់ខ្លាំង (ទីផ្សារភ័យខ្លាច)" },
    { id: "stk_up", re: /stocks? (rall(y|ies)|surge|jump|climb|rise|hit (a )?record)|wall street (rallies|gains|climbs|record)|risk[- ]on/i, k: /ភាគហ៊ុន[^។]{0,10}ឡើង/, g: -1, c: 1,
      en: "Stock market rally (investors like risk)", km: "ទីផ្សារភាគហ៊ុនឡើង (អ្នកវិនិយោគចូលចិត្តហានិភ័យ)" }
  ];

  /* Price words: count only when the headline is about the asset (or comes from the asset's own feed). */
  var PRICE_UP = { id: "p_up", re: /\b(surg\w*|soar\w*|rall(y|ies|ied)|jump\w*|climb\w*|gains?|gained|rises?|rising|rose|rebound\w*|higher|breakout|bull\w*|boost\w*|spike\w*|advance\w*|recover\w*|upside|tops?)\b/i, k: /ឡើង|កើន|ងើប|ខ្ពស់បំផុត/, w: 2,
    en: "News says the price is rising", km: "ព័ត៌មានរាយការណ៍ថាតម្លៃកំពុងឡើង" };
  var PRICE_DN = { id: "p_dn", re: /\b(fall\w*|fell|drops?|dropped|slump\w*|plunge\w*|declin\w*|lower|slides?|slid|tumble\w*|bear\w*|sell-?off|crash\w*|dips?|retreat\w*|sinks?|slips?|loses|lost|weakens?|pullback|correction|downside)\b/i, k: /ធ្លាក់|ថយចុះ|ថយ|ចុះថ្លៃ|ទាបបំផុត|ខាត/, w: -2,
    en: "News says the price is falling", km: "ព័ត៌មានរាយការណ៍ថាតម្លៃកំពុងធ្លាក់" };
  var PRICE_ATH = { id: "p_ath", re: /all-time high|record high|hits? (a )?record|new record|fresh record/i, k: /កំណត់ត្រាថ្មី|កំពូលថ្មី/, w: 2,
    en: "Price at a record high (strong momentum)", km: "តម្លៃដល់កម្រិតខ្ពស់បំផុត (សន្ទុះខ្លាំង)" };

  function cls(sym) { return sym === "XAUUSDT" ? "gold" : "crypto"; }
  function hit(rule, text) { // returns match info or null
    var m = rule.re && rule.re.exec(text), k = !m && rule.k && rule.k.exec(text);
    return m || k || null;
  }
  function flipped(text, m) { // "no rate cut", "rate-cut hopes fade" ...
    var i = m.index, s = text.slice(Math.max(0, i - 28), i + m[0].length + 28);
    return NEG.test(s);
  }
  function key(t) { return String(t).toLowerCase().replace(/[^a-z0-9\u1780-\u17ff]+/g, " ").trim().slice(0, 90); }

  /* Score one headline for one symbol. item = {t, k:"asset"|"world"}. */
  function analyzeItem(item, sym) {
    var c = cls(sym), text = String(item.t || ""), why = [], total = 0, about = ABOUT[c].test(text) || (item.k === "asset" && /[\u1780-\u17ff]/.test(text));
    RULES.forEach(function (r) {
      var m = hit(r, text); if (!m) return;
      var w = r[c === "gold" ? "g" : "c"]; if (!w) return;
      if (r.neg && m[0] && flipped(text, m)) w = -w;
      total += w; why.push({ id: r.id, w: w, en: r.en, km: r.km, flip: w !== r[c === "gold" ? "g" : "c"] });
    });
    if (about) {
      var up = hit(PRICE_UP, text), dn = hit(PRICE_DN, text), ath = hit(PRICE_ATH, text);
      if (ath) { total += PRICE_ATH.w; why.push({ id: PRICE_ATH.id, w: PRICE_ATH.w, en: PRICE_ATH.en, km: PRICE_ATH.km }); }
      else if (up && !dn) { total += PRICE_UP.w; why.push({ id: PRICE_UP.id, w: PRICE_UP.w, en: PRICE_UP.en, km: PRICE_UP.km }); }
      else if (dn && !up) { total += PRICE_DN.w; why.push({ id: PRICE_DN.id, w: PRICE_DN.w, en: PRICE_DN.en, km: PRICE_DN.km }); }
    }
    total = Math.max(-4, Math.min(4, total));
    why.sort(function (a, b) { return Math.abs(b.w) - Math.abs(a.w); });
    return { s: total, dir: total >= 2 ? "BUY" : total <= -2 ? "SELL" : "NEUTRAL", lean: total > 0 ? "up" : total < 0 ? "down" : "", why: why.slice(0, 2) };
  }

  /* Whole-feed verdict. items must already carry .a (analysis) and optional .d (Date). */
  function summarize(items, sym) {
    var now = Date.now(), up = 0, dn = 0, neu = 0, sw = 0, ws = 0, agreeUp = 0, agreeDn = 0, inf = 0, why = {};
    items.forEach(function (n) {
      var a = n.a; if (!a) return;
      if (a.s === 0) { neu++; return; }
      var h = n.d && !isNaN(n.d) ? Math.max(0, (now - n.d) / 36e5) : 24, w = Math.max(0.25, Math.exp(-h / 18)); // fresh news counts more
      inf++; sw += a.s * w; ws += w;
      if (a.s > 0) up++; else dn++;
      if (a.s >= 2) agreeUp++; else if (a.s <= -2) agreeDn++;
      a.why.forEach(function (x) { var o = why[x.id] || (why[x.id] = { en: x.en, km: x.km, n: 0, sc: 0, w: x.w }); o.n++; o.sc += Math.abs(x.w) * w; });
    });
    var avg = ws ? sw / ws : 0, dir = "WAIT";
    if (inf >= 3) dir = avg >= 0.9 ? "BUY" : avg <= -0.9 ? "SELL" : "WAIT";
    var agree = inf ? (dir === "BUY" ? up : dir === "SELL" ? dn : Math.max(up, dn)) / inf : 0;
    var conf = dir === "WAIT" ? Math.round(Math.min(40, (1 - Math.abs(avg) / 3) * 40)) : Math.round(Math.min(90, 100 * Math.min(1, Math.abs(avg) / 3) * agree * Math.min(1, inf / 8)));
    var want = dir === "SELL" ? -1 : 1, sgn = function (r) { return r.w > 0 ? 1 : -1; };
    var all = Object.keys(why).map(function (k) { return why[k]; }).sort(function (a, b) { return b.sc - a.sc; });
    var reasons = dir === "WAIT" ? all.slice(0, 3) : all.filter(function (r) { return sgn(r) === want; }).concat(all.filter(function (r) { return sgn(r) !== want; })).slice(0, 3);
    return { dir: dir, avg: avg, conf: conf, up: up, dn: dn, neu: neu, n: items.length, inf: inf, reasons: reasons, agreeUp: agreeUp, agreeDn: agreeDn };
  }

  /* Plain-language explanation in both languages. */
  var NAMES = { XAUUSDT: ["Gold", "មាស"], BTCUSDT: ["Bitcoin", "Bitcoin"], ETHUSDT: ["Ethereum", "Ethereum"], SOLUSDT: ["Solana", "Solana"], BNBUSDT: ["BNB", "BNB"], XRPUSDT: ["XRP", "XRP"] };
  function explain(sum, sym) {
    var nm = NAMES[sym] || [sym, sym], en, km;
    var re = sum.reasons.map(function (r) { return r.en.replace(/ \(.*\)$/, ""); }).slice(0, 2).join("; "),
      rk = sum.reasons.map(function (r) { return r.km.replace(/ \(.*\)$/, ""); }).slice(0, 2).join("; ");
    if (sum.dir === "BUY") {
      en = "Most of the clear news today supports a higher price for " + nm[0] + ". Main reasons: " + re + ". Easy rule: look for a BUY only on a dip, and always set a stop loss.";
      km = "ព័ត៌មានច្បាស់ៗភាគច្រើនគាំទ្រឱ្យតម្លៃ " + nm[1] + " ឡើង។ ហេតុផលសំខាន់៖ " + rk + "។ គន្លឹះ៖ ទិញពេលតម្លៃធ្លាក់បន្តិច ហើយតែងតែដាក់ Stop Loss។";
    } else if (sum.dir === "SELL") {
      en = "Most of the clear news today pushes the price of " + nm[0] + " lower. Main reasons: " + re + ". Easy rule: avoid buying now; sell only on a bounce, and always set a stop loss.";
      km = "ព័ត៌មានច្បាស់ៗភាគច្រើនធ្វើឱ្យតម្លៃ " + nm[1] + " ធ្លាក់។ ហេតុផលសំខាន់៖ " + rk + "។ គន្លឹះ៖ កុំទិញឥឡូវនេះ លក់ពេលតម្លៃងើបឡើងបន្តិច ហើយតែងតែដាក់ Stop Loss។";
    } else if (sum.inf < 3) {
      en = "Not enough clear news about " + nm[0] + " right now to take a side. Wait for more headlines or a clear chart signal.";
      km = "ពេលនេះមិនទាន់មានព័ត៌មានច្បាស់គ្រប់គ្រាន់អំពី " + nm[1] + " ដើម្បីសម្រេចចិត្តទេ។ សូមរង់ចាំព័ត៌មានបន្ថែម ឬសញ្ញាក្រាហ្វិកច្បាស់។";
    } else {
      en = "The news is mixed: some headlines push " + nm[0] + " up and others push it down. Wait for a clearer story before you trade.";
      km = "ព័ត៌មានចម្រុះ៖ ខ្លះធ្វើឱ្យ " + nm[1] + " ឡើង ខ្លះទៀតធ្លាក់។ សូមរង់ចាំព័ត៌មានច្បាស់ជាងនេះ មុនពេលជួញដូរ។";
    }
    return { en: en, km: km };
  }

  /* News + chart together. tech = sum of the 5 chart checks (-5..5). */
  function combine(sum, tech) {
    var n = sum.dir === "BUY" ? 1 : sum.dir === "SELL" ? -1 : 0, t = tech >= 2 ? 1 : tech <= -2 ? -1 : 0;
    if (!n && !t) return { cls: "w", en: "News and chart are both unclear: WAIT.", km: "ព័ត៌មាន និងក្រាហ្វិកទាំងពីរមិនទាន់ច្បាស់៖ រង់ចាំ។" };
    if (n && n === t) return { cls: n > 0 ? "b" : "s", en: "News and chart AGREE on " + (n > 0 ? "BUY" : "SELL") + ": stronger setup.", km: "ព័ត៌មាន និងក្រាហ្វិក ត្រូវគ្នា៖ " + (n > 0 ? "ទិញ" : "លក់") + " (សញ្ញាខ្លាំងជាង)។" };
    if (n && t && n !== t) return { cls: "w", en: "News and chart DISAGREE: wait, or use a very small size.", km: "ព័ត៌មាន និងក្រាហ្វិក មិនត្រូវគ្នា៖ រង់ចាំ ឬប្រើទុនតូចខ្លាំង។" };
    return { cls: "w", en: "Only one side is clear (" + (n ? "news" : "chart") + "). Treat it as a weak signal.", km: "មានតែផ្នែកមួយច្បាស់ (" + (n ? "ព័ត៌មាន" : "ក្រាហ្វិក") + ")។ ចាត់ទុកជាសញ្ញាខ្សោយ។" };
  }

  root.ZoroNewsAI = { analyzeItem: analyzeItem, summarize: summarize, explain: explain, combine: combine, key: key, NAMES: NAMES };
  if (typeof module !== "undefined" && module.exports) module.exports = root.ZoroNewsAI;
})(typeof window !== "undefined" ? window : this);
