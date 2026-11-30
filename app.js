(() => {
  "use strict";
  const data = window.EQUIPMENT_DATA;
  const meltData = window.MELT_OUTCOMES;
  const $ = id => document.getElementById(id);
  const posNames = ["武器", "衣服", "腰带", "鞋子", "项链", "护符", "手镯", "戒指"];
  const attrNames = {1:"气血",2:"攻击",3:"防御",5:"内力",8:"聚气",11:"御剑攻击",12:"耍刀攻击",13:"拳掌攻击",14:"奇门攻击",31:"暴击率",32:"暴抗率",33:"暴击增伤",34:"暴伤减免"};
  const percentTypes = new Set([31,32,33,34]);
  let star = 5;
  let pos = 1;
  let gear = null;
  let baseValues = [];
  let extraValues = [];

  function isPercent(a) { return percentTypes.has(a.type); }
  function displayed(n, a) { return isPercent(a) ? n / 100 : n; }
  function raw(n, a) { return Math.round(Number(n) * (isPercent(a) ? 100 : 1)); }
  function fmt(n, a) { return isPercent(a) ? (n / 100).toFixed(2) + "%" : n.toLocaleString("zh-CN"); }
  function esc(s) { return String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]); }

  function renderPositions() {
    $("positions").innerHTML = posNames.map((name, i) => `<button type="button" class="${pos === i+1 ? "active" : ""}" data-pos="${i+1}">${name}</button>`).join("");
    $("positions").querySelectorAll("button").forEach(b => b.addEventListener("click", () => { pos = Number(b.dataset.pos); renderPositions(); renderGearChoices(); }));
  }

  function renderTiers() {
    $("tiers").innerHTML = [1,2,3,4,5].map(n => `<button type="button" class="${star === n ? "active" : ""}" data-star="${n}">${n} 阶</button>`).join("");
    $("tiers").querySelectorAll("button").forEach(b => b.addEventListener("click", () => {
      star = Number(b.dataset.star);
      renderTiers();
      updateTierView();
      renderGearChoices();
    }));
  }

  function updateTierView() {
    const isFive = star === 5;
    $("score-card").hidden = !isFive;
    $("forecast-card").hidden = !isFive;
    $("base-head").hidden = !isFive;
    $("base-fields").hidden = !isFive;
    $("extra-fields").hidden = !isFive;
    $("extra-head-note").hidden = !isFive;
    $("hero-intro").textContent = isFive
      ? "选装备，填入属性数值与效果，即时查看评分和回收材料。"
      : "选装备、附加属性条数与已有效果，查看灵锻和重铸概率。";
    document.querySelector(".layout").classList.toggle("probability-only", !isFive);
  }

  function renderGearChoices() {
    const candidates = data.gear.filter(g => g.star === star && g.pos === pos);
    $("gear").innerHTML = candidates.map(g => `<option value="${g.id}">${esc(g.name)}</option>`).join("");
    selectGear(candidates[0]);
  }

  function selectGear(g) {
    gear = g;
    baseValues = g.base.map(a => a.min);
    extraValues = g.extra.map(a => a.min);
    $("count").value = 0;
    renderFields();
    renderEffects();
    calculate();
  }

  function attrField(a, i, kind, value) {
    const max = displayed(a.max, a);
    const shown = displayed(value, a);
    const pct = isPercent(a);
    return `<div class="attr-row" data-kind="${kind}" data-index="${i}">
      <div class="attr-top"><span class="attr-name">${i+1}. ${esc(attrNames[a.type] || `属性 ${a.type}`)}</span><span class="attr-hint">评分满值 ${fmt(a.max,a)}</span></div>
      <div class="attr-controls"><input type="range" min="0" max="${max}" step="${pct ? .01 : 1}" value="${shown}" aria-label="${esc(attrNames[a.type] || '属性')}滑杆">
      <div class="num-wrap ${pct ? 'percent' : ''}"><input type="number" min="0" max="${max}" step="${pct ? .01 : 1}" value="${shown}" aria-label="${esc(attrNames[a.type] || '属性')}数值"></div></div>
    </div>`;
  }

  function bindFields(container) {
    container.querySelectorAll(".attr-row").forEach(row => {
      const kind = row.dataset.kind, i = Number(row.dataset.index);
      const a = kind === "base" ? gear.base[i] : gear.extra[i];
      const arr = kind === "base" ? baseValues : extraValues;
      const slider = row.querySelector('input[type="range"]');
      const number = row.querySelector('input[type="number"]');
      function update(source) {
        const val = Math.min(a.max, Math.max(0, raw(source.value || 0, a)));
        arr[i] = val;
        slider.value = displayed(val, a);
        if (source === slider || document.activeElement !== number) number.value = displayed(val, a);
        calculate();
      }
      slider.addEventListener("input", () => update(slider));
      number.addEventListener("input", () => update(number));
      number.addEventListener("change", () => { number.value = displayed(arr[i], a); });
    });
  }

  function renderFields() {
    const count = Number($("count").value);
    $("count-display").textContent = count;
    $("base-fields").innerHTML = gear.base.map((a,i) => attrField(a,i,"base",baseValues[i])).join("");
    $("extra-fields").innerHTML = gear.extra.slice(0,count).map((a,i) => attrField(a,i,"extra",extraValues[i])).join("");
    bindFields($("base-fields"));
    bindFields($("extra-fields"));
  }

  function effectOptions(kind) {
    const count = Number($("count").value);
    const groupId = kind === "special" ? gear.spGroup : gear.powGroup;
    const group = kind === "special" ? data.spGroups[groupId] : data.powGroups[groupId];
    const effects = kind === "special" ? data.special : data.power;
    const ids = (group && group[count]) || [];
    return ids.filter(id => effects[id]).sort((a,b) => effects[a].name.localeCompare(effects[b].name,"zh-CN"));
  }

  function renderEffects() {
    for (const kind of ["special","power"]) {
      const select = $(kind);
      const previous = Number(select.value || 0);
      const effects = kind === "special" ? data.special : data.power;
      const ids = effectOptions(kind);
      select.innerHTML = `<option value="0">无（0 分）</option>` + ids.map(id => `<option value="${id}">${esc(effects[id].name)} · ${effects[id].point} 分</option>`).join("");
      if (ids.includes(previous)) select.value = String(previous);
    }
    calculate();
  }

  function calculate() {
    if (!gear) return;
    const count = Number($("count").value);
    if (star !== 5) {
      renderForge(count);
      return;
    }
    const base = Math.floor(gear.base.reduce((sum,a,i) => sum + baseValues[i] / a.max * 50, 0) + .5);
    const extra = Math.floor(gear.extra.slice(0,count).reduce((sum,a,i) => sum + extraValues[i] / a.max * 50, 0) + .5);
    const special = data.special[$("special").value]?.point || 0;
    const power = data.power[$("power").value]?.point || 0;
    const score = base + extra + special + power;
    $("score").textContent = score;
    $("base-score").textContent = base;
    $("extra-score").textContent = extra;
    $("special-score").textContent = special;
    $("power-score").textContent = power;
    $("score-fill").style.width = `${Math.min(score/10,100)}%`;
    const grade = score >= 500 ? ["红色评分","#b84e57","#fcecef","#f2cbd1"] : score >= 430 ? ["金色评分","#9a7022","#fff6e2","#ead8a9"] : score >= 350 ? ["紫色评分","#8059a6","#f4ecfb","#dfcbed"] : score >= 250 ? ["蓝色评分","#286fb9","#eaf2ff","#c9dcf5"] : ["绿色评分","#2f7d50","#eaf6ee","#cfe5d7"];
    $("grade").textContent = grade[0];
    $("grade").style.color = grade[1];
    $("grade").style.background = grade[2];
    $("score-fill").style.background = grade[1];
    const stones = score >= 500 ? 135 : score >= 430 ? 45 : score >= 350 ? 15 : score >= 250 ? 5 : 0;
    const reward = $("reward");
    reward.style.setProperty("--reward-bg", grade[2]);
    reward.style.setProperty("--reward-accent", grade[1]);
    reward.style.setProperty("--reward-border", grade[3]);
    reward.innerHTML = stones ? `<small>铁匠铺 · 合铸分解</small><strong>${stones} 颗合铸石·${posNames[pos-1]}</strong>` : `<small>未达到合铸分解门槛（250 分）</small><strong>当铺回收：10 颗强化石</strong>`;
    renderMelt(count, stones);
    renderForge(count);
  }

  function percent(rate) {
    const value = rate * 100;
    if (value === 0) return "0%";
    return value > 0 && value < .0001 ? "<0.0001%" : `${value.toFixed(value < .1 ? 4 : 3)}%`;
  }

  function forgeCandidates(kind, currentId, count) {
    const groupId = kind === "special" ? gear.spGroup : gear.powGroup;
    const weights = kind === "special" ? data.spWeights : data.powWeights;
    return (weights[groupId]?.[count] || []).filter(([id, rate]) => id !== 0 && id !== currentId && rate > 0);
  }

  function effectOddsList(title, candidates, effects, total, matches) {
    const rows = candidates.filter(([id]) => matches(effects[id]))
      .sort((a, b) => b[1] - a[1] || effects[a[0]].name.localeCompare(effects[b[0]].name, "zh-CN"));
    return `<div class="forge-category"><h4>${title}</h4>${rows.length
      ? rows.map(([id, rate]) => `<div class="forge-outcome"><span>${esc(effects[id].name)}<small>rate ${rate}</small></span><strong>${percent(rate / total)}</strong></div>`).join("")
      : '<p class="forge-detail">当前装备和条数没有此类候选效果。</p>'}</div>`;
  }

  function renderForge(count) {
    const specialId = Number($("special").value);
    const powerId = Number($("power").value);
    const panel = $("spirit-panel");
    panel.hidden = !specialId && !powerId;
    if (!panel.hidden) {
      const parts = [];
      if (specialId) {
        const candidates = forgeCandidates("special", specialId, count);
        const total = candidates.reduce((sum, [, rate]) => sum + rate, 0);
        if (total > 0) {
          parts.push(effectOddsList("特效灵锻 · 唯一生效", candidates, data.special, total, effect => effect?.unique));
        } else {
          parts.push('<p class="forge-detail">当前特效组没有其他可抽取的特效。</p>');
        }
      }
      if (powerId) {
        const candidates = forgeCandidates("power", powerId, count);
        const total = candidates.reduce((sum, [, rate]) => sum + rate, 0);
        if (total > 0) {
          parts.push(effectOddsList("武效灵锻 · 唯一类", candidates, data.power, total, effect => effect?.unique || effect?.exclusive));
          parts.push(effectOddsList("武效灵锻 · 精通", candidates, data.power, total, effect => effect?.name.includes("精通")));
          parts.push(`
            <p class="forge-detail">唯一类包含描述标注“唯一生效”或标记为专属的武效。已排除当前武效和“无”；未解锁武学可能改变实际权重。</p>`);
        } else {
          parts.push('<p class="forge-detail">当前武效组没有其他可抽取的武效。</p>');
        }
      }
      $("spirit-results").innerHTML = parts.join("");
    } else {
      $("spirit-results").innerHTML = "";
    }

    const reforge = $("reforge-result");
    if (count < 3) {
      reforge.innerHTML = '<p class="forge-detail">至少有 3 条附加属性才能重铸。</p>';
      return;
    }
    const chance = (data.reforgeRates[star]?.[count] || 0) / 10000;
    reforge.innerHTML = `<div class="forge-outcome"><span>${count} 条 → ${Math.min(count + 1, 8)} 条</span><strong>${percent(chance)}</strong></div>
      <p class="forge-detail">${count === 8 ? '已达 8 条上限，重铸不会再增加条数。' : '一次重铸最多增加 1 条；未增加时条数保持不变。'}属性数值仍会重新随机。</p>`;
  }

  function renderMelt(count, currentStones) {
    const result = meltData.outcomes[gear.id]?.[count];
    if (!result) {
      $("melt-summary").innerHTML = "";
      $("melt-results").innerHTML = '<p class="note">请先将附加属性条数设为 1～8 条。</p>';
      return;
    }
    const diff = result.expectedMaterial - currentStones;
    const odds = (result.probabilities[45] + result.probabilities[135]) * 100;
    $("melt-summary").innerHTML = `
      <div><span>现在分解</span><strong>${currentStones} <small>颗合铸石</small></strong></div>
      <div><span>再熔铸后的平均值</span><strong>${result.expectedMaterial.toFixed(1)} <small>颗合铸石</small></strong></div>
      <div><span>平均变化</span><strong class="${diff >= 0 ? 'up' : 'down'}">${diff >= 0 ? '+' : ''}${diff.toFixed(1)} <small>颗</small></strong></div>
      <div><span>博到 45 或 135 颗</span><strong>${odds.toFixed(1)}<small>%</small></strong></div>`;
    const labels = {
      0: "低于 250 分 · 0 颗合铸石",
      5: "250～349 分 · 5 颗",
      15: "350～429 分 · 15 颗",
      45: "430～499 分 · 45 颗",
      135: "500 分及以上 · 135 颗"
    };
    $("melt-results").innerHTML = [0,5,15,45,135].map(material => {
      const probability = result.probabilities[material] * 100;
      return `<div class="melt-row ${material > currentStones ? 'better' : ''}">
        <span>${labels[material]}</span><div class="melt-bar"><span style="width:${probability.toFixed(3)}%"></span></div>
        <strong>${probability.toFixed(1)}%</strong></div>`;
    }).join("");
  }

  $("gear").addEventListener("change", () => selectGear(data.gear.find(g => g.id === Number($("gear").value))));
  $("count").addEventListener("input", () => { renderFields(); renderEffects(); });
  $("special").addEventListener("change", calculate);
  $("power").addEventListener("change", calculate);
  renderTiers();
  renderPositions();
  updateTierView();
  renderGearChoices();
})();
