/* Shared by llm/how-llms-work and llm/sampling: a real (tiny) word-level language model.
   It counts word trigrams in a small embedded corpus (adapted from the LearnAI project, MIT)
   and turns the counts into next-word probabilities. Real LLMs compute these probabilities
   with a Transformer over tokens; the "pick the next word, append, repeat" loop is the same.
   Exposes window.TinyLM = { model, tokenize, nextProbs, reshape, pick, START, END }. */
(function () {
  "use strict";
  const CORPUS = `
the rain started early in chattogram today.
the rain fell on the tin roof all night.
the rain came down hard on the hills.
the rain stopped just before the match.
the rain made the road very muddy.
the rain was heavy and the streets were full of water.
the rain was light in the morning.
the rain was cold but the tea was hot.
heavy rain in chattogram makes the roads slow.
heavy rain fell on the market this evening.
in the monsoon the rain does not stop for days.
in the monsoon the hills turn very green.
in the monsoon the river rises fast.
in chattogram the rain can come without warning.
in chattogram the tea stalls open early.
in chattogram the hills meet the sea.
in chattogram people love fish and rice.
in the evening the tea stall is very busy.
in the evening we play cricket in the field.
in the evening my father reads the newspaper.
in the morning my mother makes tea for everyone.
in the morning the market is full of fresh fish.
in the morning the rickshaw pullers wait near the station.
the tea stall near the station opens at six.
the tea stall near our school sells hot singara.
the tea stall was full of people after the rain stopped.
the tea stall owner knows every customer by name.
the tea stall has a small radio for the cricket.
the tea was sweet and strong.
the tea was hot and the biscuits were fresh.
the tea at the stall costs ten taka.
the tea at the station is the best tea in town.
the tea seller pours the tea from very high.
a cup of hot tea is the best thing on a rainy day.
a cup of milk tea costs ten taka.
a cup of red tea with lemon is good for a cold.
my uncle drinks tea at the stall every morning.
my uncle runs a small tea stall near the river.
my uncle loves cricket more than anything.
my uncle drives a rickshaw in the old town.
my uncle says the rain will stop soon.
my father drinks tea before work.
my father takes the bus to work.
my father buys fish at the market on friday.
my mother cooks khichuri when it rains.
my mother cooks rice and fish for lunch.
my mother says the rickshaw is safer than the bus.
my sister goes to school by rickshaw.
my sister loves mangoes in the summer.
my sister reads books by the window when it rains.
my brother plays cricket every afternoon.
my brother hit a six in the last over.
my brother wants to be a cricket player.
my friend and i drink tea after class.
my friend lives near the river.
my grandmother tells stories when the power goes out.
we drink tea at the stall after school.
we play cricket in the field behind the school.
we play cricket on the street when it is dry.
we watched the cricket match at the tea stall.
we took a rickshaw to the station.
we took a boat across the river.
we ate khichuri and egg on a rainy day.
we waited for the rain to stop.
we went to the hills on friday.
we went to the sea beach in the evening.
the rickshaw puller covers his seat with plastic.
the rickshaw puller waits under the tree when it rains.
the rickshaw puller drinks tea at the corner stall.
the rickshaw is slow but it is cheap.
the rickshaw got stuck in the water.
the rickshaw took us to the market.
the rickshaw ride to school takes ten minutes.
the rickshaw bell rings all day in the old town.
a rickshaw is the best way to cross the old town.
the bus to dhaka leaves at night.
the bus was late because the rain was heavy.
the bus was full of students.
the bus stopped near the tea stall.
the train to dhaka was full.
the train left the station on time.
the boat carries fish from the sea.
the boat moved slowly on the river.
the boats come back to the river at dawn.
the fishermen go out to sea before the sun rises.
the fishermen bring fresh fish to the market.
the river is wide near the port.
the river is full of boats in the morning.
the river rises after heavy rain.
the karnaphuli river flows past the city.
the port of chattogram is very busy.
the ships wait outside the port.
the market sells fish and vegetables.
the market is crowded on friday.
the market smells of fresh fish and spices.
the hills are green after the rain and the air is cool.
the hills are full of tea gardens.
the hills look beautiful in the morning.
the sea is rough in the monsoon.
the sea beach is crowded in the evening.
the cricket match started after the rain stopped.
the cricket match was very close.
the cricket match ended in the last over.
the cricket ball went over the wall.
the cricket ball hit the tea stall roof.
the cricket team practised in the rain all morning.
the crowd cheered when the ball went for six.
the crowd at the stadium was very loud.
bangladesh won the match in the last over.
bangladesh played well even in the rain and won.
bangladesh needs six runs to win.
the captain hit the ball for six.
the bowler took two wickets in one over.
the field was wet after the rain so we played on the road.
the field behind the school is perfect for cricket.
the children play cricket in the lane.
the children run home when the rain starts.
the children love to play in the rain with paper boats.
the students wait for the bus near the tea stall.
the students drink tea after the exam.
the teacher asked us about the monsoon.
the teacher came late because the rain flooded the road.
the school was closed because of the flood.
the school is near the river.
the roads were full of water after the rain last night.
the roads are busy in the morning.
the streets were quiet after the rain stopped.
the city looks fresh after the rain in the morning.
the old town is busy in the evening.
the station is crowded when the train comes.
the power went out during the storm.
the storm came from the sea.
the wind was strong and the rain was heavy.
the clouds came over the hills.
the sky turned dark and the rain started.
the sun came out after the rain and we went outside.
the weather is hot and humid in summer.
summer is the season of mangoes.
mangoes are sweet in the summer.
mangoes and jackfruit are sold in the market.
the mango tree near our house is very old.
the jackfruit is big and sweet.
the singara at the stall is hot and spicy.
the biscuits at the tea stall are fresh.
the khichuri was hot and tasty.
the fish curry was spicy and good.
rice and fish are the best lunch.
hot tea and singara are perfect for a rainy day.
tea and rain are best friends in chattogram.
people sit at the tea stall and talk about cricket.
people sit at the tea stall and talk about the rain and the price of fish.
people walk slowly in the rain with big umbrellas.
people carry umbrellas in the monsoon.
an umbrella is useful in the monsoon.
my umbrella broke in the strong wind.
everyone talks about cricket at the tea stall.
everyone loves the tea at the corner stall.
the old man at the tea stall tells funny stories.
the old man reads the newspaper every morning.
the newspaper says more rain is coming.
the radio says bangladesh is winning.
more rain is coming this week.
it rained all night in chattogram.
it rained so much that the roads flooded.
it is raining again in chattogram.
it is time for tea.
it is too wet to play cricket.
it was a cold and rainy morning.
it was a hot day in the market.
the day was long and the rain did not stop.
the night was quiet after the storm.
the rain and the tea made everyone happy.
after the rain we played cricket in the mud.
after the rain the air smells fresh.
after the rain the frogs sing all night.
after school we drink tea and talk.
after school we play cricket until dark.
after the match we drank tea at the stall.
before the rain the sky turns grey.
before the match we drank tea for luck.
when it rains the tea stall gets busy.
when it rains the rickshaw fare goes up.
when it rains we stay inside and eat khichuri.
when the rain stops we go out to play.
when the power goes out we light a candle.
on rainy days the rickshaw fare is higher.
on friday the market is full of people.
on friday we play cricket all afternoon.
on the bus we talk about cricket.
on the hills the air is cool.
everyone says the tea here is the best.
nobody wants to walk when the rain is heavy.
nothing is better than tea on a rainy evening.
the tea stall owner opens the shop before the sun rises.
the tea stall owner boils milk in a big pot.
the tea stall sells bread and bananas too.
the tea stall near the hospital never closes.
my aunt makes the best pitha in winter.
my aunt lives in a small house near the hills.
my cousin drives a cng in the city.
my cousin and i watched the match on a small phone.
my grandfather drinks tea without sugar.
my grandfather remembers the big storm of his childhood.
my mother buys vegetables from the market every morning.
my mother says hot tea is good for a cold.
my father fixes the roof before the monsoon.
my father and my uncle talk about cricket for hours.
my brother lost his umbrella on the bus.
my brother and i fly kites on the roof in winter.
my sister draws boats and hills in her notebook.
we buy hot jilapi from the shop near the mosque.
we sit by the river and watch the boats.
we walked home in the rain and laughed.
we waited at the bus stop for an hour.
we cheered for bangladesh at the tea stall.
the rickshaw puller knows every lane in the old town.
the rickshaw puller sings while he rides.
the rickshaw puller asks for more money when it rains.
the rickshaw has a colourful hood and a loud bell.
the boat was full of mangoes and jackfruit.
the boat man sings old songs on the river.
the children make paper boats when it rains.
the children fly kites on the roof.
the children buy ice cream after school.
the cricket match was shown on the big screen.
the cricket ball was lost in the pond.
the fans painted their faces red and green.
the stadium was full for the big match.
bangladesh won the toss and chose to bat.
bangladesh scored three hundred runs.
the market sells hot jilapi in the evening.
the station has a small tea stall on every platform.
the hills near the city have many tea gardens.
the sea looks grey before a storm.
the flood water reached the main road.
the farmers are happy when the rain comes on time.
the rice fields turn green in the monsoon.
the road to the port is always busy.
the rain is good for the rice fields.
the rain is heavy in june and july.
the rain makes the tea taste better.
the rain kept us inside all day.
my uncle says tea tastes better when it rains.
my uncle drinks tea and watches the rain fall on the river.
`;
  const START = "<s>";
  const END = ".";
  function tokenize(text) {
    return String(text).toLowerCase().replace(/([.!?])/g, " $1 ").replace(/[^a-z0-9.!?'\s]/g, " ").split(/\s+/).filter(Boolean);
  }
  function train(corpus) {
    const tri = new Map(), bi = new Map(), uni = new Map();
    let N = 0;
    const sentences = corpus.trim().split("\n").map((s) => s.trim()).filter(Boolean);
    const add = (m, k, w) => { let e = m.get(k); if (!e) { e = new Map(); m.set(k, e); } e.set(w, (e.get(w) || 0) + 1); };
    sentences.forEach((s) => {
      const t = [START, START].concat(tokenize(s));
      for (let i = 2; i < t.length; i++) {
        add(tri, t[i - 2] + " " + t[i - 1], t[i]);
        add(bi, t[i - 1], t[i]);
        uni.set(t[i], (uni.get(t[i]) || 0) + 1); N++;
      }
    });
    const vocab = Array.from(uni.keys()).sort();
    return { tri, bi, uni, N, vocab, sentences: new Set(sentences.map((s) => tokenize(s).join(" "))) };
  }
  const sum = (m) => { let s = 0; m.forEach((v) => { s += v; }); return s; };
  /** Interpolated trigram -> bigram -> unigram probabilities over the whole vocabulary, sorted high to low. */
  function nextProbs(M, ctx) {
    const a = ctx.length > 1 ? ctx[ctx.length - 2] : START, b = ctx.length ? ctx[ctx.length - 1] : START;
    const T3 = M.tri.get(a + " " + b), T2 = M.bi.get(b);
    const l3 = T3 ? 0.7 : 0, l2 = T2 ? (T3 ? 0.28 : 0.95) : 0, l1 = 1 - l3 - l2;
    const s3 = T3 ? sum(T3) : 1, s2 = T2 ? sum(T2) : 1;
    return M.vocab.map((w) => {
      const p = l3 * ((T3 && T3.get(w)) || 0) / s3 + l2 * ((T2 && T2.get(w)) || 0) / s2 + l1 * (M.uni.get(w) || 0) / M.N;
      return { w, p, logit: Math.log(p) };
    }).sort((x, y) => y.p - x.p);
  }
  /** Temperature, then top-k, then top-p. Returns every candidate: p0 (original), pT (after temperature), p (final, 0 if cut), keep. */
  function reshape(list, T, k, topP) {
    const t = Math.max(0.05, T);
    const mx = list[0].logit / t;
    const e = list.map((x) => Math.exp(x.logit / t - mx));
    const z = e.reduce((s, v) => s + v, 0);
    const out = list.map((x, i) => ({ w: x.w, p0: x.p, logit: x.logit, pT: e[i] / z, keep: true }));
    out.sort((x, y) => y.pT - x.pT);
    out.forEach((x, i) => { if (i >= k) x.keep = false; });
    let cum = 0;
    out.forEach((x) => { if (!x.keep) return; if (cum >= topP) x.keep = false; cum += x.pT; });
    const kz = out.reduce((s, x) => s + (x.keep ? x.pT : 0), 0);
    out.forEach((x) => { x.p = x.keep ? x.pT / kz : 0; });
    return out;
  }
  /** Sample one candidate (or the top one when greedy). rand() returns [0,1). */
  function pick(dist, rand, greedy) {
    if (greedy) return dist[0];
    const r = rand();
    let acc = 0;
    for (const x of dist) { if (!x.keep) continue; acc += x.p; if (r < acc) return x; }
    return dist.find((x) => x.keep);
  }
  const model = train(CORPUS);
  const api = { model, corpus: CORPUS, tokenize, nextProbs, reshape, pick, START, END };
  if (typeof window !== "undefined") window.TinyLM = api;
  if (typeof module !== "undefined") module.exports = api;
})();
