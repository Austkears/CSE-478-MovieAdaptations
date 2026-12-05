var svg1 = d3.select('#svg1');
var svg2 = d3.select('#svg2');
var svg3 = d3.select('#svg3');
var svg4 = d3.select('#svg4');
var svg5 = d3.select('#svg5');


const svgEl = svg1.node();
const [, , vbWidth, vbHeight] = svgEl.getAttribute('viewBox').split(/\s+/).map(Number);

const margin = { top: 10, right: 10, bottom: 20, left: 40 };
const width  = vbWidth  - margin.left - margin.right;   // 400 - 60 = 340
const height = vbHeight - margin.top  - margin.bottom;  // 200 - 50 = 150


const radius = 75;

const toolTip = d3.select("body").append("div")
  .attr("class", "tooltip")
  .style("position", "absolute")
  .style("pointer-events", "none")
  .style("opacity", 0);


//Fill in the scenes
d3.csv('dataset.csv').then(data => {
    pieChartFun(data);
    timeLineFun(data);
    genreBarFun(data);
    boxPlotFun(data);
    findingsCharts(data);   // findings.js: supply, scale tiers, risk
});

//Pie chart with mouse hover effects
function pieChartFun(data) {
    const scaffold = [
        { basedOn: "TRUE", count: 0 },
        { basedOn: "FALSE", count: 0 },
    ];

    const color = d3.scaleOrdinal().range(["#1ae442", "#b83737"]);

    // Normalize: treat sequels as "based on" when basedOn is false
    const validData = data
        .filter(d => d.runtime && +d.runtime > 60 &&
          d.revenue && +d.revenue > 1)
        .map(d => {
            const isBasedOn = d.basedOn === "TRUE";
            const isSequel  = d.sequel === "TRUE";
            return {
                ...d,
                effectiveBasedOn: (isBasedOn || isSequel) ? "TRUE" : "FALSE"
            };
        });

    const counts = d3.rollup(validData, v => v.length, d => d.effectiveBasedOn);

    // Merge into scaffold so both slices always exist
    const dataValues = scaffold.map(s => ({
        ...s,
        count: counts.get(s.basedOn) ?? 0,
    }));
    console.log(dataValues);
    
    const pie = d3.pie().value(d => d.count).sort(null);
    const pieData = pie(dataValues);

    const arc = d3.arc()
        .innerRadius(0)
        .outerRadius(radius);


    const g = svg1.append("g")
        .attr("class", "pie-group")
        .attr("transform", "translate(200, 100)");  // ← the center of your 400×200 viewBox

    g.selectAll("path")
        .data(pieData)
        .enter()
        .append("path")
        .attr('class', function (d) { return `pie${d.data.basedOn}` })
        .attr("stroke", "black")
        .attr("stroke-width", 2)
        .attr("d", arc)
        .attr("data-interactive", "true")
        .attr("fill", (d, i) => color(i))
        .on("mouseover", function (event, d) {
            const p = d3.select(this);
            var fillStyle = p.style("fill");

            // Parse the color into an RGB object
            var color = d3.color(fillStyle);

            p.attr("fill", `rgb(${color.r + 10}, ${color.g + 10}, ${color.b + 10})`)
                .attr("stroke-width", 3);

            toolTip.transition().duration(200).style("opacity", 0.8);
            toolTip
                .style("left", (event.pageX - 5) + "px")
                .style("top", (event.pageY - 50) + "px")
                .html(`<b>${d.data.basedOn === "TRUE" ? "Movie Based On Work" : "Original Movie"}</b><br>Count: ${d.data.count}`);
        })
        .on("mousemove", (event) => {
            toolTip
                .style("left", (event.pageX - 5) + "px")
                .style("top", (event.pageY - 40) + "px");
        })
        .on("mouseout", function (event, d) {
            const p = d3.select(this);
            var fillStyle = p.style("fill");

            // Parse the color into an RGB object
            var color = d3.color(fillStyle);

            p.attr("fill", `rgb(${color.r - 10}, ${color.g - 10}, ${color.b - 10})`)
                .attr("stroke-width", 2);
            toolTip.transition().duration(200).style("opacity", 0);
        });
}

