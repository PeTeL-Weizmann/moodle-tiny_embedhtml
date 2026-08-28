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
 * Embed HTML modal UI (insert / update dimensions / replace file).
 *
 * Editor preview uses serve_draft.php in src (inline HTML). draftfile.php is stored
 * in data-draft-src only; BeforeGetContent copies it into src on save for Moodle.
 *
 * @module      tiny_embedhtml/embedhtml
 * @copyright   2025 Nadav Kavalerchik <nadav.kavalerchik@weizmann.ac.il>
 * @license     http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

import { get_string as getString } from "core/str";
import { getDraftItemId } from "editor_tiny/options";
import * as ModalEvents from "core/modal_events";
import { component } from "./common";
import EmbedhtmlModal from "./embedhtmlmodal";
import Selectors from "./selectors";
import {
  buildEmbedIframeTag,
  buildServeDraftUrl,
  getEmbedFilenameFromIframe,
} from "./iframehelpers";

const DEFAULT_WIDTH = "100%";
const DEFAULT_HEIGHT = "400";

const isValidDimension = (value) => {
  const trimmed = String(value).trim();
  if (trimmed === "") {
    return false;
  }
  if (/\d+%/.test(trimmed)) {
    return true;
  }
  const numeric = parseInt(trimmed, 10);
  return !isNaN(numeric) && numeric > 0;
};

export default class EmbedHtml {
  /**
   * @param {import('tinymce').Editor} editor
   */
  constructor(editor) {
    this.editor = editor;
    this.currentModal = null;
    this.root = null;
    this.selectedIframe = null;
  }

  /**
   * @returns {HTMLIFrameElement|null}
   */
  getSelectedIframe() {
    const node = this.editor.selection.getNode();
    if (!node) {
      return null;
    }
    if (
      node.nodeName === "IFRAME" &&
      (node.hasAttribute("data-preview-src") ||
        node.hasAttribute("data-embed-filename"))
    ) {
      return node;
    }
    if (node.nodeName === "FIGURE" && node.classList.contains("embedhtml")) {
      return node.querySelector(
        "iframe[data-preview-src], iframe[data-embed-filename]",
      );
    }
    return this.editor.dom.getParent(
      node,
      "iframe[data-preview-src], iframe[data-embed-filename]",
    );
  }

  async displayDialogue() {
    if (!this.selectedIframe) {
      this.selectedIframe = this.getSelectedIframe();
    }

    const templateContext = {
      elementid: this.editor.id,
      isupdate: !!this.selectedIframe,
      width: DEFAULT_WIDTH,
      height: DEFAULT_HEIGHT,
      filename: "",
      dimensionshelpicon: {
        text: await getString("dimensions_help", component),
      },
    };

    if (this.selectedIframe) {
      templateContext.width =
        this.selectedIframe.getAttribute("width") || DEFAULT_WIDTH;
      templateContext.height =
        this.selectedIframe.getAttribute("height") || DEFAULT_HEIGHT;
      templateContext.filename = this.getDisplayName(this.selectedIframe);
    }

    this.currentModal = await EmbedhtmlModal.create({ templateContext });
    const modalRoot = this.currentModal.getRoot()[0];
    this.root = modalRoot.querySelector(".tiny_embedhtml_form") || modalRoot;

    this.currentModal.getRoot().on(ModalEvents.save, (e) => this.handleSave(e));
    this.currentModal.getRoot().on(ModalEvents.hidden, () => {
      this.currentModal.destroy();
    });
  }

  /**
   * @param {Event} e
   */
  async handleSave(e) {
    e.preventDefault();

    const widthInput = this.root.querySelector(Selectors.elements.width);
    const heightInput = this.root.querySelector(Selectors.elements.height);
    const width = widthInput.value.trim();
    const height = heightInput.value.trim();

    if (!isValidDimension(width) || !isValidDimension(height)) {
      this.showError(await getString("invaliddimensions", component));
      return;
    }

    this.hideError();

    const draftitemid = getDraftItemId(this.editor);
    if (!draftitemid) {
      this.showError(await getString("nodraftarea", component));
      return;
    }

    const fileInput = this.root.querySelector(Selectors.elements.file);
    const file = fileInput?.files?.[0];

    if (this.selectedIframe) {
      if (file) {
        await this.uploadAndUpdate(file, draftitemid, width, height);
      } else {
        this.editor.dom.setAttrib(this.selectedIframe, "width", width);
        this.editor.dom.setAttrib(this.selectedIframe, "height", height);
        this.currentModal.destroy();
      }
      return;
    }

    if (!file) {
      this.showError(await getString("nofile", component));
      return;
    }

    await this.uploadAndInsert(file, draftitemid, width, height);
  }

