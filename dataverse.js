// Strips the Defender for Cloud Apps (.mcas.ms) reverse-proxy suffix so WebResource links resolve on the real org host.
function getOrgBaseUrl() {
  return location.href.split("/main")[0].replace(/\.mcas\.ms(?=[:/]|$)/i, "");
}

// Escapes a value for safe interpolation into a FetchXML attribute (single- or double-quoted).
function escapeFetchXmlValue(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function god() {
  if (typeof Xrm !== "undefined" && Xrm.Page) {
    const selectedTab = Xrm.Page.ui.tabs.get((x) => x.getDisplayState() === "expanded")[0];

    Xrm.Page.data.entity.attributes.forEach((a) => a.setRequiredLevel("none"));

    Xrm.Page.ui.controls.forEach((c) => {
      c.setVisible(true);
      if (c.setDisabled) {
        c.setDisabled(false);
      }
      if (c.clearNotification) {
        c.clearNotification();
      }
    });

    Xrm.Page.ui.tabs.forEach((t) => {
      t.setVisible(true);
      t.setDisplayState("expanded");
      t.sections.forEach((s) => s.setVisible(true));
    });

    if (selectedTab && selectedTab.setFocus) {
      selectedTab.setDisplayState("expanded");
      selectedTab.setFocus();
    }
  }
}

function showDirtyFields() {
  if (typeof Xrm === "undefined" || !Xrm.Page) return;

  var dirty = Xrm.Page.data.entity.attributes.get(function (a) {
    return a.getIsDirty();
  });

  if (!dirty || dirty.length === 0) {
    paModal.alert("✨  No unsaved changes on this record");
    return;
  }

  var lines = dirty.map(function (a) {
    var value = a.getValue();

    // Lookups return arrays of { id, name, entityType }
    if (Array.isArray(value)) {
      value = value.map((v) => (v && v.name != null ? v.name : v && v.id != null ? v.id : v)).join(", ");
    } else if (value && typeof value === "object") {
      value = value.name != null ? value.name : JSON.stringify(value);
    }

    var display = value === null || value === "" ? "(empty)" : value;
    return { name: a.getName(), value: String(display) };
  });

  var divider = "─".repeat(38);
  var title = `📝  ${dirty.length} UNSAVED FIELD${dirty.length > 1 ? "S" : ""}`;

  var body = lines.map((l) => `  • ${l.name}  →  ${l.value}`).join("\n");

  paModal.alert(`${title}\n${divider}\n${body}`);
}

function copyGuid() {
  if (typeof Xrm === "undefined" || !Xrm.Page || !Xrm.Page.data || !Xrm.Page.data.entity) {
    paModal.alert("⚠️ No record found to copy the GUID from");
    return;
  }

  var id = Xrm.Page.data.entity.getId();
  if (!id) {
    paModal.alert("⚠️ No record found to copy the GUID from");
    return;
  }

  var guid = id.replace(/[{}]/g, "");
  navigator.clipboard.writeText(guid);
  paModal.alert("copied " + guid + " to clipboard");
}

function openMaker() {
  if (typeof Xrm === "undefined") {
    paModal.alert("⚠️ Could not determine the current environment");
    return;
  }

  var envId = Xrm.Utility.getGlobalContext().organizationSettings.bapEnvironmentId;
  if (!envId) {
    paModal.alert("⚠️ Could not determine the current environment");
    return;
  }

  window.open(`https://make.powerapps.com/environments/${envId}/home`, "_blank");
}

function openAdminCenter() {
  if (typeof Xrm === "undefined") {
    paModal.alert("⚠️ Could not determine the current environment");
    return;
  }

  var envId = Xrm.Utility.getGlobalContext().organizationSettings.bapEnvironmentId;
  if (!envId) {
    paModal.alert("⚠️ Could not determine the current environment");
    return;
  }

  window.open(`https://admin.powerplatform.microsoft.com/environments/environment/${envId}/hub`, "_blank");
}

// Gathers app / environment / user context plus form & record details for the context info tab.
async function showContextInfo() {
  if (typeof Xrm === "undefined") {
    paModal.alert("⚠️ Could not determine the current environment");
    return;
  }

  var gc = Xrm.Utility.getGlobalContext();
  var clientUrl = gc.getClientUrl();
  var orgSettings = gc.organizationSettings;
  var userSettings = gc.userSettings;

  var info = { app: {}, environment: {}, user: {}, form: null };

  try {
    var app = await gc.getCurrentAppProperties();
    info.app = {
      name: app.displayName || "",
      appId: app.appId || "",
      uniqueName: app.uniqueName || "",
      url: app.appId ? `${clientUrl}/main.aspx?appid=${app.appId}` : "",
    };
  } catch (e) {}

  info.environment = {
    orgUrl: clientUrl,
    orgUniqueName: orgSettings.uniqueName,
    organizationId: orgSettings.organizationId,
    environmentId: orgSettings.bapEnvironmentId,
    tenantId: "",
    geo: "",
    baseLanguageId: orgSettings.languageId,
    baseCurrencyId: orgSettings.baseCurrencyId ? String(orgSettings.baseCurrencyId).replace(/[{}]/g, "") : "",
    autoSaveEnabled: typeof orgSettings.isAutoSaveEnabled === "boolean" ? orgSettings.isAutoSaveEnabled : "",
    version: typeof gc.getVersion === "function" ? gc.getVersion() : "",
  };

  // RetrieveCurrentOrganization exposes the tenant id and geo, which aren't on the client global context.
  try {
    var orgRes = await fetch(
      clientUrl + "/api/data/v9.2/RetrieveCurrentOrganization(AccessType=@p1)?@p1=Microsoft.Dynamics.CRM.EndpointAccessType'Default'",
      { method: "GET", headers: header },
    );
    var orgJson = await orgRes.json();
    if (orgJson && orgJson.Detail) {
      info.environment.tenantId = orgJson.Detail.TenantId || "";
      info.environment.geo = orgJson.Detail.Geo || "";
      if (!info.environment.environmentId) info.environment.environmentId = orgJson.Detail.EnvironmentId || "";
    }
  } catch (e) {}

  info.user = {
    name: userSettings.userName,
    userId: userSettings.userId ? userSettings.userId.replace(/[{}]/g, "") : "",
    email: "",
    domainName: "",
    languageId: userSettings.languageId,
    businessUnitId: "",
    roles: [],
  };

  try {
    if (info.user.userId) {
      var u = await Xrm.WebApi.retrieveRecord("systemuser", info.user.userId, "?$select=internalemailaddress,domainname");
      info.user.email = u.internalemailaddress || "";
      info.user.domainName = u.domainname || "";
    }
  } catch (e) {}

  try {
    var who = await (await fetch(clientUrl + "/api/data/v9.2/WhoAmI()", { method: "GET", headers: header })).json();
    info.user.businessUnitId = who.BusinessUnitId || "";
    if (who.OrganizationId) info.environment.organizationId = who.OrganizationId;
  } catch (e) {}

  try {
    var roleIds = (userSettings.securityRoles || []).map((r) => r.replace(/[{}]/g, ""));
    if (roleIds.length) {
      var filter = roleIds.map((id) => `roleid eq ${id}`).join(" or ");
      var rolesRes = await Xrm.WebApi.retrieveMultipleRecords("role", `?$select=name&$filter=${filter}`);
      info.user.roles = rolesRes.entities.map((r) => r.name).sort();
    }
  } catch (e) {}

  try {
    if (Xrm.Page && Xrm.Page.data && Xrm.Page.data.entity) {
      var entity = Xrm.Page.data.entity;
      var entityName = entity.getEntityName();
      var recordId = entity.getId() ? entity.getId().replace(/[{}]/g, "") : "";
      var FORM_TYPES = { 0: "Undefined", 1: "Create", 2: "Update", 3: "Read Only", 4: "Disabled", 6: "Bulk Edit" };
      var formSelector = Xrm.Page.ui.formSelector;

      var form = {
        entityName: entityName,
        recordId: recordId,
        primaryName: typeof entity.getPrimaryAttributeValue === "function" ? entity.getPrimaryAttributeValue() : "",
        recordUrl: recordId ? `${clientUrl}/main.aspx?pagetype=entityrecord&etn=${entityName}&id=${recordId}` : "",
        entitySetName: "",
        objectTypeCode: "",
        primaryIdAttribute: "",
        primaryNameAttribute: "",
        formType: FORM_TYPES[Xrm.Page.ui.getFormType()] || String(Xrm.Page.ui.getFormType()),
        formName: formSelector && formSelector.getCurrentItem ? formSelector.getCurrentItem()?.getLabel() || "" : "",
        formId: formSelector && formSelector._formId ? formSelector._formId.guid : "",
        isDirty: entity.getIsDirty(),
        processName: "",
        processId: "",
        processInstanceId: "",
        activeStage: "",
        activeStageId: "",
        tabCount: 0,
        sectionCount: 0,
        controlCount: 0,
        createdOn: "",
        modifiedOn: "",
        createdBy: "",
        modifiedBy: "",
        owner: "",
        status: "",
        statusReason: "",
        table: {},
        businessProcessFlows: [],
        views: [],
        relationships: { oneToMany: [], manyToOne: [], manyToMany: [] },
        relatedTables: [],
      };

      try {
        var process = Xrm.Page.data.process;
        if (process && typeof process.getActiveProcess === "function") {
          var activeProcess = process.getActiveProcess();
          form.processName = activeProcess ? activeProcess.getName() : "";
          form.processId = activeProcess ? String(activeProcess.getId() || "").replace(/[{}]/g, "") : "";
          if (typeof process.getInstanceId === "function") form.processInstanceId = String(process.getInstanceId() || "").replace(/[{}]/g, "");
          var activeStage = typeof process.getActiveStage === "function" ? process.getActiveStage() : null;
          form.activeStage = activeStage ? activeStage.getName() : "";
          form.activeStageId = activeStage ? String(activeStage.getId() || "").replace(/[{}]/g, "") : "";
        }
      } catch (e) {}

      try {
        var metaRes = await fetch(
          clientUrl +
            `/api/data/v9.2/EntityDefinitions(LogicalName='${entityName}')?$select=ObjectTypeCode,EntitySetName,PrimaryIdAttribute,PrimaryNameAttribute,SchemaName,DisplayName,Description,OwnershipType,IsCustomEntity,IsActivity,IsAuditEnabled,HasNotes,HasActivities,IsManaged`,
          { method: "GET", headers: header },
        );
        var meta = await metaRes.json();
        form.objectTypeCode = meta.ObjectTypeCode;
        form.entitySetName = meta.EntitySetName;
        form.primaryIdAttribute = meta.PrimaryIdAttribute;
        form.primaryNameAttribute = meta.PrimaryNameAttribute;
        form.table = {
          displayName: meta.DisplayName && meta.DisplayName.UserLocalizedLabel ? meta.DisplayName.UserLocalizedLabel.Label : "",
          schemaName: meta.SchemaName || "",
          description: meta.Description && meta.Description.UserLocalizedLabel ? meta.Description.UserLocalizedLabel.Label : "",
          ownershipType: meta.OwnershipType || "",
          isCustom: typeof meta.IsCustomEntity === "boolean" ? meta.IsCustomEntity : "",
          isActivity: typeof meta.IsActivity === "boolean" ? meta.IsActivity : "",
          auditEnabled: typeof meta.IsAuditEnabled === "object" ? meta.IsAuditEnabled.Value : meta.IsAuditEnabled,
          hasNotes: typeof meta.HasNotes === "object" ? meta.HasNotes.Value : meta.HasNotes,
          hasActivities: typeof meta.HasActivities === "object" ? meta.HasActivities.Value : meta.HasActivities,
          isManaged: typeof meta.IsManaged === "boolean" ? meta.IsManaged : "",
        };
      } catch (e) {}

      // Record audit / ownership details (only for an existing record).
      try {
        if (recordId && form.entitySetName) {
          var recRes = await fetch(
            clientUrl +
              `/api/data/v9.2/${form.entitySetName}(${recordId})?$select=createdon,modifiedon,statecode,statuscode,_createdby_value,_modifiedby_value,_ownerid_value`,
            { method: "GET", headers: header },
          );
          var rec = await recRes.json();
          var fv = (k) => rec[k + "@OData.Community.Display.V1.FormattedValue"] || "";
          form.createdOn = fv("createdon") || rec.createdon || "";
          form.modifiedOn = fv("modifiedon") || rec.modifiedon || "";
          form.createdBy = fv("_createdby_value");
          form.modifiedBy = fv("_modifiedby_value");
          form.owner = fv("_ownerid_value");
          form.status = fv("statecode");
          form.statusReason = fv("statuscode");
        }
      } catch (e) {}

      Xrm.Page.ui.tabs.forEach(function (t) {
        form.tabCount++;
        t.sections.forEach(function (s) {
          form.sectionCount++;
          s.controls.forEach(function () {
            form.controlCount++;
          });
        });
      });

      // Business process flows defined for this table.
      try {
        var bpfRes = await fetch(
          clientUrl + `/api/data/v9.2/workflows?$select=name,statecode&$filter=category eq 4 and primaryentity eq '${entityName}'&$orderby=name asc`,
          { method: "GET", headers: header },
        );
        var bpfJson = await bpfRes.json();
        form.businessProcessFlows = (bpfJson.value || []).map((w) => ({ name: w.name, active: w.statecode === 1 }));
      } catch (e) {}

      // Saved views for this table.
      try {
        var VIEW_TYPES = { 0: "Public", 1: "Advanced Find", 2: "Associated", 4: "Quick Find", 8: "Reporting", 16: "Offline", 64: "Lookup" };
        var viewRes = await fetch(
          clientUrl + `/api/data/v9.2/savedqueries?$select=name,querytype&$filter=returnedtypecode eq '${entityName}'&$orderby=name asc`,
          { method: "GET", headers: header },
        );
        var viewJson = await viewRes.json();
        form.views = (viewJson.value || []).map((v) => ({ name: v.name, type: VIEW_TYPES[v.querytype] || "type " + v.querytype }));
      } catch (e) {}

      // Relationships and the distinct related tables they point to.
      try {
        var relRes = await fetch(
          clientUrl +
            `/api/data/v9.2/EntityDefinitions(LogicalName='${entityName}')?$select=LogicalName&$expand=OneToManyRelationships($select=SchemaName,ReferencingEntity),ManyToOneRelationships($select=SchemaName,ReferencedEntity),ManyToManyRelationships($select=SchemaName,Entity1LogicalName,Entity2LogicalName)`,
          { method: "GET", headers: header },
        );
        var rel = await relRes.json();
        var o2m = (rel.OneToManyRelationships || []).map((r) => ({ schema: r.SchemaName, related: r.ReferencingEntity }));
        var m2o = (rel.ManyToOneRelationships || []).map((r) => ({ schema: r.SchemaName, related: r.ReferencedEntity }));
        var m2m = (rel.ManyToManyRelationships || []).map((r) => ({
          schema: r.SchemaName,
          related: r.Entity1LogicalName === entityName ? r.Entity2LogicalName : r.Entity1LogicalName,
        }));
        form.relationships = { oneToMany: o2m, manyToOne: m2o, manyToMany: m2m };

        var relatedSet = {};
        o2m
          .concat(m2o)
          .concat(m2m)
          .forEach((r) => {
            if (r.related && r.related !== entityName) relatedSet[r.related] = true;
          });
        form.relatedTables = Object.keys(relatedSet).sort();
      } catch (e) {}

      info.form = form;
    }
  } catch (e) {}

  window.postMessage({ type: "GIVE_ME_CONTEXT_INFO", data: info }, "*");
}

async function openSolution() {
  if (typeof Xrm === "undefined") {
    paModal.alert("⚠️ Could not determine the current environment");
    return;
  }

  var envId = Xrm.Utility.getGlobalContext().organizationSettings.bapEnvironmentId;
  if (!envId) {
    paModal.alert("⚠️ Could not determine the current environment");
    return;
  }

  var solutions = [];
  try {
    var solRes = await Xrm.WebApi.retrieveMultipleRecords(
      "solution",
      "?$select=solutionid,uniquename,friendlyname&$filter=isvisible eq true and uniquename ne 'Default'&$orderby=friendlyname asc",
    );
    solRes.entities.forEach((s) => {
      if (s.solutionid) solutions.push({ id: s.solutionid, unique: s.uniquename, friendly: s.friendlyname });
    });
  } catch (e) {
    paModal.alert("Error loading solutions: " + e.message);
    return;
  }

  if (solutions.length == 0) {
    paModal.alert("No solutions found");
    return;
  }

  var solutionOptions = solutions.map((s) => ({ value: s.id, label: s.friendly ? `${s.friendly} (${s.unique})` : s.unique }));

  var res = await paModal.form("Open solution in Power Apps", [
    {
      name: "solution",
      label: "Solution",
      type: "combobox",
      options: solutionOptions,
      defaultValue: solutionOptions[0].value,
      placeholder: "Type to search...",
    },
  ]);
  if (res == null) return;

  var solutionId = res.solution;
  if (!solutionId) return;

  window.open(`https://make.powerapps.com/environments/${envId}/solutions/${solutionId}`, "_blank");
}

async function getEntityPickerOptions() {
  var clientUrl = Xrm.Utility.getGlobalContext().getClientUrl();
  var nextUrl = clientUrl + "/api/data/v9.2/EntityDefinitions?$select=LogicalName,DisplayName";
  var entities = [];

  while (nextUrl) {
    var res = await fetch(nextUrl, { method: "GET", headers: header });
    if (!res.ok) throw new Error("HTTP " + res.status);
    var json = await res.json();
    entities.push.apply(entities, json.value || []);
    nextUrl = json["@odata.nextLink"] || "";
  }

  return entities
    .filter(function (entity) {
      return entity.LogicalName;
    })
    .map(function (entity) {
      var label = (entity.DisplayName && entity.DisplayName.UserLocalizedLabel && entity.DisplayName.UserLocalizedLabel.Label) || entity.LogicalName;
      return { value: entity.LogicalName, label: label + " (" + entity.LogicalName + ")" };
    })
    .sort(function (a, b) {
      return a.label.localeCompare(b.label);
    });
}

function buildEntityPageUrl(pageType, entityName, recordId) {
  var clientUrl = Xrm.Utility.getGlobalContext().getClientUrl();
  var targetUrl = new URL(clientUrl.replace(/\/+$/, "") + "/main.aspx");
  new URL(location.href).searchParams.forEach(function (value, key) {
    if (key.toLowerCase() !== "pagetype" && key.toLowerCase() !== "etn" && key.toLowerCase() !== "id") {
      targetUrl.searchParams.set(key, value);
    }
  });
  targetUrl.searchParams.set("pagetype", pageType);
  targetUrl.searchParams.set("etn", entityName);
  if (recordId) targetUrl.searchParams.set("id", recordId.replace(/[{}]/g, "").trim());
  return targetUrl.toString();
}

async function openEntityList() {
  var options;
  try {
    options = await getEntityPickerOptions();
  } catch (e) {
    paModal.alert("Could not load the entity list: " + e.message);
    return;
  }
  if (!options.length) {
    paModal.alert("No entities were returned for this environment.");
    return;
  }

  var selection = await paModal.form("Open entity list", [
    {
      name: "entity",
      label: "Entity",
      type: "combobox",
      options: options,
      defaultValue: options[0].value,
      placeholder: "Type to search...",
    },
  ]);
  if (selection == null) return;
  var entityName = selection.entity || "";
  if (!entityName) return;
  window.open(buildEntityPageUrl("entitylist", entityName), "_blank");
}

async function openRecord() {
  var options;
  try {
    options = await getEntityPickerOptions();
  } catch (e) {
    paModal.alert("Could not load the entity list: " + e.message);
    return;
  }
  if (!options.length) {
    paModal.alert("No entities were returned for this environment.");
    return;
  }

  var fields = [
    {
      name: "entityName",
      label: "Entity",
      type: "combobox",
      options: options,
      defaultValue: options[0].value,
      placeholder: "Type to search...",
    },
    { name: "recordId", label: "Record id (GUID)", placeholder: "e.g. 00000000-0000-0000-0000-000000000000" },
  ];
  var selection = await paModal.form("Open record", fields);
  if (!selection || !selection.entityName || !selection.recordId) return;
  window.open(buildEntityPageUrl("entityrecord", selection.entityName, selection.recordId), "_blank");
}

async function loc() {
  if (typeof Xrm !== "undefined" && Xrm.Page) {
    var field = await paModal.prompt("Locate field by name");

    if (field == null || field == "") {
      return;
    }

    var header = false;
    var headerControl = null;
    Xrm.Page.ui.headerSection.controls.get().forEach((c) => {
      var attr = c?.getAttribute();
      var name = attr?.getName();

      if (name == field) {
        header = true;
        headerControl = c;
      }
    });

    var tabs = [];
    var sections = [];
    var foundTab = null;
    var foundControl = null;
    var visibleTab = null;
    var visibleControl = null;

    Xrm.Page.ui.tabs.get().forEach((t) =>
      t.sections.get().forEach((s) =>
        s.controls.get().forEach((c) => {
          if (typeof c.getAttribute != "function" || c.getControlType() == "formcomponent") return;

          var attr = c?.getAttribute();

          var name = attr?.getName();

          if (name == field) {
            tabs.push(`${t?.getLabel()}  (${t?.getName()})`);
            sections.push(`${s?.getLabel()}  (${s?.getName()})`);
            if (!foundTab) {
              foundTab = t;
              foundControl = c;
            }
            // Among multiple locations, remember the first one that is actually visible.
            var tabVisible = typeof t.getVisible != "function" || t.getVisible();
            var controlVisible = typeof c.getVisible != "function" || c.getVisible();
            if (!visibleControl && tabVisible && controlVisible) {
              visibleTab = t;
              visibleControl = c;
            }
          }
        }),
      ),
    );

    var message = header ? "✨ Field found in header ✨" : "";
    if (tabs && sections) {
      if (header) message += "\n";
      tabs.forEach((tab, i) => {
        var section = sections[i];
        message += `🚀 Tab: ${tab}\nSection: ${section}\n`;
      });
    }

    if (message == "") {
      paModal.alert("⚠️ Field not found");
      return;
    }

    var goThere = await paModal.confirm(message + "\n👉 Go to this field on the form?");
    if (!goThere) return;

    var headerVisible = headerControl && (typeof headerControl.getVisible != "function" || headerControl.getVisible());

    var targetTab = visibleTab;
    var targetControl = visibleControl || (headerVisible ? headerControl : null);

    if (!targetControl) {
      paModal.alert("⚠️ This field is hidden");
      return;
    }

    if (targetTab) {
      try {
        targetTab.setFocus();
      } catch (e) {}
    }
    if (targetControl) {
      try {
        targetControl.setFocus();
      } catch (e) {}
      highlightControl(field);
    }
  }
}

// Circles/pulses the located field in the DOM so the user can spot it on the form.
function highlightControl(fieldName) {
  // Wait for any tab switch to render before locating the DOM node.
  setTimeout(function () {
    var el =
      document.querySelector(`[data-id="${fieldName}.fieldControl"]`) ||
      document.querySelector(`[data-id^="${fieldName}.fieldControl"]`) ||
      document.querySelector(`[data-id="${fieldName}"]`);

    if (!el && document.activeElement && document.activeElement !== document.body) {
      el = document.activeElement.closest("[data-id]") || document.activeElement;
    }
    if (!el) return;

    el.scrollIntoView({ behavior: "smooth", block: "center" });

    // Draw the ring as a fixed overlay on <body> so it can't be clipped or
    // stacked under ancestor divs (overflow:hidden / stacking contexts).
    var ring = document.createElement("div");
    ring.style.position = "fixed";
    ring.style.pointerEvents = "none";
    ring.style.border = "3px solid #d81b60";
    ring.style.borderRadius = "6px";
    ring.style.boxShadow = "0 0 8px 2px rgba(216,27,96,0.6)";
    ring.style.transition = "opacity 0.25s ease";
    ring.style.zIndex = "2147483647";
    ring.style.opacity = "1";
    document.body.appendChild(ring);

    function position() {
      var r = el.getBoundingClientRect();
      ring.style.top = r.top - 3 + "px";
      ring.style.left = r.left - 3 + "px";
      ring.style.width = r.width + "px";
      ring.style.height = r.height + "px";
    }
    position();
    window.addEventListener("scroll", position, true);
    window.addEventListener("resize", position, true);

    var on = true;
    var count = 0;
    var timer = setInterval(function () {
      ring.style.opacity = on ? "1" : "0";
      on = !on;
      count++;
      if (count >= 8) {
        clearInterval(timer);
        window.removeEventListener("scroll", position, true);
        window.removeEventListener("resize", position, true);
        ring.remove();
      }
    }, 400);
  }, 400);
}

async function getOptions() {
  var options = [];
  if (typeof Xrm !== "undefined" && Xrm.Page) {
    var url = Xrm.Page.context.getClientUrl();
    var entityName = Xrm.Page.data.entity.getEntityName();
    var entityId = Xrm.Page.data.entity.getId().slice(1, -1);
    var primaryName = typeof Xrm.Page.data.entity.getPrimaryAttributeValue === "function" ? Xrm.Page.data.entity.getPrimaryAttributeValue() : "";
    options = await getOptionSetsMetadata(url, entityName);

    window.postMessage(
      {
        type: "GIVE_ME_OPTIONS",
        options: options,
        entityName: entityName,
        recordId: entityId,
        primaryName: primaryName,
      },
      "*",
    );
  }
}

const header = {
  "OData-MaxVersion": "4.0",
  "OData-Version": "4.0",
  "Content-Type": "application/json; charset=utf-8",
  Accept: "application/json",
  Prefer: "odata.include-annotations=*",
};

async function getOptionSetsMetadata(url, entityName) {
  var base = url + `/api/data/v9.2/EntityDefinitions(LogicalName='${entityName}')/Attributes/`;

  var endpoints = [
    `Microsoft.Dynamics.CRM.PicklistAttributeMetadata?$select=LogicalName,DefaultFormValue&$expand=OptionSet($select=Options),GlobalOptionSet($select=Options)`,
    `Microsoft.Dynamics.CRM.StatusAttributeMetadata?$select=LogicalName,DefaultFormValue&$expand=OptionSet($select=Options)`,
    `Microsoft.Dynamics.CRM.StateAttributeMetadata?$select=LogicalName,DefaultFormValue&$expand=OptionSet($select=Options)`,
    `Microsoft.Dynamics.CRM.MultiSelectPicklistAttributeMetadata?$select=LogicalName,DefaultFormValue&$expand=OptionSet($select=Options),GlobalOptionSet($select=Options)`,
    //BOOLEAN
    `Microsoft.Dynamics.CRM.BooleanAttributeMetadata?$select=LogicalName,DefaultValue&$expand=OptionSet($select=TrueOption,FalseOption)`,
  ];

  var [resp, resp2, resp3, resp4, resp5] = await Promise.all(
    endpoints.map((e) => fetch(base + e, { method: "GET", headers: header }).then((r) => r.json())),
  );

  resp5.value = resp5.value.map((r) => {
    return { ...r, Bool: true };
  });

  resp4.value = resp4.value.map((r) => {
    return { ...r, Multi: true };
  });

  var allOptionsets = resp.value
    .concat(resp2.value)
    .concat(resp3.value)
    .concat(resp4.value)
    .concat(resp5.value)
    .sort((a, b) => (a.LogicalName > b.LogicalName ? 1 : -1));

  var formControls = Xrm.Page.ui.controls.get();
  formControls = formControls.filter((c) => c.getControlType() == "optionset").map((c) => c.getAttribute().getName());

  var data = [];
  allOptionsets.forEach((optionSet) => {
    try {
      var options = optionSet.OptionSet.Options ? optionSet.OptionSet.Options : [optionSet.OptionSet.FalseOption, optionSet.OptionSet.TrueOption];
      var ops = [];
      options.forEach((o) => {
        var op = {
          Value: o.Value,
          Label: o.Label.LocalizedLabels[0].Label,
          State: o?.State,
        };
        ops.push(op);
      });

      var logName = optionSet.LogicalName;

      var obj = {};
      obj.LogicalName = logName;
      obj.DefaultValue = optionSet.DefaultFormValue;
      obj.Options = ops;
      obj.OnForm = Xrm.Page.getAttribute(logName) != null;
      obj.Multi = optionSet.Multi;
      obj.Bool = optionSet.Bool;
      data.push(obj);
    } catch (e) {}
  });

  return data;
}

async function getTableAccessPages(entity, query) {
  var records = [];
  do {
    var page = await Xrm.WebApi.retrieveMultipleRecords(entity, query);
    records.push.apply(records, page.entities);
    if (page.fetchXmlPagingCookie && !page.nextLink) {
      throw new Error("Too many role assignments to retrieve in one page.");
    }
    query = page.nextLink ? "?" + page.nextLink.split("?").slice(1).join("?") : "";
  } while (query);
  return records;
}

async function getTableAccessJson(url) {
  var response = await fetch(url, { method: "GET", headers: header });
  var data = await response.json();
  if (!response.ok || data.error) {
    throw new Error((data.error && data.error.message) || "HTTP " + response.status);
  }
  return data;
}

async function showUserTableAccess() {
  try {
    var users = await getTableAccessPages("systemuser", "?$select=systemuserid,fullname,domainname&$orderby=fullname");
    var options = users.map(function (user) {
      return {
        value: user.systemuserid,
        label: (user.fullname || user.systemuserid) + (user.domainname ? " (" + user.domainname + ")" : ""),
      };
    });
    if (!options.length) {
      await paModal.alert("No users are available to select.");
      return;
    }

    var context = Xrm.Utility.getGlobalContext();
    var orgId = context.organizationSettings && context.organizationSettings.organizationId;
    var currentId = context.userSettings.userId.replace(/[{}]/g, "").toLowerCase();
    var current = options.find(function (option) { return option.value.toLowerCase() === currentId; });
    var selection = await paModal.form("Table access by user and role", [
      { name: "user", label: "User", type: "combobox", options: options, defaultValue: current ? current.value : options[0].value, placeholder: "Type to search users..." },
    ]);
    if (!selection) return;
    var selected = options.find(function (option) { return option.value === selection.user; });
    if (!selected || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(selected.value)) {
      await paModal.alert("Select a valid user.");
      return;
    }

    var directXml = `<fetch><entity name="role"><attribute name="name"/><attribute name="roleid"/><link-entity name="systemuserroles" from="roleid" to="roleid" intersect="true"><filter><condition attribute="systemuserid" operator="eq" value="${selected.value}"/></filter></link-entity></entity></fetch>`;
    var teamXml = `<fetch><entity name="role"><attribute name="name"/><attribute name="roleid"/><link-entity name="teamroles" from="roleid" to="roleid" intersect="true"><link-entity name="team" from="teamid" to="teamid" alias="t"><attribute name="name"/><attribute name="teamid"/><link-entity name="teammembership" from="teamid" to="teamid" intersect="true"><filter><condition attribute="systemuserid" operator="eq" value="${selected.value}"/></filter></link-entity></link-entity></link-entity></entity></fetch>`;
    var direct = await getTableAccessPages("role", "?fetchXml=" + directXml);
    var teams = await getTableAccessPages("role", "?fetchXml=" + teamXml);
    var roles = direct.map(function (role) {
      return { id: role.roleid, name: role.name, source: "Direct" };
    }).concat(teams.map(function (role) {
      var team = role["t.name"] || role["t.teamid"];
      if (!team) throw new Error("Could not identify the team assigned to role " + role.name + ".");
      return { id: role.roleid, name: role.name, source: "Team: " + team };
    }));

    if (!roles.length) {
      window.postMessage({ type: "GIVE_ME_TABLE_ACCESS", data: { user: selected.label, roles: 0, orgId: orgId, rows: [] } }, "*");
      return;
    }

    var base = Xrm.Utility.getGlobalContext().getClientUrl() + "/api/data/v9.2/";
    var metadata = [];
    var next = base + "EntityDefinitions?$select=LogicalName,DisplayName,Privileges";
    while (next) {
      var page = await getTableAccessJson(next);
      if (!Array.isArray(page.value)) throw new Error("Table metadata response did not contain a result list.");
      metadata.push.apply(metadata, page.value);
      next = page["@odata.nextLink"] || "";
    }
    if (!metadata.some(function (table) { return Array.isArray(table.Privileges); })) {
      throw new Error("Table privilege metadata was not returned.");
    }

    var privilegesById = {};
    metadata.forEach(function (table) {
      (table.Privileges || []).forEach(function (privilege) {
        if (!privilege.PrivilegeId) return;
        var type = String(privilege.PrivilegeType || "").split(".").pop();
        var typeNames = { 1: "Create", 2: "Read", 3: "Write", 4: "Delete", 5: "Assign", 6: "Share", 7: "Append", 8: "AppendTo" };
        type = typeNames[type] || type;
        if (!["Create", "Read", "Write", "Delete", "Assign", "Share", "Append", "AppendTo"].includes(type)) return;
        var id = privilege.PrivilegeId.replace(/[{}]/g, "").toLowerCase();
        if (!privilegesById[id]) privilegesById[id] = [];
        privilegesById[id].push({
          table: table.LogicalName,
          displayName: (table.DisplayName && table.DisplayName.UserLocalizedLabel && table.DisplayName.UserLocalizedLabel.Label) || table.LogicalName,
          type: type,
        });
      });
    });

    var rolePrivileges = {};
    for (var role of roles) {
      if (!role.id) throw new Error("A security role is missing its ID.");
      if (!rolePrivileges[role.id]) {
        var result = await getTableAccessJson(base + "RetrieveRolePrivilegesRole(RoleId=" + role.id + ")");
        if (!Array.isArray(result.RolePrivileges)) throw new Error("Privileges were not returned for role " + role.name + ".");
        rolePrivileges[role.id] = result.RolePrivileges;
      }
    }

    var rows = [];
    roles.forEach(function (role) {
      var tables = {};
      rolePrivileges[role.id].forEach(function (privilege) {
        var matches = privilegesById[String(privilege.PrivilegeId || "").replace(/[{}]/g, "").toLowerCase()] || [];
        matches.forEach(function (match) {
          if (!tables[match.table]) tables[match.table] = { table: match.table, displayName: match.displayName, role: role.name, roleId: role.id, source: role.source, access: {} };
          var depth = String(privilege.Depth == null ? "" : privilege.Depth).split(".").pop();
          var depthNames = { 0: "User", 1: "Business unit", 2: "Parent and child business units", 3: "Organization", 4: "Record filter" };
          var namedDepths = { Basic: "User", Local: "Business unit", Deep: "Parent and child business units", Global: "Organization", RecordFilter: "Record filter" };
          var label = depthNames[depth] || namedDepths[depth] || ("Unknown (" + depth + ")");
          if (privilege.RecordFilterUniqueName) label += ": " + privilege.RecordFilterUniqueName;
          tables[match.table].access[match.type] = label;
        });
      });
      Object.keys(tables).forEach(function (table) { rows.push(tables[table]); });
    });
    rows.sort(function (a, b) { return a.displayName.localeCompare(b.displayName) || a.role.localeCompare(b.role) || a.source.localeCompare(b.source); });
    window.postMessage({ type: "GIVE_ME_TABLE_ACCESS", data: { user: selected.label, roles: roles.length, orgId: orgId, rows: rows } }, "*");
  } catch (error) {
    await paModal.alert("Could not load table access: " + (error.message || String(error)));
  }
}

async function getTeamSecurityRoles(userId) {
  var originalFetchXML = `<fetch>
                            <entity name="role">
                              <attribute name="name" />
                              <attribute name="roleid" />
                              <link-entity name="teamroles" from="roleid" to="roleid" alias="tr" intersect="true">
                                <link-entity name="team" from="teamid" to="teamid" alias="t" intersect="true">
                                  <attribute name="name" />
                                  <attribute name="teamid" />
                                  <link-entity name="teammembership" from="teamid" to="teamid" alias="tm" intersect="true">          
                                      <filter>
                                        <condition attribute="systemuserid" operator="eq" value="${userId}" />
                                      </filter>         
                                  </link-entity>
                                </link-entity>
                              </link-entity>
                            </entity>
                          </fetch>`;
  var escapedFetchXML = encodeURIComponent(originalFetchXML);

  var result = await Xrm.WebApi.retrieveMultipleRecords("role", "?fetchXml=" + escapedFetchXML);

  var rolesByTeam = [];
  result.entities.forEach((r) => {
    var r = {
      name: r.name,
      id: r.roleid,
      teamName: r["t.name"],
      teamId: r["t.teamid"],
    };
    rolesByTeam.push(r);
  });

  return rolesByTeam;
}

async function listSecurityRoles() {
  var currentUser = Xrm.Utility.getGlobalContext().userSettings.userName;
  var url = Xrm.Page.context.getClientUrl();

  var allUsers = [];
  var allTeams = [];
  try {
    var uRes = await fetch(
      `${url}/api/data/v9.0/systemusers?$select=systemuserid,fullname,domainname&$filter=fullname ne 'INTEGRATION' and domainname ne 'crmoln2@microsoft.com' and fullname ne 'SYSTEM' and applicationid eq null and issyncwithdirectory eq true&$orderby=fullname asc`,
    );
    var uJson = await uRes.json();
    uJson.value.forEach((u) => {
      allUsers.push({ id: u["systemuserid"], name: u.fullname });
    });

    var tRes = await fetch(`${url}/api/data/v9.0/teams?$select=teamid,name&$filter=teamtype eq 0&$orderby=name asc`);
    var tJson = await tRes.json();
    tJson.value.forEach((t) => {
      allTeams.push({ id: t["teamid"], name: t.name });
    });
  } catch (e) {
    paModal.alert("Error loading users and teams: " + e.message);
    return;
  }

  var userOptions = allUsers.map((u) => ({ value: "U:" + u.id, label: u.name, group: "user" }));
  var teamOptions = allTeams.map((t) => ({ value: "T:" + t.id, label: t.name, group: "team" }));
  var nameOptions = userOptions.concat(teamOptions);

  if (nameOptions.length == 0) {
    paModal.alert("No users or teams found");
    return;
  }

  var defaultUser = allUsers.find((u) => u.name === currentUser);
  var defaultValue = defaultUser ? "U:" + defaultUser.id : nameOptions[0].value;

  var res = await paModal.form("List security roles", [
    { name: "all", label: "All users & teams", type: "checkbox", defaultValue: false, disables: ["scope", "name"] },
    {
      name: "scope",
      label: "Look up roles for",
      type: "select",
      options: [
        { value: "user", label: "User" },
        { value: "team", label: "Team" },
      ],
      defaultValue: "user",
    },
    {
      name: "name",
      label: "Name",
      type: "combobox",
      options: nameOptions,
      defaultValue: defaultValue,
      filterBy: "scope",
      placeholder: "Type to search...",
    },
  ]);
  if (res == null) return;

  var teams = [];
  var users = [];

  if (res.all) {
    users = allUsers.slice();
    teams = allTeams.slice();
  } else {
    var sel = res.name || "";
    if (sel === "") return;
    if (sel.startsWith("U:")) {
      var uid = sel.substring(2);
      var selectedUser = allUsers.find((x) => x.id === uid);
      if (selectedUser) users.push(selectedUser);
    } else if (sel.startsWith("T:")) {
      var tid = sel.substring(2);
      var selectedTeam = allTeams.find((x) => x.id === tid);
      if (selectedTeam) teams.push(selectedTeam);
    }
  }

  var orgSettings = Xrm.Utility.getGlobalContext().organizationSettings;

  var allRoles = [];

  for (let i = 0; i < users.length; i++) {
    const userName = users[i].name;
    const userId = users[i].id;

    var originalFetchXML = `<fetch>
                              <entity name="role">
                                <attribute name="name" />
                                <attribute name="roleid" />
                                <link-entity name="systemuserroles" from="roleid" to="roleid" intersect="true">     
                                    <filter>
                                      <condition attribute="systemuserid" operator="eq" value="${userId}" />
                                    </filter>      
                                </link-entity>
                              </entity>
                            </fetch>`;
    var escapedFetchXML = encodeURIComponent(originalFetchXML);

    var url = Xrm.Page.context.getClientUrl();
    var result = await fetch(url + "/api/data/v9.2/roles?fetchXml=" + escapedFetchXML, {
      method: "GET",
      headers: header,
    });
    var resp = await result.json();

    if (resp.error) {
      // Skip this user rather than aborting the whole run (which would leave
      // the view with a partial list when enumerating all users & teams).
      console.warn("Could not load roles for user " + userName, resp.error.message);
      continue;
    }

    var values = resp.value;

    var roles = values.map((r) => {
      return { name: r.name, id: r.roleid };
    });

    var teamRoles = await getTeamSecurityRoles(userId);
    allRoles.push({ user: userName, userId: userId, roles: roles.concat(teamRoles) });

    window.postMessage(
      {
        type: "GIVE_ME_SECURITY",
        roles: allRoles,
        first: i == 0,
        last: i == users.length - 1 && teams.length == 0,
        orgId: orgSettings.organizationId,
        envId: orgSettings.bapEnvironmentId,
        url: url,
      },
      "*",
    );
  }
  for (let i = 0; i < teams.length; i++) {
    const teamName = teams[i].name;
    const teamId = teams[i].id;
    var originalFetchXML = `<fetch>
                              <entity name='role'>
                                <attribute name='name' />
                                <link-entity name='teamroles' from='roleid' to='roleid' intersect='true'>
                                  <filter>
                                    <condition attribute='teamid' operator='eq' value='${teamId}' />
                                  </filter>
                                </link-entity>
                              </entity>
                            </fetch>`;
    var escapedFetchXML = encodeURIComponent(originalFetchXML);

    var url = Xrm.Page.context.getClientUrl();
    var result = await fetch(url + "/api/data/v9.2/roles?fetchXml=" + escapedFetchXML, {
      method: "GET",
      headers: header,
    });
    var resp = await result.json();
    if (resp.error) {
      paModal.alert("Error: " + resp.error.message);
      return;
    }
    var values = resp.value;
    var roles = values.map((r) => {
      return { name: r.name, id: r.roleid };
    });
    allRoles.push({ team: teamName, teamId: teamId, roles: roles });

    window.postMessage(
      {
        type: "GIVE_ME_SECURITY",
        roles: allRoles,
        first: i == 0 && users.length == 0,
        last: i == teams.length - 1,
        orgId: orgSettings.organizationId,
        envId: orgSettings.bapEnvironmentId,
        url: url,
      },
      "*",
    );
  }
}

async function getAttributeType(entityName, field) {
  try {
    var clientUrl = Xrm.Page.context.getClientUrl();
    var res = await fetch(
      `${clientUrl}/api/data/v9.2/EntityDefinitions(LogicalName='${entityName}')/Attributes(LogicalName='${field}')?$select=AttributeType`,
      { headers: { Accept: "application/json", "OData-MaxVersion": "4.0", "OData-Version": "4.0" } },
    );
    if (!res.ok) return null;
    var data = await res.json();
    return data.AttributeType || null;
  } catch (e) {
    return null;
  }
}

var METADATA_HEADERS = { Accept: "application/json", "OData-MaxVersion": "4.0", "OData-Version": "4.0" };

async function getLookupInfo(entityName, field) {
  try {
    var clientUrl = Xrm.Page.context.getClientUrl();
    var targetsRes = await fetch(
      `${clientUrl}/api/data/v9.2/EntityDefinitions(LogicalName='${entityName}')/Attributes(LogicalName='${field}')/Microsoft.Dynamics.CRM.LookupAttributeMetadata?$select=Targets`,
      { headers: METADATA_HEADERS },
    );
    if (!targetsRes.ok) return null;
    var targetsData = await targetsRes.json();

    var relRes = await fetch(
      `${clientUrl}/api/data/v9.2/EntityDefinitions(LogicalName='${entityName}')?$select=LogicalName&$expand=ManyToOneRelationships($select=ReferencingAttribute,ReferencingEntityNavigationPropertyName,ReferencedEntity)`,
      { headers: METADATA_HEADERS },
    );
    var relData = relRes.ok ? await relRes.json() : { ManyToOneRelationships: [] };

    var navByTarget = {};
    (relData.ManyToOneRelationships || []).forEach(function (r) {
      if (r.ReferencingAttribute === field) navByTarget[r.ReferencedEntity] = r.ReferencingEntityNavigationPropertyName;
    });

    return { targets: targetsData.Targets || [], navByTarget: navByTarget };
  } catch (e) {
    return null;
  }
}

async function getEntitySetAndName(entityLogicalName) {
  try {
    var clientUrl = Xrm.Page.context.getClientUrl();
    var res = await fetch(
      `${clientUrl}/api/data/v9.2/EntityDefinitions(LogicalName='${entityLogicalName}')?$select=EntitySetName,PrimaryNameAttribute`,
      { headers: METADATA_HEADERS },
    );
    if (!res.ok) return null;
    var data = await res.json();
    return { entitySet: data.EntitySetName, primaryName: data.PrimaryNameAttribute };
  } catch (e) {
    return null;
  }
}

async function updateLookupField(entityName, entityId, field, rawValue, onForm) {
  var parts = String(rawValue).split(":");
  var targetEntity = null;
  var guid = null;
  if (parts.length >= 2) {
    targetEntity = parts[0].trim();
    guid = parts.slice(1).join(":").trim();
  } else {
    guid = String(rawValue).trim();
  }
  guid = guid.replace(/[{}]/g, "").trim();
  if (guid === "") return;

  var info = await getLookupInfo(entityName, field);
  if (!info) {
    paModal.alert("Could not read lookup metadata for " + field);
    return;
  }

  if (!targetEntity) {
    if (info.targets.length === 1) {
      targetEntity = info.targets[0];
    } else {
      paModal.alert(`This is a polymorphic lookup. Enter the value as "entitylogicalname:guid".\nTargets: ${info.targets.join(", ")}`);
      return;
    }
  }
  if (info.targets.indexOf(targetEntity) === -1) {
    paModal.alert(`"${targetEntity}" is not a valid target for this lookup.\nTargets: ${info.targets.join(", ")}`);
    return;
  }

  var targetMeta = await getEntitySetAndName(targetEntity);
  if (!targetMeta) {
    paModal.alert("Could not read metadata for " + targetEntity);
    return;
  }

  if (onForm) {
    var name = "";
    try {
      var rec = await Xrm.WebApi.retrieveRecord(targetEntity, guid, `?$select=${targetMeta.primaryName}`);
      name = rec[targetMeta.primaryName] || "";
    } catch (e) {
      // ignore, display name is optional
    }
    try {
      onForm.setValue([{ id: guid, entityType: targetEntity, name: name }]);
    } catch (e) {
      paModal.alert("Error: " + e.message);
    }
    return;
  }

  var navProp = info.navByTarget[targetEntity];
  if (!navProp) {
    paModal.alert("Could not resolve the navigation property for this lookup.");
    return;
  }

  var entity = {};
  entity[navProp + "@odata.bind"] = `/${targetMeta.entitySet}(${guid})`;

  try {
    await Xrm.WebApi.updateRecord(entityName, entityId, entity);
    paModal.alert("Field updated successfully!");
  } catch (e) {
    paModal.alert("Error: " + e.message);
  }
}

function coerceValue(raw, type, forForm) {
  if (raw == null) return raw;
  var t = String(type || "").toLowerCase();
  var s = String(raw).trim();

  if (t === "boolean") {
    return s.toLowerCase() === "true" || s === "1" || s.toLowerCase() === "yes";
  }
  if (t === "integer" || t === "bigint" || t === "picklist" || t === "optionset" || t === "state" || t === "status") {
    var n = parseInt(s, 10);
    return isNaN(n) ? raw : n;
  }
  if (t === "decimal" || t === "double" || t === "money") {
    var f = parseFloat(s);
    return isNaN(f) ? raw : f;
  }
  if (t === "multiselectpicklist" || t === "multiselectoptionset") {
    return s
      .split(",")
      .map(function (v) {
        return parseInt(v.trim(), 10);
      })
      .filter(function (x) {
        return !isNaN(x);
      });
  }
  if (t === "datetime") {
    if (forForm) {
      var d = new Date(s);
      return isNaN(d.getTime()) ? raw : d;
    }
    return s;
  }

  // string, memo, uniqueidentifier, lookup, unknown -> keep as-is
  return raw;
}

async function updateField() {
  var entityName = Xrm.Page.data.entity.getEntityName();
  var entityId = Xrm.Page.data.entity.getId().slice(1, -1);

  var res = await paModal.form("Quick field update", [
    { name: "field", label: "Field logical name", placeholder: "fieldname" },
    { name: "value", label: "Value", placeholder: "value (lookup: guid or entity:guid)" },
    { name: "clear", label: "Clear field (set to empty)", type: "checkbox", defaultValue: false, disables: ["value"] },
  ]);
  if (res == null) return;

  var field = (res.field || "").trim();
  if (field === "") return;
  var clear = res.clear === true;
  var value = res.value;
  if (!clear && value == null) return;

  var onForm = Xrm.Page.getAttribute(field);

  if (clear && onForm) {
    try {
      onForm.setValue(null);
    } catch (e) {
      paModal.alert("Error: " + e.message);
    }
    return;
  }

  var type = onForm ? onForm.getAttributeType() : await getAttributeType(entityName, field);

  var typeLower = String(type || "").toLowerCase();
  if (typeLower === "lookup" || typeLower === "customer" || typeLower === "owner") {
    if (clear) await clearLookupField(entityName, entityId, field);
    else await updateLookupField(entityName, entityId, field, value, onForm);
    return;
  }

  if (onForm) {
    try {
      onForm.setValue(coerceValue(value, type, true));
      return;
    } catch (e) {
      paModal.alert("Error: " + e.message);
      return;
    }
  }

  var entity = {};
  entity[field] = clear ? null : coerceValue(value, type, false);

  try {
    await Xrm.WebApi.updateRecord(entityName, entityId, entity);
    paModal.alert(clear ? "Field cleared successfully!" : "Field updated successfully!");
  } catch (e) {
    paModal.alert("Error: " + e.message);
  }
}

// Lookups can't be nulled through their _value property; remove the reference through the
// navigation property instead (DELETE …/navProp/$ref), picking it by the current target table.
async function clearLookupField(entityName, entityId, field) {
  try {
    var current = await Xrm.WebApi.retrieveRecord(entityName, entityId, `?$select=_${field}_value`);
    var target = current["_" + field + "_value@Microsoft.Dynamics.CRM.lookuplogicalname"];
    if (!current["_" + field + "_value"] || !target) {
      paModal.alert("Field is already empty.");
      return;
    }

    var info = await getLookupInfo(entityName, field);
    var navProp = info && info.navByTarget[target];
    var meta = await getEntitySetAndName(entityName);
    if (!navProp || !meta) {
      paModal.alert("Could not resolve the navigation property for this lookup.");
      return;
    }

    var res = await fetch(
      Xrm.Utility.getGlobalContext().getClientUrl() + `/api/data/v9.2/${meta.entitySet}(${entityId})/${navProp}/$ref`,
      { method: "DELETE", headers: header },
    );
    if (!res.ok) {
      var err = await res.json().catch(() => null);
      throw new Error((err && err.error && err.error.message) || "HTTP " + res.status);
    }
    paModal.alert("Field cleared successfully!");
  } catch (e) {
    paModal.alert("Error: " + e.message);
  }
}

// Re-saves a field with its current value so registered plugins/flows fire without changing data.
async function touchField() {
  if (typeof Xrm === "undefined" || !Xrm.Page) return;

  var entityName = Xrm.Page.data.entity.getEntityName();
  var entityId = Xrm.Page.data.entity.getId().slice(1, -1);

  var field = await paModal.prompt("Field logical name to touch (re-saves the same value to trigger background processes)");
  if (field == null) return;
  field = field.trim();
  if (field === "") return;

  var type = await getAttributeType(entityName, field);
  var typeLower = String(type || "").toLowerCase();
  var isLookup = typeLower === "lookup" || typeLower === "customer" || typeLower === "owner";

  try {
    var record = await Xrm.WebApi.retrieveRecord(entityName, entityId, "?$select=" + field);

    var entity = {};

    if (isLookup) {
      var lookupId = record["_" + field + "_value"];
      if (!lookupId) {
        paModal.alert("⚠️ Lookup is empty - nothing to touch");
        return;
      }
      var targetEntity = record["_" + field + "_value@Microsoft.Dynamics.CRM.lookuplogicalname"];
      var info = await getLookupInfo(entityName, field);
      var navProp = info && info.navByTarget[targetEntity];
      var targetMeta = await getEntitySetAndName(targetEntity);
      if (!navProp || !targetMeta) {
        paModal.alert("Could not resolve lookup metadata for " + field);
        return;
      }
      entity[navProp + "@odata.bind"] = `/${targetMeta.entitySet}(${lookupId})`;
    } else {
      if (!(field in record)) {
        paModal.alert("⚠️ Field '" + field + "' not found on this record");
        return;
      }
      entity[field] = record[field];
    }

    await Xrm.WebApi.updateRecord(entityName, entityId, entity);
    paModal.alert("✅ Touched '" + field + "' - background processes triggered");
  } catch (e) {
    paModal.alert("Error: " + e.message);
  }
}

async function retrieveRecords() {
  var exampleFetchXml =
    '<fetch top="50">\n' +
    '  <entity name="account">\n' +
    '    <attribute name="name" />\n' +
    '    <attribute name="accountnumber" />\n' +
    '    <attribute name="telephone1" />\n' +
    '    <attribute name="primarycontactid" />\n' +
    '    <attribute name="statecode" />\n' +
    '    <attribute name="createdon" />\n' +
    '    <order attribute="name" descending="false" />\n' +
    "  </entity>\n" +
    "</fetch>";
  var fetchXml = await paModal.prompt("Enter fetchXml", exampleFetchXml, {
    multiline: true,
    rows: 14,
    formatXml: true,
    copyBtn: true,
  });
  if (fetchXml == null || fetchXml.trim() === "") return;

  var match = fetchXml.match(/<entity\s+name\s*=\s*["']([^"']+)["']/i);
  if (!match) {
    paModal.alert('⚠️ Could not find an <entity name="..."> in the provided fetchXml');
    return;
  }
  var entityName = match[1];
  var clientUrl = Xrm.Page.context.getClientUrl();

  // Open the results tab immediately with a loading state, then load the first page.
  postFetchResults({ loading: true, entityName: entityName, url: clientUrl });

  try {
    // Dataverse caps top at 5000 per request, so only a top within that limit can be a single call.
    var topMatch = fetchXml.match(/<fetch[^>]*\btop\s*=\s*["'](\d+)["']/i);
    var topVal = topMatch ? parseInt(topMatch[1], 10) : 0;
    if (topVal > 0 && topVal <= 5000) {
      var escapedFetchXML = encodeURIComponent(fetchXml);
      var result = await Xrm.WebApi.retrieveMultipleRecords(entityName, "?fetchXml=" + escapedFetchXML);
      postFetchResults({ result: result, entityName: entityName, url: clientUrl, page: 1, hasMore: false, paged: false });
      return;
    }

    // First page of 5000; further pages are fetched on demand when the user navigates.
    var entitySetName = await getEntitySetName(clientUrl, entityName);
    var pageData = await fetchFetchXmlPage(clientUrl, entitySetName, fetchXml, 1);
    postFetchResults({
      result: { entities: pageData.entities },
      entityName: entityName,
      url: clientUrl,
      page: 1,
      hasMore: pageData.hasMore,
      paged: true,
      entitySetName: entitySetName,
      fetchXml: fetchXml,
    });
  } catch (e) {
    paModal.alert("Error: " + (e && e.message ? e.message : e));
    // Stop the tab's loading state even if the fetch failed.
    postFetchResults({ result: { entities: [] }, entityName: entityName, url: clientUrl, page: 1, hasMore: false, paged: false });
  }
}

// Fetches a single page on demand when the results tab navigates to it.
async function fetchRecordsPage(data) {
  var clientUrl = Xrm.Page.context.getClientUrl();
  try {
    var pageData = await fetchFetchXmlPage(clientUrl, data.entitySetName, data.fetchXml, data.page);
    window.postMessage(
      {
        type: "GIVE_ME_FETCH_PAGE",
        result: { entities: pageData.entities },
        page: data.page,
        hasMore: pageData.hasMore,
      },
      "*",
    );
  } catch (e) {
    window.postMessage(
      {
        type: "GIVE_ME_FETCH_PAGE",
        error: e && e.message ? e.message : String(e),
        page: data.page,
      },
      "*",
    );
  }
}

function postFetchResults(data) {
  window.postMessage(
    {
      type: "GIVE_ME_FETCH_RESULTS",
      loading: data.loading === true,
      result: data.result || null,
      entityName: data.entityName,
      url: data.url,
      page: data.page || 1,
      hasMore: data.hasMore === true,
      paged: data.paged === true,
      entitySetName: data.entitySetName || "",
      fetchXml: data.fetchXml || "",
    },
    "*",
  );
}

async function getEntitySetName(clientUrl, entityName) {
  var defRes = await fetch(clientUrl + `/api/data/v9.2/EntityDefinitions(LogicalName='${entityName}')?$select=EntitySetName`, {
    method: "GET",
    headers: header,
  });
  return (await defRes.json()).EntitySetName;
}

// Paging state for the on-demand results viewer. Reliable FetchXML paging past
// the first 5000 rows requires feeding each response's paging cookie into the
// next request; pure page-number paging can skip or duplicate rows at the page
// boundary. This content script stays loaded while the viewer navigates, so the
// last page + cookie can be cached here (contained to this file).
var fetchViewerPaging = { fetchXml: null, page: 0, cookie: null };

// Retrieves one page (5000 rows) and reports whether more pages remain.
async function fetchFetchXmlPage(clientUrl, entitySetName, fetchXml, page) {
  var cookie = null;
  if (fetchViewerPaging.fetchXml === fetchXml && page === fetchViewerPaging.page + 1) {
    // Sequential forward navigation: reuse the previous page's cookie.
    cookie = fetchViewerPaging.cookie;
  } else if (page > 1) {
    // Jump (or a new query): replay pages 1..page-1 to rebuild the cookie.
    for (var p = 1; p < page; p++) {
      var prev = await requestFetchXmlPage(clientUrl, entitySetName, fetchXml, p, cookie);
      cookie = prev.cookie;
      if (!prev.hasMore) break;
    }
  }

  var pageResult = await requestFetchXmlPage(clientUrl, entitySetName, fetchXml, page, cookie);
  fetchViewerPaging = { fetchXml: fetchXml, page: page, cookie: pageResult.cookie };
  return { entities: pageResult.entities, hasMore: pageResult.hasMore };
}

// Low-level single-page request that also returns the paging cookie for the next page.
async function requestFetchXmlPage(clientUrl, entitySetName, fetchXml, page, cookie) {
  var pagedXml = applyFetchPaging(fetchXml, page, cookie);
  var res = await fetch(clientUrl + `/api/data/v9.2/${entitySetName}?fetchXml=` + encodeURIComponent(pagedXml), {
    method: "GET",
    headers: header,
  });
  if (!res.ok) throw new Error("HTTP " + res.status + " while retrieving records");

  var json = await res.json();
  return {
    entities: json.value || [],
    hasMore: json["@Microsoft.Dynamics.CRM.morerecords"] === true,
    cookie: extractPagingCookie(json["@Microsoft.Dynamics.CRM.fetchxmlpagingcookie"]),
  };
}

// Pulls the usable cookie string out of a @Microsoft.Dynamics.CRM.fetchxmlpagingcookie value.
function extractPagingCookie(raw) {
  if (!raw) return null;
  try {
    var cookieXml = new DOMParser().parseFromString(raw, "text/xml");
    if (cookieXml.querySelector("parsererror")) return null;
    var cookie = cookieXml.documentElement.getAttribute("pagingcookie");
    return cookie ? decodeURIComponent(decodeURIComponent(cookie)) : raw;
  } catch (e) {
    return null;
  }
}

// Sets page/count (and the paging cookie, when known) on the fetch root.
function applyFetchPaging(fetchXml, page, cookie) {
  var doc = new DOMParser().parseFromString(fetchXml, "application/xml");
  if (doc.getElementsByTagName("parsererror").length) throw new Error("Invalid fetchXml");

  var fetchEl = doc.documentElement;
  // top can't be combined with count/page paging, so remove it.
  fetchEl.removeAttribute("top");
  fetchEl.setAttribute("page", String(page));
  fetchEl.setAttribute("count", "5000");
  if (cookie) fetchEl.setAttribute("paging-cookie", cookie);
  else fetchEl.removeAttribute("paging-cookie");

  return new XMLSerializer().serializeToString(doc);
}

async function getAllFields() {
  try {
    await getAllFieldsImpl();
  } catch (e) {
    console.warn("Could not load all fields", e);
    // Post an empty (but valid) payload so the view clears its loading state instead of hanging.
    var entityName = "";
    var entityId = "";
    try {
      entityName = Xrm.Page.data.entity.getEntityName();
      entityId = Xrm.Page.data.entity.getId().slice(1, -1);
    } catch (_) {}
    window.postMessage(
      {
        type: "GIVE_ME_ALL_FIELDS",
        result: {},
        fields: [],
        entityName: entityName,
        recordId: entityId,
        primaryName: "",
        url: (typeof Xrm !== "undefined" && Xrm.Page && Xrm.Page.context.getClientUrl()) || "",
        entityMetadataId: null,
        solutionId: null,
        error: String((e && e.message) || e),
      },
      "*",
    );
  }
}

async function getAllFieldsImpl() {
  var entityName = Xrm.Page.data.entity.getEntityName();
  var entityId = Xrm.Page.data.entity.getId().slice(1, -1);
  var primaryName = typeof Xrm.Page.data.entity.getPrimaryAttributeValue === "function" ? Xrm.Page.data.entity.getPrimaryAttributeValue() : "";

  var result = await Xrm.WebApi.retrieveRecord(entityName, entityId);

  var fields = [];

  var url = Xrm.Page.context.getClientUrl();
  var attributeMetadata = await fetch(
    url + `/api/data/v9.2/EntityDefinitions(LogicalName='${entityName}')/Attributes?$select=LogicalName,SourceType,AttributeType,MetadataId`,
    {
      method: "GET",
      headers: header,
    },
  );
  var resp = await attributeMetadata.json();

  // Entity MetadataId and the Default solution id, used to open the native calculated-field editor.
  var entityMetadataId = null;
  var solutionId = null;
  try {
    var entityMetaRes = await fetch(url + `/api/data/v9.2/EntityDefinitions(LogicalName='${entityName}')?$select=MetadataId`, {
      method: "GET",
      headers: header,
    });
    entityMetadataId = (await entityMetaRes.json())?.MetadataId ?? null;

    var solRes = await fetch(url + `/api/data/v9.2/solutions?$filter=uniquename eq 'Default'&$select=solutionid`, {
      method: "GET",
      headers: header,
    });
    solutionId = (await solRes.json())?.value?.[0]?.solutionid ?? null;
  } catch (e) {}

  // Retrieve the Power Fx expression for pfx formula columns (SourceType 3).
  var formulaMap = {};
  await Promise.all(
    resp.value
      .filter((a) => a.SourceType === 3)
      .map(async (a) => {
        try {
          var typeName = a.AttributeType + "AttributeMetadata";
          var r = await fetch(
            url +
              `/api/data/v9.2/EntityDefinitions(LogicalName='${entityName}')/Attributes(LogicalName='${a.LogicalName}')/Microsoft.Dynamics.CRM.${typeName}?$select=LogicalName,FormulaDefinition`,
            { method: "GET", headers: header },
          );
          if (!r.ok) return;
          var d = await r.json();
          if (d.FormulaDefinition) formulaMap[a.LogicalName] = d.FormulaDefinition;
        } catch (e) {}
      }),
  );

  var altKeyMetadata = await fetch(
    url + `/api/data/v9.2/EntityDefinitions(LogicalName='${entityName}')?$select=SchemaName&$expand=Keys($select=KeyAttributes)`,
    {
      method: "GET",
      headers: header,
    },
  );
  var altKeyResp = await altKeyMetadata.json();

  var altKeys = (altKeyResp.Keys || []).map((k) => k.KeyAttributes).flat();

  Object.entries(result).forEach(([key, value]) => {
    var onForm = Xrm.Page.getAttribute(key) != null;

    var fieldName = key;
    var parts = key.split("_value");
    if (parts.length > 1) {
      var parts = key.split("_"); // take everything after the first underscore
      fieldName = parts.slice(1).join("_");
    }
    if (!onForm) {
      onForm = Xrm.Page.getAttribute(fieldName) != null;
    }

    var attrMeta = resp.value.find((a) => a.LogicalName == fieldName);
    var behavior = attrMeta?.SourceType;

    var isAltKey = altKeys.includes(fieldName);
    fields.push({
      name: key,
      value: value,
      onForm: onForm,
      behavior: behavior,
      isAltKey: isAltKey,
      metadataId: attrMeta?.MetadataId,
      formula: formulaMap[fieldName],
    });
  });
  window.postMessage(
    {
      type: "GIVE_ME_ALL_FIELDS",
      result: result,
      fields: fields,
      entityName: entityName,
      recordId: entityId,
      primaryName: primaryName,
      url: url,
      entityMetadataId: entityMetadataId,
      solutionId: solutionId,
    },
    "*",
  );
}

// Dataverse trigger ("When a row is added, modified or deleted") change types and scopes.
var FLOW_DV_MESSAGES = {
  1: "Create",
  2: "Delete",
  3: "Update",
  4: "Create, Update",
  5: "Create, Delete",
  6: "Update, Delete",
  7: "Create, Update, Delete",
};
var FLOW_DV_SCOPES = { 1: "User", 2: "Business Unit", 3: "Parent: Child BU", 4: "Organization" };
var FLOW_CONNECTOR_NAMES = {
  commondataserviceforapps: "Dataverse",
  commondataservice: "Dataverse (legacy)",
  sharepointonline: "SharePoint",
  office365: "Outlook",
  teams: "Teams",
  onedriveforbusiness: "OneDrive",
  approvals: "Approvals",
  flowpush: "Notifications",
};

// Reads the trigger from a cloud flow's clientdata definition.
function describeFlowTrigger(clientdata) {
  var def = JSON.parse(clientdata || "{}");
  var triggers = (def.properties && def.properties.definition && def.properties.definition.triggers) || {};
  var name = Object.keys(triggers)[0];
  if (!name) return null;
  var t = triggers[name] || {};
  var type = (t.type || "").toLowerCase();
  var kind = (t.kind || "").toLowerCase();
  var result = { kind: "", detail: "", operations: "", fields: "" };

  if (type === "recurrence") {
    var r = t.recurrence || {};
    result.kind = "Scheduled";
    if (r.frequency) result.detail = "Every " + (r.interval || 1) + " " + r.frequency;
  } else if (type === "request") {
    if (!kind || kind === "http") result.kind = "HTTP";
    else if (kind === "button") result.kind = "Instant";
    else if (kind.indexOf("powerapp") === 0) result.kind = "Power Apps";
    else if (kind === "virtualagent" || kind === "skills") result.kind = "Copilot Studio";
    else result.kind = "Instant";
    if (kind && result.kind === "Instant" && kind !== "button") result.detail = t.kind;
  } else {
    var host = (t.inputs && t.inputs.host) || {};
    var connector = String(host.apiId || host.connectionName || "")
      .split("/")
      .pop()
      .replace(/^shared_/, "");
    var params = (t.inputs && t.inputs.parameters) || {};
    if (connector === "commondataserviceforapps" && params["subscriptionRequest/message"] != null) {
      result.kind = "Dataverse";
      result.operations = FLOW_DV_MESSAGES[params["subscriptionRequest/message"]] || "";
      result.fields = params["subscriptionRequest/filteringattributes"] || "";
      result.detail = [params["subscriptionRequest/entityname"], FLOW_DV_SCOPES[params["subscriptionRequest/scope"]]]
        .filter(Boolean)
        .join(" · ");
    } else {
      result.kind = "Automated";
      result.detail = [FLOW_CONNECTOR_NAMES[connector] || connector, host.operationId].filter(Boolean).join(" · ");
    }
  }
  return result;
}

async function getFlowTriggers(flowIds) {
  var map = {};
  for (var i = 0; i < flowIds.length; i += 25) {
    var filter = flowIds
      .slice(i, i + 25)
      .map((id) => "workflowid eq " + id)
      .join(" or ");
    var res = await Xrm.WebApi.retrieveMultipleRecords("workflow", "?$select=workflowid,clientdata&$filter=" + filter);
    res.entities.forEach((w) => {
      try {
        var t = describeFlowTrigger(w.clientdata);
        if (t) map[w.workflowid] = t;
      } catch (e) {
        /* unparsable clientdata */
      }
    });
  }
  return map;
}

function getBusinessRuleFormId(e) {
  var id = e["processtriggerformid"] || e["_processtriggerformid_value"];
  return id ? String(id).replace(/[{}]/g, "").toLowerCase() : "";
}

async function getBusinessRuleFormNames(workflows) {
  var ids = Array.from(
    new Set(
      workflows
        .filter((e) => e["category"] === 2)
        .map(getBusinessRuleFormId)
        .filter(Boolean),
    ),
  );
  var names = {};
  if (ids.length === 0) return names;
  try {
    var filter = ids.map((id) => `formid eq ${id}`).join(" or ");
    var forms = await Xrm.WebApi.retrieveMultipleRecords("systemform", `?$select=name,formid&$filter=${filter}`);
    forms.entities.forEach((f) => {
      names[String(f.formid).toLowerCase()] = f.name;
    });
  } catch (err) {
    // Fall back to showing the form id when form names cannot be read.
  }
  return names;
}

async function listFlowDependencies() {
  var typeOptions = [
    { value: 5, label: "Modern Flows", checked: true },
    { value: 2, label: "Business Rules", checked: true },
    { value: 0, label: "Workflows", checked: true },
    { value: 3, label: "Actions", checked: true },
    { value: 4, label: "Business Process Flows", checked: true },
    { value: -1, label: "Plugin Steps", checked: true },
    { value: -2, label: "Environment Variables", checked: true },
    { value: -3, label: "Web Resource files (slow)", checked: false },
  ];

  var selection = await paModal.select("Which dependencies do you want to check?", typeOptions, {
    okText: "Check",
    input: { label: "Keyword to search for in processes", placeholder: "e.g. field logical name" },
  });
  if (selection == null) return;

  var selectedTypes = selection.selected;
  var term = selection.value;
  if (selectedTypes.length === 0 || term == null || term === "") return;

  // XML-escaped form of the search term for safe interpolation into FetchXML.
  var termXml = escapeFetchXmlValue(term);

  var wantsPlugins = selectedTypes.includes(-1);
  var wantsEnvVars = selectedTypes.includes(-2);
  var wantsWebResources = selectedTypes.includes(-3);
  var wantsProcesses = selectedTypes.some((t) => t !== -1 && t !== -2 && t !== -3);

  var wrNameFilter = "";
  if (wantsWebResources) {
    var wrAnswer = await paModal.prompt(
      "Scanning web resource files downloads and searches every unmanaged JavaScript/HTML web resource for the keyword. This is a long running operation and may take a while in large environments.\n\nOptionally filter which web resources to scan by name (leave blank to scan all):",
      "",
      { okText: "Search web resources", cancelText: "Skip web resources", placeholder: "e.g. account or new_" },
    );
    if (wrAnswer == null) {
      selectedTypes = selectedTypes.filter((t) => t !== -3);
      wantsWebResources = false;
      if (selectedTypes.length === 0) return;
    } else {
      wrNameFilter = wrAnswer.trim();
    }
  }

  window.postMessage(
    {
      type: "GIVE_ME_FLOW_DEPENDENCIES",
      start: true,
      fieldName: term,
      wrNameFilter: wantsWebResources ? wrNameFilter : "",
      url: location.href.split("/main")[0],
      envId: Xrm.Utility.getGlobalContext().organizationSettings.bapEnvironmentId,
    },
    "*",
  );

  var startTime = performance.now();

  var fetchXml = `<fetch>
  <entity name="workflow">
    <attribute name="name" />
    <attribute name="category" />
    <attribute name="statecode" />
    <attribute name="statuscode" />
    <attribute name="workflowid" />
    <attribute name="primaryentity" />
    <attribute name="mode" />
    <attribute name="triggeroncreate" />
    <attribute name="triggerondelete" />
    <attribute name="triggeronupdateattributelist" />
    <attribute name="processtriggerscope" />
    <attribute name="processtriggerformid" />
    <filter>       
      <condition attribute="type" operator="eq" value="1" />
      <condition attribute="category" operator="in">
        ${selectedTypes
          .filter((t) => t !== -1)
          .map((c) => `<value>${c}</value>`)
          .join("")}
      </condition>
      <filter type="or">
       <condition attribute="clientdata" operator="like" value="%${termXml}%" />
        <condition attribute='triggeronupdateattributelist' operator='like' value='%${termXml}%' />
        <condition attribute='xaml' operator='like' value='%Attribute=&quot;${termXml}&quot;%' />
        <condition attribute='xaml' operator='like' value='%${termXml}%' /> // in case of custom workflows
      </filter>
    </filter>
    <order attribute="name"/>
  </entity>
</fetch>`;

  var escapedFetchXML = encodeURIComponent(fetchXml);

  var processes = [];

  if (wantsProcesses) {
    var result = await Xrm.WebApi.retrieveMultipleRecords("workflow", "?fetchXml=" + escapedFetchXML);

    var brFormNames = await getBusinessRuleFormNames(result.entities);

    result.entities.forEach((e) => {
      if (!selectedTypes.includes(e["category"])) return;

      var operations = [];
      var triggerFields = "";
      if (e["category"] === 0) {
        if (e["triggeroncreate"] === true) operations.push("Create");
        if (e["triggeronupdateattributelist"]) {
          operations.push("Update");
          triggerFields = e["triggeronupdateattributelist"];
        }
        if (e["triggerondelete"] === true) operations.push("Delete");
      }

      // Business rule scope: 2 = Entity (server + all forms), 1 = Form (all forms or one specific form)
      var scope = "";
      if (e["category"] === 2) {
        var formId = getBusinessRuleFormId(e);
        if (e["processtriggerscope"] === 2) scope = "Entity";
        else if (formId) scope = "Form: " + (brFormNames[formId] || formId);
        else if (e["processtriggerscope"] === 1) scope = "All forms";
        else scope = e["processtriggerscope@OData.Community.Display.V1.FormattedValue"] || "";
      }

      processes.push({
        id: e["workflowid"],
        name: e["name"],
        status_display: e["statecode@OData.Community.Display.V1.FormattedValue"],
        status: e["statecode"],
        category_display: e["category@OData.Community.Display.V1.FormattedValue"],
        category: e["category"],
        primary_entity: e["primaryentity"],
        operation: operations.join(", "),
        execution_mode: e["category"] === 0 ? (e["mode"] === 0 ? "Async" : e["mode"] === 1 ? "Sync" : "") : "",
        trigger_fields: triggerFields,
        scope: scope,
      });
    });

    var flowIds = processes.filter((p) => p.category === 5).map((p) => p.id);
    if (flowIds.length) {
      try {
        var flowTriggers = await getFlowTriggers(flowIds);
        processes.forEach((p) => {
          var t = p.category === 5 && flowTriggers[p.id];
          if (!t) return;
          p.flow_trigger = t.kind;
          p.flow_trigger_detail = t.detail;
          p.operation = t.operations;
          p.trigger_fields = t.fields;
        });
      } catch (err) {
        console.warn("Could not read flow triggers", err);
      }
    }
  }

  // PLUGIN STEPS
  if (wantsPlugins) {
    var fetchSteps = `<fetch>
  <entity name='sdkmessageprocessingstep'>
    <attribute name='filteringattributes' />
    <attribute name='plugintypeid' />
    <attribute name='statuscode' />
    <attribute name='mode' />
    <attribute name='stage' />
    <link-entity name='plugintype' from='plugintypeid' to='plugintypeid' alias='p'>
      <attribute name='name' />
    </link-entity>
    <link-entity name='sdkmessage' from='sdkmessageid' to='sdkmessageid' alias='m'>
      <attribute name='name' />
    </link-entity>
    <link-entity name='sdkmessagefilter' from='sdkmessagefilterid' to='sdkmessagefilterid' alias='f' link-type='outer'>
      <attribute name='primaryobjecttypecode' />
    </link-entity>
    <filter type='or'>
      <link-entity name='sdkmessageprocessingstepimage' from='sdkmessageprocessingstepid' to='sdkmessageprocessingstepid' link-type='any' alias='i'>
        <filter>
          <condition attribute='attributes' operator='like' value='%${termXml}%' />
        </filter>
      </link-entity>
      <filter>
        <condition attribute='filteringattributes' operator='like' value='%${termXml}%' />
      </filter>
    </filter>
 </entity>
</fetch>`;

    var escapedFetchXML2 = encodeURIComponent(fetchSteps);

    var result2 = await Xrm.WebApi.retrieveMultipleRecords("sdkmessageprocessingstep", "?fetchXml=" + escapedFetchXML2);

    var PLUGIN_STAGES = { 10: "PreValidation", 20: "PreOperation", 30: "MainOperation", 40: "PostOperation" };

    result2.entities.forEach((e) => {
      var mode = e["mode"] === 0 ? "Sync" : e["mode"] === 1 ? "Async" : "";
      var stage = PLUGIN_STAGES[e["stage"]] || "";
      var filtering = e["filteringattributes"] || "";
      // An Update step without filtering attributes fires on any column change.
      var pluginFields = filtering || (e["m.name"] === "Update" ? "(all columns)" : "");

      processes.push({
        id: e["sdkmessageprocessingstepid"],
        name: e["p.name"],
        status_display: e["statuscode@OData.Community.Display.V1.FormattedValue"],
        status: e["statuscode"],
        category_display: "Plugin",
        category: -1,
        message: e["m.name"],
        operation: e["m.name"] || "",
        execution_mode: mode,
        stage: stage,
        trigger_fields: pluginFields,
        primary_entity: e["f.primaryobjecttypecode"],
        pl_image: !e["filteringattributes"]?.includes(term),
      });
    });
  }

  // ENVIRONMENT VARIABLES
  if (wantsEnvVars) {
    var fetchEnvVars = `<fetch>
  <entity name='environmentvariabledefinition'>
    <attribute name='schemaname' />
    <attribute name='displayname' />
    <attribute name='defaultvalue' />
    <attribute name='statecode' />
    <attribute name='environmentvariabledefinitionid' />
    <link-entity name='environmentvariablevalue' from='environmentvariabledefinitionid' to='environmentvariabledefinitionid' link-type='outer' alias='ev'>
      <attribute name='value' />
    </link-entity>
    <filter type='or'>
      <condition attribute='schemaname' operator='like' value='%${termXml}%' />
      <condition attribute='displayname' operator='like' value='%${termXml}%' />
      <condition attribute='defaultvalue' operator='like' value='%${termXml}%' />
      <condition entityname='ev' attribute='value' operator='like' value='%${termXml}%' />
    </filter>
<order attribute='schemaname' />
  </entity>
</fetch>`;

    var escapedEnvVars = encodeURIComponent(fetchEnvVars);

    var resultEV = await Xrm.WebApi.retrieveMultipleRecords("environmentvariabledefinition", "?fetchXml=" + escapedEnvVars);

    resultEV.entities.forEach((e) => {
      processes.push({
        id: e["environmentvariabledefinitionid"],
        name: e["displayname"] || e["schemaname"],
        status_display: "Activated",
        status: 1,
        category_display: "Environment Variable",
        category: -2,
        primary_entity: e["schemaname"],
      });
    });
  }

  if (wantsWebResources) {
    var termLower = term.toLowerCase();
    var wrBaseUrl = getOrgBaseUrl();

    var wrNameCondition = wrNameFilter ? ` and contains(name,'${wrNameFilter.replace(/'/g, "''")}')` : "";

    var wrResult = await Xrm.WebApi.retrieveMultipleRecords(
      "webresource",
      "?$select=name,displayname,webresourceid,webresourcetype,content&$filter=ismanaged eq false and (webresourcetype eq 1 or webresourcetype eq 3)" +
        wrNameCondition +
        "&$orderby=name asc",
    );

    wrResult.entities.forEach((e) => {
      var decoded = "";
      try {
        decoded = e["content"] ? atob(e["content"]) : "";
      } catch (err) {
        decoded = "";
      }

      if (!decoded.toLowerCase().includes(termLower)) return;

      processes.push({
        id: e["webresourceid"],
        name: e["name"],
        status_display: "Active",
        status: 1,
        category_display: "Web Resource",
        category: -3,
        primary_entity: e["webresourcetype@OData.Community.Display.V1.FormattedValue"] || "none",
        link: wrBaseUrl + "/WebResources/" + e["name"],
        content: decoded,
      });
    });
  }

  processes.sort(function (a, b) {
    var nameA = a.name.toLowerCase();
    var nameB = b.name.toLowerCase();
    if (nameA < nameB) return -1;
    if (nameA > nameB) return 1;
    return 0;
  });

  var executionTime = Math.round(performance.now() - startTime);

  window.postMessage(
    {
      type: "GIVE_ME_FLOW_DEPENDENCIES",
      processes: processes,
      fieldName: term,
      wrNameFilter: wantsWebResources ? wrNameFilter : "",
      executionTime: executionTime,
      url: location.href.split("/main")[0],
      envId: Xrm.Utility.getGlobalContext().organizationSettings.bapEnvironmentId,
    },
    "*",
  );
}

async function addWebresourceToSolution() {
  var solutions = [];
  var webresources = [];
  try {
    var solRes = await Xrm.WebApi.retrieveMultipleRecords(
      "solution",
      "?$select=uniquename,friendlyname&$filter=ismanaged eq false and isvisible eq true&$orderby=friendlyname asc",
    );
    solRes.entities.forEach((s) => {
      if (s.uniquename) solutions.push({ unique: s.uniquename, friendly: s.friendlyname });
    });

    var wrRes = await Xrm.WebApi.retrieveMultipleRecords("webresource", "?$select=name,webresourceid&$filter=ismanaged eq false&$orderby=name asc");
    wrRes.entities.forEach((w) => {
      if (w.name) webresources.push({ id: w.webresourceid, name: w.name });
    });
  } catch (e) {
    paModal.alert("Error loading solutions and web resources: " + e.message);
    return;
  }

  if (solutions.length == 0) {
    paModal.alert("No unmanaged solutions found");
    return;
  }
  if (webresources.length == 0) {
    paModal.alert("No web resources found");
    return;
  }

  var solutionOptions = solutions.map((s) => ({ value: s.unique, label: s.friendly ? `${s.friendly} (${s.unique})` : s.unique }));
  var wrOptions = webresources.map((w) => ({ value: w.id, label: w.name }));

  var res = await paModal.form("Add web resource to solution", [
    {
      name: "solution",
      label: "Solution",
      type: "combobox",
      options: solutionOptions,
      defaultValue: solutionOptions[0].value,
      placeholder: "Type to search...",
    },
    {
      name: "webresource",
      label: "Web resource",
      type: "combobox",
      options: wrOptions,
      defaultValue: wrOptions[0].value,
      placeholder: "Type to search...",
    },
  ]);
  if (res == null) return;

  var solutionName = res.solution;
  var wrId = res.webresource;
  if (!solutionName || !wrId) return;

  var selectedWr = webresources.find((w) => w.id === wrId);
  var webresourceName = selectedWr ? selectedWr.name : wrId;

  try {
    var execute_AddSolutionComponent_Request = {
      // Parameters
      ComponentId: { guid: wrId }, // Edm.Guid
      ComponentType: 61, // Edm.Int32
      SolutionUniqueName: solutionName, // Edm.String
      AddRequiredComponents: false, // Edm.Boolean

      getMetadata: function () {
        return {
          boundParameter: null,
          parameterTypes: {
            ComponentId: { typeName: "Edm.Guid", structuralProperty: 1 },
            ComponentType: { typeName: "Edm.Int32", structuralProperty: 1 },
            SolutionUniqueName: { typeName: "Edm.String", structuralProperty: 1 },
            AddRequiredComponents: { typeName: "Edm.Boolean", structuralProperty: 1 },
          },
          operationType: 0,
          operationName: "AddSolutionComponent",
        };
      },
    };

    await Xrm.WebApi.execute(execute_AddSolutionComponent_Request);
  } catch (e) {
    paModal.alert(`Error: ${e.message}`);
    return;
  }

  paModal.alert(`✨ Successfully added "${webresourceName}" to "${solutionName}" ✨`);
}

async function listPlugins() {
  var assemblies = [];
  try {
    var assemblyResult = await getPluginPages("pluginassembly", "?$select=name,ismanaged&$orderby=name asc");
    assemblyResult.forEach((a) => {
      if (a.name) assemblies.push({ name: a.name, managed: a.ismanaged });
    });
  } catch (e) {
    paModal.alert("Error loading assemblies: " + e.message);
    return;
  }

  var serviceEndpoints = [];
  var webhooks = [];
  var endpointLoadError = null;
  try {
    var seResult = await getPluginPages(
      "serviceendpoint",
      "?$select=serviceendpointid,name,url,contract,messageformat,ismanaged&$orderby=name asc",
    );
    seResult.forEach((e) => {
      var endpoint = {
        id: e.serviceendpointid,
        name: e.name,
        url: e.url,
        contract: e["contract@OData.Community.Display.V1.FormattedValue"] || "",
        messageformat: e["messageformat@OData.Community.Display.V1.FormattedValue"] || "",
        managed: e.ismanaged,
      };
      // contract 8 = Webhook; everything else is an Azure Service Bus endpoint.
      if (e.contract === 8) webhooks.push(endpoint);
      else serviceEndpoints.push(endpoint);
    });
  } catch (e) {
    endpointLoadError = e;
  }

  if (assemblies.length == 0 && serviceEndpoints.length == 0 && webhooks.length == 0) {
    paModal.alert(endpointLoadError ? "Error loading service endpoints: " + endpointLoadError.message : "No plugin assemblies, service endpoints or webhooks found");
    return;
  }

  var groupOf = (managed) => (managed ? "managed" : "unmanaged");

  var assemblyOptions = assemblies.map((a) => ({ value: "asm:" + a.name, label: a.name, group: groupOf(a.managed) }));
  // The Webhooks entry aggregates multiple webhooks, so it has no managed group and always shows.
  var webhookOption = webhooks.length > 0 ? [{ value: "webhooks", label: "Webhooks" }] : [];
  var endpointOptions = serviceEndpoints.map((e) => ({ value: "se:" + e.id, label: "Service Endpoint: " + e.name, group: groupOf(e.managed) }));
  var options = assemblyOptions.concat(webhookOption, endpointOptions);

  var res = await paModal.form("List plugins", [
    {
      name: "listAll",
      label: "List all assemblies, service endpoints and webhooks",
      type: "checkbox",
      defaultValue: false,
      disables: ["assembly"],
    },
    {
      name: "managedState",
      label: "Managed state",
      type: "select",
      options: [
        { value: "", label: "All" },
        { value: "managed", label: "Managed" },
        { value: "unmanaged", label: "Unmanaged" },
      ],
      defaultValue: "",
    },
    {
      name: "assembly",
      label: "Assembly / service endpoint",
      type: "combobox",
      options: options,
      defaultValue: options[0].value,
      placeholder: "Type to search...",
      filterBy: "managedState",
    },
  ]);
  if (res == null) return;

  var selected = res.listAll ? "all-plugins" : (res.assembly || "").trim();
  if (!selected) return;

  var plugins = [];
  var selectionName = "";

  try {
    if (selected === "all-plugins") {
      if (endpointLoadError) throw new Error("Could not load service endpoints: " + endpointLoadError.message);
      var managedState = res.managedState || "";
      var matchesState = (item) => !managedState || groupOf(item.managed) === managedState;
      selectionName = "All plugin steps" + (managedState ? " (" + managedState + ")" : "");
      if (assemblies.some(matchesState)) plugins = await listAssemblyPlugins(null, managedState);
      for (var item of serviceEndpoints.concat(webhooks).filter(matchesState)) {
        plugins.push(...await listServiceEndpointSteps(item));
      }
    } else if (selected === "webhooks") {
      selectionName = "Webhooks";
      plugins = await listWebhookSteps(webhooks);
    } else if (selected.indexOf("se:") === 0) {
      var endpoint = serviceEndpoints.find((e) => e.id === selected.substring(3));
      if (!endpoint) throw new Error("The selected service endpoint could not be found.");
      selectionName = endpoint.name;
      plugins = await listServiceEndpointSteps(endpoint);
    } else {
      selectionName = selected.indexOf("asm:") === 0 ? selected.substring(4) : selected;
      plugins = await listAssemblyPlugins(selectionName);
    }
  } catch (e) {
    await paModal.alert("Error loading plugin steps: " + (e.message || String(e)));
    return;
  }

  window.postMessage(
    {
      type: "GIVE_ME_PLUGINS",
      plugins: plugins,
      assemblyName: selectionName,
      url: location.href.split("/main")[0],
      envId: Xrm.Utility.getGlobalContext().organizationSettings.bapEnvironmentId,
    },
    "*",
  );
}

async function getPluginPages(entity, query) {
  var records = [];
  var xml = null;
  var pageNumber = 1;
  var seenLinks = new Set();
  if (query.indexOf("?fetchXml=") === 0) {
    xml = new DOMParser().parseFromString(decodeURIComponent(query.substring(10)), "text/xml");
    if (xml.querySelector("parsererror") || xml.documentElement.nodeName !== "fetch") throw new Error("Invalid plugin FetchXML.");
    xml.documentElement.setAttribute("count", "5000");
    xml.documentElement.setAttribute("page", String(pageNumber));
    query = "?fetchXml=" + encodeURIComponent(new XMLSerializer().serializeToString(xml));
  }
  while (query) {
    if (seenLinks.has(query)) throw new Error("Plugin paging returned the same page twice.");
    seenLinks.add(query);
    var result = await Xrm.WebApi.retrieveMultipleRecords(entity, query);
    records.push(...result.entities);
    if (result.nextLink) {
      var queryIndex = result.nextLink.indexOf("?");
      if (queryIndex < 0) throw new Error("Invalid plugin paging link.");
      query = result.nextLink.substring(queryIndex);
    } else if (xml && result.fetchXmlPagingCookie) {
      var cookieXml = new DOMParser().parseFromString(result.fetchXmlPagingCookie, "text/xml");
      if (cookieXml.querySelector("parsererror")) throw new Error("Invalid plugin paging cookie.");
      var cookie = cookieXml.documentElement.getAttribute("pagingcookie");
      if (cookie) cookie = decodeURIComponent(decodeURIComponent(cookie));
      else cookie = result.fetchXmlPagingCookie;
      xml.documentElement.setAttribute("paging-cookie", cookie);
      xml.documentElement.setAttribute("page", String(++pageNumber));
      query = "?fetchXml=" + encodeURIComponent(new XMLSerializer().serializeToString(xml));
    } else if (xml && result.entities.length === 5000) {
      if (pageNumber >= 10) throw new Error("Plugin results exceed the 50,000-record simple paging limit.");
      xml.documentElement.setAttribute("page", String(++pageNumber));
      query = "?fetchXml=" + encodeURIComponent(new XMLSerializer().serializeToString(xml));
    } else {
      query = "";
    }
  }
  return records;
}

async function listAssemblyPlugins(assemblyName, managedState) {
  if (!assemblyName && managedState == null) return [];

  var assemblyFilter = assemblyName
    ? `<filter><condition attribute='name' operator='eq' value='${escapeFetchXmlValue(assemblyName)}' /></filter>`
    : managedState ? `<filter><condition attribute='ismanaged' operator='eq' value='${managedState === "managed" ? "1" : "0"}' /></filter>` : "";

  var originalFetchXML = `<fetch>
  <entity name='plugintype'>
    <attribute name='name' />
    <link-entity name='pluginassembly' from='pluginassemblyid' to='pluginassemblyid'>
      ${assemblyFilter}
    </link-entity>
    <link-entity name='sdkmessageprocessingstep' from='plugintypeid' to='plugintypeid' link-type='outer' alias='s'>
      <attribute name='name' />
      <attribute name='filteringattributes' />
      <attribute name='statuscode' />
      <attribute name='mode' />
      <attribute name='ismanaged' />
      <attribute name='sdkmessageprocessingstepid' />
      <link-entity name='sdkmessageprocessingstepimage' from='sdkmessageprocessingstepid' to='sdkmessageprocessingstepid' link-type='outer' alias='i'>
        <attribute name='attributes' />
        <attribute name='componentstate' />
        <attribute name='entityalias' />
        <attribute name='imagetype' />
        <attribute name='messagepropertyname' />
        <attribute name='name' />
      </link-entity>
    </link-entity>
  </entity>
</fetch>`;
  var escapedFetchXML = encodeURIComponent(originalFetchXML);

  var result = await getPluginPages("plugintype", "?fetchXml=" + escapedFetchXML);

  var plugins = [];

  result.forEach((p) => {
    var obj = plugins.find((o) => o.id == p.plugintypeid);
    if (obj) {
      var steps = obj?.steps;

      var image = { name: p["i.name"], attributes: p["i.attributes"] };

      var id = p["s.sdkmessageprocessingstepid"];

      if (steps.find((s) => s.id == id)) return;

      steps.push({
        id: id,
        name: p["s.name"],
        filter: p["s.filteringattributes"],
        status: p["s.statuscode"],
        mode: p["s.mode"],
        managed: p["s.ismanaged"],
        image: image,
      });
      plugins.find((o) => o.id == p.plugintypeid).steps = steps;
    } else {
      var steps = [];
      if (p["s.name"]) {
        var image = { name: p["i.name"], attributes: p["i.attributes"] };

        var id = p["s.sdkmessageprocessingstepid"];

        steps.push({
          id: id,
          name: p["s.name"],
          filter: p["s.filteringattributes"],
          status: p["s.statuscode"],
          mode: p["s.mode"],
          managed: p["s.ismanaged"],
          image: image,
        });
      }
      plugins.push({
        name: p.name,
        id: p.plugintypeid,
        steps: steps,
      });
    }
  });

  return plugins;
}

async function listServiceEndpointSteps(endpoint) {
  if (!endpoint) return [];

  var fetchXML = `<fetch>
  <entity name='sdkmessageprocessingstep'>
    <attribute name='name' />
    <attribute name='filteringattributes' />
    <attribute name='statuscode' />
    <attribute name='mode' />
    <attribute name='ismanaged' />
    <attribute name='sdkmessageprocessingstepid' />
    <filter>
      <condition attribute='eventhandler' operator='eq' value='${endpoint.id}' />
    </filter>
    <link-entity name='sdkmessageprocessingstepimage' from='sdkmessageprocessingstepid' to='sdkmessageprocessingstepid' link-type='outer' alias='i'>
      <attribute name='attributes' />
      <attribute name='name' />
    </link-entity>
  </entity>
</fetch>`;

  var result = await getPluginPages("sdkmessageprocessingstep", "?fetchXml=" + encodeURIComponent(fetchXML));

  var steps = [];
  result.forEach((p) => {
    var id = p["sdkmessageprocessingstepid"];
    if (steps.find((s) => s.id == id)) return;

    var image = { name: p["i.name"], attributes: p["i.attributes"] };
    steps.push({
      id: id,
      name: p["name"],
      filter: p["filteringattributes"],
      status: p["statuscode"],
      mode: p["mode"],
      managed: p["ismanaged"],
      image: image,
    });
  });

  return [
    {
      name: endpoint.name,
      id: endpoint.id,
      isServiceEndpoint: true,
      endpointInfo: { url: endpoint.url, contract: endpoint.contract, messageformat: endpoint.messageformat },
      steps: steps,
    },
  ];
}

async function listWebhookSteps(webhooks) {
  var blocks = [];
  for (var webhook of webhooks) {
    var block = await listServiceEndpointSteps(webhook);
    blocks.push(...block);
  }
  return blocks;
}

async function togglePluginStep(data) {
  if (!data || !data.stepId) {
    window.postMessage({ type: "TOGGLE_STEP_RESPONSE", success: false, error: "Missing step ID", callbackId: data?.callbackId }, "*");
    return;
  }

  try {
    var stepId = data.stepId;
    var newState = data.enable ? 0 : 1;
    var newStatus = data.enable ? 1 : 2;

    var updateRequest = {
      statecode: newState,
      statuscode: newStatus,
    };

    await Xrm.WebApi.updateRecord("sdkmessageprocessingstep", stepId, updateRequest);

    window.postMessage(
      {
        type: "TOGGLE_STEP_RESPONSE",
        success: true,
        stepId: stepId,
        enable: data.enable,
        callbackId: data.callbackId,
      },
      "*",
    );
  } catch (e) {
    window.postMessage(
      {
        type: "TOGGLE_STEP_RESPONSE",
        success: false,
        error: e.message || "Failed to toggle plugin step",
        callbackId: data.callbackId,
      },
      "*",
    );
  }
}

async function listEvents() {
  var formId = Xrm.Page.ui.formSelector._formId.guid;

  var result = await Xrm.WebApi.retrieveRecord("systemform", formId, "?$select=formxml,objecttypecode,name");

  var formXml = result["formxml"];

  var entity = result["objecttypecode@OData.Community.Display.V1.FormattedValue"];
  var formName = result["name"];

  var parser = new DOMParser();

  var xml = parser.parseFromString(formXml, "text/xml");

  var url = getOrgBaseUrl();

  var libraryNodes = xml.querySelectorAll("formLibraries > Library");
  var libraries = Array.from(libraryNodes).map((lib) => ({
    name: lib.getAttribute("name"),
    libraryUniqueId: lib.getAttribute("libraryUniqueId"),
    link: url + "/WebResources/" + lib.getAttribute("name"),
  }));

  // Extract events
  var eventNodes = xml.querySelectorAll("events > event");
  var events = Array.from(eventNodes).map((ev) => ({
    name: ev.getAttribute("name"),
    attribute: ev.getAttribute("attribute") || ev.getAttribute("control"),
    handlers: Array.from(ev.querySelectorAll("Handler")).map((handler) => ({
      functionName: handler.getAttribute("functionName"),
      libraryName: handler.getAttribute("libraryName"),
      enabled: handler.getAttribute("enabled"),
      parameters: handler.getAttribute("parameters"),
    })),
  }));

  window.postMessage(
    {
      type: "GIVE_ME_EVENTS",
      libraries: libraries,
      events: events,
      name: entity + " - " + formName,
      entityName: Xrm.Page.data.entity.getEntityName(),
      recordId: Xrm.Page.data.entity.getId().slice(1, -1),
      primaryName: typeof Xrm.Page.data.entity.getPrimaryAttributeValue === "function" ? Xrm.Page.data.entity.getPrimaryAttributeValue() : "",
      formName: formName,
    },
    "*",
  );
}

async function listEnvironmentVariables(data) {
  var isRefresh = data?.refresh === true;
  var result = await Xrm.WebApi.retrieveMultipleRecords(
    "environmentvariabledefinition",
    "?$select=environmentvariabledefinitionid,defaultvalue,schemaname,displayname&$expand=environmentvariabledefinition_environmentvariablevalue($select=environmentvariablevalueid,value)",
  );

  var variables = [];
  result.entities.forEach((v) => {
    variables.push({
      id: v.environmentvariabledefinitionid,
      name: v.schemaname,
      displayName: v.displayname,
      value: v["environmentvariabledefinition_environmentvariablevalue"]?.[0]?.value,
      defaultValue: v.defaultvalue,
      valueId: v["environmentvariabledefinition_environmentvariablevalue"]?.[0]?.environmentvariablevalueid,
      link:
        location.href.split("/main")[0] +
        "/main.aspx?pagetype=entityrecord&etn=environmentvariabledefinition&id=" +
        v.environmentvariabledefinitionid,
    });
  });

  window.postMessage(
    {
      type: "GIVE_ME_ENV_VARIABLES",
      variables: variables,
      solutions: await getUnmanagedSolutions(),
      refresh: isRefresh,
      url: location.href.split("/main")[0],
      envId: Xrm.Utility.getGlobalContext().organizationSettings.bapEnvironmentId,
    },
    "*",
  );
}

async function updateEnvironmentVariable(data) {
  var definitionId = data.definitionId;
  var valueId = data.valueId;
  var newValue = data.value;
  var newDefaultValue = data.defaultValue;

  try {
    if (data.updateDefault) {
      await Xrm.WebApi.updateRecord("environmentvariabledefinition", definitionId, { defaultvalue: newDefaultValue });
    }

    if (data.updateValue) {
      if (valueId) {
        await Xrm.WebApi.updateRecord("environmentvariablevalue", valueId, { value: newValue });
      } else {
        await Xrm.WebApi.createRecord("environmentvariablevalue", {
          value: newValue,
          "EnvironmentVariableDefinitionId@odata.bind": `/environmentvariabledefinitions(${definitionId})`,
        });
      }
    }

    window.postMessage({ type: "ENV_VAR_SAVED" }, "*");
  } catch (e) {
    window.postMessage({ type: "ENV_VAR_SAVE_ERROR", error: e.message }, "*");
  }
}

// Unmanaged, visible solutions (the ones new components can be created in) with their publisher prefix.
async function getUnmanagedSolutions() {
  try {
    var res = await Xrm.WebApi.retrieveMultipleRecords(
      "solution",
      "?$select=uniquename,friendlyname&$filter=ismanaged eq false and isvisible eq true&$expand=publisherid($select=customizationprefix)&$orderby=friendlyname asc",
    );
    return res.entities.map((s) => ({
      uniqueName: s.uniquename,
      name: s.friendlyname || s.uniquename,
      prefix: (s.publisherid && s.publisherid.customizationprefix) || "",
    }));
  } catch (e) {
    console.warn("Could not load solutions", e);
    return [];
  }
}

async function createEnvironmentVariable(data) {
  try {
    var definition = {
      schemaname: data.schemaName,
      displayname: data.displayName || data.schemaName,
      type: parseInt(data.type, 10),
    };
    if (data.defaultValue != null && data.defaultValue !== "") {
      definition.defaultvalue = String(data.defaultValue);
    }

    var definitionId;
    if (data.solutionUniqueName) {
      // MSCRM.SolutionUniqueName creates the definition directly inside that solution.
      var res = await fetch(Xrm.Utility.getGlobalContext().getClientUrl() + "/api/data/v9.2/environmentvariabledefinitions", {
        method: "POST",
        headers: Object.assign({}, header, { "MSCRM.SolutionUniqueName": data.solutionUniqueName }),
        body: JSON.stringify(definition),
      });
      if (!res.ok) {
        var err = await res.json().catch(() => null);
        throw new Error((err && err.error && err.error.message) || "HTTP " + res.status);
      }
      var entityIdHeader = res.headers.get("OData-EntityId") || "";
      definitionId = (entityIdHeader.match(/\(([0-9a-f-]{36})\)/i) || [])[1];
    } else {
      definitionId = (await Xrm.WebApi.createRecord("environmentvariabledefinition", definition)).id;
    }

    // The current value is deliberately not added to the solution, so it doesn't travel to other environments.
    if (definitionId && data.value != null && data.value !== "") {
      await Xrm.WebApi.createRecord("environmentvariablevalue", {
        value: String(data.value),
        "EnvironmentVariableDefinitionId@odata.bind": `/environmentvariabledefinitions(${definitionId})`,
      });
    }

    // ENV_VAR_SAVED is handled by the global message listener, which refreshes
    // the list (same path as updateEnvironmentVariable); no direct call needed.
    window.postMessage({ type: "ENV_VAR_SAVED" }, "*");
  } catch (e) {
    window.postMessage({ type: "ENV_VAR_SAVE_ERROR", error: e.message }, "*");
  }
}

function refreshVariables() {
  listEnvironmentVariables({ refresh: true });
}

function normalizeRequirementState(value) {
  if (value == null || value === "") return null;

  var raw = value;
  if (typeof raw === "object" && raw.Value != null) raw = raw.Value;

  var str = String(raw).toLowerCase();
  if (str === "0" || str === "none" || str === "optional") return "none";
  if (str === "3" || str.indexOf("recommended") !== -1) return "recommended";
  if (str === "1" || str === "2" || str.indexOf("required") !== -1) return "required";
  return str;
}

function parseFormBoolean(value, fallback) {
  if (value == null || value === "") return fallback;
  var str = String(value).toLowerCase();
  if (str === "true" || str === "1" || str === "yes") return true;
  if (str === "false" || str === "0" || str === "no") return false;
  return fallback;
}

function parseFormLayoutDefaults(formXml) {
  var defaults = {
    tabs: {},
    sections: {},
    controlsByKey: {},
    controlsByName: {},
    requiredByAttribute: {},
  };

  if (!formXml) return defaults;

  try {
    var xml = new DOMParser().parseFromString(formXml, "text/xml");
    if (!xml || xml.getElementsByTagName("parsererror").length) return defaults;

    xml.querySelectorAll("tab").forEach(function (tabNode) {
      var tabName = tabNode.getAttribute("name");
      if (tabName) {
        defaults.tabs[tabName] = parseFormBoolean(tabNode.getAttribute("visible"), true);
      }

      tabNode.querySelectorAll("section").forEach(function (sectionNode) {
        var sectionName = sectionNode.getAttribute("name");
        if (tabName && sectionName) {
          defaults.sections[tabName + "|" + sectionName] = parseFormBoolean(sectionNode.getAttribute("visible"), true);
        }

        sectionNode.querySelectorAll("control").forEach(function (controlNode) {
          var controlName =
            controlNode.getAttribute("id") ||
            controlNode.getAttribute("name") ||
            controlNode.getAttribute("datafieldname") ||
            controlNode.getAttribute("attributename") ||
            "";
          if (!controlName) return;

          var requiredState = normalizeRequirementState(
            controlNode.getAttribute("requiredlevel") ||
              controlNode.getAttribute("requirementlevel") ||
              controlNode.getAttribute("required") ||
              controlNode.getAttribute("isrequired"),
          );

          var controlDefaults = {
            visible: parseFormBoolean(controlNode.getAttribute("visible"), true),
            disabled: parseFormBoolean(controlNode.getAttribute("disabled"), false),
            required: requiredState,
          };

          if (tabName && sectionName) {
            defaults.controlsByKey[tabName + "|" + sectionName + "|" + controlName] = controlDefaults;
          }

          if (!defaults.controlsByName[controlName]) defaults.controlsByName[controlName] = [];
          defaults.controlsByName[controlName].push(controlDefaults);

          var attrName = controlNode.getAttribute("datafieldname") || controlNode.getAttribute("attributename") || "";
          if (attrName && requiredState != null && !Object.prototype.hasOwnProperty.call(defaults.requiredByAttribute, attrName)) {
            defaults.requiredByAttribute[attrName] = requiredState;
          }
        });
      });
    });
  } catch (e) {
    // Ignore parse issues and fall back to current runtime values.
  }

  return defaults;
}

async function getAttributeRequiredDefaults(clientUrl, entityName) {
  var requiredDefaults = {};
  try {
    var res = await fetch(clientUrl + `/api/data/v9.2/EntityDefinitions(LogicalName='${entityName}')/Attributes?$select=LogicalName,RequiredLevel`, {
      method: "GET",
      headers: header,
    });
    var json = await res.json();
    (json.value || []).forEach(function (attr) {
      var req = normalizeRequirementState(attr.RequiredLevel);
      if (attr.LogicalName && req != null) {
        requiredDefaults[attr.LogicalName] = req;
      }
    });
  } catch (e) {
    // Keep defaults empty when metadata lookup fails.
  }
  return requiredDefaults;
}

async function listFormLayout() {
  var formId = Xrm.Page.ui.formSelector._formId.guid;
  var formName = Xrm.Page.ui.formSelector.getCurrentItem()?.getLabel() || "";
  var entityName = Xrm.Page.data.entity.getEntityName();
  var entityId = Xrm.Page.data.entity.getId().slice(1, -1);
  var primaryName = typeof Xrm.Page.data.entity.getPrimaryAttributeValue === "function" ? Xrm.Page.data.entity.getPrimaryAttributeValue() : "";

  var clientUrl = Xrm.Page.context.getClientUrl();
  var formDefaults = {
    tabs: {},
    sections: {},
    controlsByKey: {},
    controlsByName: {},
    requiredByAttribute: {},
  };
  try {
    var formRecord = await Xrm.WebApi.retrieveRecord("systemform", formId, "?$select=formxml");
    formDefaults = parseFormLayoutDefaults(formRecord.formxml);
  } catch (e) {
    // Keep empty defaults if the form XML cannot be retrieved.
  }

  var metadataRequiredDefaults = await getAttributeRequiredDefaults(clientUrl, entityName);

  var tabs = [];
  var headerControls = [];
  var bpfControls = [];
  var processName = "";
  var activeStage = "";

  function getAdditionalControlInfo(control) {
    var attr = typeof control.getAttribute === "function" ? control.getAttribute() : null;
    return {
      name: typeof control.getName === "function" ? control.getName() : "",
      label: typeof control.getLabel === "function" ? control.getLabel() : "",
      type: typeof control.getControlType === "function" ? control.getControlType() : "",
      attribute: attr && typeof attr.getName === "function" ? attr.getName() : "",
      visible: typeof control.getVisible === "function" ? control.getVisible() : null,
      disabled: typeof control.getDisabled === "function" ? control.getDisabled() : null,
      required: attr && typeof attr.getRequiredLevel === "function" ? normalizeRequirementState(attr.getRequiredLevel()) : null,
    };
  }

  var headerSection = Xrm.Page.ui.headerSection;
  if (headerSection && headerSection.controls && typeof headerSection.controls.get === "function") {
    headerSection.controls.get().forEach(function (control) {
      headerControls.push(getAdditionalControlInfo(control));
    });
  }

  if (Xrm.Page.ui.controls && typeof Xrm.Page.ui.controls.get === "function") {
    Xrm.Page.ui.controls.get().forEach(function (control) {
      var controlName = typeof control.getName === "function" ? control.getName() : "";
      if (/^header_process_/i.test(controlName)) {
        bpfControls.push(getAdditionalControlInfo(control));
      }
    });
  }

  try {
    var process = Xrm.Page.data.process;
    var activeProcess = process && typeof process.getActiveProcess === "function" ? process.getActiveProcess() : null;
    processName = activeProcess ? activeProcess.getName() : "";
    var stage = process && typeof process.getActiveStage === "function" ? process.getActiveStage() : null;
    activeStage = stage ? stage.getName() : "";
  } catch (e) {
    // Process details are optional when no business process is available.
  }

  Xrm.Page.ui.tabs.forEach(function (tab) {
    var tabName = tab.getName();
    var currentTabVisible = tab.getVisible();
    var defaultTabVisible = Object.prototype.hasOwnProperty.call(formDefaults.tabs, tabName) ? formDefaults.tabs[tabName] : true;

    var tabInfo = {
      label: tab.getLabel(),
      name: tabName,
      visible: currentTabVisible,
      defaultVisible: defaultTabVisible,
      visibleChanged: currentTabVisible !== defaultTabVisible,
      sections: [],
    };

    tab.sections.forEach(function (section) {
      var sectionName = section.getName();
      var currentSectionVisible = section.getVisible();
      var sectionDefaultKey = tabName + "|" + sectionName;
      var defaultSectionVisible = Object.prototype.hasOwnProperty.call(formDefaults.sections, sectionDefaultKey)
        ? formDefaults.sections[sectionDefaultKey]
        : true;

      var sectionInfo = {
        label: section.getLabel(),
        name: sectionName,
        visible: currentSectionVisible,
        defaultVisible: defaultSectionVisible,
        visibleChanged: currentSectionVisible !== defaultSectionVisible,
        controls: [],
      };

      section.controls.forEach(function (control) {
        var controlName = control.getName();
        var currentVisible = control.getVisible();
        var currentDisabled = typeof control.getDisabled === "function" ? control.getDisabled() : null;
        var controlDefaults = formDefaults.controlsByKey[tabName + "|" + sectionName + "|" + controlName] || null;
        if (!controlDefaults && formDefaults.controlsByName[controlName] && formDefaults.controlsByName[controlName].length > 0) {
          controlDefaults = formDefaults.controlsByName[controlName][0];
        }

        var defaultVisible = controlDefaults ? controlDefaults.visible : true;
        var defaultDisabled = currentDisabled === null ? null : controlDefaults ? controlDefaults.disabled : false;

        var controlInfo = {
          name: controlName,
          type: control.getControlType(),
          visible: currentVisible,
          defaultVisible: defaultVisible,
          visibleChanged: currentVisible !== defaultVisible,
          disabled: currentDisabled,
          defaultDisabled: defaultDisabled,
          disabledChanged: currentDisabled !== null && defaultDisabled !== null ? currentDisabled !== defaultDisabled : false,
          attribute: null,
          required: null,
          defaultRequired: null,
          requiredChanged: false,
          automationChanged: false,
        };

        if (typeof control.getAttribute === "function" && control.getAttribute()) {
          var attr = control.getAttribute();
          controlInfo.attribute = attr.getName();

          if (typeof attr.getRequiredLevel === "function") {
            controlInfo.required = normalizeRequirementState(attr.getRequiredLevel());
          }

          if (controlInfo.attribute) {
            if (controlDefaults && controlDefaults.required != null) {
              controlInfo.defaultRequired = controlDefaults.required;
            } else if (Object.prototype.hasOwnProperty.call(formDefaults.requiredByAttribute, controlInfo.attribute)) {
              controlInfo.defaultRequired = formDefaults.requiredByAttribute[controlInfo.attribute];
            } else if (Object.prototype.hasOwnProperty.call(metadataRequiredDefaults, controlInfo.attribute)) {
              controlInfo.defaultRequired = metadataRequiredDefaults[controlInfo.attribute];
            }
          }

          if (controlInfo.defaultRequired == null) {
            controlInfo.defaultRequired = controlInfo.required;
          }

          controlInfo.requiredChanged =
            controlInfo.required != null && controlInfo.defaultRequired != null ? controlInfo.required !== controlInfo.defaultRequired : false;
        }

        controlInfo.automationChanged = controlInfo.visibleChanged || controlInfo.disabledChanged || controlInfo.requiredChanged;

        sectionInfo.controls.push(controlInfo);
      });

      tabInfo.sections.push(sectionInfo);
    });

    tabs.push(tabInfo);
  });

  window.postMessage(
    {
      type: "GIVE_ME_FORM_LAYOUT",
      tabs: tabs,
      headerControls: headerControls,
      bpfControls: bpfControls,
      processName: processName,
      activeStage: activeStage,
      formName: formName,
      entityName: entityName,
      entityId: entityId,
      primaryName: primaryName,
    },
    "*",
  );
}

function formatAuditValue(rawVal, formattedVal) {
  if (rawVal == null) return "";

  var raw = String(rawVal);
  if (formattedVal != null && String(formattedVal) !== "" && String(formattedVal) !== raw) {
    return String(formattedVal) + " (" + raw + ")";
  }

  return raw;
}

async function listAuditHistory() {
  var entityName = Xrm.Page.data.entity.getEntityName();
  var entityId = Xrm.Page.data.entity.getId().replace("{", "").replace("}", "");
  var primaryName = typeof Xrm.Page.data.entity.getPrimaryAttributeValue === "function" ? Xrm.Page.data.entity.getPrimaryAttributeValue() : "";
  var url = Xrm.Page.context.getClientUrl();

  var objectTypeCode;
  try {
    var metaResult = await fetch(
      url + `/api/data/v9.2/EntityDefinitions(LogicalName='${entityName}')?$select=ObjectTypeCode,PrimaryNameAttribute,EntitySetName`,
      {
        method: "GET",
        headers: header,
      },
    );
    var metaResp = await metaResult.json();
    objectTypeCode = metaResp.ObjectTypeCode;

    // The form API often returns an empty primary name; fall back to the Web API.
    if (!primaryName && metaResp.PrimaryNameAttribute && metaResp.EntitySetName) {
      try {
        var recResult = await fetch(url + `/api/data/v9.2/${metaResp.EntitySetName}(${entityId})?$select=${metaResp.PrimaryNameAttribute}`, {
          method: "GET",
          headers: header,
        });
        var recJson = await recResult.json();
        primaryName = recJson[metaResp.PrimaryNameAttribute] || primaryName;
      } catch (e) {
        /* keep existing primaryName */
      }
    }
  } catch (e) {
    paModal.alert("Error fetching entity metadata: " + e.message);
    return;
  }

  var fetchXml = `<fetch>
    <entity name="audit">
      <attribute name="auditid" />
      <attribute name="createdon" />
      <attribute name="operation" />
      <attribute name="action" />
      <attribute name="userid" />
      <attribute name="changedata" />
      <filter>
        <condition attribute="objectid" operator="eq" value="${entityId}" />
        <condition attribute="objecttypecode" operator="eq" value="${objectTypeCode}" />
      </filter>
      <order attribute="createdon" descending="true" />
    </entity>
  </fetch>`;

  var escapedFetchXML = encodeURIComponent(fetchXml);

  var result;
  try {
    result = await fetch(url + "/api/data/v9.2/audits?fetchXml=" + escapedFetchXML, {
      method: "GET",
      headers: header,
    });
    result = await result.json();
  } catch (e) {
    paModal.alert("Error fetching audit records: " + e.message);
    return;
  }

  if (result.error) {
    paModal.alert("Error: " + result.error.message);
    return;
  }

  var auditRecords = [];

  // Open tab immediately before fetching details
  window.postMessage(
    {
      type: "GIVE_ME_AUDIT_HISTORY",
      records: auditRecords,
      entityName: entityName,
      entityId: entityId,
      primaryName: primaryName,
      url: url,
      first: true,
      last: result.value.length === 0,
    },
    "*",
  );

  // Audit detail is one Web API call per audit row; fetching them strictly
  // serially makes a heavily-audited record take minutes. Fetch in small
  // concurrent batches instead, preserving order and the progressive updates.
  var AUDIT_DETAIL_CONCURRENCY = 5;

  async function fetchAuditDetail(auditId) {
    try {
      var r = await fetch(url + `/api/data/v9.2/audits(${auditId})/Microsoft.Dynamics.CRM.RetrieveAuditDetails()`, {
        method: "GET",
        headers: header,
      });
      return await r.json();
    } catch (e) {
      return null;
    }
  }

  for (var start = 0; start < result.value.length; start += AUDIT_DETAIL_CONCURRENCY) {
    var batch = result.value.slice(start, start + AUDIT_DETAIL_CONCURRENCY);
    var details = await Promise.all(batch.map((e) => fetchAuditDetail(e["auditid"])));

    for (var j = 0; j < batch.length; j++) {
      var entity = batch[j];
      var detailResult = details[j];
      if (!detailResult) continue;

      var auditId = entity["auditid"];
      var operationValue = entity["operation"];
      var operation = entity["operation@OData.Community.Display.V1.FormattedValue"] || entity["operation"];
      var event = entity["action@OData.Community.Display.V1.FormattedValue"] || entity["action"];

      var auditDetail = detailResult?.AuditDetail;
      var oldValues = auditDetail?.OldValue || {};
      var newValues = auditDetail?.NewValue || {};

      var allKeys = new Set([...Object.keys(newValues).filter((k) => !k.includes("@")), ...Object.keys(oldValues).filter((k) => !k.includes("@"))]);

      var changedFields = [];
      allKeys.forEach(function (key) {
        var newVal = newValues[key];
        var oldVal = oldValues[key];

        if (newVal === oldVal) return;

        var displayKey = key;
        if (displayKey.startsWith("_") && displayKey.endsWith("_value")) {
          displayKey = displayKey.slice(1, -6);
        }

        var formattedKey = key + "@OData.Community.Display.V1.FormattedValue";
        var newFormatted = newValues[formattedKey];
        var oldFormatted = oldValues[formattedKey];

        changedFields.push({
          field: displayKey,
          newValue: formatAuditValue(newVal, newFormatted),
          oldValue: formatAuditValue(oldVal, oldFormatted),
        });
      });

      if (changedFields.length === 0) {
        changedFields.push({ field: "-", newValue: "-", oldValue: "-" });
      }

      changedFields.forEach(function (cf) {
        auditRecords.push({
          auditId: auditId,
          operation: operation,
          operationValue: operationValue,
          event: event,
          field: cf.field,
          newValue: cf.newValue,
          oldValue: cf.oldValue,
          createdOn: entity["createdon@OData.Community.Display.V1.FormattedValue"] || entity["createdon"],
          createdOnRaw: entity["createdon"],
          user: entity["_userid_value@OData.Community.Display.V1.FormattedValue"] || "",
        });
      });
    }

    // Send a progressive update after each batch. This always fires (even if
    // every detail call in the final batch failed), so the view's loading
    // state is reliably cleared by the `last` flag.
    window.postMessage(
      {
        type: "GIVE_ME_AUDIT_HISTORY",
        records: auditRecords,
        entityName: entityName,
        entityId: entityId,
        primaryName: primaryName,
        url: url,
        first: false,
        last: start + AUDIT_DETAIL_CONCURRENCY >= result.value.length,
      },
      "*",
    );
  }
}

async function listRibbon() {
  var entityName = null;
  try {
    if (typeof Xrm !== "undefined" && Xrm.Page && Xrm.Page.data && Xrm.Page.data.entity) {
      entityName = Xrm.Page.data.entity.getEntityName();
    }
  } catch (e) {
    entityName = null;
  }
  if (!entityName) {
    var m = location.href.match(/[?&]etn=([^&]+)/i);
    if (m) entityName = decodeURIComponent(m[1]);
  }
  if (!entityName) {
    entityName = await paModal.prompt("Entity logical name for the ribbon?");
  }
  if (!entityName) return;

  // Open the results tab immediately with a loading state, then stream results.
  window.postMessage({ type: "GIVE_ME_RIBBON", loading: true, entity: entityName }, "*");

  var clientUrl = Xrm.Utility.getGlobalContext().getClientUrl();
  var wrBaseUrl = getOrgBaseUrl();

  // Retrieve each ribbon location separately so every button can be tagged
  // with the location(s) it appears in (form, view/grid, subgrid).
  var locationFilters = [
    { key: "form", member: "Form" },
    { key: "view", member: "HomepageGrid" },
    { key: "subgrid", member: "SubGrid" },
  ];

  var merged = {};
  var anySuccess = false;
  var firstError = null;

  for (var lf of locationFilters) {
    var xmlText;
    try {
      xmlText = await retrieveRibbonXml(clientUrl, entityName, lf.member);
    } catch (e) {
      if (!firstError) firstError = e.message;
      continue;
    }
    if (!xmlText) continue;
    anySuccess = true;

    parseRibbonButtons(xmlText, wrBaseUrl).forEach(function (b) {
      var key = b.id + "|" + b.commandId;
      if (merged[key]) {
        if (merged[key].locations.indexOf(lf.key) === -1) merged[key].locations.push(lf.key);
      } else {
        b.locations = [lf.key];
        merged[key] = b;
      }
    });
  }

  // Modern (Power Fx / JavaScript) commands live in the appaction table, not the ribbon XML.
  var modernButtons = await fetchModernCommands(entityName, wrBaseUrl);

  if (!anySuccess && modernButtons.length === 0) {
    window.postMessage(
      {
        type: "GIVE_ME_RIBBON",
        loading: false,
        entity: entityName,
        error: firstError ? "Error retrieving ribbon: " + firstError : "No ribbon definitions were found for " + entityName,
      },
      "*",
    );
    return;
  }

  // Combine classic and modern, then order each location group by ribbon sequence so
  // modern commands land in their real position relative to classic buttons.
  var LOC_ORDER = { form: 0, view: 1, subgrid: 2, associated: 3, quickform: 4, global: 5, dashboard: 6, other: 7 };
  var buttons = Object.keys(merged)
    .map((k) => merged[k])
    .concat(modernButtons);

  buttons.forEach((b, i) => (b._i = i));
  buttons.sort(function (a, b) {
    var la = LOC_ORDER[a.locations[0]] ?? 99;
    var lb = LOC_ORDER[b.locations[0]] ?? 99;
    if (la !== lb) return la - lb;
    var sa = a.sequence == null ? Infinity : a.sequence;
    var sb = b.sequence == null ? Infinity : b.sequence;
    if (sa !== sb) return sa - sb;
    return a._i - b._i;
  });
  buttons.forEach((b) => delete b._i);

  // Flag which buttons are actually rendered on the current page's command bar.
  var liveRibbon = collectVisibleRibbonIds();
  buttons.forEach((b) => (b.visible = isRibbonButtonVisible(b, liveRibbon)));

  // Web resource sources are fetched lazily (see FETCH_WR_CONTENT) so we don't
  // download code the user may never open.
  window.postMessage(
    {
      type: "GIVE_ME_RIBBON",
      loading: false,
      entity: entityName,
      buttons: buttons,
      libraryContents: {},
    },
    "*",
  );
}

// Fetches a single web resource's source on demand when the ribbon view requests it.
async function fetchWrContentOnDemand(data) {
  var name = data && data.name;
  var requestId = data && data.requestId;
  var content = "";
  if (name) {
    var map = await fetchWebResourceContents([name]);
    content = map[name] != null ? map[name] : "";
  }
  window.postMessage({ type: "GIVE_ME_WR_CONTENT", name: name, content: content, requestId: requestId }, "*");
}

async function fetchModernCommands(entityName, wrBaseUrl) {
  var LOC = { 0: "form", 1: "view", 2: "subgrid", 3: "associated", 4: "quickform", 5: "global", 6: "dashboard" };
  var buttons = [];
  try {
    var select =
      "appactionid,name,uniquename,buttonlabeltext,buttontooltipdescription,location,onclickeventtype," +
      "onclickeventformulafunctionname,onclickeventformulacomponentname,onclickeventjavascriptfunctionname," +
      "onclickeventjavascriptparameters,visibilitytype,visibilityformulafunctionname,visibilityformulacomponentname," +
      "hidden,isdisabled,type,sequence,componentstate";
    var q =
      "?$select=" +
      select +
      "&$expand=OnClickEventJavaScriptWebResourceId($select=name)" +
      "&$filter=contextvalue eq '" +
      entityName.replace(/'/g, "''") +
      "' and componentstate eq 0" +
      "&$orderby=sequence asc";

    var res = await Xrm.WebApi.retrieveMultipleRecords("appaction", q);

    res.entities.forEach(function (a) {
      if (a.type === 3) return; // group container, not an actual button

      var functions = [];
      if (a.onclickeventtype === 2) {
        var wrName = a["OnClickEventJavaScriptWebResourceId"] && a["OnClickEventJavaScriptWebResourceId"].name;
        functions.push({
          functionName: a.onclickeventjavascriptfunctionname,
          library: wrName ? { name: wrName, url: wrBaseUrl + "/WebResources/" + wrName } : null,
        });
      } else if (a.onclickeventtype === 1) {
        functions.push({
          functionName: a.onclickeventformulafunctionname || a.onclickeventformulacomponentname || "OnSelect",
          library: null,
          powerfx: true,
        });
      }

      var displayRules = [];
      if (a.hidden) displayRules.push({ id: "Hidden", detail: "Hidden = Yes", library: null, functionName: null });
      if (a.isdisabled)
        displayRules.push({ id: "IsDisabled", detail: "IsDisabled = Yes (classic equivalent shown)", library: null, functionName: null });
      if (a.visibilitytype === 1) {
        displayRules.push({
          id: "Visibility (Power Fx)",
          detail: a.visibilityformulafunctionname || a.visibilityformulacomponentname || "Formula",
          library: null,
          functionName: null,
          powerfx: true,
        });
      } else if (a.visibilitytype === 2) {
        displayRules.push({ id: "Visibility", detail: "Classic rules", library: null, functionName: null });
      }

      buttons.push({
        id: a.uniquename || a.appactionid,
        label: a.buttonlabeltext || a.name || "",
        labelSource: a.buttonlabeltext ? "buttonlabeltext" : a.name ? "name" : "",
        tooltip: a.buttontooltipdescription || "",
        commandId: a.uniquename || a.name || "",
        hasDefinition: true,
        modern: true,
        sequence: a.sequence != null ? a.sequence : null,
        functions: functions,
        urls: [],
        enableRules: [],
        displayRules: displayRules,
        locations: [LOC[a.location] || "other"],
      });
    });
  } catch (e) {
    // Modern commands are optional; ignore failures so the classic ribbon still shows.
  }
  return buttons;
}

async function fetchWebResourceContents(names) {
  var map = {};
  if (!names.length) return map;
  try {
    for (var i = 0; i < names.length; i += 20) {
      var chunk = names.slice(i, i + 20);
      var filter = chunk.map((n) => "name eq '" + n.replace(/'/g, "''") + "'").join(" or ");
      var res = await Xrm.WebApi.retrieveMultipleRecords(
        "webresource",
        "?$select=name,content&$filter=(" + filter + ") and (webresourcetype eq 1 or webresourcetype eq 3)",
      );
      res.entities.forEach((e) => (map[e.name] = e.content ? atob(e.content) : ""));
    }
  } catch (e) {
    // Leave libraries without content; the UI falls back to opening the web resource URL.
  }
  return map;
}

function collectVisibleRibbonIds() {
  var ids = [];
  var labels = [];
  document.querySelectorAll("[data-id],[data-lp-id]").forEach(function (el) {
    var tag = el.tagName.toLowerCase();
    var role = el.getAttribute("role") || "";
    var actionable = tag === "button" || role.indexOf("menuitem") === 0 || role === "button";
    if (!actionable) return;
    if (el.offsetParent === null && el.getClientRects().length === 0) return;
    var did = el.getAttribute("data-id");
    var lp = el.getAttribute("data-lp-id");
    if (did) ids.push(did);
    if (lp) ids.push(lp);
    var aria = el.getAttribute("aria-label");
    if (aria) labels.push(aria.trim().toLowerCase());
    var text = (el.textContent || "").trim();
    if (text) labels.push(text.toLowerCase());
  });
  return { ids: ids, labels: labels };
}

function isRibbonButtonVisible(button, live) {
  var ids = live.ids || [];
  for (var i = 0; i < ids.length; i++) {
    var lid = ids[i];
    if (button.id && lid.indexOf(button.id) !== -1) return true;
    if (button.commandId && lid.indexOf(button.commandId) !== -1) return true;
  }
  // Modern command bar buttons often render without the command's unique name in
  // their data-id, so fall back to matching the visible button label.
  if (button.label) {
    var lbl = String(button.label).trim().toLowerCase();
    if (lbl && (live.labels || []).indexOf(lbl) !== -1) return true;
  }
  return false;
}

async function retrieveRibbonXml(clientUrl, entityName, filterMember) {
  var apiUrl =
    clientUrl +
    "/api/data/v9.2/RetrieveEntityRibbon(EntityName=@p1,RibbonLocationFilter=@p2)" +
    "?@p1='" +
    encodeURIComponent(entityName) +
    "'&@p2=Microsoft.Dynamics.CRM.RibbonLocationFilters'" +
    filterMember +
    "'";

  var resp = await fetch(apiUrl, {
    headers: { Accept: "application/json", "OData-MaxVersion": "4.0", "OData-Version": "4.0" },
  });
  if (!resp.ok) throw new Error("HTTP " + resp.status);
  var json = await resp.json();
  var bytes = ribbonBase64ToBytes(json.CompressedEntityXml);
  var entries = await ribbonUnzip(bytes);
  var decoder = new TextDecoder("utf-8");
  var texts = [];
  for (var entry of entries) {
    var text = decoder.decode(entry.data);
    // Keep every XML part: labels (LocLabels) can be packaged separately from the ribbon.
    if (text.indexOf("<") !== -1 && (text.indexOf("Ribbon") !== -1 || text.indexOf("CommandDefinition") !== -1 || text.indexOf("LocLabel") !== -1)) {
      texts.push(text);
    }
  }
  return texts.length ? texts : null;
}

function parseRibbonButtons(xmlTexts, wrBaseUrl) {
  if (typeof xmlTexts === "string") xmlTexts = [xmlTexts];
  var docs = xmlTexts.map((t) => new DOMParser().parseFromString(t, "text/xml"));

  var commandMap = {};
  var enableRuleMap = {};
  var displayRuleMap = {};
  var locMap = {};

  docs.forEach(function (doc) {
    doc.querySelectorAll("CommandDefinition").forEach((cd) => (commandMap[cd.getAttribute("Id")] = cd));
    doc.querySelectorAll("RuleDefinitions EnableRules > EnableRule").forEach((r) => (enableRuleMap[r.getAttribute("Id")] = r));
    doc.querySelectorAll("RuleDefinitions DisplayRules > DisplayRule").forEach((r) => (displayRuleMap[r.getAttribute("Id")] = r));
    doc.querySelectorAll("LocLabels > LocLabel").forEach((ll) => {
      var titles = ll.querySelectorAll("Titles > Title");
      var picked = null;
      titles.forEach((t) => {
        if (picked == null || t.getAttribute("languagecode") === "1033") picked = t.getAttribute("description");
      });
      locMap[ll.getAttribute("Id")] = picked;
    });
  });

  // Trailing tokens that are structural, not part of a friendly name.
  var GENERIC_SEGMENT =
    /^(button|command|commandbar|menuitem|menusection|flyout|flyoutanchor|group|tab|control|splitbutton|togglebutton|labeltext|title|tooltip\w*)$/i;

  var humanize = function (raw) {
    if (!raw) return "";
    var segs = raw.split(/[.:|]/).filter(Boolean);
    while (segs.length > 1 && GENERIC_SEGMENT.test(segs[segs.length - 1])) segs.pop();
    var seg = segs.pop() || raw;
    seg = seg.replace(/_/g, " ").replace(/([a-z0-9])([A-Z])/g, "$1 $2");
    return seg.trim();
  };

  var resolveLabel = function (value) {
    if (!value) return "";
    if (value.indexOf("$LocLabels:") === 0) {
      var id = value.substring("$LocLabels:".length);
      return locMap[id] || humanize(id);
    }
    if (value.indexOf("$Resources") === 0) {
      var idx = value.indexOf(":");
      return humanize(idx >= 0 ? value.substring(idx + 1) : value);
    }
    return value;
  };

  var libraryLink = function (library) {
    if (!library) return null;
    var name = library.indexOf("$webresource:") === 0 ? library.substring("$webresource:".length) : library;
    return { name: name, url: wrBaseUrl + "/WebResources/" + name };
  };

  var describeRule = function (ruleEl) {
    var children = Array.from(ruleEl.children);
    if (children.length === 0) return ruleEl.getAttribute("Id") || "";
    return children
      .map((c) => {
        var attrs = Array.from(c.attributes)
          .map((a) => `${a.name}="${a.value}"`)
          .join(" ");
        return attrs ? `${c.tagName} ${attrs}` : c.tagName;
      })
      .join("  |  ");
  };

  var buttonTags = ["Button", "SplitButton", "ToggleButton", "FlyoutAnchor", "MenuSection"];
  var seen = {};
  var buttons = [];

  docs.forEach(function (doc) {
    doc.querySelectorAll("[Command]").forEach((el) => {
      if (buttonTags.indexOf(el.tagName) === -1) return;

      var commandId = el.getAttribute("Command");
      var id = el.getAttribute("Id") || "";
      var key = id + "|" + commandId;
      if (seen[key]) return;
      seen[key] = true;

      var cd = commandMap[commandId];

      var functions = [];
      var urls = [];
      if (cd) {
        cd.querySelectorAll("Actions > JavaScriptFunction").forEach((jf) => {
          functions.push({
            functionName: jf.getAttribute("FunctionName"),
            library: libraryLink(jf.getAttribute("Library")),
          });
        });
        cd.querySelectorAll("Actions > Url").forEach((u) => urls.push(u.getAttribute("Address")));
      }

      var enableRules = [];
      var displayRules = [];
      if (cd) {
        cd.querySelectorAll("EnableRules > EnableRule").forEach((er) => {
          var rule = enableRuleMap[er.getAttribute("Ref") || er.getAttribute("Id")];
          var customFn = rule ? rule.querySelector("CustomRule") : null;
          enableRules.push({
            id: er.getAttribute("Ref") || er.getAttribute("Id"),
            detail: rule ? describeRule(rule) : "",
            library: customFn ? libraryLink(customFn.getAttribute("Library")) : null,
            functionName: customFn ? customFn.getAttribute("FunctionName") : null,
          });
        });
        cd.querySelectorAll("DisplayRules > DisplayRule").forEach((dr) => {
          var rule = displayRuleMap[dr.getAttribute("Ref") || dr.getAttribute("Id")];
          var customFn = rule ? rule.querySelector("CustomRule") : null;
          displayRules.push({
            id: dr.getAttribute("Ref") || dr.getAttribute("Id"),
            detail: rule ? describeRule(rule) : "",
            library: customFn ? libraryLink(customFn.getAttribute("Library")) : null,
            functionName: customFn ? customFn.getAttribute("FunctionName") : null,
          });
        });
      }

      var labelTextRaw = el.getAttribute("LabelText");
      var tooltipTitleRaw = el.getAttribute("ToolTipTitle");
      var resolvedLabelText = resolveLabel(labelTextRaw);
      var resolvedTooltipTitle = resolveLabel(tooltipTitleRaw);
      var label, labelSource;
      var labelKind = function (raw) {
        if (raw.indexOf("$LocLabels:") === 0) return " (localized label)";
        if (raw.indexOf("$Resources") === 0) return " (system resource)";
        return "";
      };
      if (resolvedLabelText) {
        label = resolvedLabelText;
        labelSource = "LabelText" + labelKind(labelTextRaw);
      } else if (resolvedTooltipTitle) {
        label = resolvedTooltipTitle;
        labelSource = "ToolTipTitle" + labelKind(tooltipTitleRaw);
      } else {
        label = humanize(id);
        labelSource = "derived from Id";
      }

      buttons.push({
        id: id,
        label: label,
        labelSource: labelSource,
        tooltip: resolveLabel(el.getAttribute("ToolTipDescription")),
        commandId: commandId,
        hasDefinition: !!cd,
        sequence: el.getAttribute("Sequence") != null ? parseFloat(el.getAttribute("Sequence")) : null,
        functions: functions,
        urls: urls,
        enableRules: enableRules,
        displayRules: displayRules,
      });
    });
  });

  return buttons;
}

function ribbonBase64ToBytes(b64) {
  var binary = atob(b64);
  var len = binary.length;
  var bytes = new Uint8Array(len);
  for (var i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

// Minimal ZIP reader for the OPC package returned by RetrieveEntityRibbon.
// Reads the central directory and inflates deflate entries natively.
async function ribbonUnzip(bytes) {
  var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  var eocd = -1;
  for (var i = bytes.length - 22; i >= 0; i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("Invalid ribbon archive");

  var count = dv.getUint16(eocd + 10, true);
  var cdOffset = dv.getUint32(eocd + 16, true);

  var entries = [];
  var p = cdOffset;
  for (var n = 0; n < count; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    var method = dv.getUint16(p + 10, true);
    var compSize = dv.getUint32(p + 20, true);
    var nameLen = dv.getUint16(p + 28, true);
    var extraLen = dv.getUint16(p + 30, true);
    var commentLen = dv.getUint16(p + 32, true);
    var localOffset = dv.getUint32(p + 42, true);
    var name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLen));

    var lhNameLen = dv.getUint16(localOffset + 26, true);
    var lhExtraLen = dv.getUint16(localOffset + 28, true);
    var dataStart = localOffset + 30 + lhNameLen + lhExtraLen;
    var compData = bytes.subarray(dataStart, dataStart + compSize);

    var data;
    if (method === 0) {
      data = compData;
    } else if (method === 8) {
      data = await ribbonInflateRaw(compData);
    } else {
      data = compData;
    }
    entries.push({ name: name, data: data });

    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

async function ribbonInflateRaw(compData) {
  var stream = new Blob([compData]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  var buf = await new Response(stream).arrayBuffer();
  return new Uint8Array(buf);
}

// Toggles a styled logical-name badge next to form labels (fields, tabs and
// sections). Labels get an invisible zero-width marker via setLabel so the
// badge can be re-attached whenever Dynamics re-renders (e.g. switching tabs).
// Running it again restores the original labels.
var PA_LN_MARK = "\u2063";

function encodeLogicalNameMarker(index) {
  return PA_LN_MARK + index.toString(2).replace(/0/g, "\u200B").replace(/1/g, "\u200C") + PA_LN_MARK;
}

function ensureLogicalNameStyles() {
  var rev = "8";
  var existing = document.getElementById("pa-ln-style");
  if (existing && existing.getAttribute("data-rev") === rev) return;
  if (existing) existing.remove();
  var style = document.createElement("style");
  style.id = "pa-ln-style";
  style.setAttribute("data-rev", rev);
  // display:table puts the badge on its own line below the label while keeping it shrink-to-fit;
  // flex/align-self/max-height stop it stretching when the parent is a flex container.
  style.textContent =
    ".pa-ln-badge{display:table;margin:2px 0 0;padding:0 6px;border-radius:4px;" +
    "flex:0 0 auto;align-self:flex-start;height:auto;max-height:18px;box-sizing:border-box;" +
    "font:500 11px/16px ui-monospace,'Cascadia Code',Consolas,monospace;letter-spacing:0;text-transform:none;" +
    "color:#4338ca;background:#eef2ff;border:1px solid #c7d2fe;white-space:nowrap;cursor:copy;user-select:all}" +
    ".pa-ln-host-row{flex-wrap:wrap!important}" +
    ".pa-ln-break{flex-basis:100%;width:100%;height:0;margin:0;padding:0}" +
    ".pa-ln-badge:hover{background:#e0e7ff;border-color:#a5b4fc}" +
    ".pa-ln-badge.pa-ln-copied{color:#15803d;background:#dcfce7;border-color:#86efac}" +
    ".pa-ln-badge-floating{margin:0 0 4px}";
  (document.head || document.documentElement).appendChild(style);
}

function createLogicalNameBadge(index, item, floating) {
  var badge = document.createElement("span");
  badge.className = "pa-ln-badge" + (floating ? " pa-ln-badge-floating" : "");
  badge.setAttribute("data-pa-ln", String(index));
  badge.textContent = item.name;
  badge.title = floating ? "Logical name (label hidden on the form) — click to copy" : "Logical name — click to copy";
  badge.addEventListener("click", function (e) {
    e.preventDefault();
    e.stopPropagation();
    try {
      navigator.clipboard.writeText(item.name);
      badge.classList.add("pa-ln-copied");
      setTimeout(function () {
        badge.classList.remove("pa-ln-copied");
      }, 900);
    } catch (err) {
      /* clipboard not available */
    }
  });
  return badge;
}

// DOM containers Dynamics renders for a control / section / tab, used when the
// label itself isn't rendered (label hidden on the form, or empty).
function findLogicalNameContainer(item) {
  var id = window.CSS && CSS.escape ? CSS.escape(item.domName) : item.domName;
  var selectors =
    item.kind === "control"
      ? ['[data-control-name="' + id + '"]', '[data-id="' + id + '-FieldSectionItemContainer"]', '[data-id="' + id + '"]']
      : item.kind === "section"
        ? ['section[data-id="' + id + '"]', '[data-id="' + id + '"]']
        : ['[data-id="tablist-' + id + '"]'];
  for (var i = 0; i < selectors.length; i++) {
    var el = document.querySelector(selectors[i]);
    if (el && el.offsetParent !== null) return el;
  }
  return null;
}

function ensureLogicalNameMarkers(state) {
  state.items.forEach(function (item, index) {
    try {
      var markerLabel = item.label + encodeLogicalNameMarker(index);
      if (item.target.getLabel() !== markerLabel) item.target.setLabel(markerLabel);
    } catch (e) {
      /* control may have been removed */
    }
  });
}

// Adds a badge next to every rendered label carrying a marker, and a floating
// badge at the top of the container for items whose label isn't rendered.
function attachLogicalNameBadges(state) {
  if (!document.body) return;
  var re = new RegExp(PA_LN_MARK + "([\u200B\u200C]+)" + PA_LN_MARK);
  var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: function (n) {
      return n.nodeValue.indexOf(PA_LN_MARK) !== -1 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
    },
  });
  var hits = [];
  while (walker.nextNode()) hits.push(walker.currentNode);

  var inline = {};
  hits.forEach(function (node) {
    var m = node.nodeValue.match(re);
    var el = node.parentElement;
    if (!m || !el) return;
    var index = parseInt(m[1].replace(/\u200B/g, "0").replace(/\u200C/g, "1"), 2);
    var item = state.items[index];
    if (!item) return;
    inline[index] = true;
    var isTab = item.kind === "tab";
    // Fluent tabs keep an aria-hidden bold copy of the name only to reserve width; a badge in it
    // makes the tab taller and pushes the selected-tab underline down.
    if (isTab && el.closest('[aria-hidden="true"]')) return;
    if (el.querySelector(':scope > .pa-ln-badge[data-pa-ln="' + index + '"]')) return;
    // Labels rendered as a horizontal flex row (e.g. subgrid titles) would put the badge beside the
    // text; let that row wrap and add a full-width break so the badge drops below the label.
    if (!isTab && isRowFlex(el)) {
      el.classList.add("pa-ln-host-row");
      if (!el.querySelector(":scope > .pa-ln-break")) {
        var br = document.createElement("span");
        br.className = "pa-ln-break";
        el.appendChild(br);
      }
    }
    var badge = createLogicalNameBadge(index, item, false);
    if (isTab) {
      // The tab element also holds the underline; put the badge right after the name, above the line.
      badge.classList.add("pa-ln-badge-tab");
      node.after(badge);
    } else {
      el.appendChild(badge);
    }
  });

  // Prefer the inline badge once a label renders; drop any floating fallback for it.
  document.querySelectorAll(".pa-ln-badge-floating").forEach(function (b) {
    if (!inline[b.getAttribute("data-pa-ln")]) return;
    var host = b.parentElement;
    if (b.nextElementSibling && b.nextElementSibling.classList.contains("pa-ln-break")) b.nextElementSibling.remove();
    b.remove();
    if (host && !host.querySelector(":scope > .pa-ln-badge")) host.classList.remove("pa-ln-host-row");
  });

  state.items.forEach(function (item, index) {
    if (inline[index] || !item.domName) return;
    if (document.querySelector('.pa-ln-badge[data-pa-ln="' + index + '"]')) return;
    var container = findLogicalNameContainer(item);
    if (!container) return;
    var badge = createLogicalNameBadge(index, item, true);
    container.insertBefore(badge, container.firstChild);
    // In a horizontal flex container the badge would sit beside the content and push it aside;
    // wrap the row and break after the badge so it sits on its own line above the content.
    if (isRowFlex(container)) {
      container.classList.add("pa-ln-host-row");
      var br = document.createElement("span");
      br.className = "pa-ln-break";
      badge.after(br);
    }
  });
}

function isRowFlex(el) {
  var cs = window.getComputedStyle(el);
  return /flex/.test(cs.display) && cs.flexDirection.indexOf("column") !== 0;
}

var PA_LN_STATE_REV = 2;

// Identifies the form currently shown (entity + form + record); null while no record form is loaded.
function getLogicalNamesFormKey() {
  try {
    if (typeof Xrm === "undefined" || !Xrm.Page || !Xrm.Page.ui || !Xrm.Page.data || !Xrm.Page.data.entity) return null;
    if (!Xrm.Page.ui.controls || !Xrm.Page.ui.tabs) return null;
    var entity = Xrm.Page.data.entity.getEntityName();
    if (!entity) return null;
    var form = "";
    try {
      form = (Xrm.Page.ui.formSelector.getCurrentItem() && Xrm.Page.ui.formSelector.getCurrentItem().getId()) || "";
    } catch (e) {
      /* form selector not ready */
    }
    return entity + "|" + form + "|" + (Xrm.Page.data.entity.getId() || "");
  } catch (e) {
    return null;
  }
}

function clearLogicalNameBadges() {
  document.querySelectorAll(".pa-ln-badge, .pa-ln-break").forEach(function (b) {
    b.remove();
  });
  document.querySelectorAll(".pa-ln-host-row").forEach(function (h) {
    h.classList.remove("pa-ln-host-row");
  });
}

function stripLogicalNameMarkers(label) {
  return String(label || "").replace(new RegExp(PA_LN_MARK + "[\u200B\u200C]*" + PA_LN_MARK, "g"), "");
}

// Marks every control, tab and section of the current form that isn't marked yet. Forms load
// progressively (and in-app navigation swaps the form), so this runs on every DOM change.
function syncLogicalNames(state) {
  var key = getLogicalNamesFormKey();
  if (key !== state.key) {
    // Different (or no) form: the previous form's controls are gone, so don't restore their labels.
    clearLogicalNameBadges();
    state.key = key;
    state.items = [];
    state.marked = {};
  }
  if (!key) return;

  function mark(target, id, name, kind) {
    try {
      if (!target || !target.getLabel || !target.setLabel || !name || state.marked[id]) return;
      var label = stripLogicalNameMarkers(target.getLabel());
      var index = state.items.length;
      var domName = target.getName ? target.getName() : name;
      state.items.push({ target: target, label: label, name: name, kind: kind, domName: domName });
      state.marked[id] = true;
      target.setLabel(label + encodeLogicalNameMarker(index));
    } catch (e) {
      /* some controls don't support labels */
    }
  }

  try {
    Xrm.Page.ui.controls.forEach(function (c) {
      var attr = c.getAttribute ? c.getAttribute() : null;
      var cName = c.getName ? c.getName() : "";
      mark(c, "control:" + cName, attr && attr.getName ? attr.getName() : cName, "control");
    });
    Xrm.Page.ui.tabs.forEach(function (t) {
      var tName = t.getName();
      mark(t, "tab:" + tName, tName, "tab");
      t.sections.forEach(function (sec) {
        var sName = sec.getName();
        mark(sec, "section:" + tName + "/" + sName, sName, "section");
      });
    });
  } catch (e) {
    /* form is still initialising; the next DOM change retries */
  }

  ensureLogicalNameMarkers(state);
  attachLogicalNameBadges(state);
}

function stopLogicalNames(state, restoreLabels) {
  if (state.observer) state.observer.disconnect();
  clearTimeout(state.timer);
  clearLogicalNameBadges();
  // Only restore labels on the form they were taken from.
  if (restoreLabels && state.items && state.key && state.key === getLogicalNamesFormKey()) {
    state.items.forEach(function (item) {
      try {
        item.target.setLabel(item.label);
      } catch (e) {
        /* control may have been removed */
      }
    });
  }
  if (window.__paLogicalNames === state) window.__paLogicalNames = null;
}

// forceEnabled: true = enable, false = disable, undefined = toggle. While enabled it keeps
// following in-app navigation, so switching records/entities picks up the new form.
function toggleLogicalNames(forceEnabled, silent) {
  if (window.__paLogicalNamesRestoreTimer) {
    clearTimeout(window.__paLogicalNamesRestoreTimer);
    window.__paLogicalNamesRestoreTimer = null;
  }
  var state = window.__paLogicalNames;
  if (state && state.rev !== PA_LN_STATE_REV) {
    // Left behind by an older version of this script; rebuild it.
    stopLogicalNames(state, true);
    state = null;
  }
  var enable = typeof forceEnabled === "boolean" ? forceEnabled : !state;

  if (!enable) {
    if (state) stopLogicalNames(state, true);
    return;
  }
  if (state) {
    syncLogicalNames(state);
    return;
  }
  if (!silent && !getLogicalNamesFormKey()) {
    paModal.alert("?? Open a record form to toggle logical names");
    return;
  }

  state = { rev: PA_LN_STATE_REV, key: null, items: [], marked: {}, timer: null, observer: null };
  window.__paLogicalNames = state;
  ensureLogicalNameStyles();

  // Throttled (not debounced) so a constantly changing page can't postpone the sync forever.
  function schedule() {
    if (state.timer) return;
    state.timer = setTimeout(function () {
      state.timer = null;
      if (window.__paLogicalNames === state) syncLogicalNames(state);
    }, 150);
  }
  if (typeof MutationObserver !== "undefined") {
    state.observer = new MutationObserver(schedule);
    state.observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  }
  syncLogicalNames(state);
}

function restoreLogicalNames() {
  toggleLogicalNames(true, true);
}

// Registered plugin types (custom code + workflow activities), excluding Microsoft's own.
async function getPluginTypePickerOptions() {
  var result = await Xrm.WebApi.retrieveMultipleRecords(
    "plugintype",
    "?$select=typename,name,isworkflowactivity&$filter=not startswith(typename,'Microsoft.')&$orderby=typename asc",
  );
  var seen = {};
  return result.entities
    .filter(function (p) {
      if (!p.typename || seen[p.typename]) return false;
      seen[p.typename] = true;
      return true;
    })
    .map(function (p) {
      return { value: p.typename, label: p.typename + (p.isworkflowactivity ? " (workflow activity)" : "") };
    });
}

// Date <-> "YYYY-MM-DDTHH:mm" in local time, the format of <input type="datetime-local">.
function toLocalDateTimeInput(date) {
  var pad = (n) => String(n).padStart(2, "0");
  return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()) + "T" + pad(date.getHours()) + ":" + pad(date.getMinutes());
}

function parseLocalDateTimeInput(value) {
  if (!value) return null;
  var d = new Date(value);
  return isNaN(d.getTime()) ? null : d;
}

var TRACE_LOG_PAGE_SIZE = 250;

function mapTraceLog(e) {
  return {
    id: e.plugintracelogid,
    typeName: e.typename || "",
    message: e.messagename || "",
    entity: e.primaryentity || "",
    createdOn: e.createdon,
    createdOnDisplay: e["createdon@OData.Community.Display.V1.FormattedValue"] || e.createdon,
    operation: e.operationtype === 2 ? "Workflow activity" : e.operationtype === 1 ? "Plugin" : "",
    mode: e.mode === 0 ? "Sync" : e.mode === 1 ? "Async" : "",
    depth: e.depth,
    duration: e.performanceexecutionduration,
    exception: e.exceptiondetails || "",
    messageBlock: e.messageblock || "",
    correlationId: e.correlationid || "",
    requestId: e.requestid || "",
    stepId: e.pluginstepid || "",
  };
}

async function listTraceLogs() {
  if (typeof Xrm === "undefined" || !Xrm.WebApi) {
    paModal.alert("⚠️ Open a Dynamics 365 / model-driven app page first");
    return;
  }

  var entity = "";
  try {
    entity = Xrm.Page?.data?.entity?.getEntityName?.() || "";
  } catch (e) {
    entity = "";
  }
  if (!entity) {
    try {
      entity = Xrm.Utility.getPageContext()?.input?.entityName || "";
    } catch (e) {
      entity = "";
    }
  }

  // Pickers load in parallel; a failure just falls back to "All" + free text.
  var pickers = await Promise.all([
    getEntityPickerOptions().catch(function () {
      return [];
    }),
    getPluginTypePickerOptions().catch(function () {
      return [];
    }),
  ]);
  var entityOptions = [{ value: "", label: "All entities" }].concat(pickers[0]);
  var pluginOptions = [{ value: "", label: "All plugins & workflow activities" }].concat(pickers[1]);
  if (entity && !pickers[0].some((o) => o.value === entity)) entityOptions.push({ value: entity, label: entity });

  var res = await paModal.form("Plugin trace logs", [
    { name: "entity", label: "Primary entity", type: "combobox", options: entityOptions, defaultValue: entity, placeholder: "Type to search..." },
    {
      name: "plugin",
      label: "Plugin / workflow activity (pick one, or type a pattern like *Account*)",
      type: "combobox",
      options: pluginOptions,
      defaultValue: "",
      placeholder: "Type to search, or *part_of_name*",
      allowCustom: true,
    },
    { name: "from", label: "From", inputType: "datetime-local", defaultValue: toLocalDateTimeInput(new Date(Date.now() - 24 * 3600 * 1000)) },
    { name: "to", label: "To (leave empty for now)", inputType: "datetime-local", defaultValue: "" },
    { name: "exceptionsOnly", label: "Exceptions only", type: "checkbox", defaultValue: false },
  ]);
  if (res == null) return;

  var entityFilter = String(res.entity || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "");
  var pluginFilter = String(res.plugin || "").trim();
  var from = parseLocalDateTimeInput(res.from);
  var to = parseLocalDateTimeInput(res.to);
  if (from && to && from > to) {
    var swap = from;
    from = to;
    to = swap;
  }
  var meta = {
    entity: entityFilter,
    plugin: pluginFilter,
    from: from ? from.toISOString() : "",
    to: to ? to.toISOString() : "",
    exceptionsOnly: !!res.exceptionsOnly,
    pageSize: TRACE_LOG_PAGE_SIZE,
    url: getOrgBaseUrl(),
  };

  window.postMessage({ type: "GIVE_ME_TRACE_LOGS", data: Object.assign({ loading: true }, meta) }, "*");
  await runTraceLogQuery(meta);
}

// OData filter on plugintracelog.typename. A picked plugin matches by prefix
// (typename may be assembly-qualified). A pattern with * is a wildcard:
// *part* = contains, part* = starts with, *part = ends with, a*b = both.
function buildTypeNameFilter(pattern) {
  pattern = String(pattern || "").trim();
  if (!pattern) return "";
  var q = (v) => "'" + v.replace(/'/g, "''") + "'";
  if (pattern.indexOf("*") === -1) return "startswith(typename," + q(pattern) + ")";

  var parts = pattern.split("*");
  var conditions = [];
  parts.forEach(function (part, i) {
    if (!part) return;
    if (i === 0) conditions.push("startswith(typename," + q(part) + ")");
    else if (i === parts.length - 1) conditions.push("endswith(typename," + q(part) + ")");
    else conditions.push("contains(typename," + q(part) + ")");
  });
  return conditions.length ? "(" + conditions.join(" and ") + ")" : "";
}

// Runs the trace log query for meta (entity, plugin, from, to, exceptionsOnly)
// and posts the first page plus a nextLink for "Load next".
async function runTraceLogQuery(meta) {
  var conditions = [];
  if (meta.entity) conditions.push(`primaryentity eq '${meta.entity}'`);
  var typeFilter = buildTypeNameFilter(meta.plugin);
  if (typeFilter) conditions.push(typeFilter);
  if (meta.from) conditions.push(`createdon ge ${meta.from}`);
  if (meta.to) conditions.push(`createdon le ${meta.to}`);
  if (meta.exceptionsOnly) conditions.push("exceptiondetails ne null");

  // No $top: paging via maxPageSize so Dataverse returns a nextLink for "Load next".
  var query =
    "?$select=plugintracelogid,typename,messagename,primaryentity,createdon,operationtype,mode,depth,performanceexecutionduration,exceptiondetails,messageblock,correlationid,requestid,pluginstepid" +
    (conditions.length ? "&$filter=" + conditions.join(" and ") : "") +
    "&$orderby=createdon desc";

  try {
    var result = await Xrm.WebApi.retrieveMultipleRecords("plugintracelog", query, TRACE_LOG_PAGE_SIZE);

    var setting = null;
    try {
      var org = await Xrm.WebApi.retrieveMultipleRecords("organization", "?$select=plugintracelogsetting");
      setting = org.entities[0]?.plugintracelogsetting ?? null;
    } catch (e) {
      setting = null;
    }

    window.postMessage(
      {
        type: "GIVE_ME_TRACE_LOGS",
        data: Object.assign({ loading: false, logs: result.entities.map(mapTraceLog), nextLink: result.nextLink || "", setting: setting }, meta),
      },
      "*",
    );
  } catch (err) {
    window.postMessage(
      { type: "GIVE_ME_TRACE_LOGS", data: Object.assign({ loading: false, logs: [], error: err?.message || String(err) }, meta) },
      "*",
    );
  }
}

// Re-runs the query from the trace log view (e.g. a new From/To range).
async function reloadTraceLogs(data) {
  data = data || {};
  var isoOrEmpty = function (v) {
    var d = v ? new Date(v) : null;
    return d && !isNaN(d.getTime()) ? d.toISOString() : "";
  };
  var from = isoOrEmpty(data.from);
  var to = isoOrEmpty(data.to);
  if (from && to && from > to) {
    var swap = from;
    from = to;
    to = swap;
  }
  await runTraceLogQuery({
    entity: String(data.entity || "")
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, ""),
    plugin: String(data.plugin || "").trim(),
    from: from,
    to: to,
    exceptionsOnly: !!data.exceptionsOnly,
    pageSize: TRACE_LOG_PAGE_SIZE,
    url: getOrgBaseUrl(),
  });
}

// Loads the page after data.nextLink and posts it for the view to append.
async function listTraceLogsNext(data) {
  var nextLink = data && data.nextLink;
  if (!nextLink) return;
  try {
    var query = "?" + nextLink.split("?").slice(1).join("?");
    var result = await Xrm.WebApi.retrieveMultipleRecords("plugintracelog", query, TRACE_LOG_PAGE_SIZE);
    window.postMessage(
      { type: "GIVE_ME_TRACE_LOGS", data: { append: true, logs: result.entities.map(mapTraceLog), nextLink: result.nextLink || "" } },
      "*",
    );
  } catch (err) {
    window.postMessage({ type: "GIVE_ME_TRACE_LOGS", data: { append: true, logs: [], nextLink: nextLink, error: err?.message || String(err) } }, "*");
  }
}

// This script is re-injected on every command, so guard against registering
// the message listener more than once (duplicate listeners fire handlers multiple times).
if (!window.__paDataverseListenerAdded) {
  window.__paDataverseListenerAdded = true;
  window.addEventListener("message", function (event, info) {
    if (event.source !== window || !event.data?.type) return;

    const handlers = {
      YOU_HAVE_THE_SIGHT: god,
      LOCATE_ME: loc,
      COPY_GUID: copyGuid,
      OPEN_MAKER: openMaker,
      OPEN_ADMIN: openAdminCenter,
      OPEN_SOLUTION: openSolution,
      OPEN_ENTITY_LIST: openEntityList,
      OPEN_RECORD: openRecord,
      SHOW_CONTEXT_INFO: showContextInfo,
      SHOW_DIRTY_FIELDS: showDirtyFields,
      SHOW_OPTIONS: getOptions,
      LIST_SECURITY_ROLES: listSecurityRoles,
      USER_TABLE_ACCESS: showUserTableAccess,
      QUICK_FIELD_UPDATE: updateField,
      TOUCH_FIELD: touchField,
      EXECUTE_FETCH_XML: retrieveRecords,
      FETCH_PAGE: fetchRecordsPage,
      SHOW_ALL_FIELDS: getAllFields,
      GET_FLOW_DEPENDENCIES: listFlowDependencies,
      ADD_WR_TO_SOL: addWebresourceToSolution,
      LIST_PLUGINS: listPlugins,
      TOGGLE_PLUGIN_STEP: togglePluginStep,
      LIST_EVENTS: listEvents,
      LIST_ENV_VARIABLES: listEnvironmentVariables,
      UPDATE_ENV_VARIABLE: updateEnvironmentVariable,
      CREATE_ENV_VARIABLE: createEnvironmentVariable,
      ENV_VAR_SAVED: refreshVariables,
      LIST_FORM_LAYOUT: listFormLayout,
      SHOW_AUDIT_HISTORY: listAuditHistory,
      LIST_RIBBON: listRibbon,
      FETCH_WR_CONTENT: fetchWrContentOnDemand,
      TOGGLE_LOGICAL_NAMES: toggleLogicalNames,
      ENABLE_LOGICAL_NAMES: function () {
        toggleLogicalNames(true, true);
      },
      DISABLE_LOGICAL_NAMES: function () {
        toggleLogicalNames(false, true);
      },
      RESTORE_LOGICAL_NAMES: restoreLogicalNames,
      LIST_TRACE_LOGS: listTraceLogs,
      LIST_TRACE_LOGS_NEXT: listTraceLogsNext,
      LIST_TRACE_LOGS_RELOAD: reloadTraceLogs,
    };

    const handler = handlers[event.data.type];
    if (handler) handler(event?.data?.dataForScript);
  });
}
