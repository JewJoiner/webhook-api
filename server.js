// server.js - OPTIMIZED Discord Notifier with Tier-Based Delays
const express = require("express");
const fetch = require("node-fetch");
const app = express();
app.use(express.json({ limit: '10mb' }));

const PORT = process.env.PORT || 3000;

const AUTOJOINER_KEY = process.env.AUTOJOINER_KEY || "your-autojoiner-key-here";
const AUTOJOINER_BUFFER_CLEAN_SEC = 120;
const MAX_BUFFER_SIZE = 5000;

// TIER-BASED DELAYS (higher tier = faster)
const TIER_DELAYS = {
  "10m": 6000,   // 6 seconds for 10m (most common, slowest)
  "50m": 3000,   // 3 seconds for 50m
  "100m": 2000,  // 2 seconds for 100m
  "300m": 1000,  // 1 second for 300m
  "1b": 500,     // 0.5 seconds for 1b (rare, fastest)
  "highlight": 1500  // 1.5 seconds for highlights
};

const DEDUP_CACHE_SIZE = 10000;
const DEDUP_CACHE_TTL_MS = 900000;
const LOG_SEND_DELAY_MS = 3000;

const WEBHOOKS = {
  "10m": "https://discord.com/api/webhooks/1445565930104029205/k897On-Kq-djxkDsbYCL5YjXrSwaupxOzYEEFV6rMOL0CgzW-4VNa_zzSbqPFkLzfZmw",
  "50m": "https://discord.com/api/webhooks/1445565848973738086/ACqfk93B5u20N9stfnKaLns0eQhZ5LXkDYwCWeb0UYr9hvvFeAj6GwVYXeuTWfMFgIvr",
  "100m": "https://discord.com/api/webhooks/1445565737640136875/4OCEo_3LuuQf7JrqWSvNSEnHfjZ1PpisEV-v1M6qPifwxnCEAF5b84zbI5rlEZMVCdRB",
  "300m": "https://discord.com/api/webhooks/1445565671953010906/mfQb-npQF4az9t-Zb7CqHULcEUqvIvXSskQp7JYy4mKdFl3xicQkTgUJd5nnZ4w1uI9P",
  "1b": "https://discord.com/api/webhooks/1445565590508142733/Q9bBllVQZKREkpH9_t4YEwVrOgXwOzftXRDnwRXyIvWDyCX4GDedfmyU7nvmss1dN0lB"
};

const ROLE_MENTIONS = {
  "10m": process.env.ROLE_10M || "",
  "50m": process.env.ROLE_50M || "",
  "100m": process.env.ROLE_100M || "",
  "300m": process.env.ROLE_300M || "",
  "1b": process.env.ROLE_1B || ""
};

const HIGHLIGHT_WEBHOOK = "https://discord.com/api/webhooks/1445566011767259257/jupLICUBkOa6OkYF4TY_b7gZ47NuEmGpHnZVMdW9jw7lUivYQlpYH1LOColrpZBBpgTe";
const BOT_STATS_WEBHOOK = "https://discord.com/api/webhooks/1445616403087495302/gNtvYYzBSvouwV0D0oGa7gjGWhAcJ6QvEbgsS838oJ8wOvvwoQO46IgdCK3tGIUuiZ0f";
const BOT_STATS_INTERVAL_MS = 60000;

const PRIORITY_NAMES = new Set([
  "La Taco Combinasion","La Secret Combinasion","Tang Tang Keletang",
  "Chipso and Queso","Garama and Madundung","La Casa Boo","Tictac Sahur",
  "Spooky and Pumpky","Dragon Cannelloni","Meowl","Strawberry Elephant",
  "Burguro And Fryuro","Ketchuru and Musturu","La Supreme Combinasion",
  "Ketupat Kepat","Capitano Moby","Headless Horseman","Money Money Puggy",
  "Spaghetti Tualetti","Nuclearo Dinossauro","Tralaledon","Los Hotspotsitos",
  "Chillin Chili","Los Primos","Los Tacoritas","Los Spaghettis",
  "Fragrama and Chocrama","Celularcini Viciosini",
  "Los Puggies","La Ginger Sekolah","Dragon Gingerini","Reinito Sleighito",
  "Cooki and Milki","Festive 67","Swaggy Bros","Lavadorito Spinito"
]);

