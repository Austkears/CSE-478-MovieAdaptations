var svg1 = d3.select('#scene1');

const radius = 75;

const toolTip = d3.select("body").append("div")
  .attr("class", "tooltip")
  .style("position", "absolute")
  .style("pointer-events", "none")
  .style("opacity", 0);

//Pie chart with mouse hover effects
d3.csv('dataset.csv').then(data => {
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
                .style("left", event.pageX + "px")
                .style("top", (event.pageY - 30) + "px")
                .html(`Based On: <b>${d.data.basedOn}</b><br>Count: ${d.data.count}`);
        })
        .on("mousemove", (event) => {
            toolTip
                .style("left", event.pageX + "px")
                .style("top", (event.pageY - 30) + "px");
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
});

var svg2 = d3.select('#scene2');

const svgEl = d3.select('#scene2').node();
const [, , vbWidth, vbHeight] = svgEl.getAttribute('viewBox').split(/\s+/).map(Number);

const margin = { top: 10, right: 10, bottom: 20, left: 40 };
const width  = vbWidth  - margin.left - margin.right;   // 400 - 60 = 340
const height = vbHeight - margin.top  - margin.bottom;  // 200 - 50 = 150

d3.csv('dataset.csv').then(data => {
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
          .style("left", (event.pageX) + "px")
          .style("top", (event.pageY - 30) + "px")
          .html(`
            Year: <b>${d.data.year}</b><br>
            Based on:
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

});
     
var svg3 = d3.select('#scene3');
//Genre Bar Graph
d3.csv('dataset.csv').then(data => {
  const margin = { top: 10, right: 10, bottom: 60, left: 40 };
  const width  = vbWidth  - margin.left - margin.right;   
  const height = vbHeight - margin.top  - margin.bottom; 
  svg = svg3.append('g')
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
            .style("left", event.pageX + "px")
            .style("top", (event.pageY - 30) + "px")
            .html(`<b>${d.data.genre}</b><br>
                <b>${d.key.replace("percent","")}:</b> ${d.data[d.key].toFixed(1)}% (${d.key === "percentTRUE" ? d.data.TRUE : d.data.FALSE} films)`);
    })
    .on("mousemove", (event) => {
        toolTip
            .style("left", event.pageX + "px")
            .style("top", (event.pageY - 30) + "px");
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
});

var svg4 = d3.select('#scene4');
//Box Plot
d3.csv('dataset.csv').then(data => {
  const margin = { top: 10, right: 100, bottom: 40, left: 100 };
  const width  = vbWidth  - margin.left - margin.right;   
  const height = vbHeight - margin.top  - margin.bottom; 
  svg = svg4.append('g')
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
    .call(d3.axisBottom(x).tickFormat(d => d === "TRUE" ? "Based On" : "Original"));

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
  .attr("stroke-width", 1)
  .on("mouseover", function (event, d) {
    d3.select(this).attr("stroke-width", 2);
    toolTip.transition().duration(200).style("opacity", 0.8);
    toolTip
      .style("left", event.pageX + "px")
      .style("top",  (event.pageY - 30) + "px")
      .html(`<b>Min:</b> ${fmtMoney(d.whiskerLo)}`);
  })
  .on("mousemove", function (event) {
    toolTip
      .style("left", event.pageX + "px")
      .style("top",  (event.pageY - 30) + "px");
  })
  .on("mouseout", function () {
    d3.select(this).attr("stroke-width", 1);
    toolTip.transition().duration(200).style("opacity", 0);
  });
  box.append("line")
    .attr("x1", bw * 0.25).attr("x2", bw * 0.75)
    .attr("y1", d => y(d.whiskerHi)).attr("y2", d => y(d.whiskerHi))
    .attr("stroke", "#f5e9c9")
    .style("pointer-events", "stroke")
    .style("cursor", "pointer")
    .attr("stroke-width", 1)
    .on("mouseover", function (event, d) {
        d3.select(this).attr("stroke-width", 2);
        toolTip.transition().duration(200).style("opacity", 0.8);
        toolTip
        .style("left", event.pageX + "px")
        .style("top",  (event.pageY - 30) + "px")
        .html(`<b>Max:</b> ${fmtMoney(d.whiskerHi)}`);
    })
    .on("mousemove", function (event) {
        toolTip
        .style("left", event.pageX + "px")
        .style("top",  (event.pageY - 30) + "px");
    })
    .on("mouseout", function () {
        d3.select(this).attr("stroke-width", 1);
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
    .style("pointer-events", "all")
    .style("cursor", "pointer")
    .attr("stroke-width", 1)
    .on("mouseover", function (event, d) {
        d3.select(this).attr("stroke-width", 2);
        toolTip.transition().duration(200).style("opacity", 0.8);
        toolTip
        .style("left", event.pageX + "px")
        .style("top",  (event.pageY - 30) + "px")
        .html(`
            <b>Q3:</b> ${fmtMoney(d.q3)}<br>
            <b>Median:</b> ${fmtMoney(d.med)}<br>
            <b>Q1:</b> ${fmtMoney(d.q1)}
        `);
    })
    .on("mousemove", function (event) {
        toolTip
        .style("left", event.pageX + "px")
        .style("top",  (event.pageY - 30) + "px");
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

});