//Timeline
function timeLineFun(data) {
  const svg = svg2.append('g')
    .attr("transform", `translate(${margin.left}, ${margin.top})`);

  // 1. Parse release_year from M/D/YYYY format (e.g. "7/15/2010" -> 2010)
  data.forEach(d => {
    d.release_year = d.release_date ? +d.release_date.split('/')[2] : null;
  });
  
  // Filter to rows with a valid year and a valid basedOn flag
  const clean = data.filter(d => {
    const isTrue  = d.basedOn === "TRUE" || d.sequel === "TRUE";
    const isFalse = d.basedOn === "FALSE" && d.sequel === "FALSE";
    d.flag = isTrue ? "TRUE" : (isFalse ? "FALSE" : null);
    return d.release_year && d.flag;
  });

  // 2. Build one record per year with counts and percent
  const byYear = d3.rollup(
    clean,
    rows => {
      const c = d3.rollup(rows, v => v.length, d => d.flag);
      const t = (c.get("TRUE") ?? 0) + (c.get("FALSE") ?? 0);
      return {
        year: rows[0].release_year,
        TRUE:  (c.get("TRUE")  ?? 0),
        FALSE: (c.get("FALSE") ?? 0),
        percentTRUE: t ? ((c.get("TRUE") ?? 0) / t) * 100 : 0
      };
    },
    d => d.release_year
  );

  console.log(byYear)
  // Sorted array of {year, TRUE, FALSE, percentTRUE}
  const yearsArray = Array.from(byYear.values())
    .sort((a, b) => a.year - b.year);

  // 3. Scales
  const x = d3.scaleLinear()
    .domain(d3.extent(yearsArray, d => d.year))
    .range([0, width]);

  yearsArray.forEach(d => {
    d.percentTRUE  = d.percentTRUE ?? 0;
    d.percentFALSE = 100 - d.percentTRUE;
  });

  const series = d3.stack()
    .keys(["percentTRUE", "percentFALSE"])
    .value((d, key) => d[key])
    (yearsArray);

  const y = d3.scaleLinear()
    .domain([0, 100])
    .range([height, 0]);

  svg.append("g")
    .attr("transform", `translate(0, ${height})`)
    .call(d3.axisBottom(x).ticks(5).tickFormat(d3.format("d")));

  svg.append("g").call(d3.axisLeft(y).tickFormat(d => d + "%"));

  const color = d3.scaleOrdinal()
    .domain(["percentTRUE", "percentFALSE"])
    .range(["#1ae442", "#b83737"]);

  svg.selectAll("path.layer")
    .data(series)
    .join("path")
    .attr("fill", s => color(s.key))
    .style("pointer-events", "none")
    .attr("d", d3.area()
      .curve(d3.curveMonotoneX) 
      .x(d => x(d.data.year))
      .y0(d => y(d[0]))
      .y1(d => y(d[1]))
    );

  // 4. Dots at each data point (one per series per year)
  svg.selectAll("g.timeLinedots")
    .data(series.filter(s => s.key === "percentTRUE"))
    .join("g")
    .attr("class", "timeLinedots")
    .attr("fill", s => color(s.key))
    .selectAll("circle")
    .data(s => s.map(d => ({ ...d, key: s.key })))   // flatten, keep key for color/class
    .join("circle")
    .attr("class", d => `dot dot-${d.key}`)
    .attr("cx", d => x(d.data.year))
    .attr("cy", d => y(d[1]))                        // top edge of the layer
    .attr("r", 2)
    .attr("stroke", "#0b0b0e")                       // dark stroke for contrast on the CRT screen
    .attr("stroke-width", 1.5)
    .on("mouseover", function (event, d) {
      d3.select(this).attr("r", 6);
      toolTip.transition().duration(200).style("opacity", 0.8);
      toolTip
          .style("left", (event.pageX - 5) + "px")
          .style("top", (event.pageY - 60) + "px")
          .html(`
            Year: <b>${d.data.year}</b><br>
            Based on Work:
            <b>${d.data["TRUE"]}</b> movies
            (${d.data["percentTRUE"].toFixed(1)}%)</b><br>
            ${"Original"}:
            <b>${d.data["FALSE"]}</b> movies
            (${d.data["percentFALSE"].toFixed(1)}%)
          `);
    })
    .on("mouseout", function () {
      d3.select(this).attr("r", 2);
      toolTip.transition().duration(200).style("opacity", 0);
    });
}