const HIGHLIGHT_PRIORITY_NAMES = new Set([
  "La Taco Combinasion","La Secret Combinasion","Tang Tang Keletang",
  "Chipso and Queso","Garama and Madundung","Garama And Madundung","La Casa Boo","Tictac Sahur",
  "Spooky and Pumpky","Dragon Cannelloni","Meowl","Strawberry Elephant",
  "Burguro And Fryuro","Ketchuru and Musturu","La Supreme Combinasion",
  "Ketupat Kepat","Capitano Moby","Headless Horseman","Money Money Puggy",
  "Spaghetti Tualetti","Nuclearo Dinossauro","Tralaledon","Los Hotspotsitos",
  "Chillin Chili","Los Primos","Los Tacoritas","Los Spaghettis",
  "Fragrama and Chocrama","Celularcini Viciosini",
  "Los Puggies","La Ginger Sekolah","Dragon Gingerini","Reinito Sleighito",
  "Cooki and Milki","Festive 67","Swaggy Bros","Lavadorito Spinito"
]);

// THUMBNAILS
const BRAINROT_THUMBNAILS = {
  "Strawberry Elephant": "https://static.wikia.nocookie.net/stealabr/images/5/58/Strawberryelephant.png",
  "Meowl": "https://static.wikia.nocookie.net/stealabr/images/b/b8/Clear_background_clear_meowl_image.png",
  "Dragon Cannelloni": "https://static.wikia.nocookie.net/stealabr/images/0/02/Dragoncanneloni.png",
  "Garama and Madundung": "https://static.wikia.nocookie.net/stealabr/images/e/ee/Garamadundung.png",
  "Burguro And Fryuro": "https://static.wikia.nocookie.net/stealabr/images/6/65/Burguro-And-Fryuro.png",
  "La Secret Combinasion": "https://static.wikia.nocookie.net/stealabr/images/f/f2/Lasecretcombinasion.png",
  "Tang Tang Keletang": "https://static.wikia.nocookie.net/stealabr/images/c/ce/TangTangVfx.png",
  "Tictac Sahur": "https://static.wikia.nocookie.net/stealabr/images/6/6f/Time_moving_slow.png",
  "Chipso and Queso": "https://static.wikia.nocookie.net/stealabr/images/f/f8/Chipsoqueso.png",
  "Spooky and Pumpky": "https://static.wikia.nocookie.net/stealabr/images/d/d6/Spookypumpky.png",
  "Nuclearo Dinossauro": "https://media.discordapp.net/attachments/1449486788128280838/1452521421501759689/latest.png?ex=694a1d7d&is=6948cbfd&hm=af3b8336714d7d1c10a83baaea36cd6ba4d57e1dc6be5cb0a09e763b9c861881&=&format=webp&quality=lossless",
  "Spaghetti Tualetti": "https://static.wikia.nocookie.net/stealabr/images/b/b8/Spaghettitualetti.png",
  "Ketchuru and Musturu": "https://static.wikia.nocookie.net/stealabr/images/1/14/Ketchuru.png",
  "Ketupat Kepat": "https://static.wikia.nocookie.net/stealabr/images/a/ac/KetupatKepat.png",
  "La Casa Boo": "https://static.wikia.nocookie.net/stealabr/images/d/de/Casa_Booo.png",
  "Money Money Puggy": "https://static.wikia.nocookie.net/stealabr/images/0/09/Money_money_puggy.png",
  "Headless Horseman": "https://static.wikia.nocookie.net/stealabr/images/f/f3/Headlesshorsemancool.png",
  "La Supreme Combinasion": "https://static.wikia.nocookie.net/stealabr/images/5/52/SupremeCombinasion.png",
  "La Taco Combinasion": "https://cdn.discordapp.com/attachments/1434317271949639842/1434833778580131925/Latacocombi.webp",
  "Chillin Chili": "https://cdn.discordapp.com/attachments/1434317271949639842/1434834419570577408/Chilin.png",
  "Tralaledon": "https://cdn.discordapp.com/attachments/1434317271949639842/1434834728451571733/Brr_Brr_Patapem.webp",
  "Eviledon": "https://cdn.discordapp.com/attachments/1434317271949639842/1434834937302880256/Eviledonn.png",
  "Esok Sekolah": "https://cdn.discordapp.com/attachments/1434317271949639842/1434835137278906368/EsokSekolah2.png",
  "Celularcini Viciosini": "https://cdn.discordapp.com/attachments/1434317271949639842/1434835501969313873/DO_NOT_GRAB_MY_PHONE212121.webp",
  "La Spooky Grande": "https://cdn.discordapp.com/attachments/1434317271949639842/1434835711395106876/Spooky_Grande.png",
  "Los Spooky Combinasionas": "https://cdn.discordapp.com/attachments/1434317271949639842/1434835980044468275/Lospookycombi.webp",
  "Los 67": "https://cdn.discordapp.com/attachments/1434317271949639842/1434836206155468800/Los-67.png",
  "Los Bros": "https://static.wikia.nocookie.net/stealabr/images/5/53/BROOOOOOOO.png",
  "Los Combinasionas": "https://static.wikia.nocookie.net/stealabr/images/3/36/Stop_taking_my_chips_im_just_a_baybeh.png",
  "Chicleteira Bicicleteira": "https://static.wikia.nocookie.net/stealabr/images/5/5a/Chicleteira.png",
  "Los Primos": "https://static.wikia.nocookie.net/stealabr/images/9/96/LosPrimos.png",
  "Las Sis": "https://static.wikia.nocookie.net/stealabr/images/e/e8/Las_Sis.png",
  "67": "https://static.wikia.nocookie.net/stealabr/images/8/83/BOIIIIIII_SIX_SEVEN_%F0%9F%98%82%F0%9F%98%82%F0%9F%98%82%F0%9F%98%82%F0%9F%98%82%F0%9F%98%82%F0%9F%98%82%F0%9F%98%82%F0%9F%98%82%F0%9F%98%82.png",
  "Los Nooo My Hotpotsitos": "https://static.wikia.nocookie.net/stealabr/images/c/cb/LosNooMyHotspotsitos.png",
  "Mieteteira Bicicleteira": "https://static.wikia.nocookie.net/stealabr/images/6/6d/24_sin_t%C3%ADtulo_20251023155436.png",
  "Los Mobilis": "https://static.wikia.nocookie.net/stealabr/images/2/27/Losmobil.png",
  "La Grande Combinasion": "https://static.wikia.nocookie.net/stealabr/images/d/d8/Carti.png",
  "Orcaledon": "https://static.wikia.nocookie.net/stealabr/images/a/a6/Orcaledon.png",
  "Los Tacoritas": "https://static.wikia.nocookie.net/stealabr/images/4/40/My_kids_will_also_rob_you.png",
  "Los Chicleteiras": "https://static.wikia.nocookie.net/stealabr/images/5/5a/Los_ditos.png",
  "W or L": "https://static.wikia.nocookie.net/stealabr/images/2/28/Win_Or_Lose.png",
  "Los Hotspotsitos": "https://static.wikia.nocookie.net/stealabr/images/6/69/Loshotspotsitos.png",
  "Los Spaghettis": "https://static.wikia.nocookie.net/stealabr/images/d/db/LosSpaghettis.png",
  "Tacorita Bicicleta": "https://static.wikia.nocookie.net/stealabr/images/1/14/Gonna_rob_you_twin.png",
  "Los Puggies": "https://static.wikia.nocookie.net/stealabr/images/c/c8/LosPuggies2.png",
  "Fragrama and Chocrama": "https://static.wikia.nocookie.net/stealabr/images/5/56/Fragrama.png",
  "Swag Soda": "https://static.wikia.nocookie.net/stealabr/images/9/9f/Swag_Soda.png",
  "Lavadorito Spinito": "https://static.wikia.nocookie.net/stealabr/images/f/ff/Lavadorito_Spinito.png",
  "Capitano Moby": "https://static.wikia.nocookie.net/stealabr/images/e/ef/Moby.png",
  "La Ginger Sekolah": "https://media.discordapp.net/attachments/1426979768649388093/1452514349058101289/latest.png?ex=694a16e7&is=6948c567&hm=3023d14a93ec1ae903686bba4c305dd33aac548eb6319dec61f1c0f43d4a02ac&=&format=webp&quality=lossless",
  "Dragon Gingerini": "https://media.discordapp.net/attachments/1449486788128280838/1452517657814503424/latest.png?ex=694a19fc&is=6948c87c&hm=41563d00ff9d156fddd4e44fc190ca9047be4b286aa3e99df14c3a126a56b9f4&=&format=webp&quality=lossless",
  "Los 25": "https://media.discordapp.net/attachments/1449486788128280838/1452518806013345792/latest.png?ex=694a1b0d&is=6948c98d&hm=b91e714cf8f990ee564401d0afc25c479d86cba5afa0d32061140dab1fd45e27&=&format=webp&quality=lossless",
  "Reinito Sleighito": "https://media.discordapp.net/attachments/1449486788128280838/1452519184369057938/1000.png?ex=694a1b68&is=6948c9e8&hm=2dd1c6e1b2acc4cbaa3f2aedfa329808124c83ec4b11ae5237916431626f72eb&=&format=webp&quality=lossless",
  "Festive 67": "https://media.discordapp.net/attachments/1449486788128280838/1452519495049678899/latest.png?ex=694a1bb2&is=6948ca32&hm=b9f36f1721a57b44f83c3e7cbab63069e5384a798de10aeee9a07a3ee8b55356&=&format=webp&quality=lossless",
  "Swaggy Bros": "https://media.discordapp.net/attachments/1449486788128280838/1452519895639265291/1000.png?ex=694a1c11&is=6948ca91&hm=90d8e2d884ff371f54c5714ca5c36d6c94560856faf8d47822f48ae801a06e5b&=&format=webp&quality=lossless",
  "Cooki and Milki": "https://media.discordapp.net/attachments/1449486788128280838/1452520170890330133/latest.png?ex=694a1c53&is=6948cad3&hm=436604c62e8385f09cc2ed7c59ebbffdd2c991bd73d9ce3a89987eb0b375a834&=&format=webp&quality=lossless"
};

