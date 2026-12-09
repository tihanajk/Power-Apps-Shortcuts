var tableAccessRows = [];
var tableAccessOrgId = "";
var tableAccessColumns = ["Create", "Read", "Write", "Delete", "Append", "AppendTo", "Assign", "Share"];
var tableAccessScopeOrder = ["User", "Business unit", "Parent and child business units", "Organization"];
var tableAccessScopeIcons = {
  "None": { color: "none", svg: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>' },
  "User": { color: "user", svg: '<circle cx="12" cy="7" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>' },
  "Business unit": { color: "business", svg: '<path d="M4 21V4h16v17M2 21h20M8 8h2m4 0h2M8 12h2m4 0h2M10 21v-5h4v5"/>' },
  "Parent and child business units": { color: "business", svg: '<rect x="2" y="3" width="8" height="8" rx="1"/><rect x="14" y="13" width="8" height="8" rx="1"/><path d="M6 11v6h8"/>' },
  "Organization": { color: "organization", svg: '<rect x="9" y="2" width="6" height="5"/><rect x="2" y="17" width="6" height="5"/><rect x="16" y="17" width="6" height="5"/><path d="M12 7v5M5 17v-5h14v5"/>' },
  "Record filter": { color: "filter", svg: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>' }
};

function escapeTableAccess(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function tableAccessGuid(value) {
  var id = String(value || "").trim().replace(/^\{(.+)\}$/, "$1");
  return /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id) ? id : "";
}

function tableAccessRoleUrl(roleId) {
  var orgId = tableAccessGuid(tableAccessOrgId);
  var id = tableAccessGuid(roleId);
  return orgId && id
    ? "https://admin.powerplatform.microsoft.com/settingredirect/" + orgId + "/securityroles/" + id + "/roleeditor"
    : "";
}

function renderTableAccessScope(value) {
  var icon = tableAccessScopeIcons[value] ||
    (value.indexOf("Record filter: ") === 0 ? tableAccessScopeIcons["Record filter"] : null);
  if (!icon) return '<span class="access-scope-unknown">' + escapeTableAccess(value) + "</span>";
  return '<span class="access-scope access-scope-' + icon.color + '" role="img" aria-label="' + escapeTableAccess(value) +
    '" title="' + escapeTableAccess(value) + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    icon.svg + "</svg></span>";
}

function highestTableAccessScopes(scopes) {
  var highest = -1;
  var otherScopes = new Set();
  scopes.forEach(function (scope) {
    var rank = tableAccessScopeOrder.indexOf(scope);
    if (rank >= 0) highest = Math.max(highest, rank);
    else otherScopes.add(scope);
  });
  return (highest >= 0 ? [tableAccessScopeOrder[highest]] : []).concat(Array.from(otherScopes));
}

function renderTableAccess() {
  var search = document.getElementById("search").value.toLowerCase().trim();
  var rows = tableAccessRows.filter(function (row) {
    return [row.displayName, row.table, row.role, row.roleId, row.source].some(function (value) {
      return String(value || "").toLowerCase().includes(search);
    });
  });
  var content = document.getElementById("access-content");
  var count = document.getElementById("access-count");
  if (!rows.length) {
    count.textContent = "";
    content.className = "access-empty";
    content.textContent = search ? "No matching table privileges." : "No table privileges were found for this user's roles.";
    return;
  }
  content.className = "";
  var header = tableAccessColumns.map(function (column) {
    return '<th scope="col">' + (column === "AppendTo" ? "Append to" : column) + "</th>";
  }).join("");
  function cellsFor(access) {
    return tableAccessColumns.map(function (column) {
      var value = access[column];
      var scopes = Array.isArray(value) ? value : (value ? [value] : []);
      return scopes.length
        ? '<td data-v="' + escapeTableAccess(scopes.join(", ")) + '">' + scopes.map(renderTableAccessScope).join(" ") + "</td>"
        : '<td data-v="—">' + renderTableAccessScope("None") + "</td>";
    }).join("");
  }
  var groups = new Map();
  rows.forEach(function (row) {
    if (!groups.has(row.table)) groups.set(row.table, []);
    groups.get(row.table).push(row);
  });
  count.textContent = groups.size + (groups.size === 1 ? " table" : " tables") + " · " +
    rows.length + (rows.length === 1 ? " role row" : " role rows");
  var body = Array.from(groups.entries()).map(function (entry) {
    var table = entry[0];
    var visibleRows = entry[1];
    var combined = {};
    tableAccessColumns.forEach(function (column) {
      var scopes = new Set();
      // Aggregate over the currently visible (filtered) rows so the summary
      // matches the role rows shown beneath it, not the full unfiltered set.
      visibleRows.forEach(function (row) {
        if (row.access[column]) scopes.add(row.access[column]);
      });
      combined[column] = highestTableAccessScopes(scopes);
    });
    var tableText = visibleRows[0].displayName + " (" + table + ")";
    var summary = '<tr class="access-summary"><td data-v="' + escapeTableAccess(tableText) +
      '"><span class="access-table-name">' + escapeTableAccess(visibleRows[0].displayName) +
      '</span><span class="access-detail">' + escapeTableAccess(table) +
      '</span></td><td><strong>All role grants</strong></td><td>All roles</td>' + cellsFor(combined) + "</tr>";
    return summary + visibleRows.map(function (row) {
      var roleText = row.role + " (" + row.roleId + ")";
      var roleUrl = tableAccessRoleUrl(row.roleId);
      var roleName = roleUrl
        ? '<a class="access-role-name" href="' + roleUrl + '" target="_blank" rel="noopener noreferrer" title="Open security role in Power Platform admin center">' + escapeTableAccess(row.role) + "</a>"
        : '<span class="access-role-name">' + escapeTableAccess(row.role) + "</span>";
      return '<tr class="access-role"><td data-v="' + escapeTableAccess(tableText) +
        '"><span class="access-table-name">' + escapeTableAccess(row.displayName) +
        '</span><span class="access-detail">' + escapeTableAccess(row.table) +
        '</span></td><td data-v="' + escapeTableAccess(roleText) +
        '">' + roleName +
        '<span class="access-role-source">' + escapeTableAccess(row.source === "Direct" ? "Directly assigned" : row.source) +
        '</span><span class="access-detail access-role-id">' + escapeTableAccess(row.roleId) +
        "</span></td><td>" + escapeTableAccess(row.source) + "</td>" +
        cellsFor(row.access) + "</tr>";
    }).join("");
  }).join("");
  content.innerHTML = '<div class="table-container"><div class="table-wrapper" role="region" aria-label="Table access results" tabindex="0"><table id="main"><thead><tr><th scope="col">Table</th><th scope="col">Role</th><th scope="col">Assignment</th>' +
    header + "</tr></thead><tbody>" + body + "</tbody></table></div></div>";
  paTable.makeResizable(document.getElementById("main"));
}

document.addEventListener("DOMContentLoaded", function () {
  document.getElementById("access-legend").innerHTML = Object.keys(tableAccessScopeIcons).map(function (scope) {
    return '<span class="access-legend-item">' + renderTableAccessScope(scope) + " " + escapeTableAccess(scope) + "</span>";
  }).join("");
  document.getElementById("search").addEventListener("input", renderTableAccess);
  document.getElementById("downloadBtn").addEventListener("click", function () {
    var table = document.getElementById("main");
    if (table) paTable.exportTable(table, "Table Access", "table_access.xlsx");
  });
  chrome.runtime.sendMessage({ action: "GET_TABLE_ACCESS" }, function (response) {
    if (chrome.runtime.lastError || !response || !response.data) {
      document.getElementById("access-content").textContent = "Could not load table access. Run the shortcut again.";
      return;
    }
    document.getElementById("user").textContent = "User: " + response.data.user + " · Role assignments: " + response.data.roles;
    tableAccessRows = response.data.rows;
    tableAccessOrgId = response.data.orgId;
    var linkError = document.getElementById("access-link-error");
    if (tableAccessRows.some(function (row) { return !tableAccessRoleUrl(row.roleId); })) {
      linkError.textContent = "Some security role links are unavailable because the organization or role ID is missing or invalid. Run the shortcut again.";
      linkError.hidden = false;
    } else {
      linkError.hidden = true;
    }
    renderTableAccess();
  });
});
