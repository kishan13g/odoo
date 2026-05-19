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
    const elements = container.matches("form")
        ? Array.from(container.elements)
        : Array.from(container.querySelectorAll("input, select, textarea"));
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

function _clearMobileFilterInputs(container) {
    const elements = container.matches("form")
        ? Array.from(container.elements)
        : Array.from(container.querySelectorAll("input, select, textarea"));
    for (const element of elements) {
        if (!element.name || element.disabled || element.type === "hidden") {
            continue;
        }
        if (element.type === "checkbox" || element.type === "radio") {
            element.checked = false;
        } else if (element.tagName.toLowerCase() === "select") {
            element.selectedIndex = 0;
        } else {
            element.value = "";
        }
    }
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
    const url = new URL(
        dataset.filterUrl || container?.action || window.location.pathname,
        window.location.origin
    );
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
    for (const pathParam of (dataset.filterPathParams || "")
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)) {
        const value = params.get(pathParam);
        params.delete(pathParam);
        if (value) {
            url.pathname += `/${pathParam}/${value}`;
        }
    }
    _applyParams(searchParams, params);
    url.search = searchParams.toString();
    return `${url.pathname}${url.search}`;
}

function _getMobileFilterContainer(trigger) {
    const form = trigger.closest("form");
    if (form) {
        return form;
    }
    const offcanvas = trigger.closest(".o_website_offcanvas, .offcanvas");
    if (offcanvas) {
        return offcanvas.querySelector("form") || offcanvas;
    }
    return null;
}

function _closeMobileFilterOffcanvas(trigger) {
    const offcanvasEl = trigger.closest(".o_website_offcanvas, .offcanvas");
    const offcanvas =
        window.bootstrap?.Offcanvas.getInstance(offcanvasEl) ||
        (offcanvasEl && window.bootstrap?.Offcanvas.getOrCreateInstance(offcanvasEl));
    offcanvas?.hide();
}

class BaseMobileFilterInteraction extends Interaction {
    _applyFilters() {
        const container = _getMobileFilterContainer(this.el);
        if (!container) {
            return;
        }
        const { params, filterNames } = _collectMobileFilterParams(container);
        _closeMobileFilterOffcanvas(this.el);
        redirect(_buildFilterUrl(this.el, container, params, filterNames));
    }

    _clearFilters(redirectAfterClear = false) {
        const container = _getMobileFilterContainer(this.el);
        if (!container) {
            return;
        }
        _clearMobileFilterInputs(container);
        if (!redirectAfterClear) {
            return;
        }
        const { params, filterNames } = _collectMobileFilterParams(container);
        _closeMobileFilterOffcanvas(this.el);
        redirect(_buildFilterUrl(this.el, container, params, filterNames));
    }
}

export class MobileFilterApply extends BaseMobileFilterInteraction {
    static selector = ".o_mobile_filter_apply";
    dynamicContent = {
        _root: {
            "t-on-click.prevent": this.onApplyFilters,
        },
    };

    onApplyFilters() {
        this._applyFilters();
    }
}

export class MobileFilterClear extends BaseMobileFilterInteraction {
    static selector = ".o_mobile_filter_clear";
    dynamicContent = {
        _root: {
            "t-on-click.prevent": this.onClearFilters,
        },
    };

    onClearFilters() {
        this._clearFilters(true);
    }
}

export class PostMobileLink extends BaseMobileFilterInteraction {
    static selector = ".post_mobile_link";
    dynamicContent = {
        _root: {
            "t-att-class": () => ({
                o_post_mobile_link_js_loaded: true,
            }),
            "t-on-click.prevent": this.onClickMobile,
        },
    };

    onClickMobile() {
        if (this.el.dataset.filterAction === "clear") {
            this._clearFilters(true);
            return;
        }
        this._applyFilters();
    }
}

registry.category("public.interactions").add("website.post_link", PostLink);
registry.category("public.interactions").add("website.post_mobile_link", PostMobileLink);
registry.category("public.interactions").add("website.mobile_filter_apply", MobileFilterApply);
registry.category("public.interactions").add("website.mobile_filter_clear", MobileFilterClear);
