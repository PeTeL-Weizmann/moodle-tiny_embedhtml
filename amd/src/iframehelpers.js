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
 * Shared iframe URL helpers for tiny_embedhtml (no modal dependencies).
 *
 * @module      tiny_embedhtml/iframehelpers
 * @copyright   2025 Nadav Kavalerchik <nadav.kavalerchik@weizmann.ac.il>
 * @license     http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

/** @type {string} Sandbox without allow-same-origin (isolates embedded HTML from parent). */
const EMBED_IFRAME_SANDBOX = 'allow-scripts allow-popups allow-forms allow-same-origin';

/**
 * @param {string} value
 * @returns {string}
 */
export const escapeAttr = (value) => String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;');

/**
 * Whether a URL is an allowed embed source on this site.
 *
 * @param {string} url
 * @returns {boolean}
 */
export const isAllowedEmbedUrl = (url) => {
    if (!url) {
        return false;
    }
    try {
        const parsed = new URL(url, window.location.origin);
        if (parsed.origin !== window.location.origin) {
            return false;
        }
        const path = parsed.pathname;
        return path.includes('/serve_draft.php') ||
            path.includes('/draftfile.php') ||
            path.includes('/pluginfile.php');
    } catch (unused) {
        return false;
    }
};

/**
 * @param {string} attrs
 * @param {string} name
 * @returns {string}
 */
const getIframeTagAttr = (attrs, name) => {
    const match = attrs.match(new RegExp(`\\s${name}="([^"]*)"`, 'i'));
    if (!match) {
        return '';
    }
    return match[1].replace(/&amp;/g, '&');
};

/**
 * @param {string} url
 * @returns {string}
 */