class LRUCache {
  constructor(maxSize, ttlMs) {
    this.maxSize = maxSize;
    this.ttlMs = ttlMs;
    this.cache = new Map();
  }

  has(key) {
    const entry = this.cache.get(key);
    if (!entry) return false;
    if (Date.now() > entry.expiry) {
      this.cache.delete(key);
      return false;
    }
    this.cache.delete(key);
    this.cache.set(key, entry);
    return true;
  }

  add(key) {
    if (this.cache.size >= this.maxSize) {
      const firstKey = this.cache.keys().next().value;
      this.cache.delete(firstKey);
    }
    this.cache.set(key, { expiry: Date.now() + this.ttlMs });
  }

  size() {
    return this.cache.size;
  }

  clear() {
    this.cache.clear();
  }
}

const sentMessages = new LRUCache(DEDUP_CACHE_SIZE, DEDUP_CACHE_TTL_MS);
const serverBuffers = new Map();
const autoJoinerServers = [];

// Separate queues per tier for better rate limit handling
const webhookQueues = {
  "10m": [],
  "50m": [],
  "100m": [],
  "300m": [],
  "1b": [],
  "highlight": []
};

const queueProcessing = {
  "10m": false,
  "50m": false,
  "100m": false,
  "300m": false,
  "1b": false,
  "highlight": false
};

