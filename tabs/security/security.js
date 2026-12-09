document.addEventListener("DOMContentLoaded", function () {
  search = document.querySelector("input[name=filter]");
  search.addEventListener("input", function () {
    filterResults();
  });

  document.getElementById("downloadBtn").addEventListener("click", () => window.paTable.safeExport(downloadData));

  getSecurity();
});

var search;
var allRoles = [];

function getSecurity() {
  chrome.runtime.sendMessage(
    {
      action: "GET_SECURITY",
    },
    function (response) {
      var secRolesLink = `https://admin.powerplatform.microsoft.com/settingredirect/${response.orgId}/securityroles`;
      document.getElementById("sec_link").href = secRolesLink;

      allRoles = response.roles;

      var content = handleContent(response.roles, secRolesLink, response.url);

      document.getElementById("security-content").innerHTML = content;

      if (response.last) return;

      getSecurity();
    },
  );
}

async function downloadData() {
  var rows = [["Scope Type", "Scope", "Role Name", "Role Id", "Team Name", "Team Id"]];

  allRoles.forEach((a) => {
    var scopeType = a.user ? "User" : "Team";
    var scope = a.user || a.team || "";

    if (!a.roles || a.roles.length === 0) {
      rows.push([scopeType, scope, "(no roles)", "", "", ""]);
      return;
    }

    a.roles.forEach((r) => {
      rows.push([scopeType, scope, r.name, r.id, r.teamName || "", r.teamId || ""]);
    });
  });

  var XLSX = await window.paEnsureXlsx();
  var ws = XLSX.utils.aoa_to_sheet(rows);
  var wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Security Roles");
  XLSX.writeFile(wb, window.paTable.exportFileName("security_roles"));
}

function filterResults() {
  var searchFilter = search.value.toLowerCase();

  var allDivs = document.getElementById("security-content").children;
  for (var i = 0; i < allDivs.length; i++) {
    var div = allDivs[i];
    if (div.innerText.toLowerCase().includes(searchFilter)) {
      div.style.display = "block";
    } else {
      div.style.display = "none";
    }
  }
}

function handleContent(allRoles, link, url) {
  if (allRoles.length == 0) return "";
  var content = "";

  var users = allRoles.filter((a) => a.user);
  var teams = allRoles.filter((a) => a.team);

  if (users.length > 0) content += "<h2 class='sec-section'>User roles</h2>";
  users.forEach((a) => {
    var userLink = url && a.userId ? `${url}/main.aspx?pagetype=entityrecord&etn=systemuser&id=${a.userId}` : null;
    content += `<div class="sec-card">
        <div class="sec-card-head"><span class="sec-icon" title="User">\uD83D\uDC64</span>${userLink ? `<a href="${userLink}" target="_blank">${a.user}</a>` : a.user}</div>`;
    content +=
      a.roles.length > 0
        ? `<div class="table-container"><table id="main">
                        <thead>
                        <tr>
                            <th>Role Name</th>
                            <th>Role Id</th>
                            <th>Team Name</th>
                            <th>Team Id</th>
                        </tr>
                        </thead>
                        <tbody>
                        ${a.roles
                          .map(
                            (r) =>
                              `<tr>
                                <td><a href="${link}/${r.id}/roleeditor" target="_blank">${r.name}</a></td>
                                <td class="mono">${r.id}</td>
                                <td>${r?.teamName ? (url && r?.teamId ? `<a href="${url}/main.aspx?pagetype=entityrecord&etn=team&id=${r.teamId}" target="_blank">${r.teamName}</a>` : r.teamName) : ""}</td>
                                <td class="mono">${r?.teamId ? r.teamId : ""}</td>
                            </tr>`,
                          )
                          .join("")}
                        </tbody>
                    </table></div>`
        : '<div class="sec-empty">No roles</div>';
    content += "</div>";
  });

  if (teams.length > 0) content += '<h2 class="sec-section">Team roles</h2>';
  teams.forEach((a) => {
    var teamLink = url && a.teamId ? `${url}/main.aspx?pagetype=entityrecord&etn=team&id=${a.teamId}` : null;
    content += `<div class="sec-card">
        <div class="sec-card-head"><span class="sec-icon" title="Team">\uD83D\uDC65</span>${teamLink ? `<a href="${teamLink}" target="_blank">${a.team}</a>` : a.team}</div>`;
    content +=
      a.roles.length > 0
        ? `<div class="table-container"><table id="main">
                        <thead>
                        <tr>
                            <th>Role Name</th>
                            <th>Role Id</th>
                        </tr>
                        </thead>
                        <tbody>
                        ${a.roles
                          .map(
                            (r) =>
                              `<tr>
                                <td><a href="${link}/${r.id}/roleeditor" target="_blank">${r.name}</a></td>
                                <td class="mono">${r.id}</td>
                            </tr>`,
                          )
                          .join("")}
                        </tbody>
                    </table></div>`
        : '<div class="sec-empty">No roles</div>';
    content += "</div>";
  });
  return content;
}
