(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const region = $("region");
  const kind = $("kind");
  const search = $("school-search");
  const sort = $("sort");
  const owners = [...document.querySelectorAll('input[name="ownership"]')];
  const pageSize = 10;
  let page = 1;
  let expandedRegions = false;
  let selectedRows = [];
  let selectedPairs = new Map();

  const readYear = (year) => window.tuitionData[year].map(
    ([name, kind, ownership, region, status, amount]) => ({name, kind, ownership, region, status, amount})
  );
  const usable = (row) => row.amount > 0 && row.status !== "폐교";
  const raw2026 = readYear(2026);
  const current = raw2026.filter(usable);
  const prior = new Map(readYear(2025).filter(usable).map((row) => [row.name, row]));
  const format1 = new Intl.NumberFormat("ko-KR", {minimumFractionDigits: 1, maximumFractionDigits: 1});
  const format2 = new Intl.NumberFormat("ko-KR", {minimumFractionDigits: 2, maximumFractionDigits: 2});
  const countFormat = new Intl.NumberFormat("ko-KR");
  const collator = new Intl.Collator("ko-KR", {numeric: true});
  const regionLabel = (value) => value === "전남광주" ? "광주·전남" : value;
  const kindLabel = (value) => value === "대학교" ? "일반대학교" : value;
  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) =>
    ({"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"})[c]);

  function addOptions(select, values, label) {
    for (const value of [...new Set(values)].sort((a, b) => collator.compare(label(a), label(b)))) {
      select.add(new Option(label(value), value));
    }
  }
  addOptions(region, raw2026.map((row) => row.region), regionLabel);
  addOptions(kind, raw2026.map((row) => row.kind), kindLabel);

  const wan = (amount) => format1.format(amount / 10000);
  const money = (amount) => amount === undefined ? "—" : wan(amount) + "만 원";
  const count = (number) => countFormat.format(number) + "곳";
  const sign = (number) => number > 0 ? "+" : number < 0 ? "−" : "";
  const signed = (number, formatter) => sign(number) + formatter.format(Math.abs(number));
  const changeClass = (number) => number > 0 ? "positive" : number < 0 ? "negative" : "";
  const mean = (rows) => rows.reduce((total, row) => total + row.amount, 0) / rows.length;
  const percent = (numerator, denominator) => numerator / denominator * 100;

  function median(rows) {
    const values = rows.map((row) => row.amount).sort((a, b) => a - b);
    const middle = Math.floor(values.length / 2);
    return values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
  }

  function setMetric(id, value, unit, note, direction = "") {
    const target = $(id);
    target.className = "value" + (direction ? " " + direction : "");
    target.textContent = value;
    if (unit) {
      const suffix = document.createElement("span");
      suffix.textContent = unit;
      target.append(suffix);
    }
    $(id + "-note").textContent = note;
  }

  function filterRows() {
    const ownership = owners.find((input) => input.checked).value;
    const regionValue = region.value;
    const kindValue = kind.value;
    const matchesBase = (row) => (!ownership || row.ownership === ownership) &&
      (!kindValue || row.kind === kindValue);
    const matchesSelection = (row) => matchesBase(row) && (!regionValue || row.region === regionValue);

    const baseRows = current.filter(matchesBase);
    selectedRows = baseRows.filter(matchesSelection);
    const comparable = selectedRows.flatMap((row) => {
      const old = prior.get(row.name);
      return old && matchesSelection(old) ? [{old, row, diff: row.amount - old.amount}] : [];
    });
    selectedPairs = new Map(comparable.map((pair) => [pair.row.name, pair]));

    const selectedLabels = [
      ownership || "전체 설립구분", regionValue ? regionLabel(regionValue) : "전체 지역",
      kindValue ? kindLabel(kindValue) : "전체 학교 유형"
    ];
    $("scope").textContent = selectedLabels.join(" · ") + "  |  공시값 " + count(selectedRows.length) +
      " · 연도 비교 " + count(comparable.length);

    const up = comparable.filter((pair) => pair.diff > 0).length;
    const down = comparable.filter((pair) => pair.diff < 0).length;
    const same = comparable.length - up - down;
    renderSummary(selectedRows, comparable, up);
    renderChange(comparable.length, up, same, down);
    renderRegions(baseRows, regionValue);
    renderSchools();
  }

  const empty = (message) => '<p class="empty">' + escapeHtml(message) + "</p>";
  const bar = (width, extraClass = "") => '<div class="bar-track" aria-hidden="true"><div class="bar-fill ' +
    extraClass + '" style="--width:' + width + '%"></div></div>';
  const displayedAmount = (value) => '<span class="bar-value">' + wan(value) + "</span>";

  function renderSummary(rows, comparable, up) {
    const levelNote = rows.length ? "양수 공시 등록금 " + count(rows.length) : "선택 조건의 유효 공시값 없음";
    setMetric("current-mean", rows.length ? wan(mean(rows)) : "—", rows.length ? "만 원" : "", levelNote);
    setMetric("current-median", rows.length ? wan(median(rows)) : "—", rows.length ? "만 원" : "", levelNote);
    if (!comparable.length) {
      setMetric("difference", "—", "", "두 해를 비교할 학교·캠퍼스 없음");
      setMetric("increased", "—", "", "두 해를 비교할 학교·캠퍼스 없음");
      $("trend").innerHTML = empty("선택한 조건에서 두 해를 비교할 수 없습니다.");
      return;
    }
    const from = mean(comparable.map((pair) => pair.old));
    const to = mean(comparable.map((pair) => pair.row));
    const diff = comparable.reduce((total, pair) => total + pair.diff, 0) / comparable.length;
    const rate = percent(diff, from);
    const width = Math.max(from, to) * 1.09;
    setMetric("difference", signed(diff / 10000, format1), "만 원",
      signed(rate, format2) + "% · 비교 " + count(comparable.length), changeClass(diff));
    setMetric("increased", countFormat.format(up), "곳", "비교 대상의 " + format1.format(percent(up, comparable.length)) + "%");
    $("trend").innerHTML = '<div class="trend-bars">' +
      '<div class="bar-row"><span>2025년</span>' + bar(percent(from, width), "prior") + displayedAmount(from) + "</div>" +
      '<div class="bar-row"><span>2026년</span>' + bar(percent(to, width)) + displayedAmount(to) + "</div>" +
      '</div><div class="trend-foot"><span>비교 대상 ' + count(comparable.length) + "</span><strong>" +
      signed(diff / 10000, format1) + "만 원 (" + signed(rate, format2) + "%)</strong></div>";
  }

  function renderChange(total, up, same, down) {
    if (!total) {
      $("change").innerHTML = empty("인상·동결·인하를 집계할 학교가 없습니다.");
      return;
    }
    const shareUp = percent(up, total);
    const shareFlat = percent(up + same, total);
    const distribution = [
      ["인상", up, "var(--blue)"], ["동결", same, "var(--flat)"], ["인하", down, "var(--down)"]
    ];
    $("change").innerHTML = '<div class="change-viz">' +
      '<div class="donut" aria-hidden="true" style="--segments:conic-gradient(var(--blue) 0 ' +
      shareUp + '%, var(--flat) ' + shareUp + '% ' + shareFlat + '%, var(--down) ' + shareFlat +
      '% 100%)"><div class="donut-value">' + countFormat.format(total) +
      '<span>곳</span><small>비교 대상</small></div></div>' +
      '<ul class="legend">' + distribution.map(([label, number, color]) =>
        '<li><i aria-hidden="true" style="--swatch:' + color + '"></i><span>' + label +
        "</span><strong>" + count(number) + "</strong><span>" + format1.format(percent(number, total)) +
        "%</span></li>"
      ).join("") + "</ul></div>";
  }

  function renderRegions(rows, active) {
    const groups = new Map();
    for (const row of rows) {
      if (!groups.has(row.region)) groups.set(row.region, []);
      groups.get(row.region).push(row);
    }
    const data = [...groups].map(([name, schools]) => ({name, average: mean(schools), size: schools.length}))
      .sort((a, b) => b.average - a.average);
    const more = $("region-more");
    more.hidden = data.length <= 6;
    more.textContent = expandedRegions ? "상위 6개 지역 보기" : "전체 지역 보기";
    more.setAttribute("aria-expanded", String(expandedRegions || data.length <= 6));
    if (!data.length) {
      $("regions").innerHTML = empty("선택한 설립구분과 학교 유형의 지역별 공시값이 없습니다.");
      return;
    }
    const visible = expandedRegions ? data : data.slice(0, 6);
    if (active && !visible.some((row) => row.name === active)) {
      const selected = data.find((row) => row.name === active);
      if (selected) visible[visible.length - 1] = selected;
    }
    $("regions").innerHTML = '<div class="region-grid">' + visible.map(({name, average, size}) =>
      '<button type="button" class="bar-row region-row" data-region="' + escapeHtml(name) +
      '" aria-pressed="' + (name === active) + '"><span class="region-label">' + escapeHtml(regionLabel(name)) +
      "<small>" + count(size) + "</small></span>" + bar(percent(average, data[0].average * 1.06)) +
      displayedAmount(average) + "</button>"
    ).join("") + "</div>";
  }

  function renderSchools() {
    const term = search.value.trim().toLocaleLowerCase("ko");
    const rows = selectedRows.filter((row) => row.name.toLocaleLowerCase("ko").includes(term));
    const rate = (row) => {
      const pair = selectedPairs.get(row.name);
      return pair ? percent(pair.diff, pair.old.amount) : -Infinity;
    };
    const comparisons = {
      "amount-high": (a, b) => b.amount - a.amount,
      "amount-low": (a, b) => a.amount - b.amount,
      "rate-high": (a, b) => rate(b) - rate(a),
      name: (a, b) => collator.compare(a.name, b.name)
    };
    rows.sort((a, b) => comparisons[sort.value](a, b) || collator.compare(a.name, b.name));
    const maxPage = Math.max(1, Math.ceil(rows.length / pageSize));
    page = Math.min(page, maxPage);
    const first = (page - 1) * pageSize;
    const view = rows.slice(first, first + pageSize);
    $("school-rows").innerHTML = view.length ? view.map((row) => {
      const pair = selectedPairs.get(row.name);
      const change = pair ? rate(row) : 0;
      return '<tr><th scope="row">' + escapeHtml(row.name) + "<small>" + escapeHtml(kindLabel(row.kind)) +
        "</small></th><td>" + escapeHtml(row.ownership) + "</td><td>" + escapeHtml(regionLabel(row.region)) +
        "</td><td>" + money(pair?.old.amount) + "</td><td><strong>" + money(row.amount) +
        '</strong></td><td class="' + changeClass(change) + '">' +
        (pair ? signed(change, format2) + "%" : "—") + "</td></tr>";
    }).join("") : '<tr><td class="empty-cell" colspan="6">조건에 맞는 학교·캠퍼스가 없습니다.</td></tr>';
    $("table-count").textContent = rows.length ?
      "전체 " + count(rows.length) + " · " + (first + 1) + "–" + (first + view.length) + " 표시" : "표시할 학교 없음";
    $("table-page").textContent = page + " / " + maxPage;
    $("prev").disabled = page === 1;
    $("next").disabled = page === maxPage;
  }

  function applyFilters() {
    page = 1;
    filterRows();
  }

  for (const control of [region, kind, ...owners]) control.addEventListener("change", applyFilters);
  $("reset").addEventListener("click", () => {
    owners[0].checked = true;
    region.value = "";
    kind.value = "";
    search.value = "";
    sort.value = "amount-high";
    expandedRegions = false;
    applyFilters();
  });
  $("regions").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-region]");
    if (!button) return;
    region.value = region.value === button.dataset.region ? "" : button.dataset.region;
    applyFilters();
    const replacement = [...$("regions").querySelectorAll("button")].find(
      (candidate) => candidate.dataset.region === button.dataset.region
    );
    (replacement || region).focus({preventScroll: true});
  });
  $("region-more").addEventListener("click", () => {
    expandedRegions = !expandedRegions;
    filterRows();
  });
  search.addEventListener("input", () => { page = 1; renderSchools(); });
  sort.addEventListener("change", () => { page = 1; renderSchools(); });
  $("prev").addEventListener("click", () => { page -= 1; renderSchools(); });
  $("next").addEventListener("click", () => { page += 1; renderSchools(); });

  const tabs = [$("tab-pdf"), $("tab-video")];
  const panels = [$("panel-pdf"), $("panel-video")];
  const pdfUrl = $("open-media").getAttribute("href");
  const video = panels[1].querySelector("video");
  const videoUrl = video.querySelector("source").getAttribute("src");
  function activateMedia(index) {
    tabs.forEach((tab, i) => {
      const selected = i === index;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      panels[i].hidden = !selected;
    });
    if (index === 0) video.pause();
    $("open-media").setAttribute("href", index === 0 ? pdfUrl : videoUrl);
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => activateMedia(index));
    tab.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const destination = event.key === "Home" ? 0 : event.key === "End" ? 1 : 1 - index;
      activateMedia(destination);
      tabs[destination].focus();
    });
  });

  filterRows();
})();