//Genre Bar Graph
function genreBarFun(data) {
  const margin = { top: 10, right: 10, bottom: 60, left: 40 };
  const width  = vbWidth  - margin.left - margin.right;   
  const height = vbHeight - margin.top  - margin.bottom; 
  const svg = svg3.append('g')
    .attr("transform", `translate(${margin.left}, ${margin.top})`);

  data.forEach(d => {
    d.release_year = d.release_date ? +d.release_date.split('/')[2] : null;
  });

  const validData = data.filter(d => d.revenue && +d.revenue > 1);

  // Filter to rows with a valid year and a valid basedOn flag
  const clean = validData.filter(d => {
    const isTrue  = d.basedOn === "TRUE" || d.sequel === "TRUE";
    const isFalse = d.basedOn === "FALSE" && d.sequel === "FALSE";
    d.flag = isTrue ? "TRUE" : (isFalse ? "FALSE" : null);
    return d.release_year && d.flag;
  });

  // --- 1. Explode genres: one row per (film, genre) ---
  const splitGenres = s =>
    (s || "").split(",").map(g => g.trim()).filter(g => g && g !== "TV Movie");

  const exploded = clean.flatMap(d =>
    splitGenres(d.genres).map(g => ({ genres: g, flag: d.flag }))
  );

  // --- 2. Roll up counts per genre ---
  const byGenre = d3.rollup(
    exploded,
    rows => {
      const c = d3.rollup(rows, v => v.length, d => d.flag);
      const t = (c.get("TRUE") ?? 0) + (c.get("FALSE") ?? 0);
      return {
        genre: rows[0].genres,
        TRUE:  c.get("TRUE")  ?? 0,
        FALSE: c.get("FALSE") ?? 0,
        total: t,
        percentTRUE: t ? ((c.get("TRUE") ?? 0) / t) * 100 : 0
      };
    },
    d => d.genres
  );

  // --- 3. Order genres by TRUE share (or by total; pick one) ---
  const genres = Array.from(byGenre.values())
    .filter(d => d.total >= 10)          // drop tiny genres — noisy percentages
    .sort((a, b) => b.percentTRUE - a.percentTRUE);

  genres.forEach(d => { d.percentFALSE = 100 - d.percentTRUE; });

  // --- 4. Scales ---
  const x = d3.scaleBand()
    .domain(genres.map(d => d.genre))
    .range([0, width])
    .padding(0.2);

  const y = d3.scaleLinear()
    .domain([0, 100])
    .range([height, 0]);

  const color = d3.scaleOrdinal()
    .domain(["percentTRUE", "percentFALSE"])
    .range(["#1ae442", "#b83737"]);

  // --- 5. Axes ---
  svg.append("g")
    .attr("transform", `translate(0, ${height + .5})`)
    .call(d3.axisBottom(x))
    .selectAll("text")
    .attr("transform", "rotate(-40)")
    .attr("text-anchor", "end");

  svg.append("g")
    .call(d3.axisLeft(y).tickFormat(d => d + "%"));

  // --- 6. Stack ---
  const series = d3.stack()
    .keys(["percentTRUE", "percentFALSE"])
    .value((d, key) => d[key])
    (genres);

  svg.selectAll("g.layer")
    .data(series)
    .join("g")
    .attr("class", "layer")
    .attr("fill", s => color(s.key))
    .selectAll("rect")
    .data(s => s.map(seg => ({ ...seg, key: s.key })))
    .join("rect")
    .attr("stroke", "black")
    .attr("stroke-width", 1)
    .on("mouseover", function (event, d) {
        const p = d3.select(this);
        var fillStyle = p.style("fill");

        // Parse the color into an RGB object
        var color = d3.color(fillStyle);

        p.attr("fill", `rgb(${color.r + 10}, ${color.g + 10}, ${color.b + 10})`)
            .attr("stroke-width", 1.5);

        toolTip.transition().duration(200).style("opacity", 0.8);
        toolTip
            .style("left", (event.pageX - 5) + "px")
            .style("top", (event.pageY - 40) + "px")
            .html(`<b>${d.data.genre}</b><br>
                <b>${d.key.replace("percent","") === "TRUE" ? "Based On Work" : "Original"}:</b> ${d.data[d.key].toFixed(1)}% (${d.key === "percentTRUE" ? d.data.TRUE : d.data.FALSE} films)`);
    })
    .on("mousemove", (event) => {
        toolTip
            .style("left", (event.pageX - 5) + "px")
            .style("top", (event.pageY - 40) + "px");
    })
    .on("mouseout", function (event, d) {
        const p = d3.select(this);
        var fillStyle = p.style("fill");

        // Parse the color into an RGB object
        var color = d3.color(fillStyle);

        p.attr("fill", `rgb(${color.r - 10}, ${color.g - 10}, ${color.b - 10})`)
            .attr("stroke-width", 1);
            
        toolTip.transition().duration(200).style("opacity", 0);
    })
    .attr("x", d => x(d.data.genre))
    .attr("y", d => y(d[1]))
    .attr("height", d => y(d[0]) - y(d[1]))
    .attr("width", x.bandwidth());
}

