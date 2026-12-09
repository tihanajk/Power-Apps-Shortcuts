var state = {
  entityName: "",
  url: "",
  page: 1,
  hasMore: false,
  paged: false,
  navigating: false,
};

// In-memory model for the current page, so sort/filter can re-render without refetching.
var view = {
  rows: [],
  columns: [],
  sort: { key: "", dir: 1 },
  filter: "",
};

// Web API annotation suffixes (present because the request asks for all annotations).
var FORMATTED = "@OData.Community.Display.V1.FormattedValue";
var LOOKUP_ENTITY = "@Microsoft.Dynamics.CRM.lookuplogicalname";

function escapeHtml(text) {
  return window.paEsc.html(text);
}

function escapeAttr(s) {
  return window.paEsc.attr(s);
}

document.addEventListener("DOMContentLoaded", function () {
  getFetchResults();

  var search = document.querySelector("input[name=filter]");
  if (search) {
    search.addEventListener("input", function () {
      view.filter = search.value.toLowerCase();
      renderTable();
    });
  }

  // Content is re-rendered on each page, so delegate the click once.
  document.getElementById("fetch-content").addEventListener("click", function (e) {
    // Lookup links open their own record; don't also trigger the row link.
    if (e.target.closest("a")) return;
    var row = e.target.closest("tr.clickable");
    if (!row) return;
    var recordUrl = row.getAttribute("data-url");
    if (recordUrl) window.open(recordUrl, "_blank");
  });

  document.getElementById("prevPage").addEventListener("click", function () {
    if (state.page > 1) goToPage(state.page - 1);
  });
  document.getElementById("nextPage").addEventListener("click", function () {
    if (state.hasMore) goToPage(state.page + 1);
  });

  var pageInput = document.getElementById("pageInput");
  pageInput.addEventListener("change", jumpToInputPage);
  pageInput.addEventListener("keydown", function (e) {
    if (e.key === "Enter") jumpToInputPage();
  });
});

function jumpToInputPage() {
  var target = parseInt(document.getElementById("pageInput").value, 10);
  if (!target || target < 1) target = 1;
  if (target === state.page) return;
  goToPage(target);
}

// Fetches the next/previous 5000-row page on demand from the source Dataverse tab.
function goToPage(page) {
  if (state.navigating) return;
  state.navigating = true;
  updatePager();
  renderLoading(state.entityName);
  chrome.runtime.sendMessage({ action: "REQUEST_FETCH_PAGE", page: page });
}

function getFetchResults() {
  chrome.runtime.sendMessage(
    {
      action: "GET_FETCH",
    },
    function (response) {
      applyData(response);
    },
  );

  document.getElementById("downloadBtn").addEventListener("click", () => downloadData());
}

// Results arrive after the tab has already opened in a loading state.
chrome.runtime.onMessage.addListener(function (request) {
  if (request.action === "FETCH_READY") {
    applyData({
      fetchData: request.data.result,
      fetchEntityName: request.data.entityName,
      url: request.data.url,
      page: request.data.page,
      hasMore: request.data.hasMore,
      paged: request.data.paged,
      loading: false,
    });
  } else if (request.action === "FETCH_PAGE_READY") {
    state.navigating = false;
    if (request.data.error) {
      renderLoading(state.entityName);
      document.getElementById("fetch-content").innerHTML = `<div class="empty">⚠️ ${escapeHtml(request.data.error)}</div>`;
      updatePager();
      return;
    }
    state.page = request.data.page;
    state.hasMore = request.data.hasMore === true;
    renderPage(request.data.result);
  }
});

function applyData(response) {
  if (!response) return;

  if (response.loading) {
    renderLoading(response.fetchEntityName);
    return;
  }

  state.entityName = response.fetchEntityName || state.entityName;
  state.url = response.url || state.url;
  state.page = response.page || 1;
  state.hasMore = response.hasMore === true;
  state.paged = response.paged === true;
  state.navigating = false;

  renderPage(response.fetchData);
}

function renderPage(fetchData) {
  view.rows = (fetchData && fetchData.entities) || [];
  view.columns = buildColumns(view.rows);
  // Drop a stale sort if the chosen column is gone (new query/entity).
  if (view.sort.key && !view.columns.some((c) => c.key === view.sort.key)) {
    view.sort = { key: "", dir: 1 };
  }

  setTitle(state.entityName);
  document.getElementById("count-row").style.display = view.rows.length ? "flex" : "none";
  renderTable();
  // New data (page change / new query) starts at the top-left.
  var wrapper = document.querySelector("#fetch-content .table-wrapper");
  if (wrapper) {
    wrapper.scrollLeft = 0;
    wrapper.scrollTop = 0;
  }
  updatePager();
}

function setTitle(entityName) {
  if (entityName) {
    document.getElementById("title").textContent = "Fetched data for entity " + entityName.toUpperCase();
  }
}

// Columns come from the first row: skip the etag and all annotation keys, and
// label lookup columns (_x_value) by their field name.
function buildColumns(rows) {
  var cols = [];
  if (!rows.length) return cols;
  Object.keys(rows[0]).forEach(function (key) {
    if (key === "@odata.etag" || key.indexOf("@") !== -1) return;
    var lookup = /^_(.+)_value$/.exec(key);
    cols.push({ key: key, label: lookup ? lookup[1] : key, lookup: !!lookup });
  });
  return cols;
}

// Display text for a cell: prefer the Web API formatted value (lookup name,
// option-set label, formatted date/money), else the raw value.
function cellText(r, key) {
  var fv = r[key + FORMATTED];
  if (fv != null && fv !== "") return String(fv);
  return rawText(r, key);
}

