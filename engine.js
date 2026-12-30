// A very small deterministic rules engine for Between the Lights.
// The town does not run in the background. A day advances only when a person
// chooses an action. No cloud, timers, random rewards, tracking, or paywalls.
import * as story from './story.js';
const {LOCATIONS, EVENTS, ending} = story;

export const SAVE_VERSION = 1;
export const DAYS = 3;
export const TURNS_PER_DAY = 4;
export const TOTAL_TURNS = DAYS * TURNS_PER_DAY;
export const LIMITS = Object.freeze({energy: 6, supplies: 6, trust: 12, wellbeing: 12, knowledge: 12, funds: 12});
export const RESOURCE_NAMES = Object.freeze({energy: '精力', supplies: '物资', trust: '互信', wellbeing: '安稳', knowledge: '见闻', funds: '公用金'});
export const SEGMENTS = Object.freeze(['清晨', '午后', '黄昏', '入夜']);
const KEYS = Object.freeze(Object.keys(LIMITS));
const REST = '@rest';
const PLACES = Object.freeze(Object.keys(LOCATIONS));
const byId = new Map(EVENTS.map(event => [event.id, event]));
const byPlace = new Map(PLACES.map(id => [id, EVENTS.filter(event => event.location === id)]));
const own = (o, k) => o != null && Object.hasOwn(o, k);
const asInt = n => Number.isSafeInteger(n) ? n : 0;
const clip = (n, max) => Math.min(max, Math.max(0, n));
const isRecord = x => x !== null && typeof x === 'object' && !Array.isArray(x);

export class GameRuleError extends Error {
  constructor(code, message) { super(message); this.name = 'GameRuleError'; this.code = code; }
}
function fail(code, message) { throw new GameRuleError(code, message); }
const invalidSave = () => fail('save-invalid', '这段旅程记录不完整，暂时无法接续。');
const rejected = (reason, code) => ({ok: false, reason, code});

// Seeds label replays and vary the sky, never the rewards or availability.
function normalizeSeed(seed) {
  if (seed == null) return 2718;
  if (Number.isSafeInteger(seed)) return seed >>> 0;
  if (typeof seed === 'string' && seed.length <= 128) {
    let total = 0;
    for (let i = 0; i < seed.length; i++) total = (Math.imul(total, 31) + seed.charCodeAt(i)) >>> 0;
    return total;
  }
  return 2718;
}
function weatherFor(seed, day) {
  const skies = [['breeze', 'clear', 'rain'], ['rain', 'breeze', 'clear'], ['clear', 'rain', 'breeze']];
  return skies[seed % skies.length][day - 1];
}
function shell(state) {
  // We only share frozen records (all changes go through choose / rest).
  Object.freeze(state.flags); Object.freeze(state.history); Object.freeze(state.locations);
  return Object.freeze(state);
}
export function createGame(seed) {
  seed = normalizeSeed(seed);
  return shell({
    version: SAVE_VERSION, seed, day: 1, turn: 0, weather: weatherFor(seed, 1), finished: false,
    energy: 4, supplies: 2, trust: 0, wellbeing: 0, knowledge: 0, funds: 0,
    flags: [], history: [], locations: Object.fromEntries(PLACES.map(id => [id, 0]))
  });
}

const matchesTime = (schedule, now) => schedule == null || (Array.isArray(schedule) ? schedule.includes(now) : schedule === now);
const matchesFlags = (state, rule) =>
  (rule.requires ?? []).every(flag => state.flags.includes(flag)) &&
  !(rule.excludes ?? []).some(flag => state.flags.includes(flag));

function offeredAt(state, place) {
  if (!byPlace.has(place) || state.finished) return undefined;
  // A conversation is an encounter, not a repeatable source of points. Even
  // if a flag unlocks something else here, let another place have its turn.
  if (state.history.some(h => h.day === state.day && h.location === place)) return undefined;
  let best, bestPriority = -Infinity;
  for (const event of byPlace.get(place)) {
    if (!matchesTime(event.day, state.day) || !matchesTime(event.turn, state.turn) || !matchesFlags(state, event)) continue;
    if (state.history.some(h => h.eventId === event.id)) continue;
    // Prioritize a promise/the consequence the player actually authored over
    // a generic scene at this place. Equal priorities keep authored order.
    const priority = (event.requires?.length ?? 0) * 8 + Number(event.turn != null) * 2 + Number(event.day != null);
    if (priority > bestPriority) { best = event; bestPriority = priority; }
  }
  return best;
}
// Time-of-day variants are presentation only. A morning reservation can read
// differently from an evening handoff without inventing resources or changing
// a saved itinerary. Only authored prose fields may override the static rules.
// Clock-only copy gets at most 12 small variants per scene. Do not let a
// renderer/simulation keep one copy of a paragraph for every explored state.
const proseAtClock = new Map();
function proseEvent(state, base) {
  if (!base || typeof story.eventAt !== 'function') return base;
  const key = base.id+'|'+state.day+'|'+state.turn;
  if (proseAtClock.has(key)) return proseAtClock.get(key);
  const variant = story.eventAt(base, {day:state.day,turn:state.turn});
  if (!variant || variant === base) { proseAtClock.set(key,base); return base; }
  const choices = base.choices.map(original => {
    const v = variant.choices?.find(item => item.id === original.id);
    return v ? {...original,label:v.label ?? original.label,detail:v.detail ?? original.detail,outcome:v.outcome ?? original.outcome} : original;
  });
  const display = {...base,title:variant.title ?? base.title,description:variant.description ?? base.description,
    dialogue:variant.dialogue ?? base.dialogue,choices};
  proseAtClock.set(key,display); return display;
}
export function listEvents(state, location) {
  if (state.finished) return [];
  if (location != null) { const event = offeredAt(state, location); return event ? [proseEvent(state,event)] : []; }
  return PLACES.map(id => offeredAt(state, id)).filter(Boolean).map(event => proseEvent(state,event));
}
export function canChoose(state, eventId, choiceId) {
  if (state.finished) return rejected('三天的走访已经结束。', 'finished');
  const event = byId.get(eventId);
  if (!event || offeredAt(state, event.location)?.id !== eventId) return rejected('此刻在这里没有这件事可办。', 'event-unavailable');
  const choice = event.choices.find(c => c.id === choiceId);
  if (!choice) return rejected('没有这个选项。', 'choice-unknown');
  if (!matchesFlags(state, choice)) return rejected('还缺一段相关的经历。', 'choice-locked');
  const missing = KEYS.filter(k => asInt(choice.cost?.[k]) > state[k]);
  if (missing.length) {
    return rejected(missing.map(k => `${RESOURCE_NAMES[k]}还差 ${choice.cost[k] - state[k]}`).join('、') + '。', 'cost');
  }
  return {ok: true, reason: '', code: 'ok'};
}

