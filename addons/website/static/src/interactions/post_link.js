import { Interaction } from "@web/public/interaction";
import { registry } from "@web/core/registry";
import { redirect } from "@web/core/utils/urls";

export function sendRequest(route, params) {
    function _addInput(form, name, value) {
        const param = document.createElement("input");
        param.setAttribute("type", "hidden");
        param.setAttribute("name", name);
        param.setAttribute("value", value);
        form.appendChild(param);
    }

    const form = document.createElement("form");
    form.setAttribute("action", route);
    form.setAttribute("method", params.method || "POST");
    // This is an exception for the 404 page create page button, in backend we
    // want to open the response in the top window not in the iframe.
    if (params.forceTopWindow) {
        form.setAttribute("target", "_top");
    }

    if (odoo.csrf_token) {
        _addInput(form, "csrf_token", odoo.csrf_token);
    }

    for (const key in params) {
        const value = params[key];
        if (Array.isArray(value) && value.length) {
            for (const val of value) {
                _addInput(form, key, val);
            }
        } else {
            _addInput(form, key, value);
        }
    }

    document.body.appendChild(form);
    form.submit();
}
export class PostLink extends Interaction {
    static selector = ".post_link";
    dynamicSelectors = {
        ...this.dynamicSelectors,
        // Distinguish _root according to node type.
        _select: () => this.el.matches("select") && this.el,
        _nonSelect: () => !this.el.matches("select") && this.el,
    };
    dynamicContent = {
        _root: {
            "t-att-class": () => ({
                o_post_link_js_loaded: true,
            }),
        },
        _nonSelect: {
            "t-on-click.prevent": this.onClickPost,
        },
        _select: {
            // In some browsers the click event is triggered when opening the select.
            "t-on-change.prevent": this.onClickPost,
        },
    };

    onClickPost() {
        const data = {};
        for (const [key, value] of Object.entries(this.el.dataset)) {
            if (key.startsWith("post_")) {
                data[key.slice(5)] = value;
            }
        }
        sendRequest(this.el.dataset.post || this.el.href || this.el.value, data);
    }
}

function _appendParam(params, name, value) {
    if (!name || value === undefined || value === null || value === "") {
        return;
    }
    params.append(name, value);
}

function _collectMobileFilterParams(container) {
    const params = new URLSearchParams();
    const filterNames = new Set();
    const tagValues = [];
    const elements = Array.from(container.querySelectorAll("input, select, textarea"));
    for (const element of elements) {
        if (!element.name || element.disabled) {
            continue;
        }
        filterNames.add(element.name);
        if (element.dataset.queryName) {
            filterNames.add(element.dataset.queryName);
        }
        if (element.dataset.clearQueryNames) {
            for (const name of element.dataset.clearQueryNames
                .split(",")
                .map((item) => item.trim())
                .filter(Boolean)) {
                filterNames.add(name);
            }
        }
        const tagName = element.tagName.toLowerCase();
        const type = element.type;
        if ((type === "checkbox" || type === "radio") && !element.checked) {
            continue;
        }
        if (type === "radio" && (element.dataset.filterRole || element.dataset.queryName)) {
            if (element.dataset.filterRole !== "all" && element.dataset.queryName) {
                _appendParam(
                    params,
                    element.dataset.queryName,
                    element.dataset.queryValue || element.value
                );
            }
            continue;
        }
        if (element.name === "tags") {
            tagValues.push(element.dataset.slug || element.value);
            continue;
        }
        if (tagName === "select" && element.multiple) {
            for (const option of element.selectedOptions) {
                _appendParam(params, element.name, option.value);
            }
            continue;
        }
        _appendParam(params, element.name, element.value);
    }
    if (tagValues.length) {
        params.set("tags", [...new Set(tagValues)].join(","));
    }
    return { params, filterNames };
}

function _applyParams(searchParams, params) {
    for (const [name, value] of params.entries()) {
        searchParams.append(name, value);
    }
}

function _getFilterDataset(trigger, container) {
    const offcanvas = trigger.closest(".o_website_offcanvas, .offcanvas");
    return trigger.dataset.filterUrl
        ? trigger.dataset
        : container?.dataset?.filterUrl
        ? container.dataset
        : offcanvas?.dataset || {};
}

function _buildFilterUrl(trigger, container, params, filterNames) {
    const currentUrl = new URL(window.location.href);
    const dataset = _getFilterDataset(trigger, container);
    const url = new URL(dataset.filterUrl, window.location.origin);
    const searchParams = new URLSearchParams(currentUrl.search);
    for (const name of ["page", "prevent_redirect", "tags", "tag", ...filterNames]) {
        searchParams.delete(name);
    }
    const tags = params.get("tags");
    params.delete("tags");
    if (tags && dataset.filterTagPath) {
        url.pathname = `${url.pathname.replace(/\/$/, "")}/${dataset.filterTagPath}/${tags}`;
        searchParams.set("prevent_redirect", "True");
    }
    _applyParams(searchParams, params);
    url.search = searchParams.toString();
    return `${url.pathname}${url.search}`;
}

export class MobileFilterButtons extends Interaction {
    static selector = ".offcanvas-footer";

    dynamicContent = {
        ".o_mobile_filter_apply": {
            "t-on-click.prevent": this.onApplyFilters,
        },
        ".o_mobile_filter_clear": {
            "t-on-click.prevent": this.onClearFilters,
        },
    };

    onApplyFilters() {
        const offcanvasEl = this.el.closest(".o_website_offcanvas, .offcanvas");
        const { params, filterNames } = _collectMobileFilterParams(offcanvasEl);
        redirect(_buildFilterUrl(this.el, offcanvasEl, params, filterNames));
    }

    onClearFilters() {
        const offcanvasEl = this.el.closest(".o_website_offcanvas, .offcanvas");
        redirect(offcanvasEl.dataset.filterUrl);
    }
}

registry.category("public.interactions").add("website.post_link", PostLink);
registry.category("public.interactions").add("website.mobile_filter_buttons", MobileFilterButtons);