  /**
   * Build markup matching the original plugin (draftfile src + preview attribute).
   *
   * @param {string} drafturl
   * @param {string} previewurl
   * @param {string} width
   * @param {string} height
   * @param {string} filename
   * @returns {string}
   */
  buildEmbedMarkup(drafturl, previewurl, width, height, filename) {
    const iframe = buildEmbedIframeTag(
      drafturl,
      previewurl,
      width,
      height,
      filename,
    );
    if (!iframe) {
      return "";
    }
    return (
      '<figure class="embedhtml"><span class="embedhtml-shim" aria-hidden="true"></span>' +
      iframe +
      "</figure>"
    );
  }

  /**
   * @param {File} file
   * @param {number} draftitemid
   * @param {string} width
   * @param {string} height
   */
  async uploadAndInsert(file, draftitemid, width, height) {
    const result = await this.upload(file, draftitemid);
    if (!result?.url) {
      return;
    }

    const filename = result.filename || "";
    const previewurl =
      buildServeDraftUrl(draftitemid, filename) || result.previewUrl;
    const markup = this.buildEmbedMarkup(
      result.url,
      previewurl,
      width,
      height,
      filename,
    );
    if (!markup) {
      this.showError(await getString("uploaderror", component));
      return;
    }
    this.editor.insertContent(markup);
    this.currentModal.destroy();
  }

  /**
   * @param {File} file
   * @param {number} draftitemid
   * @param {string} width
   * @param {string} height
   */
  async uploadAndUpdate(file, draftitemid, width, height) {
    const iframe = this.selectedIframe;
    const oldfilename = getEmbedFilenameFromIframe(iframe);
    const result = await this.upload(file, draftitemid, oldfilename);
    if (!result?.url) {
      return;
    }

    const filename = result.filename || "";
    const previewurl =
      buildServeDraftUrl(draftitemid, filename) || result.previewUrl;

    this.editor.dom.setAttrib(iframe, "data-draft-src", result.url);
    this.editor.dom.setAttrib(iframe, "data-preview-src", previewurl);
    this.editor.dom.setAttrib(iframe, "data-embed-filename", filename);
    this.editor.dom.setAttrib(iframe, "width", width);
    this.editor.dom.setAttrib(iframe, "height", height);
    this.editor.dom.setAttrib(
      iframe,
      "sandbox",
      "allow-scripts allow-popups allow-forms",
    );
    this.editor.dom.setAttrib(iframe, "src", previewurl);
    iframe.src = previewurl;

    this.currentModal.destroy();
  }

  /**
   * @param {File} file
   * @param {number} draftitemid
   * @param {string} [oldfilename]
   * @returns {Promise<object>}
   */
  async upload(file, draftitemid, oldfilename = "") {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("sesskey", M.cfg.sesskey);
    formData.append("courseid", M.cfg.courseId);
    formData.append("draftitemid", draftitemid);
    if (oldfilename) {
      formData.append("oldfilename", oldfilename);
    }

    try {
      const response = await fetch(
        M.cfg.wwwroot + "/lib/editor/tiny/plugins/embedhtml/ajax.php",
        {
          method: "POST",
          body: formData,
          credentials: "same-origin",
        },
      );
      const result = await response.json();
      if (result.error) {
        this.showError(result.error);
        return null;
      }
      return result;
    } catch (err) {
      this.showError(await getString("uploaderror", component));
      return null;
    }
  }

  /**
   * @param {HTMLIFrameElement} iframe
   * @returns {string}
   */
  getDisplayName(iframe) {
    return getEmbedFilenameFromIframe(iframe);
  }

  /**
   * @param {string} message
   */
  showError(message) {
    const el = this.root.querySelector(Selectors.elements.error);
    if (!el) {
      return;
    }
    el.textContent = message;
    el.classList.remove("d-none");
  }

  hideError() {
    const el = this.root.querySelector(Selectors.elements.error);
    if (el) {
      el.classList.add("d-none");
    }
  }
}