const scriptUsers = new Map();
const SCRIPT_USER_TIMEOUT_MS = 30000;

const activeBots = new Map();
const BOT_ACTIVE_TIMEOUT_MS = 120000;

function trackBot(botId) {
  if (!botId || botId === "Unknown") return;
  activeBots.set(botId, {
    lastSeen: Date.now(),
    name: botId
  });
}

function getActiveBotCount() {
  const now = Date.now();
  let count = 0;
  for (const [botId, data] of activeBots.entries()) {
    if (now - data.lastSeen < BOT_ACTIVE_TIMEOUT_MS) {
      count++;
    } else {
      activeBots.delete(botId);
    }
  }
  return count;
}

function getActiveBotsList() {
  const now = Date.now();
  const active = [];
  for (const [botId, data] of activeBots.entries()) {
    if (now - data.lastSeen < BOT_ACTIVE_TIMEOUT_MS) {
      active.push(botId);
    }
  }
  return active;
}

function getTierFromValue(value) {
  if (value >= 1_000_000_000) return "1b";
  if (value >= 300_000_000) return "300m";
  if (value >= 100_000_000) return "100m";
  if (value >= 50_000_000) return "50m";
  if (value >= 10_000_000) return "10m";
  return null;
}

function getPriorityBrainrot(brainrots) {
  if (!brainrots?.length) return null;
  const priority = brainrots
    .filter(b => PRIORITY_NAMES.has(b.name))
    .sort((a, b) => b.value - a.value);
  return priority[0] || null;
}

