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
 * Inline draft file server for TinyMCE Embed HTML previews.
 *
 * @package     tiny_embedhtml
 * @copyright   2025 Nadav Kavalerchik <nadav.kavalerchik@weizmann.ac.il>
 * @license     https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

namespace tiny_embedhtml\local;

defined('MOODLE_INTERNAL') || die();

use context_user;
use moodle_exception;

/**
 * Serves current-user draft HTML files inline.
 */
class draft_server {

    /**
     * Serve an HTML draft file for the current user.
     *
     * @param int $draftitemid Draft item id.
     * @param string $filename File name.
     */
    public static function serve(int $draftitemid, string $filename): void {
        global $USER;

        require_login();
        require_sesskey();

        $filename = clean_param($filename, PARAM_FILE);
        if ($filename === '') {
            throw new moodle_exception('filenotfound');
        }

        $usercontext = context_user::instance($USER->id);
        $fs = get_file_storage();
        $file = $fs->get_file($usercontext->id, 'user', 'draft', $draftitemid, '/', $filename);

        if (!$file || $file->is_directory()) {
            throw new moodle_exception('filenotfound');
        }

        send_file($file->get_content(), $filename, 0, 0, true, false, 'text/html');
    }
}
