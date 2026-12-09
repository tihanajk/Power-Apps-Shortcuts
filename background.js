// A default_popup is configured in the manifest, so chrome.action.onClicked never
// fires; the god-mode shortcut is handled via chrome.commands instead.

// Broadcasts a runtime message to any open view page, swallowing the
// "Receiving end does not exist" rejection raised when no view is listening.
function broadcast(message) {
  chrome.runtime.sendMessage(message, function () {
    void chrome.runtime.lastError;
  });
}

var optionsetsData = [];
var optionsEntityName = "";
var optionsRecordId = "";
var optionsPrimaryName = "";
var securityData = [];
var doneFetchingSecurity = false;
var tableAccessData = null;
var fetchData = [];
var entityName = "";
var fetchUrl = "";
var fetchLoading = false;
var fetchPage = 1;
var fetchHasMore = false;
var fetchPaged = false;
var fetchXmlQuery = "";
var fetchEntitySetName = "";
var fetchSourceTabId = null;
var orgId = "";
var envId = "";
var securityUrl = "";
var allFields = [];
var fields = [];
var fieldsUrl = "";
var fieldsEntityMetadataId = null;
var fieldsSolutionId = null;
var fieldsRecordId = "";
var fieldsPrimaryName = "";
var fieldName = "";
var processes = [];
var url = "";
var dependencyExecutionTime = null;
var dependencyWrNameFilter = "";

var plugins = [];
var assemblyName = "";
var pluginSourceTabId = null;

var pluginStepToggleCallbacks = {};

var eventData;
var eventSourceTabId = null;

var variablesData = [];
var envVarSourceTabId = null;

var formLayoutData = [];

var ribbonData = null;
var ribbonSourceTabId = null;

var auditHistoryData = [];
var doneFetchingAudit = false;

var contextInfoData = null;

var traceLogData = null;
var traceLogSourceTabId = null;

// Opens one of the extension's view pages either as a new browser tab or as an
// in-page modal (iframe overlay) in the current tab, based on the user's
// preference saved from the popup toggle.
function openView(path) {
  var fullUrl = chrome.runtime.getURL(path);
  chrome.storage.sync.get({ openMode: "tab" }, function (cfg) {
    chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
      var sourceTab = tabs && tabs[0];
      if (cfg.openMode === "modal" && sourceTab) {
        chrome.tabs.sendMessage(sourceTab.id, { message: "openViewModal", url: fullUrl });
      } else {
        openViewTab(fullUrl, sourceTab);
      }
    });
  });
}