function getEmbedColor(tier) {
  const colors = {
    "1b": 0x800080,
    "300m": 0xFF0000,
    "100m": 0xFF4500,
    "50m": 0xFFA500,
    "10m": 0xFFFF00
  };
  return colors[tier] || 0xFFFF00;
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Process each tier queue separately
async function processQueueForTier(tier) {
  const queue = webhookQueues[tier];
  if (queueProcessing[tier] || queue.length === 0) return;
  
  queueProcessing[tier] = true;
  const delay = TIER_DELAYS[tier] || 2000;
  
  while (queue.length > 0) {
    const { webhook, content, embed, key } = queue.shift();
    
    try {
      const resp = await fetch(webhook, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: content || " ", embeds: [embed] })
      });
      
      if (resp.status === 429) {
        queue.unshift({ webhook, content, embed, key });
        const retryAfter = parseInt(resp.headers.get('retry-after') || '10') * 1000;
        console.log(`⏳ [${tier}] Rate limited, waiting ${retryAfter}ms`);
        await sleep(retryAfter + 1000);
      } else {
        console.log(`✅ [${tier}] Sent: ${embed.title?.slice(0, 50)}`);
      }
    } catch (err) {
      console.error(`❌ [${tier}] Webhook error:`, err.message);
    }
    
    await sleep(delay);
  }
  
  queueProcessing[tier] = false;
}

function queueWebhook(tier, webhook, content, embed, uniqueKey) {
  if (uniqueKey && sentMessages.has(uniqueKey)) {
    return;
  }
  if (uniqueKey) sentMessages.add(uniqueKey);
  
  const queueTier = tier || "10m";
  webhookQueues[queueTier].push({ webhook, content, embed, key: uniqueKey });
  processQueueForTier(queueTier);
}

