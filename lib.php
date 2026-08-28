<?php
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
 * Plugin file serving callback.
 *
 * @package     tiny_embedhtml
 * @copyright   2025 Nadav Kavalerchik <nadav.kavalerchik@weizmann.ac.il>
 * @license     http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

defined('MOODLE_INTERNAL') || die();

/**
 * Get an iframe attribute value from a raw attribute string.
 *
 * @param string $attributes Raw iframe attributes.
 * @param string $name Attribute name.
 * @return string
 */
function tiny_embedhtml_get_iframe_attribute(string $attributes, string $name): string {
    $pattern = '~\s' . preg_quote($name, '~') . '\s*=\s*(["\'])(.*?)\1~is';
    if (!preg_match($pattern, $attributes, $matches)) {
        return '';
    }

    return html_entity_decode($matches[2], ENT_QUOTES | ENT_HTML5, 'UTF-8');
}

/**
 * Resolve the persistent iframe URL that should be submitted to Moodle.
 *
 * @param string $attributes Raw iframe attributes.
 * @param int|null $draftitemid Current editor draft item id.
 * @return string
 */
function tiny_embedhtml_get_persistent_iframe_src(string $attributes, ?int $draftitemid): string {
    $draftsrc = tiny_embedhtml_get_iframe_attribute($attributes, 'data-draft-src');
    if ($draftsrc === '') {
        return '';
    }

    if (strpos($draftsrc, 'draftfile.php') !== false) {
        return $draftsrc;
    }

    if (strpos($draftsrc, 'pluginfile.php') === false || empty($draftitemid)) {
        return '';
    }

    $filename = tiny_embedhtml_get_iframe_attribute($attributes, 'data-embed-filename');
    if ($filename === '') {
        $path = parse_url($draftsrc, PHP_URL_PATH);
        if (is_string($path)) {
            $filename = basename(rawurldecode($path));
        }
    }

    $filename = clean_param($filename, PARAM_FILE);
    if ($filename === '') {
        return '';
    }

    return moodle_url::make_draftfile_url($draftitemid, '/', $filename)->out(false);
}

/**
 * Rewrite embedhtml preview iframes before Moodle saves editor content.
 *
 * @param string $html Submitted editor HTML.
 * @param int|null $draftitemid Current editor draft item id.
 * @return string
 */
function tiny_embedhtml_prepare_editor_content_for_save(string $html, ?int $draftitemid = null): string {
    if ($html === '' || strpos($html, '<iframe') === false || strpos($html, 'serve_draft.php') === false) {
        return $html;
    }

    $html = preg_replace('~<span[^>]*\bembedhtml-shim\b[^>]*>\s*</span>~i', '', $html);
    $html = preg_replace('~\sdata-preview-src\s*=\s*(["\']).*?\1~is', '', $html);
    $html = preg_replace('~\sdata-mce-selected\s*=\s*(["\']).*?\1~is', '', $html);

    return preg_replace_callback('~<iframe\b([^>]*)>~i', static function(array $matches) use ($draftitemid): string {
        $attributes = $matches[1];
        if (strpos($attributes, 'serve_draft.php') === false) {
            return $matches[0];
        }

        $persistentsrc = tiny_embedhtml_get_persistent_iframe_src($attributes, $draftitemid);

        // Fallback: reconstruct draftfile URL from serve_draft.php params when data-draft-src is absent.
        if ($persistentsrc === '' && !empty($draftitemid)) {
            $srcsrc = tiny_embedhtml_get_iframe_attribute($attributes, 'src');
            $parsed = parse_url($srcsrc);
            if ($parsed !== false && !empty($parsed['query'])) {
                parse_str($parsed['query'], $params);
                $filename = isset($params['file']) ? clean_param($params['file'], PARAM_FILE) : '';
                if ($filename !== '') {
                    $persistentsrc = moodle_url::make_draftfile_url($draftitemid, '/', $filename)->out(false);
                }
            }
        }

        if ($persistentsrc === '') {
            return $matches[0];
        }

        if (preg_match('~\ssrc\s*=\s*(["\']).*?\1~is', $attributes)) {
            $attributes = preg_replace('~\ssrc\s*=\s*(["\']).*?\1~is', ' src="' . s($persistentsrc) . '"',
                    $attributes, 1);
        } else {
            $attributes = ' src="' . s($persistentsrc) . '"' . $attributes;
        }

        return '<iframe' . $attributes . '>';
    }, $html);
}

/**
 * @param stdClass $course
 * @param stdClass $cm
 * @param context $context
 * @param string $filearea
 * @param array $args
 * @param bool $forcedownload
 * @param array $options
 * @return bool
 */
function tiny_embedhtml_pluginfile($course, $cm, $context, $filearea, $args, $forcedownload, array $options = []) {

    if ($filearea !== 'content') {
        return false;
    }

    if ($context->contextlevel !== CONTEXT_COURSE &&
        $context->contextlevel !== CONTEXT_USER &&
        $context->contextlevel !== CONTEXT_SYSTEM) {
        return false;
    }


    $itemid = array_shift($args);
    if (!is_numeric($itemid)) {
        return false;
    }

    $filename = array_pop($args);
    $filepath = '/' . implode('/', $args) . '/';

    $fs = get_file_storage();
    $file = $fs->get_file($context->id, 'tiny_embedhtml', $filearea, $itemid, $filepath, $filename);

    if (!$file || $file->is_directory()) {
        return false;
    }

    send_stored_file($file, 0, 0, false, $options);
}
