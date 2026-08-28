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
 * AJAX upload handler for tiny_embedhtml draft files.
 *
 * @package     tiny_embedhtml
 * @copyright   2025 Nadav Kavalerchik <nadav.kavalerchik@weizmann.ac.il>
 * @license     https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

require_once(__DIR__ . '/../../../../../config.php');

use tiny_embedhtml\local\upload_handler;

header('Content-Type: application/json');

try {
    require_login();
    require_sesskey();

    $courseid = required_param('courseid', PARAM_INT);
    $draftitemid = required_param('draftitemid', PARAM_INT);
    $oldfilename = optional_param('oldfilename', '', PARAM_FILE);

    $result = upload_handler::process_upload($courseid, $draftitemid, $oldfilename);
    echo json_encode($result);

} catch (moodle_exception $e) {
    http_response_code(400);
    echo json_encode([
        'error' => $e->getMessage(),
    ]);
} catch (Exception $e) {
    http_response_code(400);
    echo json_encode([
        'error' => get_string('uploaderror', 'tiny_embedhtml'),
    ]);
}
