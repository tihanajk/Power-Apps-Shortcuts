document.addEventListener("DOMContentLoaded", function () {
  getVariables();

  search = document.querySelector("input[name=filter]");
  search.addEventListener("input", function () {
    filterResults();
  });

  document.getElementById("downloadBtn").addEventListener("click", () => window.paTable.safeExport(downloadData));
  document.getElementById("createBtn").addEventListener("click", () => openCreateModal());

  document.addEventListener("click", function (e) {
    if (e.target.classList.contains("edit-btn")) {
      var id = e.target.dataset.id;
      var variable = allVariables.find((v) => v.id === id);
      if (variable) openEditModal(variable);
    }
    if (e.target.id === "modal-cancel" || e.target.id === "create-cancel") {
      closeModal();
    }
    if (e.target.id === "modal-save") {
      saveVariable();
    }
    if (e.target.id === "create-save") {
      createVariable();
    }
  });
});

async function downloadData() {
  var table = document.getElementById("main");

  var XLSX = await window.paEnsureXlsx();
  const workbook = XLSX.utils.table_to_book(table, { sheet: "Environment variables" });
  XLSX.writeFile(workbook, window.paTable.exportFileName("environment_variables"));
}

var search;
var allVariables = [];
var solutions = [];
var solutionCombo = null;
var LAST_SOLUTION_KEY = "envVarLastSolution";

function getVariables() {
  chrome.runtime.sendMessage(
    {
      action: "GET_ENVIRONMENT_VARIABLES",
    },
    function (response) {
      allVariables = response.data.variables;
      solutions = response.data.solutions || [];
      renderResults(response.data);
    },
  );
}

function filterResults() {
  var searchFilter = search.value.toLowerCase();
  var filtered = allVariables.filter(
    (v) =>
      v.name.toLowerCase().includes(searchFilter) ||
      (v.displayName != null && v.displayName.toLowerCase().includes(searchFilter)) ||
      (v.value != null && v.value.toString().toLowerCase().includes(searchFilter)) ||
      (v.defaultValue != null && v.defaultValue.toString().toLowerCase().includes(searchFilter)),
  );
  renderResults({ variables: filtered });
}

function renderResults(data) {
  var variables = data.variables;

  var content = `<div class="count">count: ${variables.length}</div>`;
  content += `<div class="table-container">
                <table id="main">
                    <thead>
                        <tr>
                            <th>Display Name</th>
                            <th>Schema Name</th>
                            <th>Default Value</th>
                            <th>Value</th>
                           <th></th>
                        </tr>
                    </thead>
                <tbody>`;

  variables.forEach((d) => {
    var defaultVal = d.defaultValue != null ? d.defaultValue : "";
    var val = d.value != null ? d.value : "<span style='color:#9ca3af;font-style:italic'>-</span>";
    var displayName = d.displayName != null ? d.displayName : "";
    content += `<tr>
        <td>${displayName}</td>
        <td>
        <a href="${d.link}" target="_blank">${d.name}</a>
        </td>
        <td>${defaultVal}</td>
        <td>${val}</td>
        <td><button class="edit-btn" data-id="${d.id}">Edit</button></td>
    </tr>`;
  });

  content += `</tbody></table></div>`;

  document.getElementById("variables-content").innerHTML = content;
}

function openEditModal(variable) {
  var currentVal = variable.value != null ? variable.value : "";
  var defaultVal = variable.defaultValue != null ? variable.defaultValue : "";

  var modal = document.createElement("div");
  modal.className = "modal-overlay";
  modal.id = "edit-modal";
  modal.innerHTML = `
    <div class="modal-content">
      <h2 class="modal-title">${variable.displayName || variable.name}</h2>
      <div class="modal-field">
        <label class="modal-label" for="modal-default-input">Default Value</label>
        <textarea id="modal-default-input" class="modal-input" rows="3">${defaultVal}</textarea>
      </div>
      <div class="modal-field">
        <label class="modal-label" for="modal-value-input">Current Value</label>
        <textarea id="modal-value-input" class="modal-input" rows="3">${currentVal}</textarea>
      </div>
      <div class="modal-actions">
        <button id="modal-cancel" class="modal-btn modal-btn-cancel">Cancel</button>
        <button id="modal-save" class="modal-btn modal-btn-save" data-id="${variable.id}" data-valueid="${variable.valueId || ""}">Save</button>
      </div>
    </div>
  `;

  document.body.appendChild(modal);
  document.getElementById("modal-default-input").focus();
}

function closeModal() {
  document.querySelectorAll(".modal-overlay").forEach((m) => m.remove());
}