//Box Plot
function boxPlotFun(data) {
  const margin = { top: 10, right: 100, bottom: 40, left: 100 };
  const width  = vbWidth  - margin.left - margin.right;   
  const height = vbHeight - margin.top  - margin.bottom; 
  const svg = svg4.append('g')
    .attr("transform", `translate(${margin.left}, ${margin.top})`);

  const color = d3.scaleOrdinal().range(["#b83737","#1ae442"]);
  data.forEach(d => {
    d.release_year = d.release_date ? +d.release_date.split('/')[2] : null;
  });

  const validData = data.filter(d => d.revenue && +d.revenue > 200);

  // Filter to rows with a valid year and a valid basedOn flag
  const clean = validData.filter(d => {
    const isTrue  = d.basedOn === "TRUE" || d.sequel === "TRUE";
    const isFalse = d.basedOn === "FALSE" && d.sequel === "FALSE";
    d.flag = isTrue ? "TRUE" : (isFalse ? "FALSE" : null);
    return d.release_year && d.flag;
  });

  // --- 1. Prep: log revenue, keep valid rows ---
  const boxData = clean
    .map(d => ({ flag: d.flag, revenue: +d.revenue }))
    .filter(d => Number.isFinite(d.revenue) && d.revenue > 0)
    .map(d => ({ ...d, logRev: Math.log10(d.revenue) }));

  // --- 2. Quartile helper (linear interpolation, same as d3.quantile) ---
  const quartiles = values => {
    const s = values.slice().sort(d3.ascending);
    return {
      q1: d3.quantile(s, 0.25),
      med: d3.quantile(s, 0.5),
      q3: d3.quantile(s, 0.75),
      iqr: d3.quantile(s, 0.75) - d3.quantile(s, 0.25),
      min: d3.min(s),
      max: d3.max(s),
    };
  };

  // --- 3. Roll up per flag, compute Tukey whiskers ---
  const byFlag = d3.group(boxData, d => d.flag);
  const stats = Array.from(byFlag, ([flag, rows]) => {
    const q = quartiles(rows.map(d => d.logRev));
    const loFence = q.q1 - 1.5 * q.iqr;
    const hiFence = q.q3 + 1.5 * q.iqr;
    const inliers = rows.map(d => d.logRev).filter(v => v >= loFence && v <= hiFence);
    return {
      flag,
      q1: q.q1, med: q.med, q3: q.q3,
      whiskerLo: d3.min(inliers),
      whiskerHi: d3.max(inliers),
      outliers: rows.map(d => d.logRev).filter(v => v < loFence || v > hiFence),
      n: rows.length,
    };
  });

  // --- 4. Scales ---
  const x = d3.scaleBand()
    .domain(stats.map(d => d.flag))
    .range([0, width])
    .padding(0.4);

  const allVals = boxData.map(d => d.logRev);
  const y = d3.scaleLinear()
    .domain(d3.extent(allVals)).nice()
    .range([height, 0]);

  // dollar-formatted ticks on a log axis
  const fmtMoney = v => {
    const dollars = Math.pow(10, v);
    if (dollars >= 1e9) return "$" + d3.format(".3~g")(dollars / 1e9) + "B";
    if (dollars >= 1e6) return "$" + d3.format(".3~g")(dollars / 1e6) + "M";
    if (dollars >= 1e3) return "$" + d3.format(".3~g")(dollars / 1e3) + "K";
    return "$" + d3.format(".3~g")(dollars);
  };

  // --- 5. Axes ---
  svg.append("g")
    .attr("transform", `translate(0, ${height})`)
    .call(d3.axisBottom(x).tickFormat(d => d === "TRUE" ? "Based on Work" : "Original"));

  svg.append("g")
    .call(d3.axisLeft(y).tickFormat(fmtMoney));

  // --- 6. Draw boxes ---
  const bw = x.bandwidth();

  const box = svg.selectAll("g.box")
    .data(stats)
    .join("g")
    .attr("class", "box")
    .attr("transform", d => `translate(${x(d.flag)}, 0)`);

  // --- Outliers (jittered) ---
  box.selectAll("circle")
    .data(d => d.outliers.map(v => ({ flag: d.flag, v })))
    .join("circle")
    .attr("cx", () => bw / 2 + (Math.random() - 0.5) * bw * 0.6)
    .attr("cy", d => y(d.v))
    .attr("r", 2)
    .attr("fill", "#292721")
    .attr("opacity", 0.35);

  // whisker line (vertical)
  box.append("line")
    .attr("x1", bw / 2).attr("x2", bw / 2)
    .attr("y1", d => y(d.whiskerLo))
    .attr("y2", d => y(d.whiskerHi))
    .attr("stroke", "#f5e9c9");

  // whisker caps
  box.append("line")
  .attr("x1", bw * 0.25).attr("x2", bw * 0.75)
  .attr("y1", d => y(d.whiskerLo)).attr("y2", d => y(d.whiskerLo))
  .attr("stroke", "#f5e9c9")
  .style("pointer-events", "stroke")
  .style("cursor", "pointer")
  .attr("stroke-width", 2)
  .on("mouseover", function (event, d) {
    d3.select(this).attr("stroke-width", 3);
    toolTip.transition().duration(200).style("opacity", 0.8);
    toolTip
      .style("left", (event.pageX - 5) + "px")
      .style("top", (event.pageY - 30) + "px")
      .html(`<b>Min:</b> ${fmtMoney(d.whiskerLo)}`);
  })
  .on("mousemove", function (event) {
    toolTip
      .style("left", (event.pageX - 5) + "px")
      .style("top", (event.pageY - 30) + "px")
  })
  .on("mouseout", function () {
    d3.select(this).attr("stroke-width", 2);
    toolTip.transition().duration(200).style("opacity", 0);
  });
  box.append("line")
    .attr("x1", bw * 0.25).attr("x2", bw * 0.75)
    .attr("y1", d => y(d.whiskerHi)).attr("y2", d => y(d.whiskerHi))
    .attr("stroke", "#f5e9c9")
    .style("pointer-events", "stroke")
    .style("cursor", "pointer")
    .attr("stroke-width", 2)
    .on("mouseover", function (event, d) {
        d3.select(this).attr("stroke-width", 3);
        toolTip.transition().duration(200).style("opacity", 0.8);
        toolTip
        .style("left", (event.pageX - 5) + "px")
        .style("top", (event.pageY - 30) + "px")
        .html(`<b>Max:</b> ${fmtMoney(d.whiskerHi)}`);
    })
    .on("mousemove", function (event) {
        toolTip
        .style("left", (event.pageX - 5) + "px")
        .style("top", (event.pageY - 30) + "px");
    })
    .on("mouseout", function () {
        d3.select(this).attr("stroke-width", 2);
        toolTip.transition().duration(200).style("opacity", 0);
    });

  // IQR box
  box.append("rect")
    .attr("x", 0).attr("width", bw)
    .attr("y", d => y(d.q3))
    .attr("height", d => y(d.q1) - y(d.q3))
    .attr("fill", d => color(d.flag))
    .attr("fill-opacity", 0.5)
    .attr("stroke", "#f5e9c9")
    .style("cursor", "pointer")
    .attr("stroke-width", 1)
    .on("mouseover", function (event, d) {
        d3.select(this).attr("stroke-width", 2);
        toolTip.transition().duration(200).style("opacity", 0.8);
        toolTip
        .style("left", (event.pageX - 5) + "px")
        .style("top", (event.pageY - 60) + "px")
        .html(`
            <b>Q3:</b> ${fmtMoney(d.q3)}<br>
            <b>Median:</b> ${fmtMoney(d.med)}<br>
            <b>Q1:</b> ${fmtMoney(d.q1)}
        `);
    })
    .on("mousemove", function (event) {
        toolTip
        .style("left", (event.pageX - 5) + "px")
        .style("top", (event.pageY - 60) + "px");
    })
    .on("mouseout", function () {
        d3.select(this).attr("stroke-width", 1);
        toolTip.transition().duration(200).style("opacity", 0);
    });

  // median line
  box.append("line")
    .attr("x1", 0).attr("x2", bw)
    .attr("y1", d => y(d.med)).attr("y2", d => y(d.med))
    .attr("stroke", "#ffbb00")
    .attr("stroke-width", 2);
}


