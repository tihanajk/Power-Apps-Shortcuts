// Shared custom modal helper used in place of native alert()/prompt()/confirm().
// Loaded both as a content script (for content.js) and injected into the page
// context (for dataverse.js). Exposes window.paModal with promise-based methods.
(function () {
  // Bump PA_MODAL_REV whenever modal.js changes so an already-open page picks up
  // the new version instead of keeping the copy injected on page load.
  var PA_MODAL_REV = 7;
  if (window.paModal && window.paModal.__isPaModal && (window.paModal.__rev || 1) >= PA_MODAL_REV) return;

  var Z = 2147483647;

  function formatXml(xml) {
    if (!xml) return xml;
    var PAD = "  ";
    var normalized = String(xml).replace(/\r?\n/g, "").replace(/>\s+</g, "><").trim();
    var tokens = normalized.split(/(<[^>]+>)/g).filter(function (t) {
      return t.trim().length;
    });
    var indent = 0;
    var lines = [];
    tokens.forEach(function (token) {
      if (/^<\/.+>$/.test(token)) {
        indent = Math.max(indent - 1, 0);
        lines.push(PAD.repeat(indent) + token);
      } else if (/^<[^!?].*[^\/]>$/.test(token)) {
        lines.push(PAD.repeat(indent) + token);
        indent++;
      } else {
        lines.push(PAD.repeat(indent) + token);
      }
    });
    return lines.join("\n");
  }

  function ensureStyles() {
    var existing = document.getElementById("pa-modal-style");
    if (existing && existing.getAttribute("data-rev") === String(PA_MODAL_REV)) return;
    if (existing) existing.remove();
    var style = document.createElement("style");
    style.id = "pa-modal-style";
    style.setAttribute("data-rev", String(PA_MODAL_REV));
    style.textContent = modalCss();
    (document.head || document.documentElement).appendChild(style);
  }

  // Dialogs render inside a shadow root so host-page CSS (e.g. the maker portal's element rules) can't
  // leak in. A constructed stylesheet is used because pages with a strict CSP block injected <style> tags.
  var shadowSheet = null;
  function attachShadowStyles(root) {
    try {
      if ("adoptedStyleSheets" in root && typeof CSSStyleSheet === "function" && CSSStyleSheet.prototype.replaceSync) {
        if (!shadowSheet) {
          shadowSheet = new CSSStyleSheet();
          shadowSheet.replaceSync(modalCss());
        }
        root.adoptedStyleSheets = [shadowSheet];
        return;
      }
    } catch (e) {
      /* fall back to a <style> element */
    }
    var style = document.createElement("style");
    style.textContent = modalCss();
    root.appendChild(style);
  }

  function modalCss() {
    return [
      // Scoped reset: host pages (e.g. Power Automate) style bare div/span/button elements, which leaks
      // padding/margins into the modal. Same specificity as the class rules below, which come later and win.
      ".pa-modal-overlay,.pa-modal-overlay *,.pa-modal-combobox-list,.pa-modal-combobox-list *{box-sizing:border-box;margin:0;padding:0;min-height:0;min-width:0;float:none;text-indent:0;text-transform:none;letter-spacing:normal;text-align:left;box-shadow:none}",
      ".pa-modal-overlay{position:fixed;inset:0;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;z-index:" +
        Z +
        ";font-family:'Segoe UI',system-ui,sans-serif;animation:pa-fade .12s ease}",
      ".pa-modal{background:#fff;color:#1f2937;width:min(460px,calc(100vw - 40px));max-height:calc(100vh - 60px);border-radius:10px;box-shadow:0 12px 40px rgba(0,0,0,.3);display:flex;flex-direction:column;overflow:hidden;animation:pa-pop .12s ease}",
      ".pa-modal-wide{width:min(720px,calc(100vw - 40px))}",
      ".pa-modal-header{display:flex;align-items:center;gap:8px;padding:14px 18px;border-bottom:1px solid #eef0f3;font-weight:600;font-size:15px}",
      ".pa-modal-title{flex:1;min-width:0}",
      ".pa-modal-close{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;margin:-4px -6px -4px 0;padding:0;border:none;border-radius:6px;background:transparent;color:#6b7280;cursor:pointer;font-size:18px;line-height:1}",
      ".pa-modal-close:hover{background:#f3f4f6;color:#1f2937}",
      ".pa-modal-body{padding:16px 18px;font-size:13.5px;line-height:1.5;white-space:pre-wrap;word-break:break-word;overflow:auto}",
      ".pa-modal-input{width:100%;box-sizing:border-box;margin-top:12px;padding:8px 10px;border:1px solid #d1d5db;border-radius:6px;font-size:13.5px;font-family:inherit;color:#1f2937}",
      ".pa-modal-input:focus{outline:none;border-color:#6a7e9d;box-shadow:0 0 0 2px rgba(106,126,157,.25)}",
      ".pa-modal-select{cursor:pointer;appearance:auto}",
      ".pa-modal-combobox{position:relative;margin-top:12px}",
      ".pa-modal-combobox .pa-modal-input{margin-top:0}",
      ".pa-modal-combobox-list{position:fixed;background:#fff;border:1px solid #d1d5db;border-radius:6px;box-shadow:0 6px 20px rgba(0,0,0,.18);max-height:220px;overflow:auto;z-index:" +
        (Z - 1) +
        ";display:none}",
      ".pa-modal-combobox-list.open{display:block}",
      ".pa-modal-combobox-item{padding:7px 10px;font-size:13px;cursor:pointer}",
      ".pa-modal-combobox-item.active,.pa-modal-combobox-item.active:hover{background:#e8eef6}",
      ".pa-modal-combobox-item:hover{background:#eef2f8}",
      ".pa-modal-combobox-empty{padding:7px 10px;font-size:12.5px;color:#9ca3af}",
      ".pa-modal-textarea{width:100%;box-sizing:border-box;margin-top:12px;padding:8px 10px;border:1px solid #d1d5db;border-radius:6px;font-size:12.5px;font-family:ui-monospace,'Cascadia Code',Consolas,monospace;line-height:1.45;color:#1f2937;resize:vertical;min-height:160px;white-space:pre}",
      ".pa-modal-textarea:focus{outline:none;border-color:#6a7e9d;box-shadow:0 0 0 2px rgba(106,126,157,.25)}",
      ".pa-modal-textarea-wrap{position:relative;margin-top:12px}",
      ".pa-modal-textarea-wrap .pa-modal-textarea{margin-top:0}",
      ".pa-modal-copy-icon{position:absolute;top:8px;right:8px;display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:1px solid #d1d5db;border-radius:6px;background:rgba(255,255,255,.9);color:#374151;cursor:pointer;z-index:1}",
      ".pa-modal-copy-icon:hover{background:#f3f4f6}",
      ".pa-modal-copy-icon.copied{color:#16a34a;border-color:#16a34a}",
      ".pa-modal-hint{margin-top:6px;font-size:11.5px;color:#9ca3af}",
      ".pa-modal-options{display:flex;flex-direction:column;gap:8px;margin-top:12px}",
      ".pa-modal-option{display:flex;align-items:center;gap:8px;font-size:13.5px;cursor:pointer}",
      ".pa-modal-option-all{font-weight:600;padding-bottom:8px;margin-bottom:2px;border-bottom:1px solid #eef0f3}",
      ".pa-modal-option input{width:16px;height:16px;cursor:pointer;margin:0}",
      ".pa-modal-field-label{display:block;margin-top:14px;font-weight:500;font-size:13px;color:#374151}",
      ".pa-modal-footer{display:flex;justify-content:flex-end;gap:8px;padding:12px 18px;border-top:1px solid #eef0f3;background:#fafbfc}",
      ".pa-modal-btn{padding:7px 16px;border-radius:6px;border:1px solid transparent;font-size:13px;font-weight:500;cursor:pointer;font-family:inherit}",
      ".pa-modal-btn-primary{background:#6a7e9d;color:#fff}",
      ".pa-modal-btn-primary:hover{background:#5a6d8a}",
      ".pa-modal-btn-secondary{background:#fff;color:#374151;border-color:#d1d5db}",
      ".pa-modal-btn-secondary:hover{background:#f3f4f6}",
      "@keyframes pa-fade{from{opacity:0}to{opacity:1}}",
      "@keyframes pa-pop{from{transform:translateY(8px) scale(.98);opacity:0}to{transform:none;opacity:1}}",
    ].join("");
  }

  // Searchable dropdown used by paModal.form and exposed as paModal.combobox for custom dialogs.
  // The option list is appended to listHost (position:fixed) so scrolling containers do not clip it.
  function createCombobox(field, listHost) {
    var comboWrap = document.createElement("div");
    comboWrap.className = "pa-modal-combobox";
    var comboInput = document.createElement("input");
    comboInput.className = "pa-modal-input";
    comboInput.type = "text";
    comboInput.autocomplete = "off";
    comboInput.setAttribute("role", "combobox");
    comboInput.setAttribute("aria-autocomplete", "list");
    comboInput.setAttribute("aria-expanded", "false");
    if (field.placeholder) comboInput.placeholder = field.placeholder;
    var comboList = document.createElement("div");
    comboList.className = "pa-modal-combobox-list";
    comboList.setAttribute("role", "listbox");
    comboWrap.appendChild(comboInput);
    listHost.appendChild(comboList);

    var comboOptions = (field.options || []).map(function (opt) {
      return {
        value: opt && opt.value !== undefined ? String(opt.value) : String(opt),
        label: opt && opt.label !== undefined ? String(opt.label) : String(opt),
        group: opt && opt.group !== undefined ? String(opt.group) : null,
      };
    });

    var comboEntry = {
      name: field.name,
      input: comboInput,
      label: null,
      field: field,
      type: "combobox",
      value: null,
      group: null,
      activeIndex: -1,
      visibleOptions: [],
    };

    var lastNotified = null;
    var notifyChange = function () {
      if (!field.onChange || comboEntry.value === lastNotified) return;
      lastNotified = comboEntry.value;
      field.onChange(comboEntry.value);
    };

    var positionCombo = function () {
      var r = comboInput.getBoundingClientRect();
      comboList.style.left = r.left + "px";
      comboList.style.top = r.bottom + 2 + "px";
      comboList.style.width = r.width + "px";
    };

    var reposition = function () {
      if (comboList.classList.contains("open")) positionCombo();
    };

    var renderCombo = function (query) {
      var q = (query || "").toLowerCase();
      comboList.innerHTML = "";
      var matches = comboOptions.filter(function (o) {
        if (comboEntry.group && o.group && o.group !== comboEntry.group) return false;
        return o.label.toLowerCase().indexOf(q) !== -1;
      });
      comboEntry.visibleOptions = matches.slice(0, 200);
      comboEntry.activeIndex = -1;
      if (matches.length === 0) {
        var empty = document.createElement("div");
        empty.className = "pa-modal-combobox-empty";
        empty.textContent = "No matches";
        comboList.appendChild(empty);
        return;
      }
      comboEntry.visibleOptions.forEach(function (o, index) {
        var item = document.createElement("div");
        item.className = "pa-modal-combobox-item";
        item.setAttribute("role", "option");
        item.setAttribute("aria-selected", "false");
        item.textContent = o.label;
        item.addEventListener("mouseenter", function () {
          setActiveComboOption(index);
        });
        item.addEventListener("mousedown", function (e) {
          e.preventDefault();
          chooseComboOption(index);
        });
        comboList.appendChild(item);
      });
    };

    var setActiveComboOption = function (index) {
      var items = comboList.querySelectorAll(".pa-modal-combobox-item");
      if (!items.length) {
        comboEntry.activeIndex = -1;
        comboInput.removeAttribute("aria-activedescendant");
        return;
      }
      comboEntry.activeIndex = (index + items.length) % items.length;
      items.forEach(function (item, itemIndex) {
        var active = itemIndex === comboEntry.activeIndex;
        item.classList.toggle("active", active);
        item.setAttribute("aria-selected", active ? "true" : "false");
      });
      items[comboEntry.activeIndex].scrollIntoView({ block: "nearest" });
    };

    var chooseComboOption = function (index) {
      var option = comboEntry.visibleOptions[index];
      if (!option) return false;
      comboEntry.value = option.value;
      comboInput.value = option.label;
      closeCombo();
      notifyChange();
      return true;
    };

    var openCombo = function (query) {
      renderCombo(query);
      positionCombo();
      comboList.classList.add("open");
      comboInput.setAttribute("aria-expanded", "true");
      window.addEventListener("scroll", reposition, true);
      window.addEventListener("resize", reposition);
    };

    var closeCombo = function () {
      comboList.classList.remove("open");
      comboInput.setAttribute("aria-expanded", "false");
      comboInput.removeAttribute("aria-activedescendant");
      window.removeEventListener("scroll", reposition, true);
      window.removeEventListener("resize", reposition);
    };

    comboEntry.handleKeyDown = function (e) {
      var isOpen = comboList.classList.contains("open");
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        e.stopPropagation();
        if (!isOpen) openCombo(comboInput.value);
        if (comboEntry.visibleOptions.length) {
          var nextIndex = comboEntry.activeIndex;
          if (nextIndex < 0) nextIndex = e.key === "ArrowDown" ? 0 : comboEntry.visibleOptions.length - 1;
          else nextIndex += e.key === "ArrowDown" ? 1 : -1;
          setActiveComboOption(nextIndex);
        }
        return true;
      }
      if (e.key === "Enter" && isOpen) {
        var typed = comboInput.value.toLowerCase();
        var exactIndex = comboEntry.visibleOptions.findIndex(function (option) {
          return option.label.toLowerCase() === typed;
        });
        var targetIndex = comboEntry.activeIndex >= 0 ? comboEntry.activeIndex : exactIndex;
        if (targetIndex < 0 && comboEntry.visibleOptions.length) targetIndex = 0;
        if (targetIndex >= 0) {
          e.preventDefault();
          e.stopPropagation();
          chooseComboOption(targetIndex);
          return true;
        }
      }
      return false;
    };

    comboInput.addEventListener("focus", function () {
      openCombo("");
    });
    comboInput.addEventListener("input", function () {
      comboEntry.value = null;
      openCombo(comboInput.value);
    });
    comboInput.addEventListener("blur", function () {
      setTimeout(function () {
        closeCombo();
        var typed = comboInput.value.toLowerCase();
        var exact = comboOptions.find(function (o) {
          return o.label.toLowerCase() === typed && (!comboEntry.group || !o.group || o.group === comboEntry.group);
        });
        if (exact) {
          comboEntry.value = exact.value;
          comboInput.value = exact.label;
        } else if (comboEntry.value) {
          var cur = comboOptions.find(function (o) {
            return o.value === comboEntry.value;
          });
          if (cur) comboInput.value = cur.label;
        } else if (!field.allowCustom) {
          comboInput.value = "";
        }
        notifyChange();
      }, 150);
    });

    if (field.defaultValue != null) {
      var defOpt = comboOptions.find(function (o) {
        return o.value === String(field.defaultValue);
      });
      if (defOpt) {
        comboEntry.value = defOpt.value;
        comboEntry.group = defOpt.group;
        comboInput.value = defOpt.label;
      }
    }
    lastNotified = comboEntry.value;

    comboEntry.applyGroupFilter = function (groupValue) {
      comboEntry.group = groupValue || null;
      if (comboEntry.value) {
        var cur = comboOptions.find(function (o) {
          return o.value === comboEntry.value;
        });
        if (cur && cur.group && comboEntry.group && cur.group !== comboEntry.group) {
          comboEntry.value = null;
          comboInput.value = "";
        }
      }
      if (comboList.classList.contains("open")) renderCombo(comboInput.value);
    };

    comboEntry.getValue = function () {
      if (comboEntry.value) return comboEntry.value;
      var typed = comboInput.value.toLowerCase();
      var exact = comboOptions.find(function (o) {
        return o.label.toLowerCase() === typed && (!comboEntry.group || !o.group || o.group === comboEntry.group);
      });
      // allowCustom: free text (e.g. a *wildcard* pattern) is returned as-is.
      return exact ? exact.value : field.allowCustom ? comboInput.value.trim() : "";
    };

    comboEntry.element = comboWrap;
    return comboEntry;
  }

  function isEditable(el) {
    if (!el) return false;
    if (el.tagName === "TEXTAREA") return !el.readOnly && !el.disabled;
    if (el.tagName === "INPUT") return !el.readOnly && !el.disabled && /^(text|search|url|email|tel|password|number|)$/i.test(el.type || "");
    return false;
  }

  function insertText(el, text) {
    if (!text) return;
    el.focus();
    var done = false;
    try {
      done = document.execCommand("insertText", false, text);
    } catch (e) {
      done = false;
    }
    if (done) return;
    try {
      el.setRangeText(text, el.selectionStart, el.selectionEnd, "end");
    } catch (e) {
      el.value += text;
    }
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }

  // Host pages (Dynamics) have global keyboard/clipboard handlers. Events from the shadow
  // root reach them retargeted to the host div, so they treat Ctrl+V as a paste outside
  // an editable field and cancel it. Keep those events inside the dialog, and if a
  // capture-phase page handler already cancelled the paste, insert the text ourselves.
  function isolateEditingEvents(scope) {
    ["keydown", "keypress", "keyup", "copy", "cut", "beforeinput", "input"].forEach(function (type) {
      scope.addEventListener(type, function (e) {
        e.stopPropagation();
      });
    });
    scope.addEventListener("paste", function (e) {
      e.stopPropagation();
      var target = (e.composedPath && e.composedPath()[0]) || e.target;
      if (!e.defaultPrevented || !isEditable(target) || !e.clipboardData) return;
      insertText(target, e.clipboardData.getData("text/plain"));
    });
    scope.addEventListener("keydown", function (e) {
      var target = (e.composedPath && e.composedPath()[0]) || e.target;
      var isPaste = (e.ctrlKey || e.metaKey) && !e.altKey && (e.key === "v" || e.key === "V");
      if (!isPaste || !e.defaultPrevented || !isEditable(target)) return;
      if (!navigator.clipboard || !navigator.clipboard.readText) return;
      navigator.clipboard.readText().then(
        function (text) {
          insertText(target, text);
        },
        function () {
          /* clipboard read denied */
        }
      );
    });
  }

  function open(config) {
    var host = document.createElement("div");
    host.setAttribute("data-pa-modal-host", "");
    // all:initial stops inherited page styles (font, color, line-height) reaching the dialog.
    host.style.cssText = "all:initial;position:fixed;inset:0;z-index:" + Z + ";";
    var root = null;
    try {
      root = host.attachShadow ? host.attachShadow({ mode: "open" }) : null;
    } catch (e) {
      root = null;
    }
    if (root) attachShadowStyles(root);
    else ensureStyles();
    isolateEditingEvents(root || host);

    return new Promise(function (resolve) {
      var cancelValue =
        config.type === "prompt" || config.type === "select" || config.type === "form" ? null : config.type === "confirm" ? false : undefined;

      var overlay = document.createElement("div");
      overlay.className = "pa-modal-overlay";

      var modal = document.createElement("div");
      modal.className = "pa-modal";
      if (config.multiline) modal.className += " pa-modal-wide";

      var header = document.createElement("div");
      header.className = "pa-modal-header";
      var headerTitle = document.createElement("span");
      headerTitle.className = "pa-modal-title";
      headerTitle.textContent = config.title || "Power Apps Shortcuts";
      header.appendChild(headerTitle);
      if (config.type !== "alert") {
        var closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "pa-modal-close";
        closeBtn.title = "Close";
        closeBtn.setAttribute("aria-label", "Close");
        closeBtn.innerHTML = "&times;";
        closeBtn.addEventListener("click", function () {
          cleanup(cancelValue);
        });
        header.appendChild(closeBtn);
      }

      var body = document.createElement("div");
      body.className = "pa-modal-body";
      body.textContent = config.message != null ? String(config.message) : "";

      var input = null;
      if (config.type === "prompt") {
        if (config.multiline) {
          var textareaWrap = document.createElement("div");
          textareaWrap.className = "pa-modal-textarea-wrap";
          body.appendChild(textareaWrap);
          var copyIconBtn = null;
          if (config.copyBtn) {
            copyIconBtn = document.createElement("button");
            copyIconBtn.type = "button";
            copyIconBtn.className = "pa-modal-copy-icon";
            copyIconBtn.title = "Copy to clipboard";
            copyIconBtn.innerHTML =
              '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>';
            textareaWrap.appendChild(copyIconBtn);
          }
          input = document.createElement("textarea");
          input.className = "pa-modal-textarea";
          input.rows = config.rows || 10;
          input.value = config.defaultValue != null ? String(config.defaultValue) : "";
          if (config.placeholder) input.placeholder = config.placeholder;
          if (config.readonly) input.readOnly = true;
          textareaWrap.appendChild(input);
          if (copyIconBtn) {
            copyIconBtn.addEventListener("click", function () {
              navigator.clipboard.writeText(input.value);
              copyIconBtn.classList.add("copied");
              setTimeout(function () {
                copyIconBtn.classList.remove("copied");
              }, 1200);
            });
          }
          var hint = document.createElement("div");
          hint.className = "pa-modal-hint";
          hint.textContent = config.readonly
            ? "Drag the bottom-right corner to resize"
            : "Drag the bottom-right corner to resize • Ctrl+Enter to submit";
          body.appendChild(hint);
        } else {
          input = document.createElement("input");
          input.className = "pa-modal-input";
          input.type = "text";
          input.value = config.defaultValue != null ? String(config.defaultValue) : "";
          if (config.placeholder) input.placeholder = config.placeholder;
          if (config.readonly) input.readOnly = true;
          body.appendChild(input);
        }
      }

      var optionInputs = [];
      var selectInput = null;
      if (config.type === "select") {
        var list = document.createElement("div");
        list.className = "pa-modal-options";

        var selectAllCb = null;
        if (config.selectAll !== false && (config.options || []).length > 1) {
          var selectAllLabel = document.createElement("label");
          selectAllLabel.className = "pa-modal-option pa-modal-option-all";
          selectAllCb = document.createElement("input");
          selectAllCb.type = "checkbox";
          var selectAllSpan = document.createElement("span");
          selectAllSpan.textContent = "Select all";
          selectAllLabel.appendChild(selectAllCb);
          selectAllLabel.appendChild(selectAllSpan);
          list.appendChild(selectAllLabel);
        }

        var syncSelectAll = function () {
          if (!selectAllCb) return;
          var total = optionInputs.length;
          var checkedCount = optionInputs.filter(function (o) {
            return o.input.checked;
          }).length;
          selectAllCb.checked = checkedCount === total;
          selectAllCb.indeterminate = checkedCount > 0 && checkedCount < total;
        };

        (config.options || []).forEach(function (opt) {
          var label = document.createElement("label");
          label.className = "pa-modal-option";
          var cb = document.createElement("input");
          cb.type = "checkbox";
          cb.checked = opt.checked !== false;
          var span = document.createElement("span");
          span.textContent = opt.label != null ? String(opt.label) : String(opt.value);
          label.appendChild(cb);
          label.appendChild(span);
          list.appendChild(label);
          optionInputs.push({ value: opt.value, input: cb });
          cb.addEventListener("change", syncSelectAll);
        });

        if (selectAllCb) {
          selectAllCb.addEventListener("change", function () {
            optionInputs.forEach(function (o) {
              o.input.checked = selectAllCb.checked;
            });
          });
          syncSelectAll();
        }

        body.appendChild(list);

        if (config.input) {
          if (config.input.label) {
            var fieldLabel = document.createElement("label");
            fieldLabel.className = "pa-modal-field-label";
            fieldLabel.textContent = String(config.input.label);
            body.appendChild(fieldLabel);
          }
          selectInput = document.createElement("input");
          selectInput.className = "pa-modal-input";
          selectInput.type = "text";
          selectInput.value = config.input.defaultValue != null ? String(config.input.defaultValue) : "";
          if (config.input.placeholder) selectInput.placeholder = config.input.placeholder;
          body.appendChild(selectInput);
        }
      }

      var formInputs = [];
      if (config.type === "form") {
        var toggleRules = [];
        (config.fields || []).forEach(function (field) {
          if (field.type === "checkbox") {
            var wrap = document.createElement("label");
            wrap.className = "pa-modal-option";
            wrap.style.marginTop = "12px";
            var cbInput = document.createElement("input");
            cbInput.type = "checkbox";
            cbInput.checked = field.defaultValue === true;
            var cbSpan = document.createElement("span");
            cbSpan.textContent = field.label != null ? String(field.label) : "";
            wrap.appendChild(cbInput);
            wrap.appendChild(cbSpan);
            body.appendChild(wrap);
            formInputs.push({ name: field.name, input: cbInput, type: "checkbox" });
            if (field.disables) toggleRules.push({ input: cbInput, disables: field.disables });
            return;
          }

          var lbl = null;
          if (field.label) {
            lbl = document.createElement("label");
            lbl.className = "pa-modal-field-label";
            lbl.textContent = String(field.label);
            body.appendChild(lbl);
          }

          if (field.type === "combobox") {
            var comboEntry = createCombobox(field, overlay);
            comboEntry.label = lbl;
            body.appendChild(comboEntry.element);
            formInputs.push(comboEntry);
            return;
          }

          var fInput;
          if (field.type === "select") {
            fInput = document.createElement("select");
            fInput.className = "pa-modal-input pa-modal-select";
            (field.options || []).forEach(function (opt) {
              var val = opt && opt.value !== undefined ? opt.value : opt;
              var lab = opt && opt.label !== undefined ? opt.label : String(val);
              var o = document.createElement("option");
              o.value = val;
              o.textContent = lab;
              if (opt && opt.group !== undefined) o.setAttribute("data-group", String(opt.group));
              fInput.appendChild(o);
            });
            if (field.defaultValue != null) fInput.value = String(field.defaultValue);
          } else {
            fInput = document.createElement("input");
            fInput.className = "pa-modal-input";
            fInput.type = field.inputType || "text";
            fInput.value = field.defaultValue != null ? String(field.defaultValue) : "";
            if (field.placeholder) fInput.placeholder = field.placeholder;
          }
          body.appendChild(fInput);
          formInputs.push({ name: field.name, input: fInput, label: lbl, field: field });
        });

        // Wire checkbox fields that disable other fields when checked
        if (toggleRules.length > 0) {
          var byName = {};
          formInputs.forEach(function (f) {
            byName[f.name] = f;
          });
          toggleRules.forEach(function (rule) {
            var apply = function () {
              rule.disables.forEach(function (n) {
                var target = byName[n];
                if (!target) return;
                target.input.disabled = rule.input.checked;
                target.input.style.opacity = rule.input.checked ? "0.5" : "";
                if (target.label) target.label.style.opacity = rule.input.checked ? "0.5" : "";
              });
            };
            rule.input.addEventListener("change", apply);
            apply();
          });
        }

        // Wire select fields that filter their options based on another field's value
        var byNameFilter = {};
        formInputs.forEach(function (f) {
          byNameFilter[f.name] = f;
        });
        formInputs.forEach(function (f) {
          if (!f.field || !f.field.filterBy) return;
          var source = byNameFilter[f.field.filterBy];
          if (!source) return;
          var applyFilter = function () {
            if (typeof f.applyGroupFilter === "function") {
              f.applyGroupFilter(source.input.value);
              return;
            }
            var current = source.input.value;
            var opts = f.input.options;
            var firstVisible = null;
            for (var oi = 0; oi < opts.length; oi++) {
              var optEl = opts[oi];
              var grp = optEl.getAttribute("data-group");
              var visible = !grp || grp === current;
              optEl.hidden = !visible;
              optEl.disabled = !visible;
              if (visible && firstVisible === null) firstVisible = optEl.value;
            }
            var selectedOpt = f.input.options[f.input.selectedIndex];
            if ((!selectedOpt || selectedOpt.hidden) && firstVisible !== null) {
              f.input.value = firstVisible;
            }
          };
          source.input.addEventListener("change", applyFilter);
          applyFilter();
        });
      }

      var footer = document.createElement("div");
      footer.className = "pa-modal-footer";

      function cleanup(result) {
        document.removeEventListener("keydown", onKey, true);
        host.remove();
        resolve(result);
      }

      if (config.type === "prompt" && config.formatXml && input) {
        var formatBtn = document.createElement("button");
        formatBtn.className = "pa-modal-btn pa-modal-btn-secondary";
        formatBtn.textContent = "Format";
        formatBtn.style.marginRight = "auto";
        formatBtn.addEventListener("click", function () {
          input.value = formatXml(input.value);
          input.focus();
        });
        footer.appendChild(formatBtn);
      }

      if (config.type !== "alert") {
        var cancelBtn = document.createElement("button");
        cancelBtn.className = "pa-modal-btn pa-modal-btn-secondary";
        cancelBtn.textContent = config.cancelText || "Cancel";
        cancelBtn.addEventListener("click", function () {
          cleanup(cancelValue);
        });
        footer.appendChild(cancelBtn);
      }

      var okBtn = document.createElement("button");
      okBtn.className = "pa-modal-btn pa-modal-btn-primary";
      okBtn.textContent = config.okText || "OK";
      okBtn.addEventListener("click", function () {
        if (config.type === "prompt") cleanup(input.value);
        else if (config.type === "confirm") cleanup(true);
        else if (config.type === "select") {
          var selected = optionInputs
            .filter(function (o) {
              return o.input.checked;
            })
            .map(function (o) {
              return o.value;
            });
          if (selectInput) cleanup({ selected: selected, value: selectInput.value });
          else cleanup(selected);
        } else if (config.type === "form") {
          var values = {};
          formInputs.forEach(function (f) {
            if (f.type === "checkbox") values[f.name] = f.input.checked;
            else if (f.type === "combobox") values[f.name] = f.getValue();
            else values[f.name] = f.input.value;
          });
          cleanup(values);
        } else cleanup(undefined);
      });
      footer.appendChild(okBtn);

      function onKey(e) {
        // Inside the shadow root e.target is retargeted to the host; the real element is first in the path.
        var target = (e.composedPath && e.composedPath()[0]) || e.target;
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          cleanup(cancelValue);
        } else if (e.key === "Enter") {
          var focusedCombo = formInputs.find(function (field) {
            return field.type === "combobox" && field.input === target;
          });
          if (focusedCombo && focusedCombo.handleKeyDown(e)) return;
          // In a multiline textarea, plain Enter inserts a newline; require Ctrl/Cmd+Enter to submit.
          var inTextarea = target && target.tagName === "TEXTAREA";
          if (inTextarea && !(e.ctrlKey || e.metaKey)) return;
          e.preventDefault();
          e.stopPropagation();
          okBtn.click();
        } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          var focusedCombo = formInputs.find(function (field) {
            return field.type === "combobox" && field.input === target;
          });
          if (focusedCombo) focusedCombo.handleKeyDown(e);
        }
      }
      document.addEventListener("keydown", onKey, true);

      modal.appendChild(header);
      modal.appendChild(body);
      modal.appendChild(footer);
      overlay.appendChild(modal);
      (root || host).appendChild(overlay);
      (document.body || document.documentElement).appendChild(host);

      if (input) {
        input.focus();
        input.select();
      } else if (selectInput) {
        selectInput.focus();
        selectInput.select();
      } else if (formInputs.length > 0) {
        formInputs[0].input.focus();
        if (formInputs[0].input.select) formInputs[0].input.select();
      } else {
        okBtn.focus();
      }
    });
  }

  window.paModal = {
    __isPaModal: true,
    __rev: PA_MODAL_REV,
    alert: function (message, opts) {
      return open(Object.assign({ type: "alert", message: message }, opts || {}));
    },
    confirm: function (message, opts) {
      return open(Object.assign({ type: "confirm", message: message }, opts || {}));
    },
    prompt: function (message, defaultValue, opts) {
      return open(Object.assign({ type: "prompt", message: message, defaultValue: defaultValue }, opts || {}));
    },
    select: function (message, options, opts) {
      return open(Object.assign({ type: "select", message: message, options: options }, opts || {}));
    },
    form: function (message, fields, opts) {
      return open(Object.assign({ type: "form", message: message, fields: fields }, opts || {}));
    },
    // Standalone searchable dropdown with the same look as paModal.form comboboxes.
    // field: { options, defaultValue, placeholder, allowCustom, onChange(value) }. Returns { element, input, getValue }.
    combobox: function (field, listHost) {
      ensureStyles();
      var entry = createCombobox(field || {}, listHost || document.body);
      entry.input.addEventListener("keydown", function (e) {
        if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter") entry.handleKeyDown(e);
      });
      return entry;
    },
  };
})();