// Passes the source tab's environment to the view so it shows the same env banner.
function openViewTab(fullUrl, sourceTab) {
  if (!sourceTab) {
    chrome.tabs.create({ url: fullUrl });
    return;
  }
  chrome.tabs.sendMessage(sourceTab.id, { message: "getEnvBannerTarget" }, function (target) {
    var params = new URLSearchParams();
    if (!chrome.runtime.lastError && target) {
      if (target.envId) params.set("paEnvId", target.envId);
      if (target.host) params.set("paHost", target.host);
    }
    var qs = params.toString();
    chrome.tabs.create({ url: qs ? fullUrl + "?" + qs : fullUrl });
  });
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "openShortcuts") {
    chrome.tabs.create({ url: "edge://extensions/shortcuts" });
  } else if (request.action === "triggerCommand") {
    handleCommand(request.command);
  } else if (request.action === "showOptions") {
    optionsetsData = request.options;
    optionsEntityName = request.entityName || "";
    optionsRecordId = request.recordId || "";
    optionsPrimaryName = request.primaryName || "";
    openView("tabs/options/options.html");
  } else if (request.action === "LOAD_OPTIONS") {
    sendResponse({ options: optionsetsData, entityName: optionsEntityName, recordId: optionsRecordId, primaryName: optionsPrimaryName });
  } else if (request.action == "showSecurity") {
    securityData = request.roles;
    doneFetchingSecurity = request.last;
    orgId = request.orgId;
    envId = request.envId;
    securityUrl = request.url;
    if (request.first) openView("tabs/security/security.html");
  } else if (request.action === "GET_SECURITY") {
    sendResponse({ roles: securityData, last: doneFetchingSecurity, orgId: orgId, envId: envId, url: securityUrl });
  } else if (request.action === "showTableAccess") {
    tableAccessData = request.data;
    openView("tabs/tableAccess/tableAccess.html");
  } else if (request.action === "GET_TABLE_ACCESS") {
    sendResponse({ data: tableAccessData });
  } else if (request.action === "showRetrieveResult") {
    entityName = request.entityName;
    fetchUrl = request.url;
    if (sender.tab?.id != null) fetchSourceTabId = sender.tab.id;
    if (request.loading) {
      // Open the tab first in a loading state; the first page streams in afterwards.
      fetchData = { entities: [] };
      fetchLoading = true;
      fetchPaged = false;
      fetchPage = 1;
      fetchHasMore = false;
      openView("tabs/fetch/fetch.html");
    } else {
      fetchData = request.result;
      fetchLoading = false;
      fetchPage = request.page || 1;
      fetchHasMore = request.hasMore === true;
      fetchPaged = request.paged === true;
      if (request.fetchXml) fetchXmlQuery = request.fetchXml;
      if (request.entitySetName) fetchEntitySetName = request.entitySetName;
      broadcast({
        action: "FETCH_READY",
        data: {
          result: fetchData,
          entityName: entityName,
          url: fetchUrl,
          page: fetchPage,
          hasMore: fetchHasMore,
          paged: fetchPaged,
        },
      });
    }
  } else if (request.action === "GET_FETCH") {
    sendResponse({
      fetchData: fetchData,
      fetchEntityName: entityName,
      url: fetchUrl,
      loading: fetchLoading,
      page: fetchPage,
      hasMore: fetchHasMore,
      paged: fetchPaged,
    });
  } else if (request.action === "REQUEST_FETCH_PAGE") {
    // Ask the source Dataverse tab to retrieve the requested page on demand.
    // Fall back to the sender tab (modal mode runs the view inside the Dataverse
    // tab) when the stored id was lost to a service-worker restart.
    var fetchPageTabId = fetchSourceTabId || sender.tab?.id;
    if (fetchPageTabId != null) {
      fetchSourceTabId = fetchPageTabId;
      chrome.tabs.sendMessage(
        fetchPageTabId,
        {
          message: "fetchPage",
          fetchXml: fetchXmlQuery,
          entitySetName: fetchEntitySetName,
          page: request.page,
        },
        function () {
          void chrome.runtime.lastError;
        },
      );
    }
  } else if (request.action === "fetchPageReady") {
    if (!request.error) {
      fetchData = request.result;
      fetchPage = request.page;
      fetchHasMore = request.hasMore === true;
    }
    broadcast({
      action: "FETCH_PAGE_READY",
      data: { result: request.result, page: request.page, hasMore: request.hasMore, error: request.error },
    });
  } else if (request.action === "showAllFields") {
    allFields = request.result;
    fields = request.fields;
    entityName = request.entityName;
    fieldsRecordId = request.recordId;
    fieldsPrimaryName = request.primaryName || "";
    fieldsUrl = request.url;
    fieldsEntityMetadataId = request.entityMetadataId;
    fieldsSolutionId = request.solutionId;
    openView("tabs/fields/fields.html");
  } else if (request.action === "GET_ALL_FIELDS") {
    sendResponse({
      allFields: allFields,
      entityName: entityName,
      recordId: fieldsRecordId,
      primaryName: fieldsPrimaryName,
      fields: fields,
      url: fieldsUrl,
      entityMetadataId: fieldsEntityMetadataId,
      solutionId: fieldsSolutionId,
    });
  } else if (request.action === "showFlowDependencies") {
    fieldName = request.data.fieldName;
    processes = request.data?.processes;
    url = request.data.url;
    envId = request.data.envId;
    dependencyExecutionTime = request.data?.executionTime ?? null;
    dependencyWrNameFilter = request.data?.wrNameFilter ?? "";

    if (request.data?.start) openView("tabs/dependencies/dependency.html");
  } else if (request.action === "GET_PROCESS_DEPENDENCIES") {
    sendResponse({
      processes: processes,
      fieldName: fieldName,
      url: url,
      envId: envId,
      executionTime: dependencyExecutionTime,
      wrNameFilter: dependencyWrNameFilter,
    });
  } else if (request.action === "showPlugins") {
    plugins = request.data.plugins;
    assemblyName = request.data.assemblyName;
    pluginSourceTabId = sender.tab?.id ?? null;
    openView("tabs/plugins/plugins.html");
  } else if (request.action === "GET_PLUGINS") {
    sendResponse({ plugins: plugins, assemblyName: assemblyName });
  } else if (request.action === "TOGGLE_PLUGIN_STEP") {
    var toggleTabId = pluginSourceTabId || sender.tab?.id;
    if (toggleTabId != null) {
      pluginSourceTabId = toggleTabId;
      var callbackId = Date.now() + "_" + Math.random();
      pluginStepToggleCallbacks[callbackId] = sendResponse;
      chrome.tabs.sendMessage(
        toggleTabId,
        {
          message: "togglePluginStep",
          stepId: request.stepId,
          stepName: request.stepName,
          enable: request.enable,
          callbackId: callbackId,
        },
        function () {
          if (chrome.runtime.lastError && pluginStepToggleCallbacks[callbackId]) {
            delete pluginStepToggleCallbacks[callbackId];
            sendResponse({ success: false, error: chrome.runtime.lastError.message });
          }
        },
      );
      return true;
    } else {
      sendResponse({ success: false, error: "The source Dataverse tab is unavailable. Reopen the plugin view." });
    }
  } else if (request.action === "togglePluginStepResponse") {
    var callbackId = request.callbackId;
    if (callbackId && pluginStepToggleCallbacks[callbackId]) {
      var callback = pluginStepToggleCallbacks[callbackId];
      delete pluginStepToggleCallbacks[callbackId];
      if (request.success) {
        plugins.forEach((plugin) => {
          (plugin.steps || []).forEach((step) => {
            if (step.id === request.stepId) step.status = request.enable ? 1 : 2;
          });
        });
      }
      callback({ success: request.success, error: request.error });
    }
  } else if (request.action == "showEvents") {
    eventData = request.data;
    eventSourceTabId = sender.tab?.id;
    openView("tabs/events/events.html");
  } else if (request.action == "GET_FORM_EVENTS") {
    sendResponse({ data: eventData });
  } else if (request.action == "showEnvironmentVariables") {
    variablesData = request.data;
    envVarSourceTabId = sender.tab?.id;
    openView("tabs/variables/variables.html");
  } else if (request.action == "GET_ENVIRONMENT_VARIABLES") {
    sendResponse({ data: variablesData });
  } else if (request.action === "SAVE_ENV_VAR") {
    // In modal mode the view runs in an iframe inside the Dataverse tab, so the
    // sender tab is the correct target when the stored id was lost (SW restart).
    var saveTabId = envVarSourceTabId || sender.tab?.id;
    if (saveTabId) {
      envVarSourceTabId = saveTabId;
      chrome.tabs.sendMessage(saveTabId, {
        message: "updateEnvVar",
        definitionId: request.definitionId,
        valueId: request.valueId,
        value: request.value,
        defaultValue: request.defaultValue,
        updateDefault: request.updateDefault,
        updateValue: request.updateValue,
      });
    }
  } else if (request.action === "REFRESH_ENV_VARS") {
    var refreshTabId = envVarSourceTabId || sender.tab?.id;
    if (refreshTabId) {
      envVarSourceTabId = refreshTabId;
      chrome.tabs.sendMessage(refreshTabId, { message: "refreshEnvVars" });
    }
  } else if (request.action === "CREATE_ENV_VAR") {
    var createTabId = envVarSourceTabId || sender.tab?.id;
    if (createTabId) {
      envVarSourceTabId = createTabId;
      chrome.tabs.sendMessage(createTabId, {
        message: "createEnvVar",
        displayName: request.displayName,
        schemaName: request.schemaName,
        type: request.type,
        defaultValue: request.defaultValue,
        value: request.value,
        solutionUniqueName: request.solutionUniqueName,
      });
    }
  } else if (request.action === "refreshedEnvironmentVariables") {
    variablesData = request.data;
    broadcast({ action: "ENV_VAR_REFRESHED", data: request.data });
  } else if (request.action === "envVarSaved") {
    broadcast({ action: "ENV_VAR_SAVED" });
  } else if (request.action === "envVarSaveError") {
    broadcast({ action: "ENV_VAR_SAVE_ERROR", error: request.error });
  } else if (request.action == "showFormLayout") {
    formLayoutData = request.data;
    openView("tabs/formLayout/formLayout.html");
  } else if (request.action == "GET_FORM_LAYOUT") {
    sendResponse({ data: formLayoutData });
  } else if (request.action == "showRibbon") {
    ribbonData = request.data;
    ribbonSourceTabId = sender.tab?.id;
    if (request.data && request.data.loading) {
      openView("tabs/ribbon/ribbon.html");
    } else {
      broadcast({ action: "RIBBON_READY", data: request.data });
    }
  } else if (request.action == "GET_RIBBON") {
    sendResponse({ data: ribbonData });
  } else if (request.action === "REQUEST_WR_CONTENT") {
    var wrTabId = ribbonSourceTabId || eventSourceTabId || sender.tab?.id;
    if (wrTabId) {
      chrome.tabs.sendMessage(
        wrTabId,
        {
          message: "fetchWrContent",
          name: request.name,
          requestId: request.requestId,
        },
        function () {
          void chrome.runtime.lastError;
        },
      );
    }
  } else if (request.action === "wrContentReady") {
    broadcast({
      action: "WR_CONTENT_READY",
      name: request.name,
      content: request.content,
      requestId: request.requestId,
    });
  } else if (request.action == "showAuditHistory") {
    auditHistoryData = request.data;
    doneFetchingAudit = request.last;
    if (request.first) openView("tabs/auditHistory/auditHistory.html");
  } else if (request.action == "GET_AUDIT_HISTORY") {
    sendResponse({ data: auditHistoryData, last: doneFetchingAudit });
  } else if (request.action == "showContextInfo") {
    contextInfoData = request.data;
    openView("tabs/contextInfo/contextInfo.html");
  } else if (request.action == "GET_CONTEXT_INFO") {
    sendResponse({ data: contextInfoData });
  } else if (request.action == "showTraceLogs") {
    var traceData = request.data || {};
    if (traceData.append) {
      // A "Load next" page: merge into the stored result so GET_TRACE_LOGS stays complete.
      if (traceLogData && !traceData.error) {
        traceLogData.logs = (traceLogData.logs || []).concat(traceData.logs || []);
        traceLogData.nextLink = traceData.nextLink;
      }
      broadcast({ action: "TRACE_LOGS_PAGE", data: traceData });
    } else {
      traceLogData = traceData;
      traceLogSourceTabId = sender.tab?.id ?? traceLogSourceTabId;
      if (traceData.loading) openView("tabs/traceLogs/traceLogs.html");
      else broadcast({ action: "TRACE_LOGS_READY", data: traceData });
    }
  } else if (request.action == "TRACE_LOGS_NEXT") {
    var traceNextTabId = traceLogSourceTabId || sender.tab?.id;
    if (traceNextTabId != null) {
      traceLogSourceTabId = traceNextTabId;
      chrome.tabs.sendMessage(traceNextTabId, { message: "traceLogsNext", nextLink: request.nextLink }, function () {
        void chrome.runtime.lastError;
      });
    }
  } else if (request.action == "TRACE_LOGS_RELOAD") {
    var traceReloadTabId = traceLogSourceTabId || sender.tab?.id;
    if (traceReloadTabId != null) {
      traceLogSourceTabId = traceReloadTabId;
      chrome.tabs.sendMessage(traceReloadTabId, { message: "traceLogsReload", filters: request.filters }, function () {
        void chrome.runtime.lastError;
      });
    }
  } else if (request.action == "GET_TRACE_LOGS") {
    sendResponse({ data: traceLogData });
  }
});

