// This file is part of Moodle - https://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// Moodle is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with Moodle.  If not, see <https://www.gnu.org/licenses/>.

/**
 * Commands helper for the Moodle tiny_embedhtml plugin.
 *
 * @module      tiny_embedhtml/commands
 * @copyright   2025 Nadav Kavalerchik <nadav.kavalerchik@weizmann.ac.il>
 * @license     http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

import { getButtonImage } from "editor_tiny/utils";
import { get_string as getString } from "core/str";
import { getDraftItemId } from "editor_tiny/options";
import { getUserContextId, getPermissions } from "./options";
import {
  component,
  icon,
  buttonName,
  contextToolbarName,
  alignLeftButtonName,
  alignCenterButtonName,
  alignRightButtonName,
  alignToolbarGroupName,
} from "./common";
import EmbedHtml from "./embedhtml";
import {
  escapeAttr,
  isEmbedHtmlNode,
  isEmbedLikeIframe,
  ensureEmbedShims,
  patchTextSelectionQuickbar,
  prepareContentForEdit,
  resolvePreviewDisplayUrl,
} from "./iframehelpers";

/**
 * @param {string} tag
 * @returns {boolean}
 */
const isEmbedIframeTagForSave = (tag) =>
  tag.includes("data-draft-src") ||
  tag.includes("data-embed-filename") ||
  /src="[^"]*draftfile\.php/i.test(tag) ||
  /src="[^"]*serve_draft\.php/i.test(tag);

/**
 * @param {string} url
 * @returns {boolean}
 */
const isPersistentEmbedUrl = (url) =>
  url.includes("draftfile.php") || url.includes("pluginfile.php");

/**
 * @param {string} tag
 * @param {string} attribute
 * @returns {string}
 */
const getIframeTagAttribute = (tag, attribute) => {
  const match = tag.match(new RegExp(`\\s${attribute}=(["'])(.*?)\\1`, "i"));
  return match ? match[2].replace(/&amp;/g, "&") : "";
};

/**
 * Prepare embed HTML markup for Moodle form submission.
 *
 * @param {string} content
 * @param {number} usercontextid User context ID for reconstructing draftfile.php URLs.
 * @returns {string}
 */