const filenameFromUrl = (url) => {
    if (!url) {
        return '';
    }
    if (url.includes('serve_draft.php')) {
        try {
            const file = new URL(url, window.location.origin).searchParams.get('file');
            if (file) {
                return file;
            }
        } catch (unused) {
            // Continue.
        }
    }
    try {
        const parts = new URL(url, window.location.origin).pathname.split('/').filter(Boolean);
        const last = parts[parts.length - 1];
        if (last && (last.endsWith('.html') || last.endsWith('.htm'))) {
            return decodeURIComponent(last);
        }
    } catch (unused) {
        const draftmatch = url.match(/\/draft\/\d+\/([^?#]+)/);
        if (draftmatch) {
            return decodeURIComponent(draftmatch[1]);
        }
        const pluginmatch = url.match(/\/pluginfile\.php\/[^?#]+\/([^?#]+\.html?)/i);
        if (pluginmatch) {
            return decodeURIComponent(pluginmatch[1]);
        }
    }
    return '';
};

/**
 * @param {string} url
 * @param {number} draftitemid
 * @returns {string}
 */
const updateDraftfileItemid = (url, draftitemid) => {
    if (!url || !draftitemid || !url.includes('draftfile.php')) {
        return url;
    }
    try {
        const parsed = new URL(url, window.location.origin);
        const parts = parsed.pathname.split('/');
        const draftindex = parts.indexOf('draft');
        if (draftindex !== -1 && parts.length > draftindex + 1) {
            parts[draftindex + 1] = String(draftitemid);
            parsed.pathname = parts.join('/');
            return parsed.toString();
        }
    } catch (unused) {
        return url.replace(/(\/draft\/)(\d+)(\/)/, `$1${draftitemid}$3`);
    }
    return url;
};

/**
 * @param {string} attrs
 * @returns {boolean}
 */
const isEmbedIframeAttrs = (attrs) => {
    if (attrs.includes('data-preview-src') || attrs.includes('data-draft-src') ||
        attrs.includes('data-embed-filename') || attrs.includes('tiny_embedhtml')) {
        return true;
    }
    return /src="[^"]*(?:draftfile\.php|pluginfile\.php|serve_draft\.php)[^"]*"/i.test(attrs);
};

/**
 * Rewrite iframe HTML before TinyMCE parses it (stops draftfile.php download on edit page load).
 *
 * @param {string} content
 * @param {number|null} draftitemid
 * @returns {string}
 */
export const prepareContentForEdit = (content, draftitemid) => {
    if (!content || !content.includes('<iframe') || !draftitemid) {
        return content;
    }

    return content.replace(/<iframe\b([^>]*?)(?:\/)?>(?:\s*<\/iframe>)?/gi, (fullMatch, attrs) => {
        if (!isEmbedIframeAttrs(attrs)) {
            return fullMatch;
        }

        const src = getIframeTagAttr(attrs, 'src');
        let draftsrc = getIframeTagAttr(attrs, 'data-draft-src');
        if (!draftsrc && src.includes('draftfile.php')) {
            draftsrc = src;
        }
        if (draftsrc) {
            draftsrc = updateDraftfileItemid(draftsrc, draftitemid);
        }

        const filename = getIframeTagAttr(attrs, 'data-embed-filename') || filenameFromUrl(draftsrc || src);
        if (!filename) {
            return fullMatch;
        }

        let previewurl = buildServeDraftUrl(draftitemid, filename);
        if (!previewurl && src.includes('pluginfile.php')) {
            try {
                const url = new URL(src, window.location.origin);
                url.searchParams.set('forcedownload', '0');
                previewurl = url.toString();
            } catch (unused) {
                return fullMatch;
            }
        }
        if (!previewurl || !isAllowedEmbedUrl(previewurl)) {
            return fullMatch;
        }
        if (draftsrc && !isAllowedEmbedUrl(draftsrc)) {
            return fullMatch;
        }

        const width = getIframeTagAttr(attrs, 'width');
        const height = getIframeTagAttr(attrs, 'height');
        const className = getIframeTagAttr(attrs, 'class');

        return buildEmbedIframeTag(draftsrc, previewurl, width, height, filename, className);
    });
};

/**
 * Whether a live iframe element belongs to this plugin.
 *
 * @param {HTMLIFrameElement} iframe
 * @returns {boolean}
 */
export const isEmbedLikeIframe = (iframe) => {
    if (!iframe || iframe.nodeName !== 'IFRAME') {
        return false;
    }
    if (iframe.hasAttribute('data-preview-src') || iframe.hasAttribute('data-draft-src') ||
        iframe.hasAttribute('data-embed-filename')) {
        return true;
    }
    const src = iframe.getAttribute('src') || '';
    return src.includes('draftfile.php') || src.includes('serve_draft.php') ||
        (src.includes('pluginfile.php') && /\.html?/i.test(src));
};

/**
 * @param {Node} node
 * @returns {boolean}
 */
export const isEmbedHtmlNode = (node) => {
    if (!node) {
        return false;
    }
    if (node.nodeName === 'FIGURE' && node.classList?.contains('embedhtml')) {
        return true;
    }
    return node.nodeName === 'IFRAME' && isEmbedLikeIframe(node);
};

/**
 * Whether the current selection is on (or only inside) an embed HTML figure.
 *
 * @param {import('tinymce').Editor} editor
 * @returns {boolean}
 */
export const isEmbedHtmlSelection = (editor) => {
    const node = editor.selection.getNode();
    if (isEmbedHtmlNode(node)) {
        return true;
    }
    if (editor.dom.getParent(node, 'figure.embedhtml')) {
        return true;
    }

    const rng = editor.selection.getRng();
    if (!rng) {
        return false;
    }

    const startFigure = editor.dom.getParent(rng.startContainer, 'figure.embedhtml');
    const endFigure = editor.dom.getParent(rng.endContainer, 'figure.embedhtml');
    if (!startFigure || !endFigure) {
        return false;
    }

    return startFigure === endFigure;
};

/**
 * Prevent Moodle quickbars textselection from opening on embed HTML (same idea as images).
 *
 * @param {import('tinymce').Editor} editor
 */
export const patchTextSelectionQuickbar = (editor) => {
    const {contextToolbars} = editor.ui.registry.getAll();
    const spec = contextToolbars?.textselection;
    if (!spec || typeof spec.predicate !== 'function' || spec.__embedhtmlPatched) {
        return;
    }

    const originalPredicate = spec.predicate;
    spec.predicate = (node) => {
        if (isEmbedHtmlSelection(editor)) {
            return false;
        }
        return originalPredicate(node);
    };
    spec.__embedhtmlPatched = true;
};

/**
 * Extract embed HTML filename from iframe attributes / URLs.
 *
 * @param {HTMLIFrameElement} iframe
 * @returns {string}
 */
export const getEmbedFilenameFromIframe = (iframe) => {
    const explicit = iframe.getAttribute('data-embed-filename');
    if (explicit) {
        return explicit;
    }

    const sources = [
        iframe.getAttribute('data-draft-src'),
        iframe.getAttribute('data-preview-src'),
        iframe.getAttribute('src'),
    ].filter(Boolean);

    for (const source of sources) {
        if (source.includes('serve_draft.php')) {
            try {
                const file = new URL(source, window.location.origin).searchParams.get('file');
                if (file) {
                    return file;
                }
            } catch (unused) {
                // Continue.
            }
        }

        try {
            const parts = new URL(source, window.location.origin).pathname.split('/').filter(Boolean);
            const last = parts[parts.length - 1];
            if (last && (last.endsWith('.html') || last.endsWith('.htm'))) {
                return decodeURIComponent(last);
            }
        } catch (unused) {
            const draftmatch = source.match(/\/draft\/\d+\/([^?#]+)/);
            if (draftmatch) {
                return decodeURIComponent(draftmatch[1]);
            }
        }
    }

    return '';
};

/**
 * Build a sandboxed iframe tag for embed HTML.
 *
 * @param {string} drafturl draftfile.php URL (stored in data-draft-src).
 * @param {string} previewurl serve_draft.php or pluginfile preview URL (src).
 * @param {string} width
 * @param {string} height
 * @param {string} filename
 * @param {string} [className]
 * @returns {string}
 */
export const buildEmbedIframeTag = (drafturl, previewurl, width, height, filename, className = '') => {
    if (!isAllowedEmbedUrl(previewurl)) {
        return '';
    }
    if (drafturl && !isAllowedEmbedUrl(drafturl)) {
        return '';
    }

    const safefilename = filename ? String(filename) : '';

    let tag = '<iframe';
    if (className) {
        tag += ` class="${escapeAttr(className)}"`;
    }
    tag += ` src="${escapeAttr(previewurl)}"`;
    tag += ` data-preview-src="${escapeAttr(previewurl)}"`;
    if (drafturl) {
        tag += ` data-draft-src="${escapeAttr(drafturl)}"`;
    }
    if (safefilename) {
        tag += ` data-embed-filename="${escapeAttr(safefilename)}"`;
    }
    if (width) {
        tag += ` width="${escapeAttr(width)}"`;
    }
    if (height) {
        tag += ` height="${escapeAttr(height)}"`;
    }
    tag += ` sandbox="${EMBED_IFRAME_SANDBOX}"`;
    tag += ' frameborder="0"></iframe>';

    return tag;
};

/**
 * Build serve_draft.php preview URL with itemid, file, and sesskey.
 *
 * @param {number} draftitemid
 * @param {string} filename
 * @returns {string}
 */
export const buildServeDraftUrl = (draftitemid, filename) => {
    if (!draftitemid || !filename) {
        return '';
    }

    const params = new URLSearchParams({
        itemid: String(draftitemid),
        file: filename,
        sesskey: M.cfg.sesskey,
    });

    return `${M.cfg.wwwroot}/lib/editor/tiny/plugins/embedhtml/serve_draft.php?${params.toString()}`;
};

/**
 * Add a transparent click-capture layer over each embed (legacy content may lack it).
 *
 * @param {import('tinymce').Editor} editor
 */
export const ensureEmbedShims = (editor) => {
    editor.dom.select('figure.embedhtml').forEach((figure) => {
        if (figure.querySelector('.embedhtml-shim')) {
            return;
        }
        const shim = editor.dom.create('span', {
            'class': 'embedhtml-shim',
            'aria-hidden': 'true',
        });
        const iframe = figure.querySelector('iframe');
        if (iframe) {
            figure.insertBefore(shim, iframe);
        } else {
            figure.appendChild(shim);
        }
    });
};

/**
 * Resolve the iframe preview URL for the current draft area.
 *
 * @param {HTMLIFrameElement} iframe
 * @param {number|null} draftitemid
 * @returns {string}
 */
export const resolvePreviewDisplayUrl = (iframe, draftitemid) => {
    if (!draftitemid) {
        return '';
    }

    const filename = getEmbedFilenameFromIframe(iframe);
    if (!filename) {
        return '';
    }

    return buildServeDraftUrl(draftitemid, filename);
};