// Fetches a URL from the background worker so it can use host permissions and the
// user's org cookies (content-script fetches are blocked by the page's CORS).
chrome.runtime.onMessage.addListener(function (request, sender, sendResponse) {
  // Only honour requests from this extension's own scripts (defensive: these
  // handlers issue cookied fetch/PATCH to an arbitrary URL on the caller's behalf).
  if (sender.id !== chrome.runtime.id) return;
  if (request.action === "makerFetchJson") {
    fetch(request.url, { credentials: "include", headers: { Accept: "application/json" } })
      .then(async function (r) {
        sendResponse({ ok: r.ok, status: r.status, text: await r.text() });
      })
      .catch(function (e) {
        sendResponse({ ok: false, status: 0, error: String(e) });
      });
    return true;
  }
  if (request.action === "makerPatchJson") {
    fetch(request.url, {
      method: "PATCH",
      credentials: "include",
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        Accept: "application/json",
        "OData-MaxVersion": "4.0",
        "OData-Version": "4.0",
        "If-Match": "*",
      },
      body: request.body,
    })
      .then(async function (r) {
        sendResponse({ ok: r.ok, status: r.status, text: await r.text() });
      })
      .catch(function (e) {
        sendResponse({ ok: false, status: 0, error: String(e) });
      });
    return true;
  }
});

