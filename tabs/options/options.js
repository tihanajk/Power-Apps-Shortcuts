var allOptions = [];
var checkboxForm;
var checkboxMulti;
var checkboxBool;
var search;
var exportEntity = "";

document.addEventListener("DOMContentLoaded", function () {
  chrome.runtime.sendMessage(
    {
      action: "LOAD_OPTIONS",
    },
    function (response) {
      allOptions = response.options;
      exportEntity = response.entityName || "";

      renderRecordHeader(document.getElementById("entity-name"), {
        primaryName: response.primaryName,
        entityName: response.entityName,
        recordId: response.recordId,
      });

      renderTable(allOptions);
    },
  );

  checkboxForm = document.querySelector("input[name=formOnly]");
  checkboxForm.addEventListener("change", function () {
    filterTable();
  });

  checkboxMulti = document.querySelector("input[name=multiOnly]");
  checkboxMulti.addEventListener("change", function () {
    filterTable();
  });

  checkboxBool = document.querySelector("input[name=boolOnly]");
  checkboxBool.addEventListener("change", function () {
    filterTable();
  });

  search = document.querySelector("input[name=filter]");
  search.addEventListener("input", function () {
    filterTable();
  });

  document.getElementById("downloadBtn").addEventListener("click", () => window.paTable.safeExport(downloadData));
});

async function downloadData() {
  var mainTable = document.getElementById("big-table");

  var tempTable = helper.handleComplexTable(mainTable, ["Field"], ["Label", "Value", "State"]);

  var XLSX = await window.paEnsureXlsx();
  const workbook = XLSX.utils.table_to_book(tempTable, { sheet: "Option sets" });
  XLSX.writeFile(workbook, window.paTable.exportFileName("optionset_values", exportEntity));
}

function escapeHtml(text) {
  return window.paEsc.html(text);
}

function renderTable(options) {
  var content = `${
    options &&
    options
      .map(
        (o) =>
          `<tr id="main">
            <td>${o?.Multi ? `<span title="Multiselect optionset">Ⓜ️</span> ` : ""}${o?.Bool ? `<span title="Boolean">🅱️</span> ` : ""}${escapeHtml(o?.LogicalName)}${o?.OnForm ? ` <span title="On form">🟢</span>` : ""}</td>
            <td> ${makeMiniTable(o.Options)}</td>
          </tr>`,
      )
      .join("")
  }`;

  document.getElementById("dynamic-content").innerHTML = content;
  document.getElementById("options-count").innerHTML = "count: " + options.length;
}

function filterTable() {
  var formOnly = checkboxForm.checked;
  var multiOnly = checkboxMulti.checked;
  var boolOnly = checkboxBool.checked;
  var searchTerm = (search.value || "").toLowerCase();

  var filtered = allOptions.filter(
    (o) =>
      (!formOnly || o.OnForm) &&
      (!multiOnly || o.Multi) &&
      (!boolOnly || o.Bool) &&
      (!searchTerm ||
        o.LogicalName?.toLowerCase().includes(searchTerm) ||
        o.Options?.some(
          (v) =>
            v?.Label?.toLowerCase().includes(searchTerm) ||
            String(v?.Value ?? "")
              .toLowerCase()
              .includes(searchTerm),
        )),
  );

  renderTable(filtered);
}

function makeMiniTable(options) {
  var mini = `<table id="mini">
              <thead>
                <tr>
                  <th>Label</th>
                  <th>Value</th>
                  <th>State</th>
                </tr>
              </thead>
              <tbody>
              ${options
                .map(
                  (v) =>
                    `<tr id="mini-row">
                      <td>${escapeHtml(v?.Label)}</td>
                      <td>${escapeHtml(v?.Value)}</td>
                      <td>${v?.State == undefined ? "-" : escapeHtml(v?.State)}</td>
                  </tr>
                </tbody>`,
                )
                .join("")}
            </table>`;
  return mini;
}
