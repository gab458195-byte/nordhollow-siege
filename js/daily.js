import { loadSecureJson, saveSecure } from './storage-integrity.js';

const STORAGE_KEY = 'nordhollow_daily';

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function loadData() {
  try {
    const data = loadSecureJson(STORAGE_KEY, null) ?? JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    return data;
  } catch {
    return null;
  }
}

function saveData(data) {
  saveSecure(STORAGE_KEY, data);
}

function getOrCreateDaily() {
  const today = todayKey();
  let data = loadData();
  if (!data || data.date !== today) {
    data = {
      date: today,
      giftClaimed: false,
      challenges: generateChallenges(),
      stats: { kills: 0, bosses: 0, coins: 0, waves: 0, headshots: 0, waves_nosprint: 0, boss_rush: 0, storm_score: 0 },
    };
    saveData(data);
  }
  return data;
}

function generateChallenges() {
  const pool = [
    { id: 'kills50', desc: 'Éliminer 50 zombies', target: 50, reward: 100, track: 'kills' },
    { id: 'boss3', desc: 'Vaincre 3 boss', target: 3, reward: 150, track: 'bosses' },
    { id: 'coins200', desc: 'Collecter 200 pièces', target: 200, reward: 80, track: 'coins' },
    { id: 'wave5', desc: 'Atteindre la vague 5', target: 5, reward: 120, track: 'waves' },
    { id: 'kills100', desc: 'Éliminer 100 zombies', target: 100, reward: 200, track: 'kills' },
    { id: 'wave10', desc: 'Atteindre la vague 10', target: 10, reward: 300, track: 'waves' },
    { id: 'headshots20', desc: '20 headshots', target: 20, reward: 130, track: 'headshots' },
    { id: 'nostamina', desc: 'Vague 3 sans sprint', target: 3, reward: 110, track: 'waves_nosprint' },
    { id: 'bossrush1', desc: 'Vaincre 2 boss en Boss Rush', target: 2, reward: 180, track: 'boss_rush' },
    { id: 'storm500', desc: 'Score 500 en Tempête', target: 500, reward: 220, track: 'storm_score' },
  ];
  const shuffled = pool.sort(() => Math.random() - 0.5);
  return shuffled.slice(0, 3).map((c) => ({
    ...c,
    progress: 0,
    claimed: false,
  }));
}

const GIFT_REWARDS = [
  { type: 'coins', amount: 75, label: '75 pièces d\'or' },
  { type: 'coins', amount: 150, label: '150 pièces d\'or' },
  { type: 'hearts', amount: 4, label: '+4 cœurs de vitalité' },
  { type: 'coins', amount: 100, label: '100 pièces + bonus' },
  { type: 'damage_boost', amount: 1, label: 'Boost dégâts (prochaine partie)' },
];

export class DailySystem {
  constructor(onReward) {
    this.onReward = onReward;
    this.data = getOrCreateDaily();
    this.pendingRewards = [];
  }

  refresh() {
    this.data = getOrCreateDaily();
  }

  canClaimGift() {
    return !this.data.giftClaimed;
  }

  claimGift() {
    if (this.data.giftClaimed) return null;
    const reward = GIFT_REWARDS[Math.floor(Math.random() * GIFT_REWARDS.length)];
    this.data.giftClaimed = true;
    saveData(this.data);
    this.pendingRewards.push(reward);
    if (this.onReward) this.onReward(reward);
    return reward;
  }

  updateStat(track, value) {
    if (!this.data.stats[track]) this.data.stats[track] = 0;
    this.data.stats[track] = Math.max(this.data.stats[track], value);

    for (const ch of this.data.challenges) {
      if (ch.track === track) {
        ch.progress = Math.min(ch.target, this.data.stats[track]);
      }
    }
    saveData(this.data);
  }

  incrementStat(track, amount = 1) {
    if (!this.data.stats[track]) this.data.stats[track] = 0;
    this.data.stats[track] += amount;

    for (const ch of this.data.challenges) {
      if (ch.track === track) {
        ch.progress = Math.min(ch.target, this.data.stats[track]);
      }
    }
    saveData(this.data);
  }

  getChallenges() {
    return this.data.challenges;
  }

  claimChallenge(id) {
    const ch = this.data.challenges.find((c) => c.id === id);
    if (!ch || ch.progress < ch.target || ch.claimed) return null;
    ch.claimed = true;
    saveData(this.data);
    const reward = { type: 'coins', amount: ch.reward, label: `${ch.reward} pièces` };
    if (this.onReward) this.onReward(reward);
    return reward;
  }

  getPendingRewards() {
    const r = [...this.pendingRewards];
    this.pendingRewards = [];
    return r;
  }
}

export function renderDailyUI(daily, elements) {
  const { giftStatus, claimBtn, challengesEl } = elements;
  daily.refresh();

  if (daily.canClaimGift()) {
    giftStatus.textContent = 'Un coffre nordique vous attend !';
    claimBtn.disabled = false;
    claimBtn.textContent = 'Ouvrir le coffre';
  } else {
    giftStatus.textContent = 'Cadeau déjà réclamé — revenez demain !';
    claimBtn.disabled = true;
    claimBtn.textContent = 'Déjà ouvert';
  }

  challengesEl.innerHTML = '';
  for (const ch of daily.getChallenges()) {
    const pct = Math.min(100, (ch.progress / ch.target) * 100);
    const done = ch.progress >= ch.target;
    const card = document.createElement('div');
    card.className = 'challenge-card' + (ch.claimed ? ' done' : '');
    card.innerHTML = `
      <div>${ch.desc} — ${ch.progress}/${ch.target}</div>
      <div class="progress"><div class="progress-fill" style="width:${pct}%"></div></div>
      <div class="challenge-reward">Récompense : ${ch.reward} 🪙</div>
    `;
    if (done && !ch.claimed) {
      const btn = document.createElement('button');
      btn.className = 'btn-primary';
      btn.style.marginTop = '8px';
      btn.style.padding = '6px';
      btn.style.fontSize = '14px';
      btn.textContent = 'Réclamer';
      btn.onclick = () => {
        daily.claimChallenge(ch.id);
        renderDailyUI(daily, elements);
      };
      card.appendChild(btn);
    } else if (ch.claimed) {
      const span = document.createElement('span');
      span.style.color = '#b8ff00';
      span.textContent = ' ✓ Réclamé';
      card.appendChild(span);
    }
    challengesEl.appendChild(card);
  }
}