function advance(state, action) {
  let values = {}, applied = {}, overnight = {};
  const requested = action.delta ?? {}, costs = action.cost ?? {};
  for (const key of KEYS) {
    const value = clip(state[key] - asInt(costs[key]) + asInt(requested[key]), LIMITS[key]);
    values[key] = value;
    if (value !== state[key]) applied[key] = value - state[key];
  }
  const steps = state.history.length + 1;
  const finished = steps === TOTAL_TURNS;
  const day = finished ? DAYS : Math.floor(steps / TURNS_PER_DAY) + 1;
  const turn = finished ? TURNS_PER_DAY - 1 : steps % TURNS_PER_DAY;
  if (!finished && day !== state.day) {
    for (const [key, amount] of [['energy', 2], ['supplies', 1]]) {
      const next = clip(values[key] + amount, LIMITS[key]);
      if (next !== values[key]) overnight[key] = next - values[key];
      values[key] = next;
    }
  }
  const flags = [...new Set([...state.flags, ...(action.flags ?? [])])];
  const gained = flags.filter(flag => !state.flags.includes(flag));
  const entry = Object.freeze({
    day: state.day, turn: state.turn, eventId: action.eventId, choiceId: action.choiceId, location: action.location,
    title: action.title, label: action.label, outcome: action.outcome,
    flags: Object.freeze(gained), delta: Object.freeze(applied), overnight: Object.freeze(overnight)
  });
  const locations = {...state.locations};
  if (action.location != null && own(locations, action.location)) locations[action.location]++;
  return shell({...state, ...values, day, turn, weather: weatherFor(state.seed, day), finished, flags,
    history: [...state.history, entry], locations});
}
export function choose(state, eventId, choiceId) {
  const verdict = canChoose(state, eventId, choiceId);
  if (!verdict.ok) fail(verdict.code, verdict.reason);
  const event = byId.get(eventId), choice = event.choices.find(c => c.id === choiceId);
  const display = proseEvent(state,event), caption = display.choices.find(c => c.id === choiceId);
  return advance(state, {eventId, choiceId, location: event.location, title:display.title, label:caption.label,
    outcome:caption.outcome, cost:choice.cost, delta:choice.delta, flags:choice.flags});
}
const REST_OUTCOMES = [
  '你在门口的长凳歇了一会儿。巷口的声音从远处慢慢回来了。',
  '你把不着急的事放到明天。一壶水凉到正好可以喝。',
  '你留了一小段什么也不办的时间，听见有人在楼上收衣服。',
  '长凳安安静静地接住你。对街收伞的人朝这边摆了摆手。'
];
export function rest(state) {
  if (state.finished) fail('finished', '三天的走访已经结束。');
  return advance(state, {eventId: REST, choiceId: null, location: null, title: '歇脚', label: '坐一会儿',
    outcome: REST_OUTCOMES[state.turn], delta: {energy: 2}});
}
export function describeEnding(state) { return state.finished ? ending(state) : null; }

// Persist an itinerary, not mutable counters. Replaying it recomputes resources,
// promises, and outcomes and refuses impossible histories, including overspends.
// This is for a user's local save, not an authenticity / anti-cheat mechanism.
export function serialize(state) {
  return JSON.stringify({v: SAVE_VERSION, seed: state.seed, moves: state.history.map(h =>
    h.eventId === REST ? null : [h.eventId, h.choiceId])});
}
export function deserialize(text) {
  if (typeof text !== 'string' || text.length === 0 || text.length > 32768) invalidSave();
  let saved;
  try { saved = JSON.parse(text); } catch { invalidSave(); }
  if (!isRecord(saved)) invalidSave();
  if (saved.v !== SAVE_VERSION) fail('save-version', '这份旅程记录属于其他版本。');
  if (!Number.isSafeInteger(saved.seed) || saved.seed < 0 || saved.seed > 0xffffffff ||
      !Array.isArray(saved.moves) || saved.moves.length > TOTAL_TURNS) invalidSave();
  let state = createGame(saved.seed);
  for (const move of saved.moves) {
    if (move === null) { state = rest(state); continue; }
    if (!Array.isArray(move) || move.length !== 2 || !move.every(v => typeof v === 'string' && v.length > 0 && v.length <= 128)) invalidSave();
    if (!canChoose(state, move[0], move[1]).ok) invalidSave();
    state = choose(state, move[0], move[1]);
  }
  return state;
}
