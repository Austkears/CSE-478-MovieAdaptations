// Charts for the creator's-view findings: supply by decade (#svg6),
// share of originals by budget / box-office tier (#svg7) and the risk
// profile of originals vs. adaptations (#svg8).
// Called from fillSVGs.js with the parsed dataset.csv rows; reuses its
// globals `toolTip`, `vbWidth` and `vbHeight`.

const ORIGINAL_COLOR = "#b83737";   // same colors as the pie / timeline / genre charts
const ADAPTED_COLOR  = "#1ae442";
const TYPE_LABEL = { orig: "Original", adapted: "Based on a work / sequel" };
const TYPE_COLOR = { orig: ORIGINAL_COLOR, adapted: ADAPTED_COLOR };

function findingsCharts(data) {
  // One clean record per film: year, original?, budget, revenue
  const films = data.map(d => {
    const isAdapted = d.basedOn === "TRUE" || d.sequel === "TRUE";
    const isOrig    = d.basedOn === "FALSE" && d.sequel === "FALSE";
    return {
      year: d.release_date ? +d.release_date.split('/')[2] : null,
      type: isAdapted ? "adapted" : (isOrig ? "orig" : null),
      budget: +d.budget || 0,
      revenue: +d.revenue || 0
    };
  }).filter(d => d.type);

  supplyByDecadeFun(films);
  scaleTierFun(films);
  riskFun(films);
}

// ---------- shared helpers ----------
const pct = d3.format(".0%");
const num = d3.format(",");

function showTip(event, html) {
  toolTip.transition().duration(200).style("opacity", 0.8);
  toolTip.style("left", (event.pageX - 5) + "px")
         .style("top", (event.pageY - 60) + "px")
         .html(html);
}
function moveTip(event) {
  toolTip.style("left", (event.pageX - 5) + "px")
         .style("top", (event.pageY - 60) + "px");
}
function hideTip() {
  toolTip.transition().duration(200).style("opacity", 0);
}
function hoverable(sel) {
  return sel
    .attr("stroke", "black")
    .attr("stroke-width", 1)
    .on("mouseenter.hl", function () { d3.select(this).style("filter", "brightness(1.25)").attr("stroke-width", 1.5); })
    .on("mouseleave.hl", function () { d3.select(this).style("filter", null).attr("stroke-width", 1); })
    .on("mousemove.tip", moveTip)
    .on("mouseout.tip", hideTip);
}
function legend(g, x, y) {
  const items = g.append("g").attr("transform", `translate(${x}, ${y})`)
    .selectAll("g").data(["orig", "adapted"]).join("g")
    .attr("transform", (d, i) => `translate(${i * 70}, 0)`);
  items.append("rect").attr("width", 7).attr("height", 7).attr("y", -6)
    .attr("fill", d => TYPE_COLOR[d]).attr("stroke", "black");
  items.append("text").attr("x", 10).attr("font-size", 9).attr("fill", "currentColor")
    .text(d => d === "orig" ? "Original" : "Based on / sequel");
}

// ---------- #svg6: original vs. adapted releases per decade ----------
function supplyByDecadeFun(films) {
  const margin = { top: 16, right: 10, bottom: 26, left: 40 };
  const width  = vbWidth  - margin.left - margin.right;
  const height = vbHeight - margin.top  - margin.bottom;
  const svg = d3.select('#svg6').append('g')
    .attr("transform", `translate(${margin.left}, ${margin.top})`);

  const rows = d3.rollups(films.filter(d => d.year), v => ({
      orig: v.filter(d => d.type === "orig").length,
      adapted: v.filter(d => d.type === "adapted").length
    }), d => Math.floor(d.year / 10) * 10)
    .map(([decade, c]) => ({ decade, ...c, total: c.orig + c.adapted }))
    .sort((a, b) => a.decade - b.decade);
  const lastDecade = d3.max(rows, d => d.decade);
  const label = d => d + "s" + (d === lastDecade ? "*" : "");

  const x = d3.scaleBand().domain(rows.map(d => d.decade)).range([0, width]).padding(0.2);
  const y = d3.scaleLinear().domain([0, d3.max(rows, d => d.total)]).nice().range([height, 0]);

  svg.append("g").attr("transform", `translate(0, ${height})`)
    .call(d3.axisBottom(x).tickFormat(label))
    .selectAll("text").attr("font-size", 9);
  svg.append("g").call(d3.axisLeft(y).ticks(5).tickFormat(d3.format("~s")));

  const series = d3.stack().keys(["orig", "adapted"])(rows);
  svg.selectAll("g.layer").data(series).join("g")
    .attr("class", "layer").attr("fill", s => TYPE_COLOR[s.key])
    .selectAll("rect").data(s => s.map(seg => ({ ...seg, key: s.key }))).join("rect")
    .attr("x", d => x(d.data.decade))
    .attr("y", d => y(d[1]))
    .attr("height", d => y(d[0]) - y(d[1]))
    .attr("width", x.bandwidth())
    .call(hoverable)
    .on("mouseover.tip", (event, d) => showTip(event,
      `<b>${label(d.data.decade)}</b><br>
       Original: <b>${num(d.data.orig)}</b> (${pct(d.data.orig / d.data.total)})<br>
       Based on / sequel: <b>${num(d.data.adapted)}</b> (${pct(d.data.adapted / d.data.total)})` +
      (d.data.decade === lastDecade ? "<br><i>*Jan 2020 to Sep 2023 only</i>" : "")));

  legend(svg, 4, -6);
  svg.append("text").attr("x", width).attr("y", height + 24).attr("text-anchor", "end")
    .attr("font-size", 7.5).attr("fill", "#7a7462").text("*2020s: Jan 2020 to Sep 2023 only");
}

