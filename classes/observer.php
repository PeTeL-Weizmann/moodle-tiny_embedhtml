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
 * Event observer for tiny_embedhtml.
 *
 * @package     tiny_embedhtml
 * @copyright   2025 Nadav Kavalerchik <nadav.kavalerchik@weizmann.ac.il>
 * @license     https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

namespace tiny_embedhtml;

defined('MOODLE_INTERNAL') || die();

/**
 * Fixes serve_draft.php URLs that the JavaScript SaveContent hook failed to convert.
 *
 * When a question is saved, file_save_draft_area_files() already copies embedded HTML files
 * from the user's draft area to the question's permanent file area — but only rewrites
 * draftfile.php URLs in the text to @@PLUGINFILE@@. If the JavaScript hook didn't run
 * (or ran but couldn't convert), serve_draft.php survives in the stored question text.
 *
 * This observer runs immediately after the question is written to the DB.  It detects
 * residual serve_draft.php URLs, reconstructs the correct @@PLUGINFILE@@ token, and
 * updates the record in-place.
 */
class observer {

    /**
     * Fix any residual serve_draft.php URLs left in a question's text fields.
     *
     * @param \core\event\base $event question_created or question_updated
     */
    public static function fix_serve_draft_urls(\core\event\base $event): void {
        global $DB;

        $questionid = $event->objectid;
        if (!$questionid) {
            return;
        }

        $question = $DB->get_record('question', ['id' => $questionid], 'id, questiontext, generalfeedback');
        if (!$question) {
            return;
        }

        $changed = false;

        if (!empty($question->questiontext) && strpos($question->questiontext, 'serve_draft.php') !== false) {
            $fixed = self::fix_field($question->questiontext);
            if ($fixed !== $question->questiontext) {
                $question->questiontext = $fixed;
                $changed = true;
            }
        }

        if (!empty($question->generalfeedback) && strpos($question->generalfeedback, 'serve_draft.php') !== false) {
            $fixed = self::fix_field($question->generalfeedback);
            if ($fixed !== $question->generalfeedback) {
                $question->generalfeedback = $fixed;
                $changed = true;
            }
        }

        if ($changed) {
            $DB->update_record('question', $question);
        }
    }

    /**
     * Fix serve_draft.php URLs in a single HTML field.
     *
     * For each embedhtml iframe whose src still points to serve_draft.php, extract the
     * filename from the URL params and replace src with the @@PLUGINFILE@@ token.
     * The actual HTML file was already copied to the question's permanent file area by
     * file_save_draft_area_files() during the save — only the URL reference is wrong.
     *
     * @param string $html
     * @return string
     */
    private static function fix_field(string $html): string {
        global $CFG;

        require_once($CFG->dirroot . '/lib/editor/tiny/plugins/embedhtml/lib.php');

        // Try to find the draft item ID from the first serve_draft.php URL.
        // We need it to call file_rewrite_urls_to_pluginfile() which searches for
        // draftfile.php/…/draft/{draftitemid}/ in the text.
        $draftitemid = self::extract_serve_draft_itemid($html);
        if ($draftitemid <= 0) {
            // Cannot determine draft item id; fall back to direct @@PLUGINFILE@@ substitution.
            return self::direct_pluginfile_substitution($html);
        }

        // Step 1: convert serve_draft.php src → draftfile.php URL.
        $text = tiny_embedhtml_prepare_editor_content_for_save($html, $draftitemid);

        if ($text === $html) {
            // prepare_editor_content_for_save made no change; try direct substitution.
            return self::direct_pluginfile_substitution($html);
        }

        // Step 2: convert draftfile.php URL → @@PLUGINFILE@@ token.
        $text = file_rewrite_urls_to_pluginfile($text, $draftitemid);

        return $text;
    }

    /**
     * Extract the first draft item ID found in a serve_draft.php URL.
     *
     * @param string $html
     * @return int  0 if not found
     */
    private static function extract_serve_draft_itemid(string $html): int {
        // HTML entities may encode & as &amp; – decode before parsing.
        $decoded = html_entity_decode($html, ENT_QUOTES | ENT_HTML5, 'UTF-8');
        if (preg_match('~\bserve_draft\.php\?[^"\'<>]*\bitemid=(\d+)~i', $decoded, $matches)) {
            return (int) $matches[1];
        }
        return 0;
    }

    /**
     * Directly replace serve_draft.php src attributes with @@PLUGINFILE@@/filename.
     *
     * Used as a last-resort fallback when the draftfile.php round-trip is not possible.
     *
     * @param string $html
     * @return string
     */
    private static function direct_pluginfile_substitution(string $html): string {
        if (strpos($html, 'serve_draft.php') === false) {
            return $html;
        }

        return preg_replace_callback('~<iframe\b([^>]*)>~i', static function (array $matches): string {
            $attributes = $matches[1];
            if (strpos($attributes, 'serve_draft.php') === false) {
                return $matches[0];
            }

            // Extract src value (decodes HTML entities).
            $pattern = '~\ssrc\s*=\s*(["\'])(.*?)\1~is';
            if (!preg_match($pattern, $attributes, $srcmatches)) {
                return $matches[0];
            }
            $src = html_entity_decode($srcmatches[2], ENT_QUOTES | ENT_HTML5, 'UTF-8');

            if (strpos($src, 'serve_draft.php') === false) {
                return $matches[0];
            }

            // Extract filename from the 'file' query parameter.
            $parsed = parse_url($src);
            if (!$parsed || empty($parsed['query'])) {
                return $matches[0];
            }
            parse_str($parsed['query'], $params);
            $filename = isset($params['file']) ? clean_param($params['file'], PARAM_FILE) : '';
            if ($filename === '') {
                return $matches[0];
            }

            $pluginfiletoken = '@@PLUGINFILE@@/' . $filename;
            $newattributes = preg_replace('~\ssrc\s*=\s*(["\']).*?\1~is', ' src="' . s($pluginfiletoken) . '"', $attributes, 1);
            // Also strip data-preview-src if it also points to serve_draft.php.
            $newattributes = preg_replace('~\sdata-preview-src\s*=\s*(["\']).*?\1~is', '', $newattributes);

            return '<iframe' . $newattributes . '>';
        }, $html);
    }
}