// Buffer processor
setInterval(() => {
  for (const [jobId, buffer] of serverBuffers.entries()) {
    if (!buffer?.length) continue;
    
    buffer.sort((a, b) => b.value - a.value);
    
    const topValue = buffer[0].value;
    const targetTier = getTierFromValue(topValue);
    if (!targetTier) continue;
    
    const filtered = buffer.filter(b => b.value >= 10_000_000);
    if (!filtered.length) continue;
    
    const topItem = filtered[0];
    
    const formatMoney = (val) => {
      if (val >= 1_000_000_000) return `$${(val / 1_000_000_000).toFixed(1)}B/s`;
      if (val >= 1_000_000) return `$${Math.round(val / 1_000_000)}M/s`;
      return `$${Math.round(val / 1000)}K/s`;
    };
    
    const others = filtered
      .filter(b => b.name !== topItem.name || b.gen !== topItem.gen)
      .slice(0, 5)
      .map(b => `${b.name}: ${formatMoney(b.value)}`)
      .join('\n');
    
    let tierLabel = "10M+";
    if (topValue >= 1_000_000_000) tierLabel = "1B+";
    else if (topValue >= 300_000_000) tierLabel = "300M+";
    else if (topValue >= 100_000_000) tierLabel = "100M+";
    else if (topValue >= 50_000_000) tierLabel = "50M+";
    
    const detectedBy = topItem.botId || "Unknown";
    
    // Get thumbnail for top item
    const thumbnail = BRAINROT_THUMBNAILS[topItem.name];
    
    const embed = {
      title: `Xen Notifier | ${tierLabel}`,
      color: getEmbedColor(targetTier),
      fields: [
        { name: "Name", value: topItem.name, inline: true },
        { name: "Money/sec", value: formatMoney(topItem.value), inline: true },
        { name: "Players", value: `${buffer[0].players}/8`, inline: true },
        { name: "Job ID", value: jobId, inline: false },
        {
          name: "Join Script",
          value: `\`\`\`lua\ngame:GetService("TeleportService"):TeleportToPlaceInstance(109983668079237,"${jobId}",game.Players.LocalPlayer)\`\`\``,
          inline: false
        }
      ],
      footer: { text: `Bot ${detectedBy} scanning • Xen Notifier` },
      timestamp: new Date().toISOString()
    };
    
    // Add thumbnail if available
    if (thumbnail) {
      embed.thumbnail = { url: thumbnail };
    }
    
    if (others) {
      embed.fields.push({
        name: "Others",
        value: `\`\`\`\n${others}\`\`\``,
        inline: false
      });
    }
    
    const namesKey = filtered.map(b => `${b.name}-${b.gen}`).sort().join("_").slice(0, 100);
    const key = `main_${jobId}_${targetTier}_${namesKey}`;
    
    setTimeout(() => {
      if (WEBHOOKS[targetTier]) {
        queueWebhook(targetTier, WEBHOOKS[targetTier], ROLE_MENTIONS[targetTier], embed, key);
      }
      
      // ONLY send to highlights if it's a priority item
      const hasHighlightPriority = filtered.some(b => HIGHLIGHT_PRIORITY_NAMES.has(b.name));
      
      if (HIGHLIGHT_WEBHOOK && hasHighlightPriority) {
        const highlightFields = [
          { name: "Name", value: topItem.name, inline: true },
          { name: "Money/sec", value: formatMoney(topItem.value), inline: true },
          { name: "Players", value: `${buffer[0].players}/8`, inline: true }
        ];
        
        if (others) {
          highlightFields.push({
            name: "Others",
            value: `\`\`\`\n${others}\`\`\``,
            inline: false
          });
        }
        
        const highlightEmbed = {
          title: `Xen Notifier | Priority`,
          color: 0xFF00FF,
          fields: highlightFields,
          footer: { text: `Bot ${detectedBy} scanning • Xen Notifier` },
          timestamp: new Date().toISOString()
        };
        
        // Add thumbnail to highlight embed too
        if (thumbnail) {
          highlightEmbed.thumbnail = { url: thumbnail };
        }
        
        queueWebhook("highlight", HIGHLIGHT_WEBHOOK, "", highlightEmbed, `highlight_${key}`);
      }
    }, LOG_SEND_DELAY_MS);
    
    serverBuffers.delete(jobId);
  }
}, 500);

// AutoJoiner cleanup
setInterval(() => {
  autoJoinerServers.length = 0;
  console.log("🧹 AutoJoiner buffer cleared");
}, AUTOJOINER_BUFFER_CLEAN_SEC * 1000);

// Bot stats
let lastBotStatsMessageId = null;