function openCreateModal() {
  var lastSolution = "";
  try {
    lastSolution = localStorage.getItem(LAST_SOLUTION_KEY) || "";
  } catch (e) {}
  if (!solutions.some((s) => s.uniqueName === lastSolution)) lastSolution = "";
  var prefixBySolution = {};
  var solutionOptions = [{ value: "", label: "(none — Default solution)" }].concat(
    solutions.map((s) => {
      prefixBySolution[s.uniqueName] = s.prefix;
      return { value: s.uniqueName, label: s.name + (s.prefix ? ` (${s.prefix})` : "") };
    }),
  );

  var modal = document.createElement("div");
  modal.className = "modal-overlay";
  modal.id = "create-modal";
  modal.innerHTML = `
    <div class="modal-content">
      <h2 class="modal-title">New environment variable</h2>
      <div class="modal-field">
        <label class="modal-label">Solution</label>
        <div id="create-solution-host"></div>
      </div>
      <div class="modal-field">
        <label class="modal-label" for="create-display-input">Display Name</label>
        <input id="create-display-input" class="modal-input" type="text" />
      </div>
      <div class="modal-field">
        <label class="modal-label" for="create-schema-input">Schema Name</label>
        <input id="create-schema-input" class="modal-input" type="text" placeholder="e.g. new_myVariable" />
      </div>
      <div class="modal-field">
        <label class="modal-label" for="create-type-input">Type</label>
        <select id="create-type-input" class="modal-input">
          <option value="100000000">String</option>
          <option value="100000001">Number</option>
          <option value="100000002">Boolean</option>
          <option value="100000003">JSON</option>
        </select>
      </div>
      <div class="modal-field">
        <label class="modal-label" for="create-default-input">Default Value</label>
        <textarea id="create-default-input" class="modal-input" rows="2"></textarea>
      </div>
      <div class="modal-field">
        <label class="modal-label" for="create-value-input">Current Value</label>
        <textarea id="create-value-input" class="modal-input" rows="2"></textarea>
      </div>
      <div class="modal-actions">
        <button id="create-cancel" class="modal-btn modal-btn-cancel">Cancel</button>
        <button id="create-save" class="modal-btn modal-btn-save">Create</button>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  // Keep the schema name's prefix in sync with the selected solution's publisher, unless the user typed their own.
  var schemaInput = document.getElementById("create-schema-input");
  var appliedPrefix = "";
  function applyPrefix(solutionUniqueName) {
    var prefix = prefixBySolution[solutionUniqueName] ? prefixBySolution[solutionUniqueName] + "_" : "";
    var current = schemaInput.value;
    if (current === "" || current === appliedPrefix) schemaInput.value = prefix;
    else if (appliedPrefix && current.indexOf(appliedPrefix) === 0) schemaInput.value = prefix + current.slice(appliedPrefix.length);
    appliedPrefix = prefix;
    schemaInput.placeholder = "e.g. " + (prefix || "new_") + "myVariable";
  }

  solutionCombo = paModal.combobox(
    {
      options: solutionOptions,
      defaultValue: lastSolution,
      placeholder: "Type to search solutions...",
      onChange: (value) => applyPrefix(value || ""),
    },
    modal,
  );
  document.getElementById("create-solution-host").appendChild(solutionCombo.element);
  applyPrefix(lastSolution);

  document.getElementById("create-display-input").focus();
}

function createVariable() {
  var solutionUniqueName = solutionCombo ? solutionCombo.getValue() : "";
  var displayName = document.getElementById("create-display-input").value.trim();
  var schemaName = document.getElementById("create-schema-input").value.trim();
  var type = document.getElementById("create-type-input").value;
  var defaultValue = document.getElementById("create-default-input").value;
  var value = document.getElementById("create-value-input").value;

  if (!schemaName) {
    paModal.alert("Schema name is required");
    return;
  }

  try {
    localStorage.setItem(LAST_SOLUTION_KEY, solutionUniqueName);
  } catch (e) {}

  var createBtn = document.getElementById("create-save");
  createBtn.disabled = true;
  createBtn.textContent = "Creating...";

  chrome.runtime.sendMessage({
    action: "CREATE_ENV_VAR",
    displayName: displayName,
    schemaName: schemaName,
    type: type,
    defaultValue: defaultValue,
    value: value,
    solutionUniqueName: solutionUniqueName,
  });
}

function saveVariable() {
  var saveBtn = document.getElementById("modal-save");
  var definitionId = saveBtn.dataset.id;
  var valueId = saveBtn.dataset.valueid;
  var newValue = document.getElementById("modal-value-input").value;
  var newDefaultValue = document.getElementById("modal-default-input").value;

  var updateDefault = newDefaultValue !== allVariables.find((v) => v.id === definitionId).defaultValue;
  var updateValue = newValue !== (allVariables.find((v) => v.id === definitionId).value || "");

  saveBtn.disabled = true;
  saveBtn.textContent = "Saving...";

  chrome.runtime.sendMessage({
    action: "SAVE_ENV_VAR",
    definitionId: definitionId,
    valueId: valueId,
    value: newValue,
    defaultValue: newDefaultValue,
    updateDefault: updateDefault,
    updateValue: updateValue,
  });
}

// Listen for save result from background
chrome.runtime.onMessage.addListener((request) => {
  if (request.action === "ENV_VAR_SAVED") {
    closeModal();
    getVariables();
  } else if (request.action === "ENV_VAR_SAVE_ERROR") {
    var saveBtn = document.getElementById("modal-save");
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.textContent = "Save";
    }
    var createBtn = document.getElementById("create-save");
    if (createBtn) {
      createBtn.disabled = false;
      createBtn.textContent = "Create";
    }
    paModal.alert("Error saving: " + request.error);
  } else if (request.action === "ENV_VAR_REFRESHED") {
    allVariables = request.data.variables;
    solutions = request.data.solutions || solutions;
    renderResults(request.data);
  }
});