// ---------- #svg7: share of originals by budget and box-office tier ----------
function scaleTierFun(films) {
  const margin = { top: 32, right: 10, bottom: 40, left: 34 };
  const width  = vbWidth  - margin.left - margin.right;
  const height = vbHeight - margin.top  - margin.bottom;
  const svg = d3.select('#svg7').append('g')
    .attr("transform", `translate(${margin.left}, ${margin.top})`);

  const groups = [
    { name: "Budget", field: "budget",
      edges: [0, 1e6, 1e7, 5e7, 1e8, 2e8, Infinity],
      labels: ["<$1M", "$1–10M", "$10–50M", "$50–100M", "$100–200M", "$200M+"] },
    { name: "Box office", field: "revenue",
      edges: [0, 1e6, 1e7, 1e8, 5e8, 1e9, Infinity],
      labels: ["<$1M", "$1–10M", "$10–100M", "$100–500M", "$500M–1B", "$1B+"] }
  ];

  const bars = [];
  groups.forEach(g => {
    g.labels.forEach((lab, i) => {
      const inTier = films.filter(d => d[g.field] > 0 && d[g.field] >= g.edges[i] && d[g.field] < g.edges[i + 1]);
      const orig = inTier.filter(d => d.type === "orig").length;
      bars.push({ key: `${g.name}|${lab}`, group: g.name, tier: lab, n: inTier.length,
                  orig: orig / inTier.length, adapted: 1 - orig / inTier.length });
    });
  });

  // 6 bars, a gap, 6 bars
  const domain = [...bars.slice(0, 6).map(d => d.key), "gap", ...bars.slice(6).map(d => d.key)];
  const x = d3.scaleBand().domain(domain).range([0, width]).padding(0.18);
  const y = d3.scaleLinear().domain([0, 1]).range([height, 0]);

  svg.append("g").attr("transform", `translate(0, ${height})`)
    .call(d3.axisBottom(x).tickFormat(k => k === "gap" ? "" : k.split("|")[1]).tickSize(0))
    .call(a => a.select(".domain").remove())
    .selectAll("text").attr("font-size", 8.5)
    .attr("transform", "rotate(-35)").attr("text-anchor", "end").attr("dy", "0.9em");
  svg.append("g").call(d3.axisLeft(y).ticks(4).tickFormat(pct));

  const series = d3.stack().keys(["orig", "adapted"])(bars);
  svg.selectAll("g.layer").data(series).join("g")
    .attr("class", "layer").attr("fill", s => TYPE_COLOR[s.key])
    .selectAll("rect").data(s => s.map(seg => ({ ...seg, key: s.key }))).join("rect")
    .attr("x", d => x(d.data.key))
    .attr("y", d => y(d[1]))
    .attr("height", d => y(d[0]) - y(d[1]))
    .attr("width", x.bandwidth())
    .call(hoverable)
    .on("mouseover.tip", (event, d) => showTip(event,
      `<b>${d.data.group}: ${d.data.tier}</b><br>
       Original: <b>${pct(d.data.orig)}</b><br>
       Based on / sequel: <b>${pct(d.data.adapted)}</b><br>
       ${num(d.data.n)} films`));

  // share-of-originals labels on top of the red part
  svg.selectAll("text.share").data(bars).join("text").attr("class", "share")
    .attr("x", d => x(d.key) + x.bandwidth() / 2)
    .attr("y", d => Math.max(y(d.orig) - 2, 8))
    .attr("text-anchor", "middle").attr("font-size", 8).attr("fill", "#f5e9c8")
    .style("pointer-events", "none")
    .text(d => pct(d.orig));

  // group titles
  groups.forEach((g, gi) => {
    const keys = bars.filter(b => b.group === g.name).map(b => b.key);
    const x0 = x(keys[0]), x1 = x(keys[keys.length - 1]) + x.bandwidth();
    svg.append("text").attr("x", (x0 + x1) / 2).attr("y", -5).attr("text-anchor", "middle")
      .attr("font-size", 10).attr("fill", "currentColor").text(g.name);
  });
  legend(svg, 0, -24);
}