const prepareContentForSave = (content, usercontextid) => {
  if (!content) {
    return content;
  }

  content = content.replace(
    /<span[^>]*\bembedhtml-shim\b[^>]*>\s*<\/span>/gi,
    "",
  );
  content = content.replace(/\sdata-preview-src=(["']).*?\1/gi, "");
  content = content.replace(/\sdata-mce-selected=(["']).*?\1/gi, "");

  return content.replace(/<iframe\b([^>]*)>/gi, (tag) => {
    if (!isEmbedIframeTagForSave(tag)) {
      return tag;
    }

    let draftsrc = getIframeTagAttribute(tag, "data-draft-src");
    if (!draftsrc || !isPersistentEmbedUrl(draftsrc)) {
      const src = getIframeTagAttribute(tag, "src");
      if (isPersistentEmbedUrl(src)) {
        draftsrc = src;
      }
    }

    // Fallback: reconstruct draftfile.php URL from serve_draft.php params.
    if (!draftsrc && usercontextid) {
      const src = getIframeTagAttribute(tag, "src");
      if (src.includes("serve_draft.php")) {
        try {
          const parsed = new URL(src, window.location.origin);
          const itemid = parsed.searchParams.get("itemid");
          const file = parsed.searchParams.get("file");
          if (itemid && file) {
            draftsrc = `${M.cfg.wwwroot}/draftfile.php/${usercontextid}/user/draft/${itemid}/${encodeURIComponent(file)}`;
          }
        } catch (unused) {
          // Cannot reconstruct draftfile URL — leave tag unchanged.
        }
      }
    }

    if (!draftsrc) {
      return tag;
    }

    const safesrc = escapeAttr(draftsrc);
    if (/\ssrc=(["']).*?\1/i.test(tag)) {
      return tag.replace(/\ssrc=(["']).*?\1/i, ` src="${safesrc}"`);
    }
    return tag.replace("<iframe", `<iframe src="${safesrc}"`);
  });
};

/**
 * @param {import('tinymce').Editor} editor
 * @returns {HTMLElement|null}
 */
const getSelectedEmbedFigure = (editor) => {
  const node = editor.selection.getNode();
  if (node?.nodeName === "FIGURE" && node.classList?.contains("embedhtml")) {
    return node;
  }
  return editor.dom.getParent(node, "figure.embedhtml");
};

/**
 * @param {import('tinymce').Editor} editor
 * @param {HTMLElement} figure
 */
const selectEmbedFigure = (editor, figure) => {
  editor.dom.select("[data-mce-selected]").forEach((selected) => {
    if (selected !== figure) {
      editor.dom.setAttrib(selected, "data-mce-selected", null);
    }
  });
  editor.selection.select(figure);
  editor.dom.setAttrib(figure, "data-mce-selected", "1");
};

/**
 * @param {import('tinymce').Editor} editor
 * @param {HTMLElement|null} lastEmbedFigure
 * @returns {HTMLElement|null}
 */
const getActiveEmbedFigure = (editor, lastEmbedFigure) => {
  const selected = getSelectedEmbedFigure(editor);
  if (selected) {
    return selected;
  }
  if (lastEmbedFigure && editor.getBody().contains(lastEmbedFigure)) {
    return lastEmbedFigure;
  }
  return null;
};

/**
 * @param {EventTarget|null} target
 * @returns {boolean}
 */
const isTinyUiTarget = (target) => {
  if (!target || !(target instanceof Element)) {
    return false;
  }
  return !!target.closest(
    ".tox-tinymce-aux, .tox-pop, .tox-dialog, .tox-toolbar",
  );
};

/**
 * @param {import('tinymce').Editor} editor
 * @param {Event} event
 * @returns {HTMLElement|null}
 */
const getEmbedFigureFromEvent = (editor, event) => {
  const target = event.target;
  if (!target || !(target instanceof Node)) {
    return null;
  }
  const body = editor.getBody();
  if (!body || !body.contains(target)) {
    return null;
  }
  return editor.dom.getParent(target, "figure.embedhtml", body);
};

/**
 * Get the setup function for the buttons.
 *
 * @returns {function} The registration function to call within the Plugin.add function.
 */
export const getSetup = async () => {
  const [
    buttonImage,
    buttonTitle,
    alignLeftTitle,
    alignCenterTitle,
    alignRightTitle,
  ] = await Promise.all([
    getButtonImage("icon", component),
    getString("pluginname", component),
    getString("tiny:align_left", "editor_tiny"),
    getString("tiny:align_center", "editor_tiny"),
    getString("tiny:align_right", "editor_tiny"),
  ]);

  return (editor) => {
    let lastEmbedFigure = null;

    const rememberEmbedFigure = (figure) => {
      lastEmbedFigure = figure;
      selectEmbedFigure(editor, figure);
      editor.nodeChanged();
    };

    const applyEmbedAlignment = (alignmentClass) => {
      const figure = getActiveEmbedFigure(editor, lastEmbedFigure);
      if (!figure) {
        return;
      }

      editor.undoManager.transact(() => {
        editor.dom.setAttrib(figure, "class", `embedhtml ${alignmentClass}`);
      });
      rememberEmbedFigure(figure);
    };

    const applyPreviewSrc = () => {
      const currentDraftItemId = getDraftItemId(editor);
      if (!currentDraftItemId) {
        return;
      }

      editor.dom.select("iframe").forEach((iframe) => {
        if (!isEmbedLikeIframe(iframe)) {
          return;
        }

        const src = iframe.getAttribute("src") || "";
        if (
          src.includes("draftfile.php") &&
          !iframe.getAttribute("data-draft-src")
        ) {
          editor.dom.setAttrib(iframe, "data-draft-src", src);
        }

        const displaySrc = resolvePreviewDisplayUrl(iframe, currentDraftItemId);
        if (!displaySrc) {
          return;
        }

        editor.dom.setAttrib(iframe, "data-preview-src", displaySrc);
        editor.dom.setAttrib(iframe, "src", displaySrc);
        iframe.src = displaySrc;
      });
    };

    const normaliseEmbedContent = () => {
      applyPreviewSrc();
      ensureEmbedShims(editor);
    };

    editor.on("BeforeSetContent", (e) => {
      if (e.content) {
        e.content = prepareContentForEdit(e.content, getDraftItemId(editor));
      }
    });

    editor.on("init", () => {
      patchTextSelectionQuickbar(editor);
      normaliseEmbedContent();
    });
    editor.on("PluginInit", (event) => {
      if (event.plugin === "quickbars") {
        patchTextSelectionQuickbar(editor);
      }
    });
    editor.on("SetContent", normaliseEmbedContent);

    editor.on("SaveContent", (e) => {
      e.content = prepareContentForSave(e.content, getUserContextId(editor));
    });

    editor.on(
      "mousedown",
      (event) => {
        if (isTinyUiTarget(event.target)) {
          return;
        }
        const figure = getEmbedFigureFromEvent(editor, event);
        if (!figure) {
          return;
        }
        event.preventDefault();
        rememberEmbedFigure(figure);
      },
      true,
    );

    const registerAlignButton = (name, alignmentClass, alignIcon, tooltip) => {
      editor.ui.registry.addToggleButton(name, {
        icon: alignIcon,
        tooltip,
        onAction: () => applyEmbedAlignment(alignmentClass),
        onSetup: (api) => {
          const updateActive = () => {
            const figure = getActiveEmbedFigure(editor, lastEmbedFigure);
            api.setActive(
              !!figure && figure.classList.contains(alignmentClass),
            );
          };
          editor.on("NodeChange", updateActive);
          return () => editor.off("NodeChange", updateActive);
        },
      });
    };

    registerAlignButton(
      alignLeftButtonName,
      "align-left",
      "align-left",
      alignLeftTitle,
    );
    registerAlignButton(
      alignCenterButtonName,
      "align-center",
      "align-center",
      alignCenterTitle,
    );
    registerAlignButton(
      alignRightButtonName,
      "align-right",
      "align-right",
      alignRightTitle,
    );

    const alignToolbarItems = [
      alignLeftButtonName,
      alignCenterButtonName,
      alignRightButtonName,
    ].join(" ");

    editor.ui.registry.addGroupToolbarButton(alignToolbarGroupName, {
      icon: "align-left",
      tooltip: buttonTitle,
      items: alignToolbarItems,
      onSetup: (api) => {
        const updateEnabled = () => {
          api.setEnabled(!!getActiveEmbedFigure(editor, lastEmbedFigure));
        };
        editor.on("NodeChange", updateEnabled);
        return () => editor.off("NodeChange", updateEnabled);
      },
    });

    const openDialogue = () => {
      const embedHtml = new EmbedHtml(editor);
      const activeFigure = getActiveEmbedFigure(editor, lastEmbedFigure);
      if (activeFigure) {
        embedHtml.selectedIframe = activeFigure.querySelector(
          "iframe[data-preview-src], iframe[data-embed-filename]",
        );
      }
      embedHtml.displayDialogue();
    };

    editor.ui.registry.addIcon(icon, buttonImage.html);
    editor.ui.registry.addButton(buttonName, {
      icon: icon,
      tooltip: buttonTitle,
      onAction: openDialogue,
      onSetup: (api) => {
        api.setEnabled(getPermissions(editor).filepicker === true);
        return () => {};
      },
    });
    editor.ui.registry.addMenuItem(buttonName, {
      icon: icon,
      text: buttonTitle,
      type: "menuitem",
      onAction: openDialogue,
      onSetup: (api) => {
        api.setEnabled(getPermissions(editor).filepicker === true);
        return () => {};
      },
    });

    const contextToolbarItems = `${alignToolbarItems} | ${buttonName}`;

    editor.ui.registry.addContextToolbar(contextToolbarName, {
      predicate: (node) =>
        isEmbedHtmlNode(node) ||
        !!editor.dom.getParent(node, "figure.embedhtml"),
      items: contextToolbarItems,
      position: "node",
      scope: "node",
    });

    editor.ui.registry.addContextMenu("embedhtmlcontext", {
      update: (element) => {
        if (!editor.dom.getParent(element, "figure.embedhtml")) {
          return "";
        }
        return contextToolbarItems;
      },
    });
  };
};
