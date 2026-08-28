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
 * Event observers for tiny_embedhtml.
 *
 * Watches for question saves where the JS SaveContent hook failed to convert
 * serve_draft.php URLs to pluginfile.php URLs before form submission.
 *
 * @package     tiny_embedhtml
 * @copyright   2025 Nadav Kavalerchik <nadav.kavalerchik@weizmann.ac.il>
 * @license     https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

defined('MOODLE_INTERNAL') || die();

$observers = [
    [
        'eventname' => '\core\event\question_created',
        'callback'  => '\tiny_embedhtml\observer::fix_serve_draft_urls',
        'priority'  => 0,
        'internal'  => true,
    ],
    [
        'eventname' => '\core\event\question_updated',
        'callback'  => '\tiny_embedhtml\observer::fix_serve_draft_urls',
        'priority'  => 0,
        'internal'  => true,
    ],
];