let arrow, movieLength, infoImg, infoGroups, gPoster; // for the spinning arrow, poster, and info
let spinSlices, spinArc, spinLabels, spinCaption, sharesRevealed = false; // hidden real shares

// After the first spin: sweep the real slices in clockwise, then show the shares
function revealSpinnerShares() {
  if (sharesRevealed || !spinSlices) return;
  sharesRevealed = true;
  spinSlices.style("visibility", "visible").transition().duration(1800).ease(d3.easeCubicInOut)
    .attrTween("d", d => t => {
      const sweep = t * 2 * Math.PI;
      const end = Math.max(d.startAngle, Math.min(d.endAngle, sweep));
      return spinArc({ ...d, endAngle: end });
    });
  spinLabels.transition().delay(1600).duration(800).style("opacity", 1);
  spinCaption.transition().delay(1600).duration(800).style("opacity", 1);
}
//Spinner
d3.csv('Posters.csv').then(data => {
    const scaffold = [
        { basedOn: "TRUE", count: 0 },
        { basedOn: "FALSE", count: 0 },
    ];

    const color = d3.scaleOrdinal().range(["#1ae442", "#b83737"]);

    const counts = d3.rollup(data, v => v.length, d => d.Original === "TRUE" ? "FALSE" : "TRUE");

    // Merge into scaffold so both slices always exist
    const dataValues = scaffold.map(s => ({
        ...s,
        count: counts.get(s.basedOn) ?? 0,
    }));
    console.log(dataValues);
    
    const pie = d3.pie().value(d => d.count).sort(null);
    const pieData = pie(dataValues);

    const arc = d3.arc()
        .innerRadius(0)
        .outerRadius(radius);


    const margin = { top: 100, right: 0, bottom: 0, left: radius };
    const width  = vbWidth  - margin.left - margin.right;   
    const height = vbHeight - margin.top  - margin.bottom; 
    
    gPoster = svg5.append("g")
        .attr("class", "pie-group")
        .attr("transform", `translate(${margin.left}, ${margin.top})`);  // ← the center of your 400×200 viewBox

    // The wheel starts as a plain gray disc so the viewer can guess first;
    // revealSpinnerShares() draws the real slices after the first spin.
    gPoster.append("circle")
        .attr("class", "spin-base")
        .attr("r", radius)
        .attr("fill", "#4a463e")
        .attr("stroke", "black")
        .attr("stroke-width", 1)
        .style("pointer-events", "none");

    spinSlices = gPoster.selectAll("path.spin-slice")
        .data(pieData)
        .enter()
        .append("path")
        .attr('class', function (d) { return `spin-slice pie${d.data.basedOn}2` })
        .attr("stroke", "black")
        .attr("stroke-width", 1)
        .attr("d", d => arc({ ...d, endAngle: d.startAngle }))   // zero width until revealed
        .attr("fill", (d, i) => color(i))
        .style("visibility", "hidden")   // no borders either: they would give the answer away
        .style("pointer-events", "none");
    spinArc = arc;

    // share labels, hidden until revealed
    const total = d3.sum(dataValues, d => d.count);
    const labelArc = d3.arc().innerRadius(radius * 0.55).outerRadius(radius * 0.55);
    spinLabels = gPoster.selectAll("text.spin-share")
        .data(pieData)
        .enter()
        .append("text")
        .attr("class", "spin-share")
        .attr("transform", d => `translate(${labelArc.centroid(d)})`)
        .attr("text-anchor", "middle")
        .attr("dy", "0.35em")
        .style("font", "bold 11px system-ui, sans-serif")
        .style("fill", "#0b0b0e")
        .style("pointer-events", "none")
        .style("opacity", 0)
        .text(d => d3.format(".0%")(d.data.count / total));
    spinCaption = gPoster.append("text")
        .attr("class", "spin-caption")
        .attr("y", radius + 14)
        .attr("text-anchor", "middle")
        .style("font", "8px system-ui, sans-serif")
        .style("fill", "#f5e9c9")
        .style("pointer-events", "none")
        .style("opacity", 0)
        .text(`${d3.format(".0%")(counts.get("FALSE") / total)} original · ${d3.format(".0%")(counts.get("TRUE") / total)} based on a work`);

    arrow = gPoster.append("g")
    .attr("class", "pie-arrow")
    .attr("pointer-events", "none")
    .attr("transform", "translate(0, 0)");   // pivot at pie center; rotate below

    // shaft: from center (0,0) to tip (0,-3r/4)
    arrow.append("line")
    .attr("x1", 0).attr("x2", 0)
    .attr("y1", 0).attr("y2", -3 * radius / 4)
    .attr("stroke", "black")
    .attr("stroke-width", 2);

    // head at the tip
    arrow.append("path")
    .attr("d", d3.symbol().type(d3.symbolTriangle).size(100)())
    .attr("fill", "black")
    .attr("transform", `translate(0, ${-3 * radius / 4})`);

    // two invisible dots on circumference to spin properly
    arrow.append("circle")
    .attr("r", .01)
    .attr("cx", 0).attr("cy", 0)
    .attr("transform", `translate(0, ${radius})`)
    .attr("opacity", 0);

    arrow.append("circle")
    .attr("r", .01)
    .attr("cx", 0).attr("cy", 0)
    .attr("transform", `translate(0, ${-radius})`)
    .attr("opacity", 0);

    // Pivot dot for looks
    arrow.append("circle")
    .attr("r", 2)
    .attr("cx", 0).attr("cy", 0)
    .attr("fill", "#0b0b0e")
    .attr("transform", `translate(0, 0)`);

    movieLength = data.length;


    const gap = 30;             // space between pie edge and image
    const imgW = 94.5;            // your image size
    const imgH = 140;

    infoImg = gPoster.append("image")
        .attr("class", "pie-image")
        .attr("href", "Untitled.png")
        .attr("x", radius + gap)
        .attr("y", -imgH / 2)
        .attr("width", imgW)
        .attr("height", imgH)
        .attr("preserveAspectRatio", "xMidYMid meet")
        .style("pointer-events", "none");

    // --- info text block ---
    const blockX = radius + gap + imgW + 12;
    const lineH  = 16;
    const blockTop = -imgH / 3;

    const infoLines = [
        { label: "Type:",     key: "type" },
        { label: "Title:",    key: "title" },
        { label: "Genre:",    key: "genres" },
        { label: "Released:", key: "year" },
        { label: "Rating:", key: "rate"}
    ];

    infoGroups = gPoster.selectAll("g.info-line")
        .data(infoLines)
        .join("g")
        .attr("class", "info-line")
        .attr("transform", (d, i) => `translate(${blockX}, ${blockTop + i * lineH})`);

    infoGroups.append("text")
        .attr("class", "info-label")
        .style("font", "8px system-ui, sans-serif")
        .style("fill", "#f5e9c9")
        .style("font-weight", "600")
        .style("pointer-events", "none")
        .text(d => d.label + " ");

    infoGroups.append("text")
        .attr("class", "info-value")
        .attr("dx", 44)   // fixed value column, clear of the widest label ("Released:")
        .style("font", "8px system-ui, sans-serif")
        .style("pointer-events", "none")
        .style("fill", "#f5e9c9");
});