async function sendBotStats() {
  if (!BOT_STATS_WEBHOOK) return;
  
  const botCount = getActiveBotCount();
  const botList = getActiveBotsList();
  
  const embed = {
    title: "🤖 Xen Notifier | Bot Status",
    color: botCount > 0 ? 0x00FF00 : 0xFF0000,
    fields: [
      { name: "Active Bots", value: `**${botCount}** bots scanning`, inline: true },
      { name: "Status", value: botCount > 0 ? "🟢 Online" : "🔴 No bots active", inline: true },
      { 
        name: "Queue Sizes", 
        value: `10m: ${webhookQueues["10m"].length} | 50m: ${webhookQueues["50m"].length} | 100m: ${webhookQueues["100m"].length} | 300m: ${webhookQueues["300m"].length} | 1b: ${webhookQueues["1b"].length}`,
        inline: false 
      }
    ],
    footer: { text: "Updates every 60 seconds • Xen Notifier" },
    timestamp: new Date().toISOString()
  };
  
  if (botList.length > 0 && botList.length <= 20) {
    embed.fields.push({
      name: "Bot Names",
      value: `\`\`\`\n${botList.join(', ')}\`\`\``,
      inline: false
    });
  } else if (botList.length > 20) {
    embed.fields.push({
      name: "Bot Names",
      value: `\`\`\`\n${botList.slice(0, 20).join(', ')}... and ${botList.length - 20} more\`\`\``,
      inline: false
    });
  }
  
  try {
    if (lastBotStatsMessageId) {
      try {
        await fetch(`${BOT_STATS_WEBHOOK}/messages/${lastBotStatsMessageId}`, { method: "DELETE" });
      } catch (e) {}
    }
    
    const resp = await fetch(`${BOT_STATS_WEBHOOK}?wait=true`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ embeds: [embed] })
    });
    
    if (resp.ok) {
      const data = await resp.json();
      lastBotStatsMessageId = data.id;
      console.log(`📊 Bot stats sent: ${botCount} active bots`);
    }
  } catch (err) {
    console.error("Bot stats error:", err.message);
  }
}

setTimeout(sendBotStats, 5000);
setInterval(sendBotStats, BOT_STATS_INTERVAL_MS);

// ENDPOINTS
app.post("/add-server", (req, res) => {
  try {
    const { jobId, players, brainrots, timestamp, botId } = req.body;
    
    if (botId) trackBot(botId);
    
    if (!jobId || !brainrots?.length) {
      return res.status(400).json({ error: "Missing jobId or brainrots" });
    }
    
    if (!serverBuffers.has(jobId)) {
      serverBuffers.set(jobId, []);
    }
    
    const buffer = serverBuffers.get(jobId);
    
    for (const b of brainrots) {
      const value = b.value || 0;
      
      buffer.push({
        serverId: jobId,
        name: b.name,
        gen: b.gen,
        value: value,
        players: players || 0,
        timestamp: timestamp || Math.floor(Date.now() / 1000),
        botId: botId || b.botId || "Unknown"
      });
      
      if (value >= 10_000_000 && autoJoinerServers.length < MAX_BUFFER_SIZE) {
        autoJoinerServers.push({
          jobId,
          numericMPS: value,
          name: b.name,
          gen: b.gen,
          players: players || 0,
          detectedAt: new Date().toISOString()
        });
      }
    }
    
    console.log(`📩 ${jobId} | ${brainrots.length} brainrots | ${players} players`);
    res.sendStatus(200);
    
  } catch (err) {
    console.error("add-server error:", err);
    res.sendStatus(500);
  }
});

app.get("/autojoiner", (req, res) => {
  const sorted = [...autoJoinerServers].sort((a, b) => b.numericMPS - a.numericMPS);
  res.json(sorted.slice(0, 100));
});

app.get("/get-server", (req, res) => {
  if (!autoJoinerServers.length) {
    return res.status(404).json({ error: "No servers available" });
  }
  autoJoinerServers.sort((a, b) => b.numericMPS - a.numericMPS);
  const server = autoJoinerServers.shift();
  res.json(server);
});

app.get("/get-servers", (req, res) => {
  const sorted = [...autoJoinerServers].sort((a, b) => b.numericMPS - a.numericMPS);
  res.json({
    job_ids: sorted.slice(0, 50).map(e => ({
      jobId: e.jobId,
      name: e.name,
      ms: e.gen,
      players: e.players,
      value: e.numericMPS
    }))
  });
});

app.get("/status", (req, res) => {
  let totalScriptUsers = 0;
  for (const users of scriptUsers.values()) {
    totalScriptUsers += users.size;
  }
  
  res.json({
    serverBuffers: serverBuffers.size,
    webhookQueues: {
      "10m": webhookQueues["10m"].length,
      "50m": webhookQueues["50m"].length,
      "100m": webhookQueues["100m"].length,
      "300m": webhookQueues["300m"].length,
      "1b": webhookQueues["1b"].length,
      "highlight": webhookQueues["highlight"].length
    },
    autoJoinerBuffered: autoJoinerServers.length,
    dedupCacheSize: sentMessages.size(),
    activeBotsCount: getActiveBotCount(),
    activeBots: getActiveBotsList(),
    scriptUsersCount: totalScriptUsers
  });
});