chrome.commands.onCommand.addListener(function (command) {
  handleCommand(command);
});

function handleCommand(command) {
  recordRecentCommand(command);
  switch (command) {
    case "env_banner":
      sendMessageToTab("envBanner");
      break;
    case "toggle_logical_names":
      sendMessageToTab("toggleLogicalNames");
      break;
    case "list_trace_logs":
      sendMessageToTab("listTraceLogs");
      break;
    case "god_mode":
      sendMessageToTab("triggerGM");
      break;
    case "ribbon_debug":
      sendMessageToTab("ribbonDebug");
      break;
    case "advanced_find":
      sendMessageToTab("advancedFind");
      break;
    case "locate_on_form":
      sendMessageToTab("locateOnForm");
      break;
    case "show_dirty_fields":
      sendMessageToTab("showDirtyFields");
      break;
    case "open_list":
      sendMessageToTab("openList");
      break;
    case "open_record":
      sendMessageToTab("openRecord");
      break;
    case "see_optionsets":
      sendMessageToTab("seeOptions");
      break;
    case "list_securityroles":
      sendMessageToTab("listSecurityRoles");
      break;
    case "user_table_access":
      sendMessageToTab("userTableAccess");
      break;
    case "quick_field_update":
      sendMessageToTab("quickFieldUpdate");
      break;
    case "touch_field":
      sendMessageToTab("touchField");
      break;
    case "execute_fetchxml":
      sendMessageToTab("executeFetchXml");
      break;
    case "all_fields":
      sendMessageToTab("allFields");
      break;
    case "flow_dependency_check":
      sendMessageToTab("flowDependencyCheck");
      break;
    case "copy_guid":
      sendMessageToTab("copyGuid");
      break;
    case "open_maker":
      sendMessageToTab("openMaker");
      break;
    case "open_admin":
      sendMessageToTab("openAdmin");
      break;
    case "open_solution":
      sendMessageToTab("openSolution");
      break;
    case "add_wr_to_solution":
      sendMessageToTab("addWebresourceToSolution");
      break;
    case "list_plugins":
      sendMessageToTab("listPlugins");
      break;
    case "list_script_events":
      sendMessageToTab("listEvents");
      break;
    case "disable_form_handlers":
      sendMessageToTab("disableFormHandlers");
      break;
    case "list_environment_variables":
      sendMessageToTab("listEnvironmentVariables");
      break;
    case "list_form_layout":
      sendMessageToTab("listFormLayout");
      break;
    case "list_ribbon":
      sendMessageToTab("listRibbon");
      break;
    case "show_business_rule":
      sendMessageToTab("showBusinessRule");
      break;
    case "show_audit_history":
      sendMessageToTab("showAuditHistory");
      break;
    case "show_context_info":
      sendMessageToTab("showContextInfo");
      break;
    case "maker_navigate":
      sendMessageToTab("makerNavigate");
      break;
    case "maker_open_app_host":
      sendMessageToTab("makerOpenAppHost");
      break;
    case "maker_open_flow_json":
      sendMessageToTab("makerOpenFlowJson");
      break;
    case "maker_open_solution":
      sendMessageToTab("makerOpenSolution");
      break;
    case "maker_open_flow":
      sendMessageToTab("makerOpenFlow");
      break;
    default:
      break;
  }
}

// Keeps the most recently used commands (newest first) for the popup's "Recent" group.
function recordRecentCommand(command) {
  if (!command) return;
  chrome.storage.local.get({ recentCommands: [] }, function (cfg) {
    var list = (cfg.recentCommands || []).filter(function (c) {
      return c !== command;
    });
    list.unshift(command);
    chrome.storage.local.set({ recentCommands: list.slice(0, 8) });
  });
}

function sendMessageToTab(mess) {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    var activeTab = tabs && tabs[0];
    if (!activeTab || activeTab.id == null) return;
    // Swallow "Receiving end does not exist" when the active tab has no content
    // script (e.g. the shortcut was pressed on a non-Dataverse page).
    chrome.tabs.sendMessage(activeTab.id, { message: mess }, function () {
      void chrome.runtime.lastError;
    });
  });
}
