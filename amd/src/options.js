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
 * Options helper for the Moodle tiny_embedhtml plugin.
 *
 * @module      tiny_embedhtml/options
 * @copyright   2025 Nadav Kavalerchik <nadav.kavalerchik@weizmann.ac.il>
 * @license     http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

import {getPluginOptionName} from 'editor_tiny/options';
import {pluginName} from './common';

const userContextIdName = getPluginOptionName(pluginName, 'usercontextid');
const permissionsName = getPluginOptionName(pluginName, 'permissions');

/**
 * Register plugin options with the editor.
 *
 * @param {import('tinymce').Editor} editor
 */
export const register = (editor) => {
    editor.options.register(userContextIdName, {
        processor: 'number',
        default: 0,
    });
    editor.options.register(permissionsName, {
        processor: 'object',
        default: {
            filepicker: false,
        },
    });
};

/**
 * Get the user context ID for reconstructing draftfile.php URLs.
 *
 * @param {import('tinymce').Editor} editor
 * @returns {number}
 */
export const getUserContextId = (editor) => editor.options.get(userContextIdName);

/**
 * Get the permissions configuration for the plugin.
 *
 * @param {import('tinymce').Editor} editor
 * @returns {{filepicker: boolean}}
 */
export const getPermissions = (editor) => editor.options.get(permissionsName);