//Change the movie poster and the details
function renderMovie(movie) {
  d3.csv('Posters.csv').then(data => {
    const row = data.find(d => +d.id === movie);
    if (!row) { console.log("no row with id 3"); return; }
    const posterUrl = row.Link ? `https://image.tmdb.org/t/p/original/${row.Link}` : "Untitled.png";
    gPoster.selectAll(".pie-image, .info-value")
      .transition().duration(4000).style("opacity", 0)
      .on("end", () => {
            // text values
            const values = {
                type:   row.Original === "TRUE" ? "Original" : "Based on a work",
                title:  row.title    ?? "—",
                genres: row.genres ? row.genres.split(',').slice(0, 2).map(g => g.trim()).join(', ') : "—",
                year:   row.release_date     ?? "—",
                rate:   Number.isFinite ? (+row.vote_average).toFixed(2): "—",
            };

            const img = new Image();
            img.onload = () => {
                infoGroups.select("text.info-value").text(d => values[d.key]);
                infoImg.attr("href", posterUrl);
                gPoster.selectAll(".pie-image, .info-value")
                    .transition().duration(1000).style("opacity", 1);
            };
            img.onerror = () => {
                // fallback if the URL 404s
                infoGroups.select("text.info-value").text(d => values[d.key]);
                infoImg.attr("href", "Untitled.png");
                gPoster.selectAll(".pie-image, .info-value")
                    .transition().duration(1000).style("opacity", 1);
            };
            img.src = posterUrl;
       });
  });
}


//get random number from 1 to max
function getRandomInt(max) {
  return Math.floor(Math.random() * max + 1);
}
const spinBtn = d3.select("#spin-arrow-btn");

let currentAngle = 0;
//When spin is clicked, spin the spinner and change out the poster and info
spinBtn.on("click", (event) => {
  event.stopPropagation();
  event.preventDefault();
  spinBtn.property("disabled", true);
  const currMovie = getRandomInt(movieLength);
  renderMovie(currMovie);
  const spinAmount = (((currMovie / movieLength * 360) - currentAngle + 360) % 360) + 360 * (getRandomInt(8) + 2);
  arrow
    .transition()
    .duration(5000)
    .ease(d3.easeCubicOut)
    .attrTween("transform", () => t => `rotate(${currentAngle + t * spinAmount})`)
    .on("end", () => {
      currentAngle = (currentAngle + spinAmount) % 360;
      arrow.attr("transform", `rotate(${currentAngle})`);
      spinBtn.property("disabled", false);
      revealSpinnerShares();
    });;
});