app.get("/bots", (req, res) => {
  res.json({
    count: getActiveBotCount(),
    bots: getActiveBotsList(),
    timeout: BOT_ACTIVE_TIMEOUT_MS / 1000 + " seconds"
  });
});

app.get("/bots/ping", async (req, res) => {
  await sendBotStats();
  res.json({ sent: true, count: getActiveBotCount() });
});

app.post("/add-pool", (req, res) => {
  const data = req.body;
  if (!data?.servers?.length) {
    return res.status(400).json({ error: "Missing 'servers' array" });
  }
  
  let added = 0;
  const existingIds = new Set(autoJoinerServers.map(s => s.jobId));
  
  for (const jobId of data.servers) {
    if (jobId && !existingIds.has(jobId) && autoJoinerServers.length < MAX_BUFFER_SIZE) {
      autoJoinerServers.push({
        jobId,
        numericMPS: 0,
        name: null,
        gen: null,
        players: 0,
        detectedAt: new Date().toISOString()
      });
      existingIds.add(jobId);
      added++;
    }
  }
  
  res.json({ added });
});

app.get("/health", (req, res) => {
  res.json({ status: "ok", timestamp: Date.now() });
});

app.post("/heartbeat", (req, res) => {
  const { botId } = req.body;
  if (botId) {
    trackBot(botId);
    res.json({ tracked: true, activeBots: getActiveBotCount() });
  } else {
    res.status(400).json({ error: "Missing botId" });
  }
});

app.get("/heartbeat/:botId", (req, res) => {
  const botId = req.params.botId;
  if (botId) {
    trackBot(botId);
    res.json({ tracked: true, activeBots: getActiveBotCount() });
  } else {
    res.status(400).json({ error: "Missing botId" });
  }
});

function cleanupScriptUsers() {
  const now = Date.now();
  for (const [jobId, users] of scriptUsers.entries()) {
    for (const [userId, data] of users.entries()) {
      if (now - data.timestamp > SCRIPT_USER_TIMEOUT_MS) {
        users.delete(userId);
      }
    }
    if (users.size === 0) {
      scriptUsers.delete(jobId);
    }
  }
}

app.post("/register-user", (req, res) => {
  const { userId, username, jobId } = req.body;
  if (!userId || !jobId) {
    return res.status(400).json({ error: "Missing userId or jobId" });
  }
  
  if (!scriptUsers.has(jobId)) {
    scriptUsers.set(jobId, new Map());
  }
  
  scriptUsers.get(jobId).set(String(userId), {
    username: username || "Unknown",
    timestamp: Date.now()
  });
  
  if (username) trackBot(username);
  
  res.json({ registered: true });
});

app.get("/script-users", (req, res) => {
  const jobId = req.query.jobId;
  if (!jobId) {
    return res.status(400).json({ error: "Missing jobId" });
  }
  
  cleanupScriptUsers();
  
  const users = scriptUsers.get(jobId);
  if (!users || users.size === 0) {
    return res.json([]);
  }
  
  const userIds = Array.from(users.keys()).map(id => parseInt(id));
  res.json(userIds);
});

app.post("/unregister-user", (req, res) => {
  const { userId, jobId } = req.body;
  if (!userId || !jobId) {
    return res.status(400).json({ error: "Missing userId or jobId" });
  }
  
  const users = scriptUsers.get(jobId);
  if (users) {
    users.delete(String(userId));
    if (users.size === 0) {
      scriptUsers.delete(jobId);
    }
  }
  
  res.json({ unregistered: true });
});

setInterval(cleanupScriptUsers, 15000);

app.listen(PORT, () => {
  console.log(`✅ Xen Notifier running on port ${PORT}`);
  console.log(`⏱️ Delays: 10m=${TIER_DELAYS["10m"]}ms | 50m=${TIER_DELAYS["50m"]}ms | 100m=${TIER_DELAYS["100m"]}ms | 300m=${TIER_DELAYS["300m"]}ms | 1b=${TIER_DELAYS["1b"]}ms`);
});