// ---------- #svg8: how often each type loses money or becomes a hit ----------
function riskFun(films) {
  const margin = { top: 22, right: 10, bottom: 32, left: 34 };
  const width  = vbWidth  - margin.left - margin.right;
  const height = vbHeight - margin.top  - margin.bottom;
  const svg = d3.select('#svg8').append('g')
    .attr("transform", `translate(${margin.left}, ${margin.top})`);

  // films with a real budget and a recorded gross; return = gross / budget
  const k = films.filter(d => d.budget >= 1e6 && d.revenue > 0)
    .map(d => ({ ...d, roi: d.revenue / d.budget }));
  const panels = [
    { name: "Budget $1M+",   rows: k },
    { name: "Budget $100M+", rows: k.filter(d => d.budget >= 1e8) }
  ];
  const metrics = [
    { name: "Loses money", desc: "grosses less than its budget", test: d => d.roi < 1 },
    { name: "Earns 5×+",   desc: "grosses 5× its budget or more", test: d => d.roi >= 5 }
  ];

  const bars = [];
  panels.forEach(p => metrics.forEach(m => ["orig", "adapted"].forEach(t => {
    const rows = p.rows.filter(d => d.type === t);
    bars.push({ group: `${p.name}|${m.name}`, panel: p.name, metric: m, type: t, n: rows.length,
                rate: rows.filter(m.test).length / rows.length,
                medianRoi: d3.median(rows, d => d.roi) });
  })));

  const groupKeys = [...new Set(bars.map(b => b.group))];
  const domain = [groupKeys[0], groupKeys[1], "gap", groupKeys[2], groupKeys[3]];
  const x0 = d3.scaleBand().domain(domain).range([0, width]).padding(0.15);
  const x1 = d3.scaleBand().domain(["orig", "adapted"]).range([0, x0.bandwidth()]).padding(0.08);
  const y = d3.scaleLinear().domain([0, 0.5]).range([height, 0]);

  svg.append("g").attr("transform", `translate(0, ${height})`)
    .call(d3.axisBottom(x0).tickFormat(k => k === "gap" ? "" : k.split("|")[1]).tickSize(0))
    .call(a => a.select(".domain").remove())
    .selectAll("text").attr("font-size", 9).attr("dy", "1em");
  svg.append("g").call(d3.axisLeft(y).ticks(5).tickFormat(pct));

  svg.selectAll("rect.risk").data(bars).join("rect").attr("class", "risk")
    .attr("x", d => x0(d.group) + x1(d.type))
    .attr("y", d => y(d.rate))
    .attr("width", x1.bandwidth())
    .attr("height", d => height - y(d.rate))
    .attr("fill", d => TYPE_COLOR[d.type])
    .call(hoverable)
    .on("mouseover.tip", (event, d) => showTip(event,
      `<b>${TYPE_LABEL[d.type]}</b> (${d.panel})<br>
       ${pct(d.rate)} ${d.metric.desc}<br>
       Median return: <b>${d.medianRoi.toFixed(1)}×</b> budget<br>
       ${num(d.n)} films`));

  svg.selectAll("text.rate").data(bars).join("text").attr("class", "rate")
    .attr("x", d => x0(d.group) + x1(d.type) + x1.bandwidth() / 2)
    .attr("y", d => y(d.rate) - 2)
    .attr("text-anchor", "middle").attr("font-size", 8.5).attr("fill", "#f5e9c8")
    .style("pointer-events", "none")
    .text(d => pct(d.rate));

  // panel titles
  panels.forEach(p => {
    const keys = groupKeys.filter(k => k.startsWith(p.name + "|"));
    const a = x0(keys[0]), b = x0(keys[1]) + x0.bandwidth();
    svg.append("text").attr("x", (a + b) / 2).attr("y", height + 26).attr("text-anchor", "middle")
      .attr("font-size", 10).attr("fill", "currentColor").text(p.name);
  });
  legend(svg, width - 150, -10);
}