// The underlying stored value (GUID, option-set number, ISO date, …).
function rawText(r, key) {
  var v = r[key];
  if (v == null) return "";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

// Direct link to the record referenced by a lookup column, when resolvable.
function lookupUrl(r, key) {
  if (!state.url) return "";
  var target = r[key + LOOKUP_ENTITY];
  var id = r[key];
  if (!target || !id) return "";
  return state.url + "/main.aspx?pagetype=entityrecord&etn=" + encodeURIComponent(target) + "&id=" + encodeURIComponent(id);
}

// The GUID of the record on each row (for the primary row link).
function getRecordId(r) {
  var primaryIdField = state.entityName + "id";
  if (r[primaryIdField]) return r[primaryIdField];
  var guidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  for (const [key, value] of Object.entries(r)) {
    if (key.endsWith("id") && typeof value === "string" && guidRegex.test(value)) return value;
  }
  return null;
}

function renderTable() {
  var content = document.getElementById("fetch-content");
  // Remember the current scroll so a sort/filter re-render doesn't jump to the start.
  var prevWrapper = content.querySelector(".table-wrapper");
  var prevLeft = prevWrapper ? prevWrapper.scrollLeft : 0;
  var prevTop = prevWrapper ? prevWrapper.scrollTop : 0;

  if (!view.rows.length) {
    content.innerHTML = '<div class="empty">No data</div>';
    document.getElementById("count").textContent = "count: 0";
    return;
  }

  var cols = view.columns;
  var term = view.filter;

  var visible = view.rows
    .map((r, i) => ({ r: r, n: i + 1 }))
    .filter(function (item) {
      if (!term) return true;
      return cols.some((c) => cellText(item.r, c.key).toLowerCase().indexOf(term) !== -1 || rawText(item.r, c.key).toLowerCase().indexOf(term) !== -1);
    });

  visible = paTable.sortRows(visible, view.sort, (item, key) => cellText(item.r, key));

  document.getElementById("count").textContent = term ? "count: " + visible.length + " / " + view.rows.length : "count: " + view.rows.length;

  var head =
    '<th class="idx-col">#</th>' +
    cols
      .map((c) => '<th data-sort="' + escapeAttr(c.key) + '" title="' + escapeAttr(c.key) + '">' + escapeHtml(c.label) + paTable.arrow(view.sort, c.key) + "</th>")
      .join("");

  var body = visible
    .map(function (item) {
      var r = item.r;
      var recordId = getRecordId(r);
      var recordUrl = state.url && recordId ? state.url + "/main.aspx?pagetype=entityrecord&etn=" + encodeURIComponent(state.entityName) + "&id=" + encodeURIComponent(recordId) : "";

      var cells =
        '<td class="idx-col" data-v="' + item.n + '">' + item.n + "</td>" +
        cols
          .map(function (c) {
            var display = cellText(r, c.key);
            var raw = rawText(r, c.key);
            // Export both so the raw value isn't lost: "display (raw)" when they differ.
            var exportVal = display && raw && display !== raw ? display + " (" + raw + ")" : display || raw;
            var dataV = ' data-v="' + escapeAttr(exportVal) + '"';

            if (!display && !raw) return "<td" + dataV + '><span class="muted">—</span></td>';

            var main;
            if (c.lookup) {
              var lu = lookupUrl(r, c.key);
              main = lu
                ? '<a class="lookup-link" href="' + escapeAttr(lu) + '" target="_blank" rel="noopener">' + escapeHtml(display || raw) + "</a>"
                : escapeHtml(display || raw);
            } else {
              main = escapeHtml(display || raw);
            }

            var html = '<span class="cell-display">' + main + "</span>";
            // Show the raw value underneath only when it differs from the display value.
            if (display && raw && display !== raw) {
              html += '<span class="cell-raw" title="stored value">' + escapeHtml(raw) + "</span>";
            }
            return "<td" + dataV + ">" + html + "</td>";
          })
          .join("");

      return "<tr" + (recordUrl ? ' class="clickable" data-url="' + escapeAttr(recordUrl) + '"' : "") + ">" + cells + "</tr>";
    })
    .join("");

  content.innerHTML =
    '<div class="table-container"><div class="table-wrapper">' +
    '<table id="main"><thead><tr>' +
    head +
    "</tr></thead><tbody>" +
    body +
    "</tbody></table></div></div>";

  var table = document.getElementById("main");
  paTable.makeResizable(table);
  paTable.bindSortHeaders(table, view.sort, renderTable);

  // Restore the scroll position captured before the re-render.
  var wrapper = content.querySelector(".table-wrapper");
  if (wrapper) {
    wrapper.scrollLeft = prevLeft;
    wrapper.scrollTop = prevTop;
  }
}

function updatePager() {
  var pager = document.getElementById("pager");
  // Only show paging controls when there is actually more than one page.
  var needed = state.paged && (state.hasMore || state.page > 1);
  pager.style.display = needed ? "flex" : "none";
  if (!needed) return;

  var pageInput = document.getElementById("pageInput");
  if (document.activeElement !== pageInput) pageInput.value = state.page;
  pageInput.disabled = state.navigating;
  document.getElementById("prevPage").disabled = state.navigating || state.page <= 1;
  document.getElementById("nextPage").disabled = state.navigating || !state.hasMore;
}

function renderLoading(entityName) {
  setTitle(entityName);
  document.getElementById("fetch-content").innerHTML = '<div class="loading"><div class="spinner"></div><span>Retrieving records…</span></div>';
}

function downloadData() {
  var table = document.getElementById("main");
  var title = document.getElementById("title").textContent;
  // exportTable sanitizes the sheet name and lazy-loads the xlsx library.
  return window.paTable.exportTable(table, title || "FetchXML results", window.paTable.exportFileName("fetchxml_results"));
}
