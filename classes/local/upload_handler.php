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
 * Upload handler for TinyMCE Embed HTML draft files.
 *
 * @package     tiny_embedhtml
 * @copyright   2025 Nadav Kavalerchik <nadav.kavalerchik@weizmann.ac.il>
 * @license     https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

namespace tiny_embedhtml\local;

defined('MOODLE_INTERNAL') || die();

use context_course;
use context_user;
use moodle_exception;
use moodle_url;

/**
 * Stores uploaded HTML files in the current user's draft file area.
 */
class upload_handler {

    /**
     * Process the uploaded file and return editor URLs.
     *
     * @param int $courseid Course id from the editor page.
     * @param int $draftitemid Draft item id used by the editor.
     * @param string $oldfilename Previous embedded filename, if replacing a file.
     * @return array
     */
    public static function process_upload(int $courseid, int $draftitemid, string $oldfilename = ''): array {
        global $USER;

        if (isguestuser()) {
            throw new moodle_exception('noguest');
        }

        require_sesskey();

        $coursecontext = context_course::instance($courseid, IGNORE_MISSING);
        if (!$coursecontext) {
            throw new moodle_exception('invalidcourseid');
        }
        require_capability('moodle/course:managefiles', $coursecontext);

        if (empty($_FILES['file']) || !is_array($_FILES['file'])) {
            throw new moodle_exception('nofile', 'tiny_embedhtml');
        }

        $upload = $_FILES['file'];
        if (($upload['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
            throw new moodle_exception('uploaderror', 'tiny_embedhtml');
        }

        $filename = self::normalise_filename($upload['name'] ?? '');
        self::validate_file($filename, $upload['type'] ?? '', $upload['tmp_name'] ?? '');

        $usercontext = context_user::instance($USER->id);
        $fs = get_file_storage();

        if ($oldfilename !== '' && $oldfilename !== $filename) {
            $oldfile = $fs->get_file($usercontext->id, 'user', 'draft', $draftitemid, '/', $oldfilename);
            if ($oldfile) {
                $oldfile->delete();
            }
        }

        $existingfile = $fs->get_file($usercontext->id, 'user', 'draft', $draftitemid, '/', $filename);
        if ($existingfile) {
            $existingfile->delete();
        }

        $filerecord = [
            'contextid' => $usercontext->id,
            'component' => 'user',
            'filearea' => 'draft',
            'itemid' => $draftitemid,
            'filepath' => '/',
            'filename' => $filename,
        ];
        $fs->create_file_from_pathname($filerecord, $upload['tmp_name']);

        $previewurl = new moodle_url('/lib/editor/tiny/plugins/embedhtml/serve_draft.php', [
            'itemid' => $draftitemid,
            'file' => $filename,
            'sesskey' => sesskey(),
        ]);

        return [
            'filename' => $filename,
            'url' => moodle_url::make_draftfile_url($draftitemid, '/', $filename)->out(false),
            'previewUrl' => $previewurl->out(false),
        ];
    }

    /**
     * Normalise the uploaded filename.
     *
     * @param string $filename
     * @return string
     */
    private static function normalise_filename(string $filename): string {
        $filename = clean_filename(basename($filename));
        if ($filename === '') {
            throw new moodle_exception('invalidfiletype', 'tiny_embedhtml', '', '');
        }

        return $filename;
    }

    /**
     * Validate the uploaded file.
     *
     * @param string $filename
     * @param string $mimetype
     * @param string $temppath
     */
    private static function validate_file(string $filename, string $mimetype, string $temppath): void {
        $extension = strtolower(pathinfo($filename, PATHINFO_EXTENSION));
        if (!in_array($extension, ['html', 'htm'], true)) {
            throw new moodle_exception('invalidfiletype', 'tiny_embedhtml', '', $filename);
        }

        $allowedmimetypes = ['text/html', 'text/plain', 'application/octet-stream'];
        if ($mimetype !== '' && !in_array(strtolower($mimetype), $allowedmimetypes, true)) {
            throw new moodle_exception('invalidfiletype', 'tiny_embedhtml', '', $mimetype);
        }

        if ($temppath === '' || !is_uploaded_file($temppath)) {
            throw new moodle_exception('uploaderror', 'tiny_embedhtml');
        }
    }
}
