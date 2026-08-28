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
 * Tiny tiny_embedhtml for Moodle.
 *
 * @module      tiny_embedhtml/configuration
 * @copyright   2025 Nadav Kavalerchik <nadav.kavalerchik@weizmann.ac.il>
 * @license     http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

import {
    alignToolbarGroupName,
    buttonName,
    menuitemName,
} from './common';
import {
    addMenubarItem,
    addToolbarButtons,
} from 'editor_tiny/utils';

const getToolbarConfiguration = (instanceConfig) => {
    let toolbar = instanceConfig.toolbar;
    toolbar = addToolbarButtons(toolbar, 'content', [
        buttonName,
    ]);
    toolbar = addToolbarButtons(toolbar, 'formatting', [
        alignToolbarGroupName,
    ]);

    return toolbar;
};

const getMenuConfiguration = (instanceConfig) => {
    let menu = instanceConfig.menu;
    menu = addMenubarItem(menu, 'insert', [
        menuitemName,
    ].join(' '));

    return menu;
};

const getContentStyles = () => `
figure.embedhtml {
    display: block;
    position: relative;
    margin: 0;
    max-width: 100%;
    line-height: 0;
    vertical-align: top;
}
figure.embedhtml .embedhtml-shim {
    position: absolute;
    left: 0;
    top: 0;
    width: 100%;
    height: 100%;
    z-index: 1;
    display: block;
    background: transparent;
}
figure.embedhtml.align-left {
    float: left;
}
figure.embedhtml.align-right {
    float: right;
}
figure.embedhtml.align-center {
    display: table;
    margin-left: auto;
    margin-right: auto;
}
figure.embedhtml iframe {
    display: block;
    position: relative;
    z-index: 0;
    max-width: 100%;
    pointer-events: none;
}
`;

export const configure = (instanceConfig) => {
    const contentStyle = (instanceConfig.content_style || '') + getContentStyles();
    const pluginElements = 'iframe[src|width|height|frameborder|sandbox|allow|allowfullscreen|loading|title|data-*],' +
        'figure[class],span[class|style]';
    const extendedValidElements = instanceConfig.extended_valid_elements
        ? `${pluginElements},${instanceConfig.extended_valid_elements}`
        : pluginElements;

    return {
        toolbar: getToolbarConfiguration(instanceConfig),
        menu: getMenuConfiguration(instanceConfig),
        content_style: contentStyle,
        extended_valid_elements: extendedValidElements,
    };
};
